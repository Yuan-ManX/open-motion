import { EffectStackSchema, effectFrames, effectNames, effectStyle } from "./sceneEffects.js";
import { minimumSpan, movingTrack, sequenceFraction, sequenceSteps, sequenceTracks, SequencePlanSchema, type SequencePlan } from "./sequence.js";
import { SpatialSchema, spatialDefaults } from "./spatial.js";
import { matchesDraftSource, readDraftSource, MotionDraftSchema, trackAppearance } from "./draft.js";
import { instanceKeys, layerInstances } from "./layerDesign.js";
import { z } from "zod";
import { createId } from "../ids.js";
import { MotionComponentSchema, type Keyframe, type MotionSpec } from "./spec.js";

const heading = z.string().trim().min(1).max(48).regex(/^[^\r\n]+$/);
export const sceneTransitions=["cut","fade","wipe","curtain"] as const;
export const typeEntrances = ["rise","focus","reveal","spring"] as const;
export const TypeStyleSchema = z.strictObject({
  x: z.number().min(0).max(100).optional(),
  y: z.number().min(0).max(100).optional(),
  size: z.number().min(10).max(160).optional(),
  entrance: z.enum(typeEntrances).optional(),
  enterMs: z.number().int().min(1).max(45000).optional(),
  face: z.enum(["sans", "serif", "mono"]).optional(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
});
export type TypeStyle = z.infer<typeof TypeStyleSchema>;
export type TypeTarget = "title" | "caption";

const base = {
  effects:EffectStackSchema.optional(),
  transition:z.enum(sceneTransitions).optional(),
  title:heading, caption:z.string().max(72).regex(/^[^\r\n]*$/).default(""),
  frames:z.number().int().min(12).max(900),
  accent:z.string().regex(/^#[0-9a-f]{6}$/i),
};
const typeset = {
  ...base, typography:z.strictObject({title:TypeStyleSchema.optional(),caption:TypeStyleSchema.optional()}).optional(),
};

// Store a fraction of the shot so cuts and frame-rate changes preserve its rhythm.
const stagger = SequencePlanSchema.pick({origin:true,curve:true}).extend({
  spread:z.number().min(0).max(.55),
}).optional();
export const VideoSceneSchema = z.discriminatedUnion("kind",[
  z.strictObject({...typeset,stagger,kind:z.literal("signal")}),
  z.strictObject({...typeset,kind:z.literal("spatial"),model:SpatialSchema}),
  z.strictObject({...base,kind:z.literal("motion"),tracks:MotionDraftSchema.shape.tracks
    .refine(ts=>ts.every(t=>t.kind!=="target"),"Motion scenes must use independent layers")}),
  z.strictObject({...typeset,stagger,kind:z.literal("code"),lineStart:z.number().int().min(1).max(999).optional(),lines:z.array(z.string().max(72).regex(/^[^\r\n]*$/)).min(1).max(8)}),
  z.strictObject({...typeset,stagger,kind:z.literal("chart"),values:z.array(z.number().min(0).max(100)).min(2).max(14)}),
]);
export const VideoScriptSchema = z.strictObject({
  title:heading, fps:z.union([z.literal(12),z.literal(24),z.literal(25),z.literal(30),z.literal(60)]),
  format:z.enum(["16:9","9:16","1:1"]),
  scenes:z.array(VideoSceneSchema).min(1).max(8),
}).refine(v=>v.scenes.reduce((n,s)=>n+s.frames,0)<=v.fps*60,"Keep the sequence within 60 seconds")
.refine(v=>v.scenes.reduce((n,s)=>n+(s.kind==="spatial"?(s.model.mesh?.length??0):0),0)<=360000,
  "Keep imported geometry below 360 KB per video.");
export type VideoScript = z.infer<typeof VideoScriptSchema>;
export type VideoScene = VideoScript["scenes"][number];
// Use the same text bounds in the preview, thumbnails, canvas and video renderer.
export function textUnits(text:string, mono:boolean) {
  return Math.max(1,Array.from(text).reduce((n,c)=>n+(c.charCodeAt(0)>255?1:mono?.61:.7),0));
}

// Preserve an authored duration across frame rates, reserving time for a settled pose.
export function entranceFrames(frames:number, fps:number, enterMs?:number) {
  const max=Math.floor(frames*.6);
  const requested=Math.round(enterMs===undefined?frames*.28:enterMs*fps/1000);
  const count=Math.max(2,Math.min(max,requested));
  return {count,max,fitted:count!==requested};
}

export function sceneTrackCount(scene:VideoScene) {
  switch(scene.kind) {
    case "signal": return 19;
    case "chart": return scene.values.length;
    case "code": return scene.lines.length;
    case "motion": return scene.tracks.filter(movingTrack).length;
    case "spatial": return 0;
  }
}

// Apply each pattern to the original scene, preserving static poses and cut points.
export function timeScene(scene:VideoScene, fps:number,
  pattern:Pick<SequencePlan,"origin"|"curve"> & {gap:number}) {
  const count=sceneTrackCount(scene);
  const {origin,curve,gap}=pattern;
  const steps=sequenceSteps(origin,count);
  if(scene.kind==="spatial" || steps<1 || !Number.isFinite(gap) || gap<0) return null;
  const durationMs=frameMs(scene.frames,fps);
  const requested=Math.round(gap*steps);
  // Leave enough time for entrances, label reveals and the original keyframe spacing.
  const limit=Math.floor(durationMs*.55);
  if(scene.kind==="motion") {
    const draft={title:scene.title,durationMs,tracks:scene.tracks};
    const indices=scene.tracks.flatMap((track,i)=>movingTrack(track)?[i]:[]);
    const available=durationMs-minimumSpan(draft,indices);
    if(available<0 || (available===0 && requested>0)) return null;
    const spreadMs=Math.min(requested,limit,available);
    const plan={origin,curve,startMs:0,finishMs:durationMs,spreadMs};
    const {tracks}=sequenceTracks(draft,indices,plan);
    return {scene:{...scene,tracks},spreadMs,fit:spreadMs<requested};
  }
  const spreadMs=Math.min(requested,limit);
  return {scene:{...scene,stagger:{origin,curve,spread:spreadMs/durationMs}},spreadMs,fit:spreadMs<requested};
}

// Keep direct manipulation and local brief edits in sync with the visible artwork.
export function styleScene(scene:VideoScene,title:string,accent:string):VideoScene {
  if(scene.kind!=="motion") return {...scene,title,accent};
  const headline=scene.tracks.filter(t=>t.kind==="text").sort((a,b)=>(b.font??0)-(a.font??0))[0];
  const matches=(color?:string)=>color?.toLowerCase()===scene.accent.toLowerCase();
  const tracks=scene.tracks.map(t=>({
    ...t,
    ...(title!==scene.title && t===headline ? {text:title} : {}),
    ...(matches(t.color) ? {color:accent} : {}),
    ...(matches(t.accent) ? {accent} : {}),
  }));
  return {...scene,title,accent,tracks,caption:!headline && title!==scene.title && (!scene.caption || scene.caption===scene.title) ? title : scene.caption};
}

export const videoSizes = {"16:9":[960,540],"9:16":[540,960],"1:1":[720,720]} as const;
// Each compiled shot starts with a generated backdrop, before authored tracks.
export const videoTrackOffset=1;
export const spatialStudy:VideoScript = {
  title:"Helix",fps:30,format:"16:9",scenes:[{
    title:"Helix",caption:"FORM STUDY     /     01",kind:"spatial",frames:150,accent:"#ff723d",model:spatialDefaults,
  }],
};

export const sampleVideo:VideoScript = {
  title:"Signal", fps:30, format:"16:9",
  scenes:[
    {kind:"signal",title:"Signal",caption:"From a single line to a moving image.",accent:"#ff7948",frames:75},
    {kind:"code",title:"In motion",caption:"A loop in three lines.",accent:"#b6a1ff",frames:90,
      lines:["const phase = frame / fps","const x = Math.sin(phase) * 80","draw({ x, color: '#FF7948' })"]},
    {kind:"chart",title:"Amplitude",caption:"Eight samples  /  normalized peak",accent:"#59dec5",frames:75,
      values:[22,48,34,71,55,77,95,68]},
  ],
};

export const videoFrames = (video:VideoScript)=>video.scenes.reduce((n,s)=>n+s.frames,0);
export const frameMs = (frame:number,fps:number)=>Math.floor(frame*1000/fps);

// Only typed data enters this compiler. Code lines become text nodes, never executable source.
export function compileScene(video:VideoScript,index:number,scene:VideoScene) {
  const scenes=video.scenes.map((s,i)=>i===index?scene:s);
  return compileVideo({...video,scenes},"preview",index);
}

export function compileVideo(video:VideoScript,projectId:string,onlyScene?:number) {
  const [w,h]=videoSizes[video.format];
  const portrait=h>w;
  const pad=Math.round(w*.07);
  const inner=w-2*pad;
  const layers:MotionSpec["components"]=[];
  const scenes:MotionSpec["project"]["scenes"]=[];
  const now=new Date().toISOString();
  let cursor=0;
  for(const [index,scene] of video.scenes.entries()) {
    // Isolate a preview without losing its shot number, cut rounding or outgoing transition.
    const cut=frameMs(cursor,video.fps);
    cursor+=scene.frames;
    if(onlyScene!==undefined && index!==onlyScene)continue;
    const id=createId("s_");
    const start=onlyScene===undefined?cut:0;
    const durationMs=frameMs(cursor,video.fps)-cut;
    const color=scene.accent;
    scenes.push({id,name:scene.title,durationMs});
    function add(name:string,style:Record<string,string|number>,keyframes:Keyframe[],linear=false) {
      layers.push(MotionComponentSchema.parse({
        id:createId("c_"),projectId,sceneId:id,name,orderIndex:layers.length,
        style:{position:"absolute",opacity:0,boxSizing:"border-box",_content:" ",...style},
        keyframes,delayMs:start,durationMs,fillMode:index===video.scenes.length-1?"forwards":"none",
        easing:{type:"preset",name:linear?"linear":"ease-out-cubic"},createdAt:now,updatedAt:now,
      }));
    }
    const key=(offset:number,opacity:number,x=0,y=0,scale=1,rotate=0):Keyframe=>
      ({offset,properties:{opacity,translateX:x,translateY:y,scale,rotate}});
    const rise=(offset=0)=>[key(offset,0,0,26),key(offset+.28,1),key(.91,1),key(1,index===video.scenes.length-1?1:0,0,-6)];
    function enter(type:TypeStyle|undefined,delay:number):Keyframe[] {
      const frames=rise(delay);
      if(!type?.entrance && type?.enterMs===undefined)return frames;
      const end=entranceFrames(scene.frames,video.fps,type.enterMs).count/scene.frames;
      const tail=frames.slice(2);
      switch(type.entrance){
        case "focus":
          return [{offset:0,properties:{opacity:0,scale:1.12,blur:14}},
            {offset:end,properties:{opacity:1,scale:1,blur:0}},...tail];
        case "reveal":
          return [{offset:0,properties:{opacity:1,translateY:12,clipPath:"inset(-25% 110% -25% -10%)"}},
            {offset:end,properties:{opacity:1,translateY:0,clipPath:"inset(-25% -25% -25% -10%)"}},...tail];
        case "spring":
          return [key(0,0,0,14,.68),key(end*.54,1,0,-3,1.055),key(end*.8,1,0,1,.988),key(end,1),...tail];
        default:
          return [frames[0],key(end,1),...tail];
      }
    }
    const text=(name:string,value:string,top:number,size:number,fg:string,mono=false,width=inner,left=pad,delay=0)=>{
      const target=name==="Headline" ? "title" : name==="Caption" ? "caption" : undefined;
      const type=target && scene.kind!=="motion" ? scene.typography?.[target] : undefined;
      const face=type?.face ?? (mono?"mono":"sans");
      const fixed=face==="mono";
      const units=textUnits(value,fixed);
      const fontSize=Math.min(type?.size??size,(type?.size!==undefined?inner:width)/units);
      const line=fontSize*1.18;
      const box=Math.min(inner,units*fontSize);
      const centered=type?.x!==undefined;
      if(type?.x!==undefined) {
        width=box;
        left=Math.min(w-width,Math.max(0,type.x*w/100-width/2));
      } else if(type?.size!==undefined) {
        width=Math.max(width,box);
        left=Math.min(left,w-width);
      }
      // Wipe across the lettering instead of the entire layout column.
      if(type?.entrance==="reveal" && !centered)width=Math.min(width,box);
      if(type?.y!==undefined) top=Math.min(h-line,Math.max(0,type.y*h/100-line/2));
      else if(type) top=Math.min(top,h-line);
      add(name,{_content:value || " ",left,top,width,color:type?.color??fg,fontSize,
        fontWeight:fixed?"500":"700",fontFamily:fixed?"ui-monospace, Menlo, monospace":
          face==="serif"?"Georgia, serif":"Arial, sans-serif",
        ...(centered?{textAlign:"center"}:{}),
        ...(type?{zIndex:1}:{}),
        ...(type?.entrance==="spring" || type?.entrance==="focus"?{transformOrigin:centered?"center":"left center"}:{}),
        whiteSpace:"pre",lineHeight:"1.18",letterSpacing:fixed?"0":"-0.05em"},enter(type,delay));
    };
    // Cover the two sides of a cut with matching poses, leaving the edit points intact.
    function finishScene() {
      // Composite in stack order above the artwork, below the cut.
      const effects=scene.effects?.filter(fx=>fx.enabled!==false)??[];
      for(const effect of effects){
        add("FX · "+effectNames[effect.kind],{left:0,top:0,width:w,height:h,zIndex:2,pointerEvents:"none",
          ...effectStyle(effect)},effectFrames(effect,scene.frames,w,h),true);
      }
      const fraction=Math.min(.24,.32*video.fps/scene.frames);
      for(const incoming of [true,false]) {
        const next=incoming ? scene : video.scenes[index+1];
        if(!next?.transition || next.transition==="cut") continue;
        const style={left:0,top:0,width:w,height:h,pointerEvents:"none",
          ...(effects.length?{zIndex:3}:scene.kind!=="motion" && scene.typography?{zIndex:2}:{})};
        // Clip boundaries use integer milliseconds, while the renderer samples fractional frames.
        // Hold the first pose through the remainder of that millisecond.
        const hold=Math.max(.0002,1.2/durationMs);
        const at=incoming ? hold : 1-fraction;
        const end=incoming ? fraction : 1;
        const label=incoming ? "Transition in":"Transition out";
        if(next.transition==="fade") {
          add(label,{...style,background:"#09090f"},[
            ...(incoming?[key(0,1)]:[]),key(at,incoming?1:0),key(end,incoming?0:1),...(incoming?[key(1,0)]:[]),
          ],true);
        } else {
          const curtain=next.transition==="curtain";
          const count=curtain ? 2:1;
          for(let side=0;side<count;side++){
            const distance=curtain ? (side===0?-1:1)*(w/2+2) : (incoming?1:-1)*(w+2);
            add(label+(curtain ? " "+(side+1):""),{
              ...style,left:side*w/count,width:w/count+1,
              background:curtain ? `linear-gradient(${side?270:90}deg,#0d0d19 5%,${next.accent} 100%)`
                : `linear-gradient(110deg,${next.accent},#15121f 80%)`,
            },[key(0,1,incoming?0:distance),
              key(at,1,incoming?0:distance),key(end,1,incoming?distance:0),
              ...(incoming?[key(1,1,distance)]:[])]);
          }
        }
      }
    }
    add("Backdrop",{left:0,top:0,width:w,height:h,background:
      `radial-gradient(ellipse at 83% 24%,${color}38,transparent 63%),linear-gradient(140deg,#101017,#07070d)`},
      [key(0,1),key(1,1)]);
    if (scene.kind==="spatial") {
      const stacked=w<=h;
      const size=Math.round(Math.min(w*(stacked?.91:.59),h*(stacked?.71:.97)));
      const cx=stacked?w*.5:w*.682,cy=stacked?h*.56:h*.5;
      add("Stage",{left:0,top:0,width:w,height:h,
        background:`radial-gradient(ellipse at ${cx}px ${cy}px,${color}36,transparent 58%),linear-gradient(125deg,#15151d,#05060a 64%)`},
        [key(0,1),key(1,1)]);
      add("Contact shadow",{left:cx-size*.42,top:cy+size*.385,width:size*.84,height:size*.11,
        background:"radial-gradient(ellipse,#000c,transparent 69%)"},[key(0,1),key(1,1)]);
      add("3D · "+scene.model.shape,{left:cx-size/2,top:cy-size/2,width:size,height:size,
        _spatial:JSON.stringify({model:scene.model,accent:color,...(scene.model.path?.length?{frames:scene.frames}:{})})},[key(0,1),key(1,1)],true);
      text("Headline",scene.title,stacked?h*.085:h*.365,stacked?78:100,"#faf5ec",false,stacked?inner:w*.35);
      if(scene.caption) text("Caption",scene.caption,stacked?h*.84:h*.615,15,color,true,stacked?inner:w*.35);
      finishScene();
      continue;
    }
    if (scene.kind==="motion") {
      // Normalize each track to the entire scene, holding its first and last poses.
      for(const {track:t} of layerInstances(scene.tracks)) {
        add(t.name,trackAppearance(t,w/640,h/360),instanceKeys(t,w/640,h/360));
        layers.at(-1)!.easing={type:"preset",name:t.ease};
      }
      if(scene.caption) text("Caption",scene.caption,h*.81,18,"#e2dde8",true);
      finishScene();
      continue;
    }
    text("Scene number",String(index+1).padStart(2,"0")+"    /    "+scene.kind.toUpperCase(),h*.09,15,color,true);
    add("Progress",{left:pad,top:h*.89,width:inner,height:2,transformOrigin:"left",background:color},
      [{offset:0,properties:{scaleX:0,opacity:.9}},{offset:1,properties:{scaleX:1,opacity:.9}}],true);
    text("Caption",scene.caption,h*.81,18,"#e2dde8",true);
    const rhythm=scene.stagger;
    const groups=sceneTrackCount(scene);
    const lag=(i:number)=>rhythm?rhythm.spread*sequenceFraction(i,groups,rhythm):0;
    if(scene.kind==="signal") {
      const size=Math.min(w*.54,h*.84);
      const cx=portrait?w*.5:w*.73,cy=portrait?h*.55:h*.46;
      for(let i=0;i<groups;i++) {
        const a=i/18;
        const diameter=size*(1-a*.24);
        const delay=lag(i);
        add("Wave "+(i+1),{left:cx-diameter/2,top:cy-diameter*.29,width:diameter,height:diameter*.58,
          borderRadius:"50%",border:"1.5px solid "+color,borderTopColor:"#fff4dd",
          boxShadow:`0 0 12px ${color}28`},
          [...(delay>0?[key(0,0,0,0,.48,65*a)]:[]),
           key(delay,delay>0?0:.12,0,0,.48,65*a),key(delay+.45*(1-delay),.86,0,0,1,155*a+45),key(1,.58,0,0,.88,245*a+95)],true);
      }
      text("Headline",scene.title,portrait?h*.18:h*.34,portrait?86:112,"#fff8f0",false,portrait?inner:w*.42);
    } else {
      text("Headline",scene.title,h*.155,Math.min(h*.11,72),"#fff8f0");
      if(scene.kind==="code") {
        const step=Math.min(44,.35*h/scene.lines.length);
        const font=Math.min(step*.69,(inner-88)/Math.max(1,...scene.lines.map(line=>Array.from(line).reduce((n,c)=>n+(c.charCodeAt(0)>255?1:.61),0))));
        add("Code panel",{left:pad,top:h*.325,width:inner,height:h*.435,borderRadius:16,background:"#090910c9",border:"1px solid #ffffff21"},rise());
        scene.lines.forEach((line,i)=>{
          const y=h*.54+step*(i-scene.lines.length/2);
          text("Line "+(i+1),String((scene.lineStart??1)+i).padStart(2,"0")+"   "+line,y,font,i%2?color:"#fafafa",true,inner-40,pad+20,rhythm?lag(i):.06+i*.065);
        });
      } else {
        const step=inner/scene.values.length;
        scene.values.forEach((value,i)=>{
          const height=Math.max(2,h*.32*value/100),x=pad+step*i;
          const delay=rhythm?lag(i):.05+i*.025;
          add("Value "+(i+1),{left:x,top:.73*h-height,width:step*.78,height,transformOrigin:"bottom",
            background:`linear-gradient(${color},${color}55)`,borderRadius:"7px 7px 0 0"},
            [{offset:delay,properties:{scaleY:0,opacity:0}},{offset:delay+.34,properties:{scaleY:1,opacity:1}},key(1,1)]);
          text("Label "+(i+1),String(value),.73*h-height-26,16,"#fff",true,step*.9,x,delay+(rhythm ? .07 : .18));
        });
      }
    }
    finishScene();
  }
  return {components:layers,scenes,width:w,height:h,durationMs:onlyScene===undefined?frameMs(cursor,video.fps):scenes[0]?.durationMs??0};
}

// A blank project or an intact single-shot source can adopt its first composition.
export function canInitializeComposition(spec:MotionSpec) {
  const {tokens,scenes}=spec.project;
  if(tokens.videoSource!==undefined || scenes.length || tokens.clips!==undefined)return false;
  if(tokens.draftSource===undefined)return spec.components.length===0;
  const source=readDraftSource(tokens);
  return !!source && matchesDraftSource(spec,source);
}

// Compare authored values independently of generated database IDs and timestamps.
export function matchesVideoSource(spec:MotionSpec,script:VideoScript) {
  const {project,components}=spec;
  const compiled=compileVideo(script,project.id);
  const {tokens,scenes}=project;
  if(tokens.artboardWidth!==compiled.width || tokens.artboardHeight!==compiled.height ||
    tokens.videoFps!==script.fps || components.length!==compiled.components.length ||
    scenes.length!==compiled.scenes.length || project.globalTiming.totalDurationMs!==compiled.durationMs) return false;
  const shape=({id,sceneId,createdAt,updatedAt,...rest}:MotionSpec["components"][number])=>JSON.stringify(rest);
  const ids=new Map(compiled.scenes.map((s,i)=>[s.id,scenes[i].id]));
  if(!components.every((c,i)=>{
    const layer=compiled.components[i];
    return c.sceneId===ids.get(layer.sceneId!) && shape(layer)===shape(MotionComponentSchema.parse(c));
  })) return false;
  let start=0;
  const clips=scenes.map((s,i)=>{
    const startMs=start;
    start+=s.durationMs??0;
    return {id:s.id,name:s.name,startMs,endMs:start,color:script.scenes[i].accent};
  });
  return scenes.every((s,i)=>s.name===compiled.scenes[i].name && s.durationMs===compiled.scenes[i].durationMs)
    && tokens.clips===JSON.stringify(clips);
}

// Re-time boundaries cumulatively so rounding never drifts across cuts.
export function retimeVideo(script:VideoScript,fps:VideoScript["fps"]):VideoScript {
  let original=0, converted=0;
  const scenes=script.scenes.map(scene=>{
    original+=scene.frames;
    const end=Math.round(original*fps/script.fps);
    const frames=end-converted;
    converted=end;
    return {...scene,frames};
  });
  return {...script,fps,scenes};
}
