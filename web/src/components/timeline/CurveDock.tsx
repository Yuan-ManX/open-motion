import { useId, useRef, useState } from "react";
import { frameMs, repeatTiming, type DraftTrack, type MotionComponent, type SegmentCurve } from "@openmotion/shared";
import { useT } from "../../i18n/locale.js";
import { easingCurve, layerCurveKeys, presets, segmentIndex, trackCurve } from "../../motion/curves.js";
import { cubicBezier } from "../../motion/motionValues.js";
import { layerOffset } from "../../motion/pose.js";
import { useChatStore } from "../../store/chatStore.js";
import { saveLayerKeys, useFrameCue, useProjectStore } from "../../store/projectStore.js";
import { changeCurve, loopSegment, scenePlayer, sceneTime, selectPose, useSceneEdit } from "../../store/sceneEdit.js";
import { useUiStore } from "../../store/uiStore.js";

export function CurveButton() {
  const tr=useT();
  const open=useUiStore(s=>s.curvesOpen);
  return <button type="button" className="curve-switch" aria-pressed={open} title={tr("Toggle graph editor")}
    aria-label={tr("Toggle graph editor")} onClick={()=>{
      if(open && useSceneEdit.getState().edit?.loop)loopSegment(false);
      useUiStore.setState({curvesOpen:!open});
    }}>
    <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
      <path d="M3 16C14 16 6 4 17 4M3 11v5h5m4-12h5v5"/>
    </svg>{tr("Curves")}
  </button>;
}

const clamp=(x:number,min=0,max=1)=>Math.min(max,Math.max(min,x));
const round=(x:number)=>Math.round(x*1000)/1000;
const px=(x:number)=>100*x+"%";
const same=(a:SegmentCurve,b:SegmentCurve)=>a.every((x,i)=>x===b[i]);

interface Control {
  value:SegmentCurve;
  disabled:boolean;
  change:(curve:SegmentCurve|null)=>void;
}

export function CurvePresets({value,disabled,change}:Control){
  const tr=useT();
  return <div className="curve-presets">
    {presets.map(({name,value:curve})=>{
      const [a,b,c,d]=curve;
      return <button key={name} type="button" disabled={disabled} title={tr(name)} aria-label={tr(name)}
        aria-pressed={same(value,curve)} data-curve={name} onClick={()=>change(curve)}>
        <svg viewBox="0 -4 24 28" width="23" height="20" fill="none" aria-hidden>
          <path stroke="currentColor" strokeWidth="2" strokeLinecap="round" d={`M2 21C${2+20*a} ${21-20*b} ${2+20*c} ${21-20*d} 22 1`}/>
        </svg><span>{tr(name)}</span>
      </button>;
    })}
  </div>;
}

type GraphProps = Control & {
  index:number; total:number; select:(index:number)=>void;
  position:number; seek:(p:number)=>void; start:string; end:string;
  loop?:boolean;
};

