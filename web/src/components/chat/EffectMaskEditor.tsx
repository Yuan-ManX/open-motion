import { useRef } from "react";
import { curveProgress, type SceneEffect, maskAt, newEffectMask, type EffectMask, type MaskBounds } from "@openmotion/shared";
import { useT } from "../../i18n/locale.js";

const clamp=(v:number,min=0,max=100)=>Math.max(min,Math.min(max,Math.round(v*10)/10));
const keyFrame=(at:number,last:number)=>at===0?0:Math.max(1,Math.round(at*last));
const shapes={full:"Full frame",ellipse:"Ellipse",rectangle:"Rectangle"};

type Props={
  mask?:EffectMask;curve?:SceneEffect["curve"];
  frame:number;last:number;busy:boolean;compare:boolean;
  seek:(frame:number)=>void;
  update:(next?:EffectMask)=>void;
};

export function useEffectMask({mask,curve,frame,last,busy,compare,seek,update}:Props){
  const tr=useT();
  const drag=useRef<{id:number;startX:number;startY:number;w:number;h:number;box:MaskBounds;corner?:string}>();
  const at=frame/last;
  const keys=mask?.keys??[];
  const current=keys.find(k=>keyFrame(k.at,last)===frame);
  const box=mask && maskAt(mask,at,t=>curveProgress(curve,t));
  const full=keys.length>=12 && !current && frame!==0;
  function edit(next?:EffectMask){
    seek(frame);
    update(next);
  }
  function setBounds(bounds:MaskBounds,insert=false){
    if(!mask || full)return;
    if(!frame || (!keys.length && !insert)){
      edit({...mask,...bounds});
      return;
    }
    const next=keys.filter(k=>k!==current);
    next.push({...bounds,at});
    edit({...mask,keys:next.sort((a,b)=>a.at-b.at)});
  }
  function toggle(){
    if(!mask || !box)return;
    if(!current)return setBounds(box,true);
    const next=keys.filter(k=>k!==current);
    edit({...mask,keys:next.length?next:undefined});
  }

  const overlay=mask && box && !busy && !compare && <div className="fx-guide">
    {!!keys.length && <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={[mask,...keys].map(p=>p.x+","+p.y).join(" ")}
        vectorEffect="non-scaling-stroke" fill="none" stroke="#fff9" strokeDasharray="4 5"/>
    </svg>}
    <button className="mask-boundary" data-shape={mask.shape} aria-label={tr("Move mask")} disabled={full}
      style={{left:box.x+"%",top:box.y+"%",width:box.width+"%",height:box.height+"%"}}
      onKeyDown={e=>{
        if(!["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(e.key))return;
        e.preventDefault();
        const step=e.shiftKey?5:.5;
        setBounds({...box,x:clamp(box.x+(e.key==="ArrowRight"?step:e.key==="ArrowLeft"?-step:0)),
          y:clamp(box.y+(e.key==="ArrowDown"?step:e.key==="ArrowUp"?-step:0))});
      }}
      onPointerDown={e=>{
        if(!e.isPrimary || e.button!==0)return;
        const rect=e.currentTarget.parentElement!.getBoundingClientRect();
        drag.current={id:e.pointerId,startX:e.clientX,startY:e.clientY,w:rect.width,h:rect.height,box,
          corner:(e.target as HTMLElement).dataset.corner};
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onLostPointerCapture={()=>{drag.current=undefined;}}
      onPointerMove={e=>{
        const d=drag.current;
        if(!d || d.id!==e.pointerId)return;
        const dx=(e.clientX-d.startX)*100/d.w,dy=(e.clientY-d.startY)*100/d.h;
        if(d.corner){
          const factor=mask.shape==="ellipse"?2*Math.SQRT2:2;
          setBounds({...d.box,width:clamp(d.box.width+dx*(d.corner.endsWith("e")?factor:-factor),4,200),
            height:clamp(d.box.height+dy*(d.corner.startsWith("s")?factor:-factor),4,200)});
        } else {
          setBounds({...d.box,x:clamp(d.box.x+dx),y:clamp(d.box.y+dy)});
        }
      }}>
      <i aria-hidden="true"/>
      {["nw","ne","sw","se"].map(corner=><b key={corner} data-corner={corner}/>)}
    </button>
  </div>;

  const controls=<fieldset className="mask-controls" disabled={busy} aria-label={tr("Mask")}>
    <div className="mask-tools">
      <strong>{tr("Mask")}</strong>
      {(["full","ellipse","rectangle"] as const).map(shape=>
        <button key={shape} data-mask={shape} aria-pressed={(mask?.shape??"full")===shape}
          onClick={()=>edit(shape==="full"?undefined:mask?{...mask,shape}:newEffectMask(shape))}>
          {tr(shapes[shape])}
        </button>)}
      {mask && <label><input type="checkbox" checked={!!mask.inverted}
        onChange={e=>edit({...mask,inverted:e.target.checked})}/>{tr("Invert mask")}</label>}
    </div>
    {mask && box && <>
      <div className="mask-values">
        {(["width","height","feather"] as const).map(key=>
          <label key={key}>{tr(key==="width"?"Width":key==="height"?"Height":"Feather")}
            <input type="range" data-mask-field={key} min={key==="feather"?0:4} max={key==="feather"?100:200}
              disabled={full && key!=="feather"} value={key==="feather"?mask.feather:box[key]}
              onChange={e=>key==="feather"?edit({...mask,feather:e.target.valueAsNumber}):
                setBounds({...box,[key]:e.target.valueAsNumber})}/>
            <output>{Math.round(key==="feather"?mask.feather:box[key])}%</output>
          </label>)}
      </div>
      <div className="mask-keys">
        <button className="mask-key" disabled={!frame || full} onClick={toggle}>
          {current?"− ":"+ "}{tr("Mask key")}</button>
        <div>
          {[0,...keys.map(k=>k.at)].map(time=>
            <button key={time} aria-pressed={frame===keyFrame(time,last)}
              onClick={()=>seek(keyFrame(time,last))}>◆ F{keyFrame(time,last)}</button>)}
        </div>
      </div>
      {full && <small>{tr("Remove a keyframe to add another.")}</small>}
    </>}
  </fieldset>;
  return {overlay,controls};
}
