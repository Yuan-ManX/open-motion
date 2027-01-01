import { StudioAgent } from "./StudioAgent.js";
import { useT } from "../../i18n/locale.js";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { blendLabels, effectCurves, effectNames, compileVideo, inspectSpatial, frameMs, videoFrames, type VideoScene, type VideoScript } from "@openmotion/shared";
import { DraftPlayer, type DraftPlayback } from "./DraftPlayer.js";

type Props = {
  original: VideoScript;
  proposal: VideoScript;
  sceneIndex?: number;
  repaired?: boolean;
  imported?: boolean;
  onApply: (doc:VideoScript)=>void;
  onReject: ()=>void;
};

const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const duration=(doc:VideoScript)=>(videoFrames(doc)/doc.fps).toFixed(2)+"s";

function describe(scene:VideoScene,key:string,tr:ReturnType<typeof useT>) {
  if(key==="model" && scene.kind==="spatial") {
    const {shape,finish,orbit,tilt,zoom,light}=scene.model;
    return [tr(shape),tr(finish),tr("Start")+" "+(scene.model.yaw??0)+"°",tr("Orbit")+" "+orbit+"°",
      tr("Tilt")+" "+tilt+"°",tr("Zoom")+" "+zoom+"%",tr("Key light")+" "+light+"°",...(scene.model.path??[]).map(k=>k.at+"% → "+k.zoom+"% / "+k.tilt+"° / "+k.light+"° "+tr(k.ease))].join(" · ");
  }
  if(key==="effects")return scene.effects?.map(fx=>[
    tr(effectNames[fx.kind]),fx.enabled===false?tr("Disabled"):fx.amount+"%",fx.color,fx.curve && tr(effectCurves[fx.curve]),
    fx.blend && tr(blendLabels[fx.blend]),fx.size!==undefined && tr("Size")+" "+fx.size,
    fx.angle!==undefined && fx.angle+"°",fx.position!==undefined && tr("Position")+" "+fx.position+"%",
    ...fx.positionKeys?.map(k=>tr("Position")+" "+Math.round(k.at*100)+"% → "+k.amount+"%")??[],
    ...fx.keys?.map(k=>Math.round(k.at*100)+"% → "+k.amount+"%")??[],
    ...(fx.mask?[tr(fx.mask.shape==="ellipse"?"Ellipse":fx.mask.shape==="polygon"?"Polygon":"Rectangle"),
      fx.mask.inverted?tr("Invert mask"):"",fx.mask.points?fx.mask.points.length+" "+tr("Vertices"):tr("Feather")+" "+fx.mask.feather+"%",
      ...[{...fx.mask,at:0},...fx.mask.keys??[]].map(k=>
        Math.round(k.at*100)+"% · "+[k.x,k.y,k.width,k.height].map(v=>Number(v.toFixed(1))).join(" / ")+(k.points?" · "+k.points.map(p=>Math.round(p.x)+","+Math.round(p.y)).join(" "):""))]:[]),
  ].filter(Boolean).join(" · ")).join("\n")||"—";
  if(key==="typography") return "typography" in scene && scene.typography ?
    Object.entries(scene.typography).map(([field,style])=>tr(field)+" · "+Object.entries(style??{})
      .map(([k,v])=>k==="enterMs"?tr("Entrance duration")+" "+v+" ms":
        k==="entrance"?tr("Entrance")+" "+tr(String(v)[0].toUpperCase()+String(v).slice(1)):tr(k)+" "+v).join(" · ")).join("\n"):"—";
  if(key==="stagger") return "stagger" in scene && scene.stagger ?
    tr("Total stagger")+" · "+Math.round(scene.stagger.spread*100)+"%" : "—";
  if(key==="transition") return tr(scene.transition??"cut");
  if(key==="kind")return tr(scene.kind);
  if(key==="tracks" && scene.kind==="motion") return scene.tracks.length+" "+tr(scene.tracks.length===1?"layer":"layers")+" · "+scene.tracks.slice(0,3).map(t=>t.name).join(", ")+(scene.tracks.length>3?"…":"");
  if(key==="lines" && scene.kind==="code") return scene.lines.join("\n");
  if(key==="values" && scene.kind==="chart") return scene.values.join(", ");
  return key==="model"?"—":String(Reflect.get(scene,key) || "—");
}