function Graph({index,total,select,position,seek,start,end,value,change,disabled,loop}:GraphProps) {
  const tr=useT();
  const [drag,setDrag]=useState<SegmentCurve>();
  const plane=useRef<HTMLDivElement>(null);
  const id=useId().replace(/:/g,"");
  const curve=drag??value;
  const [a,b,c,d]=curve;
  const path=`M0 100 C${100*a} ${100-100*b} ${100*c} ${100-100*d} 100 0`;
  const y=cubicBezier(...curve)(clamp(position));
  const bounds=useRef({lo:0,hi:1});
  if(!drag)bounds.current={lo:Math.min(-.14,b-.08,d-.08),hi:Math.max(1.14,b+.08,d+.08)};
  const {lo,hi}=bounds.current;
  function read(e:React.PointerEvent<HTMLElement>,i:0|2) {
    const rect=plane.current!.getBoundingClientRect();
    const next:SegmentCurve=[...curve];
    next[i]=round(clamp((e.clientX-rect.left)/rect.width));
    next[i+1]=round(clamp(1-(e.clientY-rect.top)/rect.height,-1,2));
    return next;
  }
  function scrub(e:React.PointerEvent<HTMLElement>){
    const rect=plane.current!.getBoundingClientRect();
    seek(clamp((e.clientX-rect.left)/rect.width));
  }
  return <>
    <div className="curve-head">
      <button type="button" disabled={!index || disabled} aria-label={tr("Previous keyframe")} onClick={()=>select(index-1)}>‹</button>
      <strong>{start} <span>→</span> {end}</strong>
      <button type="button" disabled={index>=total-1 || disabled} aria-label={tr("Next keyframe")} onClick={()=>select(index+1)}>›</button>
      {loop!==undefined && <button type="button" disabled={disabled} aria-pressed={loop} className="curve-loop"
        onClick={()=>loopSegment(!loop)} title={tr("Loop segment")}>↻ {tr("Loop")}</button>}
      <button type="button" disabled={disabled} onClick={()=>change(null)}>{tr("Reset")}</button>
      <button type="button" aria-label={tr("Close")} onClick={()=>{
        if(loop)loopSegment(false);
        useUiStore.setState({curvesOpen:false});
      }}>×</button>
    </div>
    <div className="curve-body">
      <div className="curve-chart" onPointerDown={e=>{
        if(e.button!==0 || !e.isPrimary || disabled)return;
        e.currentTarget.setPointerCapture(e.pointerId);
        scrub(e);
      }} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))scrub(e);}}>
        <div className="curve-plane" ref={plane} style={{top:px((hi-1)/(hi-lo)),height:px(1/(hi-lo))}}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
              <stop stopColor="#ff9a65" stopOpacity=".25"/><stop offset="1" stopColor="#ff9a65" stopOpacity=".01"/>
            </linearGradient></defs>
            <path d={path+"V100Z"} fill={"url(#"+id+")"}/>
            <path d="M0 100 100 0" stroke="#ffffff38" strokeDasharray="3 4"/>
            <path d={`M0 100L${a*100} ${100-b*100}M100 0L${c*100} ${100-d*100}`} stroke="#77c7ff"/>
            <path d={path} fill="none" stroke="var(--accent)" strokeWidth="2"/>
          </svg>
          {position>=0 && position<=1 && <i style={{left:px(position)}}><b style={{top:px(1-y)}}/></i>}
          {([0,2] as const).map(i=><button key={i} disabled={disabled} type="button" data-handle={i}
            aria-label={tr(i?"Incoming handle":"Outgoing handle")+" "+curve.slice(i,i+2).join(", ")}
            style={{left:px(curve[i]),top:px(1-curve[i+1])}}
            onPointerDown={e=>{
              e.stopPropagation();
              if(e.button!==0 || !e.isPrimary)return;
              e.currentTarget.setPointerCapture(e.pointerId);
              setDrag(value);
            }}
            onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))setDrag(read(e,i));}}
            onLostPointerCapture={()=>setDrag(undefined)}
            onPointerUp={e=>{
              if(!e.currentTarget.hasPointerCapture(e.pointerId))return;
              if(drag && !same(drag,value))change(drag);
              setDrag(undefined);
            }}
            onKeyDown={e=>{
              if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key))return;
              e.preventDefault();e.stopPropagation();
              const next:SegmentCurve=[...curve];
              const h=e.key==="ArrowLeft"||e.key==="ArrowRight";
              const delta=(e.key==="ArrowLeft"||e.key==="ArrowDown"?-1:1)*(e.shiftKey ? .1 : .01);
              const j=h?i:i+1;
              next[j]=round(clamp(next[j]+delta,h?0:-1,h?1:2));
              change(next);
            }}/>)}
        </div>
      </div>
      <div className="curve-options">
        <CurvePresets value={curve} change={change} disabled={disabled}/>
        <output>{curve.map(n=>n.toFixed(2)).join("  ")}</output>
      </div>
    </div>
  </>;
}

