import { useRef } from "react";
import { repeatTiming, type DraftTrack, type Pose } from "@openmotion/shared";

interface Props {
  active:number;
  setActive:(i:number)=>void;
  track: DraftTrack;
  duration: number;
  onChange: (track: DraftTrack) => void;
  onSeek: (ms: number) => void;
}

export function DraftTiming({track, active, setActive, duration, onChange, onSeek}: Props) {
  const rail = useRef<HTMLDivElement>(null);
  const dragging = useRef<number | null>(null);
  const frames = track.frames;
  const first = frames[0][0];
  const last = frames[frames.length-1][0];
  const timing=repeatTiming(track);
  const ms = (at: number) => Math.round(duration*timing.scene(at)/100);
  const bounds = (index: number) => ({
    min: index ? frames[index-1][0]+.25 : 0,
    max: index+1 < frames.length ? frames[index+1][0]-.25 : 100,
  });

  function move(index: number, value: number) {
    const {min,max} = bounds(index);
    const time = Math.min(max,Math.max(min,Math.round(value*100)/100));
    if (time===frames[index][0]) {onSeek(ms(time));return;}
    const next = frames.map((frame,i): Pose => i === index ? [time,frame[1],frame[2],frame[3],frame[4],frame[5]] : frame);
    const updated={...track,frames:next};
    onSeek(Math.round(duration*repeatTiming(updated).scene(time)/100));
    onChange(updated);
  }

  return <div className="draft-timing">
    <div>0 ms<output>{ms(frames[active][0])} / {duration} ms</output></div>
    <div ref={rail} className="draft-rail">
      <i style={{left:first+"%",width:(last-first)+"%"}}/>
      {track.repeat && <b style={{left:timing.scene(last)+"%",width:(last-timing.scene(last))+"%"}}/>}
      {frames.map(([at],i)=>{
        const {min,max} = bounds(i);
        return <button type="button" key={i} role="slider"
          aria-label={`Keyframe ${i+1} time`} aria-valuemin={ms(min)} aria-valuemax={ms(max)}
          aria-valuenow={ms(at)} aria-valuetext={ms(at)+" milliseconds"}
          title={`${ms(at)}ms · Drag or use arrow keys`}
          data-active={active===i} style={{left:timing.scene(at)+"%"}}
          onFocus={()=>setActive(i)}
          onPointerDown={e=>{
            if (e.button!==0 || !e.isPrimary) return;
            dragging.current=i;
            e.currentTarget.setPointerCapture(e.pointerId);
            setActive(i); onSeek(ms(at));
          }}
          onPointerMove={e=>{
            if (dragging.current!==i || !e.currentTarget.hasPointerCapture(e.pointerId)) return;
            const rect=rail.current!.getBoundingClientRect();
            if (rect.width>0){
              const at=100*(e.clientX-rect.left)/rect.width;
              move(i,i===0?at:timing.source(at));
            }
          }}
          onLostPointerCapture={()=>{dragging.current=null;}}
          onKeyDown={e=>{
            const delta=e.shiftKey ? 5 : .5;
            const positions: Record<string,number> = {ArrowRight:at+delta,ArrowUp:at+delta,ArrowLeft:at-delta,
              ArrowDown:at-delta,Home:min,End:max,Enter:at," ":at};
            if (Object.hasOwn(positions,e.key)) { e.preventDefault(); move(i,positions[e.key]); }
          }}
        />;
      })}
    </div>
  </div>;
}