// Keep the headline and palette together with their backing animation tracks.
function differences(before:VideoScene,after:VideoScene) {
  const fields=["title","accent","caption","transition","lines","lineStart","values","tracks","model","kind","stagger","typography","effects"];
  const changes=fields.filter(k=>!same(Reflect.get(before,k),Reflect.get(after,k)));
  const coupled=before.kind!==after.kind || changes.includes("tracks");
  const groups=coupled ? [["kind","title","accent","tracks","lines","lineStart","values","model","stagger","typography"],["caption"],["transition"],["effects"]]
    : fields.map(k=>[k]);
  return groups.map(group=>group.filter(k=>changes.includes(k))).filter(keys=>keys.length);
}

export function VideoReview({original,proposal,sceneIndex,repaired,imported,onApply,onReject}:Props) {
  const tr = useT();
  const player=useRef<DraftPlayback>(null);
  const [skip,setSkip]=useState<string[]>([]);
  const [before,setBefore]=useState(false);
  const [playingScene,setPlayingScene]=useState(0);
  const scoped=sceneIndex!==undefined;
  const index=sceneIndex??0;
  const old=original.scenes[index];
  const next=proposal.scenes[index];
  const groups=useMemo(()=>scoped?differences(old,next):[],[scoped,old,next]);
  const [fit,setFit]=useState(false);
  const selected=useMemo(()=>{
    if(scoped && groups.every(group=>skip.includes(group[0]))) return original;
    if(!scoped || !skip.length) return proposal;
    const scene={...next};
    for(const key of skip) {
      if(Object.hasOwn(old,key)) Reflect.set(scene,key,Reflect.get(old,key));
      else Reflect.deleteProperty(scene,key);
    }
    return {...proposal,scenes:proposal.scenes.map((s,i)=>i===index?scene:s)};
  },[proposal,index,scoped,old,next,skip,original,groups]);
  const clips=useMemo(()=>selected.scenes.flatMap((s,i)=>{
    if(s.kind!=="spatial" || (scoped && i!==index) || same(s,original.scenes[i]))return [];
    const {peak,fit,fitted}=inspectSpatial(s.model,s.frames);
    return peak.extent>1?[{i,frame:peak.frame,zoom:fit,fitted}]:[];
  }),[selected,scoped,index,original]);
  const candidate=useMemo(()=>{
    if(!fit || !clips.length)return selected;
    const scenes=selected.scenes.map((s,i)=>{
      const correction=clips.find(c=>c.i===i);
      return s.kind==="spatial" && correction?{...s,model:correction.fitted}:s;
    });
    return {...selected,scenes};
  },[fit,clips,selected]);
  const aligned=original.fps===proposal.fps && original.format===proposal.format &&
    same(original.scenes.map(s=>s.frames),proposal.scenes.map(s=>s.frames));
  const source=useMemo(()=>compileVideo(original,"reference"),[original]);
  const result=useMemo(()=>compileVideo(candidate,"candidate"),[candidate]);
  const video=before?original:candidate;
  const preview=before?source:result;
  const boundaries=useMemo(()=>{
    let frame=0;
    return video.scenes.map(scene=>frame+=scene.frames);
  },[video]);
  const first=video.scenes.slice(0,index).reduce((n,s)=>n+s.frames,0);
  const last=first+video.scenes[index].frames;
  const start=frameMs(Math.max(0,first-Math.round(.4*video.fps)),video.fps);
  const end=frameMs(last,video.fps);
  useLayoutEffect(()=>{
    const at=frameMs(first+Math.floor((last-first)*.68),video.fps);
    player.current?.seek(at);
  },[before,first,last,video.fps]);

  return <>
    <StudioAgent title={tr("Review changes")} target={scoped ? video.scenes[index].title : video.title}
      preview={{script:video,index:scoped ? index : Math.min(playingScene,video.scenes.length-1)}}>
      <div className="scope-decision">
        <button onClick={onReject}>{tr("Keep original")}</button>
        <button disabled={same(original,candidate)} onClick={()=>onApply(candidate)}>{tr("Apply changes")}</button>
      </div>
    </StudioAgent>
    <header>
      <strong><span>✦</span> {tr("Review changes")}</strong>
      <small>{scoped?tr("Scene")+" "+(index+1):tr("Full video")}</small>
      <button type="button" className="draft-close" aria-label={tr("Back to editing")} onClick={onReject}>×</button>
    </header>
    <div className="draft-body video-review">
      <section>
        <div className="video-meta">
          <b>{scoped?video.scenes[index].title:video.title}</b>
          {!aligned && <div className="draft-modes">
            <button aria-pressed={before} onClick={()=>setBefore(true)}>{tr("Before")}</button>
            <button aria-pressed={!before} onClick={()=>setBefore(false)}>{tr("After")}</button>
          </div>}
          <small>{video.format} · {video.fps} fps · {scoped?last-first+" frames":duration(video)}</small>
        </div>
        <DraftPlayer playback={player} layers={preview.components} compareLayers={aligned?source.components:undefined}
          width={preview.width} height={preview.height} duration={preview.durationMs} fps={video.fps}
          onFrame={scoped?undefined:frame=>{
            const i=boundaries.findIndex(end=>frame<end);
            if(i>=0 && i!==playingScene) setPlayingScene(i);
          }}
          loopStart={scoped?start:0} loopEnd={scoped?end:preview.durationMs}/>
      </section>
      <aside>
        <div className="review-heading">
          <strong>{scoped?tr("Choose edits"):tr("Storyboard")}</strong>
          <small>{scoped?tr("Timing locked"):duration(original)+" → "+duration(proposal)}</small>
        </div>
        {!before && clips.length>0 && <div className="review-framing">
          <label><input type="checkbox" checked={fit} onChange={e=>setFit(e.target.checked)}/>
            {fit?tr("Framing adjusted"):tr("Fit cropped shots")}</label>
          {clips.map(c=><button key={c.i} onClick={()=>player.current?.seek(frameMs((boundaries[c.i-1]??0)+c.frame,video.fps))}>
            {tr("Scene")} {c.i+1} · F{c.frame} · {c.fitted.path?.length?tr(fit?"Path fitted":"Fit path"):tr(fit?"Zoom":"Suggested zoom")+" "+c.zoom+"%"} ↗
          </button>)}
        </div>}
        {scoped ? groups.map(keys=><label className="review-field" key={keys.join("-")}>
          <input type="checkbox" checked={!skip.includes(keys[0])} aria-label={"Include "+keys.join(", ")}
            onChange={e=>setSkip(e.target.checked?skip.filter(k=>!keys.includes(k)):[...skip,...keys])}/>
          <span>{keys.map(key=><span className="review-value" key={key}>
            <small>{tr(key==="effects"?"Effects":key)}</small>
            <del>{describe(old,key,tr)}</del>
            <b>{key==="accent" && <i style={{background:next.accent}}/>}{describe(fit && key==="model" && !skip.includes(key)?candidate.scenes[index]:next,key,tr)}</b>
          </span>)}</span>
        </label>) : video.scenes.map((s,i)=>{
          const from=boundaries[i-1]??0;
          return <button key={i} className="review-scene" aria-current={i===playingScene?"step":undefined}
            onClick={()=>player.current?.seek(frameMs(from+Math.floor(s.frames*.68),video.fps))}>
            <small>{String(i+1).padStart(2,"0")}</small><b title={s.title}>{s.kind==="code" && s.lineStart ? s.lines.find(line=>line.trim()) || s.title : s.title}</b>
            <small>{s.kind==="code" && s.lineStart ? "L"+s.lineStart+"–"+(s.lineStart+s.lines.length-1) : s.kind} · {s.frames}f</small>
          </button>;
        })}
        <div className="draft-commit">
          {imported && proposal.scenes.some(s=>s.kind==="code") &&
            <small>{tr("Imported locally. Code appears in the video. Check for private details before sharing.")}</small>}
          {repaired && <small>{tr("AI corrected the script during validation.")}</small>}

        </div>
      </aside>
    </div>
  </>;
}
