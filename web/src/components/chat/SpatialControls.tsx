import { useLocale, useT } from "../../i18n/locale.js";
import { useMemo, useRef } from "react";
import { inspectSpatial, type Spatial, type Waypoint } from "@openmotion/shared";
import { saveGlb } from "./spatialFile.js";
import "./spatial.css";

const knobs=[
  ["orbit","Orbit",-720,720],["tilt","Tilt",-90,90],["zoom","Zoom",40,160],["light","Key light",-180,180],
] as const;

export function SpatialControls({model,frames,fps,point,change,load,seek,disabled}:{
  model:Spatial;frames:number;fps:number;point?:Waypoint;disabled:boolean;change:(model:Spatial,field:string)=>void;
  load:(file:File)=>void;seek:(frame:number)=>void;
}) {
  const tr = useT();
  const locale = useLocale();
  const input=useRef<HTMLInputElement>(null);
  const {samples,peak,fit,fitted,faces}=useMemo(()=>inspectSpatial(model,frames),[model,frames]);
  const crop=peak.extent>1;
  const current=point?{...model,...point}:model;
  return <fieldset disabled={disabled} className="spatial-controls" aria-label={tr("3D stage")}>
    <div className="spatial-types">
      <strong>3D</strong>
      <select aria-label={tr("Geometry")} value={model.shape} onChange={e=>{
        const {mesh,...rest}=model;
        change({...rest,shape:e.target.value as Spatial["shape"]},"shape");
      }}>
        <option value="knot">{tr("Knot")}</option><option value="coil">{tr("Coil")}</option><option value="halo">{tr("Halo")}</option>
        {model.mesh && <option value="mesh">{tr("Mesh")}</option>}
      </select>
      <div className="spatial-swatches">
        {(["chrome","gold","ceramic","obsidian"] as const).map(finish=>
          <button key={finish} data-finish={finish} aria-label={tr(finish)} aria-pressed={model.finish===finish}
            title={tr(finish)} onClick={()=>change({...model,finish},"finish")}/>)}
      </div>
      <span className="pose-tag">{model.path?.length?tr("Key")+" "+(point?.at??0)+"%":tr(model.finish)}</span>
      <input hidden type="file" ref={input} accept=".glb" aria-label={tr("Import GLB")} onChange={e=>{
        const file=e.target.files?.[0];e.target.value="";if(file)load(file);
      }}/>
      <button title={tr("Import static triangles or an OpenMotion animation")} onClick={()=>input.current?.click()}>↑ GLB</button>
      <button title={tr("Download mesh with base material")} onClick={()=>saveGlb(model)}>↓ GLB</button>
      <button title={tr("Export animated GLB with camera, key light and subject")} onClick={()=>saveGlb(model,{frames,fps})}>{tr("↓ Motion GLB")}</button>
    </div>
    <div className="spatial-knobs">
      {knobs.map(([key,label,min,max])=><label key={key} data-lens={key}>{tr(label)}
        <input type="range" min={min} max={max} aria-label={tr(label)} value={current[key]}
          onChange={e=>change({...model,[key]:e.target.valueAsNumber},key)}/>
        <output>{current[key]}{key==="zoom"?"%":"°"}</output>
      </label>)}
    </div>
    <div className="spatial-check">
      <small>{faces.toLocaleString(locale)} {tr("triangles")}</small>
      <div role="group" aria-label={tr("Inspect framing at sampled frames")}>{samples.map(({frame,extent})=>
        <button key={frame} aria-label={tr("Check frame {n}",{n:frame})} title={"Frame "+frame+" · "+Math.round(extent*100)+"%"}
          data-crop={extent>1} onClick={()=>seek(frame)}><i style={{height:Math.min(100,extent*86)+"%"}}/></button>)}</div>
      <button data-crop={crop} onClick={()=>seek(peak.frame)}>{crop?tr("Crop"):tr("Peak")} · F{peak.frame}</button>
      <button onClick={()=>change(fitted,"fit")} disabled={fit===model.zoom && !model.path?.length}>{tr("Fit")}</button>
    </div>
  </fieldset>;
}

const wrap=(angle:number)=>((Math.round(angle)+180)%360+360)%360-180;

export function SpatialPose({handle,model,change,pause}:{
  handle:React.Ref<HTMLDivElement>;model:Spatial;change:(model:Spatial,field:string)=>void;pause:()=>void;
}) {
  const tr = useT();
  const drag=useRef<{id:number;x:number;y:number;scale:number;yaw:number;tilt:number}|null>(null);
  const yaw=model.yaw??0;
  const reset=()=>{pause();change({...model,yaw:0,tilt:0},"pose");};
  return <div ref={handle} className="spatial-pose" tabIndex={0} role="slider"
    aria-label={tr("Starting angle")} aria-valuemin={-180} aria-valuemax={180} aria-valuenow={yaw}
    aria-valuetext={yaw+" degrees, tilt "+model.tilt+" degrees"}
    title={tr("Drag to rotate · Double-click to level")}
    onDoubleClick={reset}
    onKeyDown={e=>{
      if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home"].includes(e.key))return;
      e.preventDefault();e.stopPropagation();
      if(e.key==="Home"){reset();return;}
      pause();
      change({...model,yaw:wrap(yaw+((e.key==="ArrowLeft"||e.key==="ArrowDown")?-1:1)*(e.shiftKey?15:1))},"pose");
    }}
    onPointerDown={e=>{
      if(!e.isPrimary || e.button!==0)return;
      const box=e.currentTarget.getBoundingClientRect();
      drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,tilt:model.tilt,scale:180/Math.min(box.width,box.height)};
      e.currentTarget.setPointerCapture(e.pointerId);
      pause();
    }}
    onPointerMove={e=>{
      const d=drag.current;
      if(!d||d.id!==e.pointerId)return;
      const angle=wrap(d.yaw+(e.clientX-d.x)*d.scale);
      const tilt=Math.min(90,Math.max(-90,Math.round(d.tilt+(e.clientY-d.y)*d.scale)));
      if(angle!==yaw || tilt!==model.tilt)change({...model,yaw:angle,tilt},"pose");
    }}
    onLostPointerCapture={()=>{drag.current=null;}}>
    <span>{tr("Drag to rotate · Start")} {yaw}{tr("° · Tilt")} {model.tilt}°</span>
  </div>;
}
