import type { MotionComponent } from "./spec.js";
import { z } from "zod";

const percent=z.number().min(0).max(100);
const extent=z.number().min(4).max(200);
const bounds=z.strictObject({x:percent,y:percent,width:extent,height:extent});
export const maxMaskVertices=16;
const vertices=z.array(z.strictObject({x:percent,y:percent})).min(3).max(maxMaskVertices);
const pose=bounds.extend({points:vertices.optional()});
export const EffectMaskSchema=pose.extend({
  shape:z.enum(["ellipse","rectangle","polygon"]),
  feather:percent,
  inverted:z.boolean().optional(),
  keys:z.array(pose.extend({at:z.number().positive().max(1)})).min(1).max(12)
    .refine(keys=>keys.every((k,i)=>!i || k.at>keys[i-1].at),"Order mask keys by time").optional(),
}).refine(m=>m.shape==="polygon"
  ? m.feather===0 && !!m.points && !m.keys?.some(k=>k.points && k.points.length!==m.points!.length)
  : !m.points && !m.keys?.some(k=>k.points),
  "Use matching vertex counts and a hard edge for polygon masks only");
export type MaskPose=z.infer<typeof pose>;
export type MaskPoint=z.infer<typeof vertices>[number];
export type EffectMask=z.infer<typeof EffectMaskSchema>;
export type MaskBounds=z.infer<typeof bounds>;

export function newEffectMask(shape:EffectMask["shape"]):EffectMask {
  if(shape==="polygon")return {shape,x:50,y:50,width:60,height:76,feather:0,
    points:[{x:30,y:0},{x:100,y:0},{x:70,y:100},{x:0,y:100}]};
  return {shape,x:50,y:50,width:48,height:62,feather:shape==="ellipse"?28:8};
}

// Vertices are stored relative to the local box, but CSS interpolates in frame space.
export function framePoints(box:MaskPose){
  return box.points?.map(p=>({
    x:box.x+(p.x-50)*box.width/100,
    y:box.y+(p.y-50)*box.height/100,
  }))??[];
}

export function maskAt(mask:EffectMask,at:number,ease=(t:number)=>t):MaskPose {
  let left:MaskPose & {at:number}={...mask,at:0};
  for(const right of mask.keys??[]){
    if(at<=right.at){
      const t=ease((at-left.at)/(right.at-left.at));
      const mix=(k:keyof MaskBounds)=>left[k]+(right[k]-left[k])*t;
      const box:MaskPose={x:mix("x"),y:mix("y"),width:mix("width"),height:mix("height")};
      if(mask.points){
        const start=left.points??mask.points,end=right.points??mask.points;
        const local=(a:number,b:number,k:"width"|"height")=>
          Math.min(100,Math.max(0,(a*left[k]*(1-t)+b*right[k]*t)/box[k]));
        box.points=start.map((p,i)=>({x:local(p.x,end[i].x,"width"),y:local(p.y,end[i].y,"height")}));
      }
      return box;
    }
    left=right;
  }
  const {x,y,width,height,points=mask.points}=left;
  return {x,y,width,height,...(points?{points}:{})};
}

export function maskStyle(mask:EffectMask):Record<string,string>{
  // Composite clipped backdrops separately so they remain visible on a scaled stage.
  if(mask.shape==="polygon")return {willChange:"transform"};
  const fade=mask.feather/2;
  const stops="transparent 0%,#000 "+fade+"%,#000 "+(100-fade)+"%,transparent 100%";
  const images=mask.shape==="ellipse"
    ? ["radial-gradient(ellipse closest-side,#000 "+(100-mask.feather)+"%,transparent 100%)"]
    : ["linear-gradient(to right,"+stops+")","linear-gradient(to bottom,"+stops+")"];
  // Combine the two rectangle axes before subtracting coverage from the full frame.
  if(mask.inverted)images.unshift("linear-gradient(#000,#000)");
  return {maskImage:images.join(","),maskRepeat:"no-repeat",
    maskComposite:images.map((_,i)=>mask.inverted && i===0?"exclude":i===images.length-1?"add":"intersect").join(",")};
}

export function maskProperties(mask:EffectMask,at:number,w:number,h:number):Record<string,string>{
  const box=maskAt(mask,at);
  if(mask.shape==="polygon"){
    const path=framePoints(box).map(p=>Number(p.x.toFixed(5))+"% "+Number(p.y.toFixed(5))+"%");
    // Trace the frame and return along the same bridge to cut out the inner path.
    if(mask.inverted)path.push(path[0],"0% 0%","100% 0%","100% 100%","0% 100%","0% 0%");
    return {clipPath:"polygon(evenodd,"+path.join(",")+")"};
  }
  const px=(n:number)=>Number(n.toFixed(4))+"px";
  const layers=(value:string,base:string)=>(mask.inverted?base+",":"")+
    (mask.shape==="rectangle"?value+","+value:value);
  // Percent positions in CSS refer to the remaining space, not the artboard.
  return {
    maskPosition:layers(px(w*(box.x-box.width/2)/100)+" "+px(h*(box.y-box.height/2)/100),"0px 0px"),
    maskSize:layers(px(w*box.width/100)+" "+px(h*box.height/100),px(w)+" "+px(h)),
  };
}

// A neutral group filter composites the shape before the board is scaled.
// Otherwise some GPU paths sample the bounding rectangle of a polygon.
export function boardFilter(layers:MotionComponent[]){
  return layers.some(c=>c.style.backdropFilter && c.keyframes.some(
    k=>String(k.properties.clipPath??"").startsWith("polygon(")
  ))?"opacity(1)":undefined;
}
