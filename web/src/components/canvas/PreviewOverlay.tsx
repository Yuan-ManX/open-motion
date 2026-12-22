import "../../styles/screen.css";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { previewTiming, type MotionProject } from "@openmotion/shared";
import { exportHtml } from "../../api/endpoints.js";
import { useT } from "../../i18n/locale.js";
import { saveProjectPoster, useProjectStore } from "../../store/projectStore.js";
import { useUiStore } from "../../store/uiStore.js";
import { DraftPlayer, type DraftPlayback } from "../chat/DraftPlayer.js";

export function PreviewOverlay() {
  const open = useUiStore(s=>s.previewOpen);
  const project = useProjectStore(s=>s.project);
  return open && project ? <Screening key={project.id} project={project}/> : null;
}

function Screening({project}:{project:MotionProject}) {
  const tr=useT();
  const dialog=useRef<HTMLDialogElement>(null);
  const player=useRef<DraftPlayback>(null);
  const displayed=useRef(0);
  const components=useProjectStore(s=>s.components);
  const busy=useProjectStore(s=>s.loading || s.historyBusy);
  const size=useUiStore(s=>s.canvasSize);
  const speed=useUiStore(s=>s.playbackSpeed);
  const close=()=>useUiStore.getState().setPreviewOpen(false);
  const timing=useMemo(()=>previewTiming(components,project),[components,project]);
  const requested=useUiStore(s=>s.previewPosterMs);
  const [compare,setCompare]=useState(()=>requested!==undefined || matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [pin,setPin]=useState<number|undefined>(requested ??
    (typeof project.tokens.reducedMotionPosterMs==="number" ? timing.poster : undefined));
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const poster=timing.sample(pin ?? timing.automatic);
  const changed=poster!==timing.poster || (pin===undefined && project.tokens.reducedMotionPosterMs!==undefined);
  const hasMedia=components.some(c=>c.style._tag==="video" || c.style._tag==="audio");
  const label=timing.fps ? "F"+String(Math.round(poster*timing.fps/1000)).padStart(3,"0") : poster+" ms";
  const view={layers:components,width:size.width,height:size.height,duration:timing.duration,
    background:String(project.tokens.artboardBackground || ""),fps:timing.fps};
  useLayoutEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  useLayoutEffect(()=>{
    const preference=matchMedia("(prefers-reduced-motion: reduce)");
    const pause=()=>{
      if(preference.matches){
        setCompare(true);
        player.current?.seek(Math.floor(timing.sample(requested??timing.poster)));
      }
    };
    if(requested!==undefined) player.current?.seek(Math.floor(timing.sample(requested)));
    else pause();
    preference.addEventListener("change",pause);
    return ()=>{
      preference.removeEventListener("change",pause);
    };
  },[timing,requested]);

  async function savePoster(){
    setError("");
    if(!await saveProjectPoster(project,components,pin===undefined ? undefined : poster)) {
      setError(tr("Could not save the frame. Reopen the project."));
    }
  }

  async function download(){
    setSaving(true);
    setError("");
    try {
      const {html}=await exportHtml(project.id,poster);
      const url=URL.createObjectURL(new Blob([html],{type:"text/html"}));
      const link=document.createElement("a");
      link.href=url;
      link.download="openmotion-"+Math.round(poster)+"ms.html";
      link.click();
      window.setTimeout(()=>URL.revokeObjectURL(url),30000);
    } catch {
      setError(tr("HTML export failed. Try again."));
    } finally {
      setSaving(false);
    }
  }

  return <dialog ref={dialog} className="motion-screen" aria-label={tr("Preview Mode")}
    onCancel={close} onKeyDown={e=>e.stopPropagation()}>
    <header>
      <strong>{project.name}</strong><span>{size.width} × {size.height} · {speed}×</span>
      <button aria-pressed={compare} onClick={()=>setCompare(!compare)}>{tr("Reduced motion")}</button>
      <button onClick={close} aria-label={tr("Close fullscreen preview")} title={tr("Close preview (Esc)")}>✕</button>
    </header>
    <div className="screen-views" data-compare={compare}>
      <section>
        <div><strong>{tr("Original")}</strong>
          <button aria-label={tr("Replay animation")} onClick={()=>player.current?.playFrom(0)}>↻ {tr("Replay")}</button>
        </div>
        <DraftPlayer {...view} playback={player} speed={speed} onTime={ms=>{displayed.current=ms;}}/>
      </section>
      {compare && <section>
        <div><strong>{tr("Reduced motion")}</strong><output>{label}</output>
          <button onClick={()=>player.current?.seek(Math.floor(poster))}>{tr("Go to frame")}</button></div>
        <DraftPlayer {...view} stillMs={poster}/>
        <div className="screen-picker">
          <button onClick={()=>{
            const ms=timing.sample(displayed.current);
            player.current?.seek(Math.floor(ms));
            setPin(ms);
          }}>{tr("Use current frame")}</button>
          <button disabled={pin===undefined} onClick={()=>{setPin(undefined);setError("");}}>{tr("Reset")}</button>
        </div>
      </section>}
    </div>
    {compare && <footer>
      <span role="status">{error || tr(hasMedia ? "Only layer animations are frozen. Media playback is separate."
        : "HTML shows this frame when reduced motion is enabled.")}</span>
      <button disabled={!changed || busy || saving} onClick={savePoster}>{tr("Save to project")}</button>
      <button className="motion-primary" disabled={busy || saving || !components.length} onClick={download}>
        {saving?tr("Saving…"):tr("Export HTML")} ↓
      </button>
    </footer>}
  </dialog>;
}
