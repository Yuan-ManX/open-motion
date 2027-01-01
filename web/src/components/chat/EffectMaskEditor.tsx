import { fitPath, PathHandles, PenCanvas } from "./MaskPath.js";
import { useRef, useState, useEffect } from "react";
import { curveProgress, type SceneEffect, maskAt, newEffectMask, type EffectMask, maxMaskVertices, type MaskPoint, type MaskPose } from "@openmotion/shared";
import { useT } from "../../i18n/locale.js";

const clamp=(v:number,min=0,max=100)=>Math.max(min,Math.min(max,Math.round(v*10)/10));
const keyFrame=(at:number,last:number)=>at===0?0:Math.max(1,Math.round(at*last));
const shapes={full:"Full frame",ellipse:"Ellipse",rectangle:"Rectangle",polygon:"Polygon"};

type Props={
  mask?:EffectMask;curve?:SceneEffect["curve"];
  frame:number;last:number;busy:boolean;compare:boolean;
  seek:(frame:number)=>void;
  update:(next?:EffectMask)=>void;
};

export function useEffectMask({mask,curve,frame,last,busy,compare,seek,update}:Props){
  const tr=useT();
  const drag=useRef<{id:number;startX:number;startY:number;w:number;h:number;box:MaskPose;corner?:string}>();
  const slide=useRef<{id:number;x:number;start:number;width:number}>();
  const [drawing,draw]=useState<MaskPoint[]>();
  const at=frame/last;
  const keys=mask?.keys??[];
  const current=keys.find(k=>keyFrame(k.at,last)===frame);
  const box=mask && maskAt(mask,at,t=>curveProgress(curve,t));
  const full=keys.length>=12 && !current && frame!==0;
  function edit(next?:EffectMask){
    seek(frame);
    update(next);
  }
  function setBounds(bounds:MaskPose,insert=false){
    if(!mask || full)return;
    if(!frame || (!keys.length && !insert)){
      const snapshots=mask.points && mask.keys?.map(k=>({...k,points:k.points??mask.points}));
      edit({...mask,...bounds,...(snapshots?{keys:snapshots}:{})});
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

  function retime(i:number,target:number){
    if(!mask || !keys[i])return;
    const min=i?keyFrame(keys[i-1].at,last)+1:1;
    const max=keys[i+1]?keyFrame(keys[i+1].at,last)-1:last;
    if(min>max)return;
    const next=Math.max(min,Math.min(max,Math.round(target)));
    seek(next);
    if(keyFrame(keys[i].at,last)!==next)
      update({...mask,keys:keys.map((k,j)=>i===j?{...k,at:next/last}:k)});
  }
  function choose(shape:keyof typeof shapes){
    if(shape==="full")return edit();
    if(!mask)return edit(newEffectMask(shape));
    if(mask.shape===shape)return;
    const {points,feather}=newEffectMask(shape);
    edit({...mask,shape,points,feather:points || mask.points?feather:mask.feather,
      keys:mask.keys?.map(({at,x,y,width,height})=>({at,x,y,width,height}))});
  }
  function topology(index:number,insert:boolean){
    if(!mask?.points || (insert?mask.points.length>=maxMaskVertices:mask.points.length<=3))return;
    function change(points:MaskPoint[]){
      const next=points.slice();
      const a=points[index],b=points[(index+1)%points.length];
      if(insert)next.splice(index+1,0,{x:(a.x+b.x)/2,y:(a.y+b.y)/2});
      else next.splice(index,1);
      return next;
    }
    edit({...mask,points:change(mask.points),keys:mask.keys?.map(k=>k.points?{...k,points:change(k.points)}:k)});
  }
  function finish(){
    if(!mask || !drawing || drawing.length<3)return;
    edit({...mask,...fitPath(drawing)});
    draw(undefined);
  }
  useEffect(()=>{
    if(!drawing)return;
    function key(e:KeyboardEvent){
      if(e.isComposing || (e.target as HTMLElement)?.closest("input,textarea,select,[contenteditable]"))return;
      if(!["Escape","Backspace","Enter"].includes(e.key))return;
      if(e.key==="Enter" && e.target instanceof HTMLButtonElement)return;
      e.preventDefault();
      if(e.key==="Escape")draw(undefined);
      else if(e.key==="Enter")finish();
      else draw(drawing?.slice(0,-1));
    }
    window.addEventListener("keydown",key,true);
    return ()=>window.removeEventListener("keydown",key,true);
  },[drawing]);
  const overlay=drawing?<div className="fx-guide"><PenCanvas points={drawing} draw={draw} finish={finish}/></div>:mask && box && !busy && !compare && <div className="fx-guide">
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
    {box.points && <PathHandles box={box} locked={full} move={setBounds}
      split={i=>topology(i,true)} remove={i=>topology(i,false)}/>}
  </div>;

  const controls=drawing?<div className="mask-tools pen-tools">
    <strong>{tr("Click to add vertices")} · {drawing.length}/{maxMaskVertices}</strong>
    <button disabled={!drawing.length} onClick={()=>draw(drawing.slice(0,-1))}>{tr("Undo")}</button>
    <button onClick={()=>draw(undefined)}>{tr("Cancel")}</button>
    <button disabled={drawing.length<3} onClick={finish}>{tr("Close path")}</button>
  </div>:<fieldset className="mask-controls" disabled={busy} aria-label={tr("Mask")}>
    <div className="mask-tools">
      <strong>{tr("Mask")}</strong>
      {(["full","ellipse","rectangle","polygon"] as const).map(shape=>
        <button key={shape} data-mask={shape} aria-pressed={(mask?.shape??"full")===shape}
          onClick={()=>choose(shape)}>
          {tr(shapes[shape])}
        </button>)}
      {mask && <label><input type="checkbox" checked={!!mask.inverted}
        onChange={e=>edit({...mask,inverted:e.target.checked})}/>{tr("Invert mask")}</label>}
    </div>
    {mask && box && <>
      <div className="mask-values">
        {(["width","height","feather"] as const).map(key=>
          key==="feather" && mask.points?
            <button key={key} className="mask-draw" disabled={!!keys.length}
              title={tr(keys.length?"Remove mask keys to redraw":"Draw path")}
              onClick={e=>{e.currentTarget.blur();edit(mask);draw([]);}}>✎ {tr("Draw path")} · {mask.points.length}</button>:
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
        <div className="mask-lane" onPointerDown={e=>{
          if(e.target!==e.currentTarget || e.button!==0)return;
          const r=e.currentTarget.getBoundingClientRect();
          seek(Math.max(0,Math.min(last,Math.round(last*(e.clientX-r.left)/r.width))));
        }}>
          <i style={{left:at*100+"%"}}/>
          {[0,...keys.map(k=>k.at)].map((time,i)=>{
            const f=keyFrame(time,last);
            return <button key={i} style={{left:time*100+"%"}} aria-pressed={frame===f}
              aria-label={tr("Mask key")+" F"+f} title={"F"+f+" · "+tr(i?"Drag to retime":"Start")}
              onClick={e=>{if(!e.detail)seek(f);}}
              onKeyDown={e=>{
                if(!i)return;
                const step=e.shiftKey?10:1;
                if(e.key==="ArrowRight" || e.key==="ArrowLeft"){
                  e.preventDefault();retime(i-1,f+(e.key==="ArrowRight"?step:-step));
                }else if(e.key==="Backspace" || e.key==="Delete"){
                  e.preventDefault();
                  update({...mask,keys:keys.length===1?undefined:keys.filter((_,j)=>j!==i-1)});
                  seek(f);
                }
              }}
              onPointerDown={e=>{
                if(e.button!==0 || !e.isPrimary)return;
                seek(f);
                if(!i)return;
                slide.current={id:e.pointerId,x:e.clientX,start:f,width:e.currentTarget.parentElement!.getBoundingClientRect().width};
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={e=>{
                const d=slide.current;
                if(d?.id===e.pointerId)retime(i-1,d.start+(e.clientX-d.x)*last/d.width);
              }}
              onLostPointerCapture={()=>{slide.current=undefined;}}/>;
          })}
        </div>
        <output>F{String(frame).padStart(3,"0")}</output>
      </div>
      {full && <small>{tr("Remove a keyframe to add another.")}</small>}
    </>}
  </fieldset>;
  return {overlay,controls,drawing:!!drawing};
}
