import { useRef, useState } from "react";
import { framePoints, maxMaskVertices, type MaskPoint, type MaskPose } from "@openmotion/shared";
import { useT } from "../../i18n/locale.js";

const clamp=(n:number)=>Math.max(0,Math.min(100,n));
const coords=(points:MaskPoint[])=>points.map(p=>p.x+","+p.y).join(" ");
const style=({x,y}:MaskPoint)=>({left:x+"%",top:y+"%"});

function position(el:Element,x:number,y:number){
  const r=el.getBoundingClientRect();
  return {x:clamp(100*(x-r.left)/r.width),y:clamp(100*(y-r.top)/r.height)};
}

// Expand only the crossed edges so dragging a vertex leaves its neighbors in place.
export function fitPath(points:MaskPoint[],box?:MaskPose):MaskPose {
  function axis(key:"x"|"y",extent:"width"|"height"){
    const values=points.map(p=>p[key]);
    if(box)values.push(box[key]-box[extent]/2,box[key]+box[extent]/2);
    const lo=Math.min(...values),hi=Math.max(...values);
    const size=Math.max(4,hi-lo);
    return {size,center:(hi+lo)/2};
  }
  const {size:width,center:x}=axis("x","width"),{size:height,center:y}=axis("y","height");
  return {x,y,width,height,points:points.map(p=>({
    x:clamp(50+(p.x-x)*100/width),y:clamp(50+(p.y-y)*100/height),
  }))};
}

export function PathHandles({box,locked,move,split,remove}:{
  box:MaskPose;locked:boolean;move:(next:MaskPose)=>void;
  split:(i:number)=>void;remove:(i:number)=>void;
}){
  const tr=useT();
  const path=framePoints(box);
  const drag=useRef<{id:number;box:MaskPose}>();
  function change(i:number,p:MaskPoint,base=box){
    const list=framePoints(base);
    list[i]=p;
    move(fitPath(list,base));
  }
  return <>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <polygon points={coords(path)} fill="#ff945312" stroke="#ffb98e" strokeWidth="1.6" vectorEffect="non-scaling-stroke"/>
    </svg>
    {path.map((p,i)=>{
      const q=path[(i+1)%path.length];
      return <button key={i} className="path-split" style={style({x:(p.x+q.x)/2,y:(p.y+q.y)/2})}
        aria-label={tr("Insert vertex")+" "+(i+1)} title={tr("Insert vertex")}
        disabled={path.length>=maxMaskVertices} onClick={()=>split(i)}/>;
    })}
    {path.map((p,i)=><button key={i} className="path-vertex" style={style(p)}
      aria-label={tr("Vertex")+" "+(i+1)} title={tr("Drag to move · Double-click to delete")}
      onDoubleClick={()=>remove(i)}
      onKeyDown={e=>{
        if(e.key==="Delete" || e.key==="Backspace"){e.preventDefault();remove(i);return;}
        if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key) || locked)return;
        e.preventDefault();
        const step=e.shiftKey?5:.5;
        change(i,{x:clamp(p.x+(e.key==="ArrowRight"?step:e.key==="ArrowLeft"?-step:0)),
          y:clamp(p.y+(e.key==="ArrowDown"?step:e.key==="ArrowUp"?-step:0))});
      }}
      onPointerDown={e=>{
        if(!e.isPrimary || e.button!==0 || locked)return;
        drag.current={id:e.pointerId,box};
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onLostPointerCapture={()=>{drag.current=undefined;}}
      onPointerMove={e=>{
        if(drag.current?.id!==e.pointerId)return;
        change(i,position(e.currentTarget.parentElement!,e.clientX,e.clientY),drag.current.box);
      }}/>)}
  </>;
}

export function PenCanvas({points,draw,finish}:{
  points:MaskPoint[];draw:(points:MaskPoint[])=>void;finish:()=>void;
}){
  const [cursor,setCursor]=useState<MaskPoint>();
  const tr=useT();
  return <div className="pen-canvas" onPointerDown={e=>{
    if(!e.isPrimary || e.button!==0 || points.length===maxMaskVertices)return;
    draw([...points,position(e.currentTarget,e.clientX,e.clientY)]);
  }} onPointerMove={e=>setCursor(position(e.currentTarget,e.clientX,e.clientY))}
    onPointerLeave={()=>setCursor(undefined)}>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={coords(points)} fill="#ffab7a35" stroke="#ffb98e" strokeWidth="2" vectorEffect="non-scaling-stroke"/>
      {cursor && points.length>0 && <polyline points={coords([points.at(-1)!,cursor,points[0]])} fill="none"
        stroke="white" strokeDasharray="4 4" vectorEffect="non-scaling-stroke"/>}
    </svg>
    {points.map((p,i)=>i===0 && points.length>=3
      ? <button className="path-vertex" key={i} style={style(p)} aria-label={tr("Close path")}
          onPointerDown={e=>e.stopPropagation()} onClick={finish}/>
      : <i className="path-vertex" key={i} style={style(p)}/>)}
  </div>;
}
