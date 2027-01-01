import { z } from "zod";
import type { DraftTrack, Pose } from "./draft.js";
import type { MotionComponent } from "./spec.js";

const color=z.string().regex(/^#[a-f0-9]{6}$/i);
const percent=z.number().min(0).max(100);
const step=z.number().min(-320).max(320);
export const layouts=["line","grid","radial","echo"] as const;
export const maxCopies=24;
export const maxInstances=96;
export const layerPrefix=/^(?:layer|图层|レイヤー|레이어|capa)\s*[:：]/iu;

export const RepeaterSchema=z.strictObject({
  layout:z.enum(layouts), count:z.number().int().min(2).max(maxCopies),
  x:step.optional(),y:step.optional(),
  radius:z.number().min(0).max(400).optional(),
  columns:z.number().int().min(1).max(maxCopies).optional(),
  twist:z.number().min(-180).max(180).optional(),
  endScale:z.number().min(1).max(300).optional(),
  endOpacity:percent.optional(), endColor:color.optional(),
  spread:z.number().min(0).max(75).optional(),
});
export type Repeater=z.infer<typeof RepeaterSchema>;
export function repeatPreset(layout:Repeater["layout"]):Repeater{
  switch(layout){
    case "line":return {layout,count:7,x:42,y:0,spread:30};
    case "grid":return {layout,count:15,x:66,y:62,columns:5,spread:46};
    case "radial":return {layout,count:16,radius:100,spread:28};
    case "echo":return {layout,count:9,spread:38,endOpacity:8,endScale:60};
  }
}
const light=z.strictObject({color,blur:z.number().min(0).max(64),opacity:percent});
export const FinishSchema=z.strictObject({
  glow:light.optional(),
  shadow:light.extend({x:z.number().min(-80).max(80),y:z.number().min(-80).max(80)}).optional(),
  stroke:z.strictObject({color,width:z.number().min(.1).max(16)}).optional(),
});
export type Finish=z.infer<typeof FinishSchema>;
export function layerFinish(finish:Finish,text:boolean,unit:number):MotionComponent["style"]{
  const {stroke,shadow,glow}=finish;
  const result:MotionComponent["style"]={};
  const filters:string[]=[];
  if(stroke){
    const edge=stroke.width*unit+"px";
    if(text){
      result.WebkitTextStroke=edge+" "+stroke.color;
      result.paintOrder="stroke fill";
    }else{
      result.outline=edge+" solid "+stroke.color;
      result.outlineOffset="-"+edge;
    }
  }
  // Follow the rendered alpha, including holes in rings and individual text glyphs.
  const ink=(c:NonNullable<typeof glow>)=>c.color+Math.round(c.opacity*255/100).toString(16).padStart(2,"0");
  if(shadow) filters.push(`drop-shadow(${shadow.x*unit}px ${shadow.y*unit}px ${shadow.blur*unit}px ${ink(shadow)})`);
  if(glow) filters.push(`drop-shadow(0 0 ${glow.blur*unit}px ${ink(glow)})`);
  if(filters.length)result.filter=filters.join(" ");
  return result;
}

export function instanceCount(tracks:DraftTrack[]){
  return tracks.reduce((n,t)=>n+(t.repeat?.count??1),0);
}

export function sourceTrack(tracks:DraftTrack[],ordinal:number){
  if(ordinal<0)return;
  for(const [i,track] of tracks.entries()){
    ordinal-=track.repeat?.count??1;
    if(ordinal<0)return i;
  }
}

// Stagger inside the source span, preserving both cuts and any initial rest.
export function repeatTiming(track:DraftTrack){
  const r=track.repeat;
  const spread=(r?.spread??(r?.layout==="echo"?38:0))/100;
  const start=track.frames[0][0],end=track.frames.at(-1)![0];
  return {
    scene:(at:number,t=0)=>at+spread*((start-at)+t*(end-start)),
    source:(at:number)=>(at-spread*start)/(1-spread),
  };
}

function mixColor(a:string,b:string,t:number){
  const chan=(c:string,i:number)=>parseInt(c.slice(i,i+2),16);
  return "#"+[1,3,5].map(i=>Math.round(chan(a,i)*(1-t)+chan(b,i)*t).toString(16).padStart(2,"0")).join("");
}

// Keep coordinates on the same 640 × 360 design grid as the source layer.
export function instanceOffset(r:Repeater,i:number){
  const mid=(r.count-1)/2;
  switch(r.layout){
    case "grid":{
      const cols=Math.min(r.columns??4,r.count);
      return [(i%cols-(cols-1)/2)*(r.x??66),(Math.floor(i/cols)-(Math.ceil(r.count/cols)-1)/2)*(r.y??62),0];
    }
    case "radial":{
      const angle=i*2*Math.PI/r.count;
      return [Math.sin(angle)*(r.radius??100),-Math.cos(angle)*(r.radius??100),i*360/r.count];
    }
    case "line":return [(i-mid)*(r.x??42),(i-mid)*(r.y??0),0];
    case "echo":return [0,0,0];
  }
}

// Expand only at render time. A scene keeps one editable source and one timing track.
export function layerInstances(tracks:DraftTrack[]){
  return tracks.flatMap((source,index)=>{
    const r=source.repeat;
    if(!r)return [{index,track:source}];
    const timing=repeatTiming(source);
    return Array.from({length:r.count},(_,order)=>{
      // Composite echoes from oldest to newest so the leader stays crisp.
      const i=r.layout==="echo"?r.count-1-order:order;
      const t=i/(r.count-1);
      const [dx,dy,angle]=instanceOffset(r,i);
      const [x,y,w,h]=source.box!;
      const scale=1+t*((r.endScale??100)/100-1);
      const opacity=1+t*((r.endOpacity??100)/100-1);
      const frames:Pose[]=source.frames.map(([at,px,py,s,a,o])=>[
        timing.scene(at,t),px,py,s*scale,a+angle+i*(r.twist??0),o*opacity,
      ]);
      const track:DraftTrack={
        ...source,name:i?source.name+" · "+(i+1):source.name,
        box:[x+dx,y+dy,w,h],frames,
        color:r.endColor?mixColor(source.color!,r.endColor,t):source.color,
      };
      return {index,track};
    });
  });
}

export function segmentTiming(t:DraftTrack,index:number) {
  const curve=t.curves?.[index];
  if (!curve) return {};
  const [a,b,c,d]=curve;
  return {easing:{type:"bezier" as const,p1:[a,b] as [number,number],p2:[c,d] as [number,number]}};
}

export function instanceKeys(t:DraftTrack,sx:number,sy:number){
  const keys=t.frames.map(([at,x,y,scale,rotate,opacity],index)=>({
    ...segmentTiming(t,index),
    offset:at/100,properties:{opacity,translateX:x*sx,translateY:y*sy,scale,rotate},
  }));
  if(keys[0].offset>0)keys.unshift({properties:keys[0].properties,offset:0});
  if(keys.at(-1)!.offset<1)keys.push({...keys.at(-1)!,offset:1});
  return keys;
}
