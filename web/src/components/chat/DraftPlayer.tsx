import { useT } from "../../i18n/locale.js";
import { SpatialCanvas } from "../canvas/SpatialCanvas.js";
import { useId, useImperativeHandle, type Ref, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type MotionComponent, type TypeTarget } from "@openmotion/shared";
import { renderSpec } from "../../motion/cssRenderer.js";

export interface DraftPlayback { position:()=>number; seek: (ms:number)=>void; playFrom: (ms:number)=>void }

export function DraftPlayer({monitor=false,layers,overlay,compareLayers,stillMs,speed=1,width,height,duration,compact=false,background,playback,fps,onFrame,onTime,onScrub,onEditText,layout,loopStart=0,loopEnd=duration}: {
  monitor?:boolean;
  layout?:{sources:(number|undefined)[];focus:number;start:(index:number)=>void;move:(dx:number,dy:number)=>void};
  overlay?:React.ReactNode;
  onScrub?:(frame:number)=>void;
  onEditText?:(field:TypeTarget,frame:number)=>void;
  stillMs?:number; speed?:number;
  compareLayers?:MotionComponent[];
  loopStart?:number; loopEnd?:number;
  playback?: Ref<DraftPlayback>; fps?:number; onFrame?:(frame:number)=>void; onTime?:(ms:number)=>void;
  layers: MotionComponent[]; width: number; height: number; duration: number; compact?: boolean; background?: string;
}) {
  const tr = useT();
  const viewport = useRef<HTMLDivElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const drag=useRef<{id:number;x:number;y:number}>();
  const slider = useRef<HTMLInputElement>(null);
  const clock = useRef<HTMLOutputElement>(null);
  const timeListener=useRef(onTime);
  useLayoutEffect(()=>{timeListener.current=onTime;},[onTime]);
  const frameListener=useRef(onFrame);
  useLayoutEffect(()=>{frameListener.current=onFrame;},[onFrame]);
  const time = useRef(fps ? 0 : duration*.35);
  const previousDuration = useRef(duration);
  const clips = useRef<HTMLVideoElement[]>([]);
  const animations = useRef<Animation[]>([]);
  const [playing,setPlaying] = useState(() => stillMs===undefined && !matchMedia("(prefers-reduced-motion: reduce)").matches);
  // Preview IDs must never collide with the live canvas animation names.
  const prefix="player_"+useId().replace(/[^a-z0-9_-]/gi,"")+"_";
  const rendered = useMemo(() => renderSpec(layers.map((layer,i) =>
    ({...layer,id:prefix+i}))), [layers,prefix]);
  const reference=useMemo(()=>compareLayers && renderSpec(compareLayers.map((layer,i)=>
    ({...layer,id:prefix+"before_"+i}))),[compareLayers,prefix]);
  const [split,setSplit]=useState(50);
  const backdrop=background || "radial-gradient(120% 120% at 50% 0%, #161616 0%, #000000 60%)";

  const seek = (ms: number) => {
    time.current = ms;
    const frame=fps ? Math.max(0,Math.min(Math.round(duration*fps/1000)-1,Math.ceil((ms+1)*fps/1000)-1)) : 0;
    const sampled=fps ? frame*1000/fps : ms;
    timeListener.current?.(sampled);
    for (const animation of animations.current) animation.currentTime = sampled;
    for (const video of clips.current) {
      if (!Number.isFinite(video.duration) || video.duration <= 0) continue;
      const offset = parseFloat(getComputedStyle(video).animationDelay) || 0;
      const seconds = Math.max(0, sampled / 1000 - offset);
      const target = video.loop ? seconds % video.duration : Math.min(seconds, video.duration);
      if (Math.abs(video.currentTime - target) > .0001) video.currentTime = target;
    }
    if(fps) frameListener.current?.(frame);
    const input=slider.current;
    if (input) {
      input.value=String(fps ? frame : ms);
      if (monitor) {
        const progress=(input.valueAsNumber-Number(input.min))/Math.max(1,Number(input.max)-Number(input.min));
        input.style.setProperty("--played",progress*100+"%");
      }
    }
    if (clock.current) clock.current.value = fps ? "F"+String(frame).padStart(3,"0") : (ms/1000).toFixed(2)+"s";
  };
  useImperativeHandle(playback, () => ({
    position:()=>time.current,
    seek(ms) { setPlaying(false); seek(ms); },
    playFrom(ms) { setPlaying(true); seek(ms); },
  }));
  useLayoutEffect(() => {
    const host = viewport.current!;
    const resize = () => {
      const scale = Math.min(host.clientWidth/width,host.clientHeight/height);
      stage.current!.style.transform = `translate(-50%,-50%) scale(${scale})`;
    };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(host);
    return () => observer.disconnect();
  },[width,height]);
  useLayoutEffect(() => {
    // Bind after layout so the transport owns the authored CSS animations.
    const stageEl=stage.current!;
    let disposed=false;
    queueMicrotask(()=>{
      if(disposed) return;
      clips.current=Array.from(stageEl.querySelectorAll("video"));
      animations.current=stageEl.getAnimations({subtree:true}).filter(a=>a instanceof CSSAnimation);
      for(const animation of animations.current) animation.pause();
      seek(stillMs===undefined ? time.current : Math.floor(stillMs));
    });
    seek(time.current * duration / previousDuration.current);
    previousDuration.current = duration;
    return ()=>{disposed=true;animations.current=[];clips.current=[];};
  },[layers,compareLayers,duration,fps,stillMs,loopStart,loopEnd]);
  useLayoutEffect(() => {
    if (!playing || stillMs!==undefined) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const current=time.current<loopStart || time.current>=loopEnd ? loopStart : time.current;
      const elapsed=Math.max(0,Math.min(100,now-last));
      seek(loopStart+(current-loopStart+elapsed*speed)%(loopEnd-loopStart));
      last = now;
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  },[playing,duration,fps,loopStart,loopEnd,speed,stillMs]);
  function artwork(view:typeof rendered) {
    return <>
      <style>{view.css}</style>
        {view.nodes.map((n,i) => {
          const Tag = n.tag as keyof JSX.IntrinsicElements;
          const media = ["img","video","audio"].includes(n.tag);
          return <Tag key={n.componentId} className={n.className} src={n.src ?? undefined}
            data-source={layout?.sources[i]} data-focused={layout && layout.sources[i]===layout.focus || undefined}
            loop={n.tag==="video" && n.loop || undefined}
            onLoadedMetadata={n.tag==="video" ? ()=>seek(time.current) : undefined}
            poster={n.poster ?? undefined} muted={media || undefined} data-draft-layer={n.name}>
            {media ? undefined : n.spatial ? <SpatialCanvas value={n.spatial}/> : n.content}
          </Tag>;
        })}
    </>;
  }
  const mainArt=useMemo(()=>artwork(rendered),[rendered,layout?.sources,layout?.focus]);
  const comparison=useMemo(()=>reference && artwork(reference),[reference]);
  function openText(event:React.MouseEvent) {
    if(!onEditText || !stage.current || !slider.current)return;
    // Hit-test the visible glyphs at the playhead, not the selected storyboard card.
    const nodes=stage.current.querySelectorAll<HTMLElement>('[data-draft-layer="Headline"],[data-draft-layer="Caption"]');
    for(const el of Array.from(nodes).reverse()){
      if(!el.textContent?.trim() || Number(getComputedStyle(el).opacity)<.1)continue;
      const range=document.createRange();
      range.selectNodeContents(el);
      const r=range.getBoundingClientRect();
      if(event.clientX>=r.left && event.clientX<=r.right && event.clientY>=r.top-4 && event.clientY<=r.bottom+4){
        onEditText(el.dataset.draftLayer==="Headline"?"title":"caption",slider.current.valueAsNumber);
        return;
      }
    }
  }
  function scrub(value:number){
    setPlaying(false);
    seek(fps ? Math.floor(value*1000/fps) : value);
    if(fps)onScrub?.(value);
  }
  function step(delta:number){
    const input=slider.current;
    if (!input)return;
    scrub(Math.min(Number(input.max),Math.max(Number(input.min),input.valueAsNumber+delta)));
  }
  const picture=<div className="shot-viewport" ref={viewport} onDoubleClick={onEditText?openText:undefined}
      onPointerDown={e=>{
        if(!layout || e.button!==0 || !e.isPrimary || (e.target as Element).closest(".pose-path"))return;
        // Alt cycles through overlapping source layers, including repeated shapes.
        const hits=document.elementsFromPoint(e.clientX,e.clientY).filter((el):el is HTMLElement=>
          el instanceof HTMLElement && el.dataset.source!==undefined && el.parentElement===stage.current &&
          parseFloat(getComputedStyle(el).opacity)>.01);
        const sources=[...new Set(hits.map(el=>Number(el.dataset.source)))];
        if(!sources.length)return;
        const index=e.altKey?(sources.indexOf(layout.focus)+1)%sources.length:0;
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        drag.current={id:e.pointerId,x:e.clientX,y:e.clientY};
        setPlaying(false);
        layout.start(sources[index]);
      }}
      onPointerMove={e=>{
        const d=drag.current;
        if(!layout || !d || d.id!==e.pointerId || !stage.current)return;
        const rect=stage.current.getBoundingClientRect();
        if(!rect.width || !rect.height)return;
        const dx=(e.clientX-d.x)*640/rect.width,dy=(e.clientY-d.y)*360/rect.height;
        layout.move(e.shiftKey && Math.abs(dx)<Math.abs(dy)?0:dx,e.shiftKey && Math.abs(dx)>=Math.abs(dy)?0:dy);
      }}
      onLostPointerCapture={()=>{drag.current=undefined;}}>
      <div className="shot-stage" ref={stage} style={{width,height,background:backdrop,filter:rendered.boardFilter??reference?.boardFilter}}>
        {mainArt}
        {overlay}
        {reference && <>
          <div className="review-reference" style={{background:backdrop,clipPath:"inset(0 "+(100-split)+"% 0 0)"}}>
            {comparison}
          </div>
          <ReviewDivider split={split} setSplit={setSplit}/>
        </>}
      </div>
    </div>;
  return <div data-playing={playing && stillMs===undefined} className={compact ? "shot-player shot-compact" : "shot-player"}>
    {monitor ? <div className="monitor-picture" style={{"--aspect":width/height} as React.CSSProperties}>{picture}</div> : picture}
    {reference && <div className="review-wipe">
      <button type="button" aria-pressed={split===100} onClick={()=>setSplit(100)}>{tr("Before")}</button>
      <button type="button" aria-label={tr("Reset comparison")} title={tr("Center the divider")} onClick={()=>setSplit(50)}>
        {tr("↔ Drag to compare")}
      </button>
      <button type="button" aria-pressed={split===0} onClick={()=>setSplit(0)}>{tr("After")}</button>
    </div>}
    {stillMs===undefined && <div className="shot-transport">
      <button type="button" aria-label={playing ? tr("Pause draft") : tr("Play draft")} onClick={()=>{
        if(playing && fps && slider.current)onScrub?.(slider.current.valueAsNumber);
        setPlaying(v=>!v);
      }}>
        <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor"><path d={playing ? "M3 2h4v12H3zm6 0h4v12H9z" : "M3 2v12l11-6z"}/></svg>
      </button>
      {monitor && fps && ([-1,1] as const).map(direction=>{
        const label=tr(direction<0?"Previous frame":"Next frame");
        return <button key={direction} type="button" className="monitor-step" aria-label={label} title={label}
          onClick={()=>step(direction)}>
          <svg width="14" height="14" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
            <path transform={direction<0?"translate(16 0) scale(-1 1)":undefined} d="M3 3v10l7-5zM11 3h1.5v10H11z"/>
          </svg>
        </button>;
      })}
      {!compact && <output ref={clock}/>}
      <input ref={slider} aria-label={tr("Scrub draft")} type="range" min={fps ? Math.round(loopStart*fps/1000) : 0} max={fps ? Math.round(loopEnd*fps/1000)-1 : duration} step={1}
        onChange={e=>scrub(e.currentTarget.valueAsNumber)}/>
      <span>{(duration/1000).toFixed(2)}s</span>
    </div>}
  </div>;
}

export function ReviewDivider({split,setSplit}:{split:number;setSplit:(value:number)=>void}) {
  const tr=useT();
  return <>
    {split>0 && split<100 && <div className="review-divider" style={{left:split+"%"}}>
      <span aria-hidden="true">‹ ›</span>
    </div>}
    <input type="range" className="review-slider" aria-label={tr("Compare versions")} aria-valuetext={split+"%"}
      min={0} max={100} value={split} onChange={e=>setSplit(e.target.valueAsNumber)}/>
  </>;
}
