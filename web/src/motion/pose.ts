import { easingCurve } from "./curves.js";
import { instanceKeys, matchesVideoSource, sourceTrack, videoSizes, videoTrackOffset, VideoScriptSchema,
  type MotionSpec, type Pose, TRANSFORM_PROPERTIES, SegmentCurveSchema, type SegmentCurve, type Keyframe, type MotionComponent, type TransformProperty } from "@openmotion/shared";
import { cubicBezier } from "./motionValues.js";

export const channels = ["translateX","translateY","scale","rotate","opacity"] as const;
export type Channel = typeof channels[number];
const identity = (name:TransformProperty) => name.startsWith("scale") || name==="opacity" ? 1 : 0;
const near=(a:number,b:number)=>Math.abs(a-b)<.00005;

export function layerOffset(layer:MotionComponent, ms:number) {
  const repetitions=layer.iterationCount==="infinite"?Infinity:layer.iterationCount;
  const time=Math.min(repetitions,Math.max(0,(ms-layer.delayMs)/layer.durationMs));
  const iteration=time===repetitions?time-1:Math.floor(time);
  const reversed=layer.direction==="reverse" || layer.direction==="alternate" && iteration%2===1 ||
    layer.direction==="alternate-reverse" && iteration%2===0;
  return reversed?1-(time-iteration):time-iteration;
}

function eased(layer:MotionComponent,frame:Keyframe,t:number) {
  return cubicBezier(...easingCurve(frame.easing??layer.easing))(t);
}

export function keyValue(layer:MotionComponent, name:TransformProperty, at:number) {
  const initial=name==="opacity"?Number(layer.style.opacity??1):identity(name);
  const base=Number.isFinite(initial)?initial:identity(name);
  const frames=layer.keyframes.filter(k=>k.properties[name]!==undefined).sort((a,b)=>a.offset-b.offset);
  const exact=frames.find(k=>near(k.offset,at));
  const number=(k:Keyframe)=>parseFloat(String(k.properties[name]));
  if(exact)return number(exact);
  const left=frames.filter(k=>k.offset<at).at(-1);
  const right=frames.find(k=>k.offset>at);
  const from=left?number(left):base;
  const to=right?number(right):base;
  if (from===to) return from;
  const start=left?.offset??0;
  const ratio=(at-start)/((right?.offset??1)-start);
  return from+(to-from)*eased(layer,left??{offset:0,properties:{}},ratio);
}

export function keyAt(layer:MotionComponent,name:Channel,at:number) {
  return layer.keyframes.some(k=>near(k.offset,at) && k.properties[name]!==undefined);
}

// CSS combines all transform channels into a single declaration. Carry the
// other channels through a newly inserted pose so they do not reset to zero.
export function editPose(layer:MotionComponent,name:Channel,at:number,value?:number):Keyframe[] {
  const existing=layer.keyframes.find(k=>near(k.offset,at));
  const properties={...existing?.properties};
  if(value===undefined && properties[name]!==undefined) {
    delete properties[name];
  } else {
    if (name!=="opacity" && !TRANSFORM_PROPERTIES.some(key=>properties[key]!==undefined)) {
      for (const key of TRANSFORM_PROPERTIES) {
        if (key===name || !layer.keyframes.some(k=>k.properties[key]!==undefined)) continue;
        const sample=keyValue(layer,key,at);
        if (Number.isFinite(sample)) properties[key]=Number(sample.toFixed(5));
      }
    }
    properties[name]=value??Number(keyValue(layer,name,at).toFixed(5));
  }
  const frames=layer.keyframes.filter(k=>k!==existing);
  if (Object.keys(properties).length) frames.push({offset:at,...existing,properties});
  return frames.sort((a,b)=>a.offset-b.offset);
}

