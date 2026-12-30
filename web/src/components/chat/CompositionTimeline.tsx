import { useEffect, useLayoutEffect, useRef } from "react";
import { frameMs, repeatTiming, videoFrames, type VideoScript } from "@openmotion/shared";
import { useT } from "../../i18n/locale.js";
import type { StudioMode, ToolState } from "./StudioBar.js";

type Props=ToolState & {script:VideoScript;mode:StudioMode;choose:(index:number)=>void};

export function CompositionTimeline({script,mode,index,player,track,selectTrack,locked,choose}:Props){
  const tr=useT();
  const root=useRef<HTMLElement>(null);
  const slider=useRef<HTMLInputElement>(null);
  const readout=useRef<HTMLOutputElement>(null);
  const scene=script.scenes[index];
  const total=videoFrames(script);
  const start=script.scenes.slice(0,index).reduce((n,s)=>n+s.frames,0);
  const local=mode==="design" || mode==="effects";
  const whole=mode==="scenes" || mode==="script";
  const length=whole?total:scene.frames;
  const rows=selectTrack && scene.kind==="motion"?scene.tracks:[];
  // The player owns the clock. Scrubbing and playback never re-render the full editor.
  useEffect(()=>player?.current?.follow(frame=>{
    const absolute=local?start+frame:frame;
    const value=whole?absolute:Math.max(0,Math.min(scene.frames-1,absolute-start));
    root.current?.style.setProperty("--time",100*value/Math.max(1,length-1)+"%");
    if(slider.current)slider.current.value=String(value);
    if(readout.current)readout.current.value="F"+String(absolute).padStart(4,"0");
  }));
  useLayoutEffect(()=>{
    const row=root.current?.querySelector<HTMLElement>('[data-track][aria-pressed="true"]');
    if(!row)return;
    const list=row.parentElement!;
    if(row.offsetTop<list.scrollTop)list.scrollTop=row.offsetTop;
    if(row.offsetTop+row.offsetHeight>list.scrollTop+list.clientHeight)
      list.scrollTop=row.offsetTop+row.offsetHeight-list.clientHeight;
  },[track,index]);

  return <section ref={root} className="composition-timeline" aria-label={tr("Timeline")}>
    <div className="composition-lane">
      <label><b>{tr("Scenes")}</b><small>{(total/script.fps).toFixed(2)}s</small></label>
      <div className="composition-clips">
        {script.scenes.map((s,i)=><button key={i} style={{flex:s.frames,borderTopColor:s.accent}}
          title={s.title+" · "+s.frames+"f"} aria-label={tr("Scene")+" "+(i+1)+" · "+s.title}
          aria-pressed={i===index} disabled={locked} onClick={()=>choose(i)}>
          {String(i+1).padStart(2,"0")}　{s.title}
        </button>)}
      </div>
    </div>
    <div className="composition-lane">
      <label><output ref={readout}/><small>{script.fps} fps</small></label>
      <div className="composition-ruler">
        <input ref={slider} type="range" aria-label={tr("Playhead")} min="0" max={length-1} defaultValue="0"
          disabled={locked || !player || (mode==="design" && !selectTrack)}
          onChange={e=>{
            const f=e.target.valueAsNumber;
            if(whole){
              let end=0;
              const i=script.scenes.findIndex(s=>f<(end+=s.frames));
              if(i>=0 && i!==index)choose(i);
            }
            player?.current?.seek(frameMs(f+(mode==="timing"?start:0),script.fps));
          }}/>
      </div>
    </div>
    {!!rows.length && <div className="composition-tracks">
      {rows.map((layer,i)=>{
        const timing=repeatTiming(layer);
        return <div key={i} data-track={i} className="composition-lane" aria-pressed={i===track}>
          <button type="button" title={layer.name} disabled={locked} onClick={()=>selectTrack?.(i)}>
            <small>{String(i+1).padStart(2,"0")}</small> {layer.name}
          </button>
          <div className="composition-keys">
            {layer.frames.map(([at],pose)=><button type="button" key={pose} disabled={locked}
              title={layer.name+" · "+tr("Keyframe")+" "+(pose+1)}
              aria-label={layer.name+" · "+tr("Keyframe")+" "+(pose+1)}
              style={{left:timing.scene(at)+"%"}} onClick={()=>selectTrack?.(i,pose)}/>)}
          </div>
        </div>;
      })}
    </div>}
  </section>;
}
