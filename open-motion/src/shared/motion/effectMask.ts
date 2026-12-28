import { z } from "zod";

const percent=z.number().min(0).max(100);
const extent=z.number().min(4).max(200);
const bounds=z.strictObject({x:percent,y:percent,width:extent,height:extent});
export const EffectMaskSchema=bounds.extend({
  shape:z.enum(["ellipse","rectangle"]),
  feather:percent,
  inverted:z.boolean().optional(),
  keys:z.array(bounds.extend({at:z.number().positive().max(1)})).min(1).max(12)
    .refine(keys=>keys.every((k,i)=>!i || k.at>keys[i-1].at),"Order mask keys by time").optional(),
});
export type EffectMask=z.infer<typeof EffectMaskSchema>;
export type MaskBounds=z.infer<typeof bounds>;

export function newEffectMask(shape:EffectMask["shape"]):EffectMask {
  return {shape,x:50,y:50,width:48,height:62,feather:shape==="ellipse"?28:8};
}

// Positions are centers in frame percentages. Mask and strength have independent clocks.
export function maskAt(mask:EffectMask,at:number,ease=(t:number)=>t):MaskBounds {
  let left={at:0,x:mask.x,y:mask.y,width:mask.width,height:mask.height};
  for(const right of mask.keys??[]){
    if(at<=right.at){
      const t=ease((at-left.at)/(right.at-left.at));
      const mix=(k:keyof MaskBounds)=>left[k]+(right[k]-left[k])*t;
      return {x:mix("x"),y:mix("y"),width:mix("width"),height:mix("height")};
    }
    left=right;
  }
  return {x:left.x,y:left.y,width:left.width,height:left.height};
}

export function maskStyle(mask:EffectMask):Record<string,string>{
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

export function maskProperties(mask:EffectMask,at:number,w:number,h:number){
  const box=maskAt(mask,at);
  const px=(n:number)=>Number(n.toFixed(4))+"px";
  const layers=(value:string,base:string)=>(mask.inverted?base+",":"")+
    (mask.shape==="rectangle"?value+","+value:value);
  // Percent positions in CSS refer to the remaining space, not the artboard.
  return {
    maskPosition:layers(px(w*(box.x-box.width/2)/100)+" "+px(h*(box.y-box.height/2)/100),"0px 0px"),
    maskSize:layers(px(w*box.width/100)+" "+px(h*box.height/100),px(w)+" "+px(h)),
  };
}
