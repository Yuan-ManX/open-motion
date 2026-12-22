import { useT } from "../../i18n/locale.js";
import { useRef } from "react";
import { PRESET_BEZIER, type DraftTrack, type Pose } from "@openmotion/shared";
import { cubicBezier } from "../../motion/motionValues.js";

const properties = [
  {key:1,label:"X",min:-1600,max:1600,step:1},
  {key:2,label:"Y",min:-1600,max:1600,step:1},
  {key:3,label:"Scale",min:0,max:8,step:.05},
  {key:4,label:"Rotate",min:-2160,max:2160,step:1},
  {key:5,label:"Opacity",min:0,max:1,step:.05},
] as const;
const native:Record<string,[number,number,number,number]>={
  ease:[.25,.1,.25,1],"ease-in":[.42,0,1,1],"ease-out":[0,0,.58,1],"ease-in-out":[.42,0,.58,1],
};
const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(max,n));
const round=(n:number)=>Math.round(n*1000)/1000;

// Sample the current segment with the same cubic curve used by CSS playback.
export function insertPose(track:DraftTrack,percent:number,active:number) {
  const frames=track.frames.slice();
  if(frames.length>=16) return;
  let time=round(clamp(percent,0,100));
  if(frames.some(([t])=>Math.abs(time-t)<.25)) {
    const i=Math.min(active,frames.length-2);
    const a=frames[i][0],b=frames[i+1][0];
    if(b-a<.5) return;
    time=(a+b)/2;
  }
  const right=frames.findIndex(([t])=>t>time);
  const index=right<0?frames.length:right;
  const a=frames[Math.max(0,index-1)],b=frames[Math.min(index,frames.length-1)];
  const fraction=a===b ? 0 : (time-a[0])/(b[0]-a[0]);
  const curve=PRESET_BEZIER[track.ease]??native[track.ease];
  const mix=curve?cubicBezier(...curve)(fraction):fraction;
  const pose:Pose=[time,0,0,1,0,1];
  for(const {key,min,max} of properties) pose[key]=clamp(round(a[key]+(b[key]-a[key])*mix),min,max);
  frames.splice(index,0,pose);
  return {frames,index};
}

interface Props {
  track:DraftTrack;
  active:number;
  onSelect:(i:number)=>void;
  onEdit:(i:number,pose:Pose,field:string)=>void;
}

export function PosePath({track,active,onSelect,onEdit,ratio}:Props & {ratio:number}) {
  const tr = useT();
  const drag=useRef<{id:number;index:number;start:Pose;x:number;y:number}|null>(null);
  if(!track.box) return null;
  const [left,top,width,height]=track.box;
  const x=left+width/2,y=top+height/2;
  // Project the design grid onto the output aspect ratio, keeping handles circular.
  const w=Math.min(640,640*ratio),h=w/ratio;
  const projectX=(dx:number)=>(x+dx)*w/640;
  const projectY=(dy:number)=>(y+dy)*h/360;
  const points=track.frames.map(([,dx,dy])=>projectX(dx)+","+projectY(dy)).join(" ");
  const size=ratio<1?1.75:1;
  return <svg viewBox={`0 0 ${w} ${h}`} className="pose-path" aria-label={tr("Motion path")}>
    <polyline points={points} stroke="#0009" strokeWidth="3" fill="none"/>
    <polyline points={points} stroke="#fff" strokeDasharray="4 3" strokeWidth="1.2" fill="none"/>
    {track.frames.map((pose,i)=><circle key={i} cx={projectX(pose[1])} cy={projectY(pose[2])} r={size*(active===i?6:4.5)}
      data-active={i===active} role="button" tabIndex={0} aria-label={"Move keyframe "+(i+1)}
      onPointerDown={e=>{
        if(e.button!==0 || !e.isPrimary) return;
        drag.current={id:e.pointerId,index:i,start:pose,x:e.clientX,y:e.clientY};
        e.currentTarget.setPointerCapture(e.pointerId);
        onSelect(i);
      }}
      onPointerMove={e=>{
        const from=drag.current;
        if(!from || from.id!==e.pointerId || from.index!==i) return;
        const rect=e.currentTarget.ownerSVGElement!.getBoundingClientRect();
        const moved:Pose=[...from.start];
        moved[1]=clamp(Math.round(from.start[1]+640*(e.clientX-from.x)/rect.width),-1600,1600);
        moved[2]=clamp(Math.round(from.start[2]+360*(e.clientY-from.y)/rect.height),-1600,1600);
        onEdit(i,moved,"position");
      }}
      onLostPointerCapture={()=>{drag.current=null;}}
      onKeyDown={e=>{
        if(e.key==="Enter"||e.key===" ") {e.preventDefault();onSelect(i);return;}
        if(!["ArrowRight","ArrowLeft","ArrowUp","ArrowDown"].includes(e.key)) return;
        e.preventDefault();
        const k=e.key==="ArrowRight"||e.key==="ArrowLeft"?1:2;
        const delta=(e.key==="ArrowRight"||e.key==="ArrowDown"?1:-1)*(e.shiftKey?10:1);
        const moved:Pose=[...pose];
        moved[k]=clamp(moved[k]+delta,-1600,1600);
        onEdit(i,moved,"position");
      }}/>)}
  </svg>;
}

export function PoseControls({track,active,onEdit}:Omit<Props,"onSelect">) {
  const pose=track.frames[active];
  return <div className="pose-controls">
    {properties.map(({key,label,min,max,step})=><label key={key}>{label}
      <input type="number" aria-label={"Keyframe "+label} key={active+"-"+pose[key]} step={step}
        min={min} max={max} defaultValue={round(pose[key])}
        onKeyDown={e=>{
          if(e.key==="Escape"){e.preventDefault();e.currentTarget.value=String(round(pose[key]));}
          if(e.key==="Enter"||e.key==="Escape") e.currentTarget.blur();
        }}
        onBlur={e=>{
          const value=e.currentTarget.valueAsNumber;
          e.currentTarget.value=String(round(pose[key]));
          if(!Number.isFinite(value) || value===round(pose[key])) return;
          const changed:Pose=[...pose];
          changed[key]=clamp(round(value),min,max);
          onEdit(active,changed,label);
        }}/>
    </label>)}
  </div>;
}