// Only complete numeric directions qualify for a local preview. All other
// prompts remain normal Agent requests, including edits with relative times.
const directions:Record<Channel,RegExp>={
  translateX:/^(x|translatex|水平位移|横移)$/i,
  translateY:/^(y|translatey|垂直位移|纵移)$/i,
  scale:/^(scale|缩放|スケール|크기|escala)$/i,
  rotate:/^(rotate|rotation|旋转|回転|회전|rotación)$/i,
  opacity:/^(opacity|不透明度|불투명도|opacidad)$/i,
};
export function poseCommand(text:string) {
  if(!text.trim() || text.length>180)return;
  const values=new Map<Channel,number>();
  for(const part of text.trim().split(/[,，;；\n]+/)){
    const item=/^([^\s\d:=：+.-]+)\s*(?:[:=：]|to|到|为)?\s*([+-]?\d+(?:\.\d+)?)(px|deg|°|%|％)?$/i.exec(part.trim());
    if(!item)return;
    const name=channels.find(key=>directions[key].test(item[1]));
    if(!name || values.has(name))return;
    const unit=item[3]?.toLowerCase();
    const n=Number(item[2]);
    if(!Number.isFinite(n) || Math.abs(n)>100000)return;
    if(name==="scale" || name==="opacity"){
      if(unit && unit!=="%" && unit!=="％")return;
      const value=unit?n/100:n;
      if(value<0 || value>(name==="opacity"?1:100))return;
      values.set(name,value);
    } else {
      if(unit && (name==="rotate" ? unit!=="deg" && unit!=="°" : unit!=="px"))return;
      values.set(name,n);
    }
  }
  return values;
}

// Keep an independently authored motion layer editable as a scene. Repeat
// instances and custom CSS tracks stay independent to protect sibling layers.
export function linkedPose(spec:MotionSpec,layer:MotionComponent,keys:Keyframe[]):MotionSpec|undefined {
  const {project,components}=spec;
  const source=project.tokens.videoSource;
  if(typeof source!=="string" || !layer.sceneId || keys.length<2 || keys.length>16)return;
  let script;
  try {script=VideoScriptSchema.parse(JSON.parse(source));} catch {return;}
  const scene=script.scenes[project.scenes.findIndex(s=>s.id===layer.sceneId)];
  if(scene?.kind!=="motion")return;
  const ordinal=components.filter(c=>c.sceneId===layer.sceneId).indexOf(layer)-videoTrackOffset;
  const index=sourceTrack(scene.tracks,ordinal);
  if(index===undefined || scene.tracks[index].repeat || !matchesVideoSource(spec,script))return;
  const [width,height]=videoSizes[script.format];
  const sx=width/640, sy=height/360;
  const frames:Pose[]=[];
  const curves:(SegmentCurve|null)[]=[];
  for(const frame of keys){
    const {offset,properties}=frame;
    if (frame.easing && frame.easing.type!=="bezier")return;
    if (frame!==keys.at(-1)) {
      const curve=frame.easing && SegmentCurveSchema.safeParse(easingCurve(frame.easing));
      if (curve && !curve.success)return;
      curves.push(curve?.data??null);
    }
    if(Object.keys(properties).some(key=>!channels.some(c=>c===key)))return;
    // A new source pose needs all five values. Never fill in a deliberately deleted channel.
    const prior=layer.keyframes.find(k=>near(k.offset,offset));
    if(prior && channels.some(key=>properties[key]===undefined))return;
    const value=(key:Channel)=>Number(properties[key]??keyValue(layer,key,offset));
    frames.push([offset*100,value("translateX")/sx,value("translateY")/sy,value("scale"),value("rotate"),value("opacity")]);
  }
  scene.tracks[index].frames=frames;
  if (curves.some(Boolean)) scene.tracks[index].curves=curves;
  else delete scene.tracks[index].curves;
  if(!VideoScriptSchema.safeParse(script).success)return;
  const keyframes=instanceKeys(scene.tracks[index],sx,sy);
  return {
    project:{...project,tokens:{...project.tokens,videoSource:JSON.stringify(script)}},
    components:components.map(c=>c===layer?{...c,keyframes}:c),
  };
}
