import { useT } from "../../i18n/locale.js";
import { cameraMove, sampleSpatial, type Spatial, type Waypoint } from "@openmotion/shared";
import type { Ref } from "react";

type Props={
  model:Spatial;
  frames:number;
  selected:number;
  head:Ref<HTMLDivElement>;
  select:(at:number)=>void;
  update:(model:Spatial,at:number,field:string)=>void;
  position:()=>number;
};

export function CameraPath({model,frames,selected,head,select,update,position}:Props){
  const tr = useT();
  const keys=model.path??[];
  const index=keys.findIndex(k=>k.at===selected);
  const current=keys[index];
  const min=(keys[index-1]?.at??0)+10,max=(keys[index+1]?.at??110)-10;
  const frame=(at:number)=>Math.round(at*(frames-1)/100);
  const points=Array.from({length:81},(_,i)=>sampleSpatial(model,i/80*(frames-1)/frames,frames));
  const curve=(value:"light"|"zoom"|"tilt",center:number,span:number)=>points.map((p,i)=>
    (i?"L":"M")+i*3+" "+(21-17*(p[value]-center)/span).toFixed(2)).join(" ");
  const slots=Array.from({length:91},(_,i)=>i+10).filter(at=>keys.every(k=>Math.abs(k.at-at)>=10));
  function add(){
    const time=position();
    const at=slots.reduce((a,b)=>Math.abs(time-a)<=Math.abs(time-b)?a:b);
    const pose=sampleSpatial(model,frame(at)/frames,frames);
    const point:Waypoint={at,tilt:Math.round(pose.tilt),light:Math.round(pose.light),zoom:Math.round(pose.zoom),ease:"smooth"};
    update({...model,path:[...keys,point].sort((a,b)=>a.at-b.at)},at,"");
  }
  function edit(point:Waypoint){
    update({...model,path:keys.map(k=>k===current?point:k)},point.at,"key-"+index);
  }
  return <div className="camera-path">
    <div className="camera-tools">
      <strong>{tr("Camera path")}</strong>
      <span className="camera-active">{selected===0?tr("Start"):selected+"%"}</span>
      <button type="button" disabled={!slots.length||keys.length>=8} onClick={add}
        title={tr("Insert at the nearest available time to the playhead")}>{tr("+ Key")}</button>
      <button type="button" aria-label={tr("Remove camera key")} disabled={!current} onClick={()=>
        update({...model,path:keys.filter(k=>k!==current)},keys[index-1]?.at??0,"")}>−</button>
    </div>
    <div className="camera-plot">
      <svg viewBox="0 0 240 42" preserveAspectRatio="none" aria-hidden>
        <path d={curve("light",0,180)} stroke="#edc16c"/>
        <path d={curve("tilt",0,90)} stroke="#9096ff"/>
        <path d={curve("zoom",100,60)} stroke="#ff7948"/>
      </svg>
      <div className="camera-head" ref={head}/>
      {[0,...keys.map(k=>k.at)].map(at=><button key={at} type="button" style={{left:at+"%"}}
        aria-label={tr("Camera key {n}%",{n:at})} title={"F"+frame(at)+" · "+tr("Edit tilt, zoom and light below the preview")} aria-pressed={at===selected} onClick={()=>select(at)}/>)}
    </div>
    {current?<div className="camera-time">
      <output>F{frame(selected)} · {selected}%</output>
      <input type="range" aria-label={tr("Key time")} min={min} max={max} value={selected}
        onChange={e=>edit({...current,at:e.target.valueAsNumber})}/>
      <select aria-label={tr("Key easing")} value={current.ease}
        onChange={e=>edit({...current,ease:e.target.value as Waypoint["ease"]})}>
        <option value="smooth">{tr("Smooth")}</option><option value="linear">{tr("Linear")}</option><option value="out">{tr("Ease out")}</option>
      </select>
    </div>:<div className="camera-presets">
      {(["push","reveal","sweep"] as const).map(move=><button key={move} type="button"
        title={tr("Replace the current camera path")} onClick={()=>{
          const next=cameraMove(model,move);
          update(next,next.path![0].at,"");
        }}>{tr({push:"Push in",reveal:"Reveal",sweep:"Light sweep"}[move])}</button>)}
    </div>}
  </div>;
}