function SceneGraph({track,pose,frames,fps,disabled,loop,index}:{
  track:DraftTrack;pose:number;frames:number;fps:number;disabled:boolean;loop:boolean;index:number;
}) {
  const time=sceneTime(s=>s.frame);
  const i=Math.min(pose,track.frames.length-2);
  const timing=repeatTiming(track);
  const start=timing.scene(track.frames[i][0])*frames/100;
  const end=timing.scene(track.frames[i+1][0])*frames/100;
  return <Graph key={index+"-"+i} index={i} total={track.frames.length-1} select={j=>selectPose(index,j)}
    loop={loop} disabled={disabled} value={trackCurve(track,i)} change={changeCurve}
    position={(time-start)/(end-start)} start={Math.round(start)+"f"} end={Math.round(end)+"f"}
    seek={p=>{
      if(loop)loopSegment(false);
      scenePlayer.current?.seek(frameMs(Math.min(frames-1,Math.round(start+p*(end-start))),fps));
    }}/>;
}

function ProjectGraph({layer}:{layer:MotionComponent}) {
  const time=useUiStore(s=>s.playheadMs);
  const busy=useProjectStore(s=>s.historyBusy||s.loading);
  const locked=useUiStore(s=>s.lockedIds.has(layer.id)||s.selectedIds.size!==1);
  const streaming=useChatStore(s=>s.isStreaming);
  const preview=useFrameCue(s=>s.cue?.layer===layer?s.cue.proposal:null);
  const at=layerOffset(layer,time);
  const keys=(preview??layer).keyframes;
  const i=segmentIndex(preview??layer,at);
  const start=keys[i].offset,end=keys[i+1].offset;
  const iteration=Math.min(layer.iterationCount==="infinite"?Infinity:layer.iterationCount-1,
    Math.max(0,Math.floor((time-layer.delayMs)/layer.durationMs)));
  const reversed=layer.direction==="reverse" || layer.direction==="alternate" && iteration%2===1 ||
    layer.direction==="alternate-reverse" && iteration%2===0;
  const ms=(p:number)=>layer.delayMs+(iteration+(reversed?1-p:p))*layer.durationMs;
  const seek=(at:number)=>{
    const ui=useUiStore.getState();
    ui.setIsPlaying(false);
    ui.setPlayheadMs(ms(at));
  };
  return <Graph key={layer.id+"-"+i} index={i} total={keys.length-1}
    start={Math.round(ms(start))+"ms"} end={Math.round(ms(end))+"ms"} select={j=>seek((keys[j].offset+keys[j+1].offset)/2)}
    seek={p=>seek(start+Math.min(.999,p)*(end-start))} position={(at-start)/(end-start)}
    disabled={busy||streaming||locked||!!preview||end<=start} value={easingCurve(keys[i].easing??layer.easing)}
    change={v=>void saveLayerKeys(layer,layerCurveKeys(layer,i,v))}/>;
}

export function CurveDock() {
  const edit=useSceneEdit(s=>s.edit);
  const id=useUiStore(s=>s.selectedComponentId);
  const layer=useProjectStore(s=>s.components.find(c=>c.id===id));
  const scene=edit?.script.scenes[edit.index];
  if(edit && scene?.kind==="motion" && edit.selection) return <aside className="curve-dock">
    <SceneGraph index={edit.selection.track} track={scene.tracks[edit.selection.track]} pose={edit.selection.pose}
      frames={scene.frames} fps={edit.script.fps} disabled={!!(edit.pending||edit.saving)} loop={!!edit.loop}/>
  </aside>;
  if(!edit && layer && layer.keyframes.length>=2) return <aside className="curve-dock">
    <ProjectGraph layer={layer}/>
  </aside>;
  return null;
}
