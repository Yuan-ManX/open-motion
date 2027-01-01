import { CurveButton } from "../timeline/CurveDock.js";
import { useState } from "react";
import type { MotionComponent } from "@openmotion/shared";
import { useT } from "../../i18n/locale.js";
import { channels, editPose, keyAt, keyValue, layerOffset, type Channel } from "../../motion/pose.js";
import { useUiStore } from "../../store/uiStore.js";
import { saveLayerKeys, useFrameCue, useProjectStore } from "../../store/projectStore.js";
import { useChatStore } from "../../store/chatStore.js";

const units=["px","px","%","°","%"];
const titles=["X","Y","Scale","Rotation","Opacity"];

function ChannelRow({layer,name,at,i,disabled}:{layer:MotionComponent;name:Channel;at:number;i:number;disabled:boolean}){
  const tr=useT();
  const [text,setText]=useState<string>();
  const [offset,pin]=useState(at);
  const value=keyValue(layer,name,at);
  const keyed=keyAt(layer,name,at);
  const label=tr(titles[i]);
  const factor=units[i]==="%"?100:1;
  const unavailable=disabled || !Number.isFinite(value) || layer.keyframes.some(k=>{
    const v=k.properties[name];
    return typeof v==="string" && !/^-?(?:\d*\.)?\d+(px|deg)?$/.test(v);
  });
  function write(next?:number,position=at){
    if(unavailable || useChatStore.getState().isStreaming)return;
    useUiStore.getState().setIsPlaying(false);
    useUiStore.getState().setPlayheadMs(useUiStore.getState().playheadMs);
    void saveLayerKeys(layer,editPose(layer,name,position,next));
  }
  return <div data-channel={name}>
    <button className="reveal-property" title={tr("Reveal in timeline")}
      onClick={()=>useUiStore.getState().setTimelineCommand("reveal:"+name)}>{label}</button>
    <div>
      <input type="number" step="any" value={text??(Number.isFinite(value)?Number((value*factor).toFixed(2)):"")}
        disabled={unavailable} aria-label={label} onChange={e=>setText(e.target.value)}
        onFocus={e=>{useUiStore.getState().setIsPlaying(false);pin(at);e.target.select();}}
        onKeyDown={e=>{
          if(e.key==="Escape"){e.preventDefault();setText(undefined);e.currentTarget.value=String(value*factor);e.currentTarget.blur();}
          if(e.key==="Enter"){e.preventDefault();e.currentTarget.blur();}
        }}
        onBlur={e=>{
          const n=e.currentTarget.valueAsNumber;
          const v=Math.min(name==="opacity"?1:name==="scale"?100:100000,Math.max(name==="opacity" || name==="scale"?0:-100000,n/factor));
          if(text!==undefined && Number.isFinite(n) && Math.abs(value-v)>.000001)write(v,offset);
          setText(undefined);
        }}/>
      <small>{units[i]}</small>
    </div>
    <button className="toggle-key" disabled={unavailable} aria-pressed={keyed}
      title={tr(keyed?"Remove keyframe":"Add keyframe")} aria-label={tr(keyed?"Remove keyframe":"Add keyframe")+" · "+label}
      onClick={()=>write()}>{keyed?"◆":"◇"}</button>
  </div>;
}

export function LayerPose({layer}:{layer:MotionComponent}){
  const tr=useT();
  const [expanded, setExpanded] = useState(true);
  const ms=useUiStore(s=>s.playheadMs);
  const preview=useFrameCue(s=>s.cue?.layer===layer?s.cue.proposal:undefined);
  const locked=useUiStore(s=>s.lockedIds.has(layer.id));
  const busy=useProjectStore(s=>s.loading || s.historyBusy);
  const streaming=useChatStore(s=>s.isStreaming);
  const at=layerOffset(layer,ms);
  const outside=ms<layer.delayMs || (layer.iterationCount!=="infinite" && ms>layer.delayMs+layer.durationMs*layer.iterationCount);
  return <div className="pose-dock">
    <div className="dock-label">
      <button type="button" className="dock-toggle" aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}>{tr("Transform")}</button>
      <button className="pose-reveal" aria-label={tr("Keyframes")} title={tr("Reveal in timeline")+" · U"} onClick={()=>useUiStore.getState().setTimelineCommand("reveal:all")}>
        <svg width="13" height="13" viewBox="0 0 16 16" stroke="currentColor" fill="none" strokeWidth="1.5" aria-hidden>
          <path d="m8 2 6 6-6 6-6-6z"/>
        </svg><kbd>U</kbd></button>
      {layer.keyframes.length>1 ? <CurveButton/> : <small>{Math.round(ms)} ms</small>}
    </div>
    {expanded && <>
    {outside && <button className="jump-layer" onClick={()=>{
      const ui=useUiStore.getState();
      ui.setIsPlaying(false);ui.setPlaybackRange(null);ui.setPlayheadMs(layer.delayMs+layer.durationMs/2);
    }}>{tr("Go to layer")} →</button>}
    <div className="pose-fields">
      {channels.map((name,i)=><ChannelRow key={layer.id+name} layer={preview??layer} name={name} at={at} i={i}
        disabled={locked||busy||streaming||outside||!!preview}/>)}
    </div>
    </>}
  </div>;
}
