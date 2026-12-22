import { useLayoutEffect, useRef } from "react";
import { readSpatial, spatialGeometry, spatialPainter } from "@openmotion/shared";

export function SpatialCanvas({value,poster=false}:{value:string;poster?:boolean}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  useLayoutEffect(()=>{
    const spec=readSpatial(value),target=canvas.current;
    if(!spec||!target)return;
    const {model,accent}=spec;
    const paint=spatialPainter(target,model,accent,spatialGeometry(model.shape,model.mesh),spec.frames);
    if(poster){paint(.72);return;}
    let id=0;
    // The enclosing CSS animation is the single clock for preview, comparison and canvas.
    const tick=()=>{
      const anim=target.parentElement?.getAnimations().find(a=>a instanceof CSSAnimation);
      const position=anim?.effect?.getComputedTiming().progress;
      if(position!=null) paint(position);
      id=requestAnimationFrame(tick);
    };
    tick();
    return ()=>cancelAnimationFrame(id);
  },[value,poster]);
  const size=poster?156:576;
  return <canvas ref={canvas} data-spatial="" width={size} height={size}
    style={{width:"100%",height:"100%",display:"block",pointerEvents:"none"}}/>;
}
