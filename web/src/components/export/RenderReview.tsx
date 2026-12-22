import { FrameNotes } from "./FrameNotes.js";
import { useFrameNotes } from "./reviewNotes.js";
import { useLayoutEffect, useRef, useState } from "react";
import { videoFrameCount, type MotionComponent } from "@openmotion/shared";
import { useT } from "../../i18n/locale.js";
import { DraftPlayer, ReviewDivider, type DraftPlayback } from "../chat/DraftPlayer.js";

export interface RenderSource {
  reviewId:string;
  url: string;
  filename: string;
  format: "mp4" | "webm" | "gif";
  width: number;
  height: number;
  fps: number;
  size: { width: number; height: number };
  layers: MotionComponent[];
  duration: number;
  background: string;
}

export function RenderReview({ source, close }: { source: RenderSource; close: () => void }) {
  const tr = useT();
  const { fps, width, height, duration } = source;
  const last = videoFrameCount(duration, fps) - 1;
  const review=useFrameNotes(source.reviewId,last);
  const [showNotes,setShowNotes]=useState(false);
  const [include,setInclude]=useState(false);
  const openNotes=review.notes.filter(n=>!n.resolved);
  const dialog = useRef<HTMLDialogElement>(null);
  const player = useRef<DraftPlayback>(null);
  const output = useRef<HTMLVideoElement>(null);
  const exporting = useRef<AbortController>();
  const [offline, setOffline] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [seeking, setSeeking] = useState(false);
  const [frame, setFrame] = useState(0);
  const [wipe, setWipe] = useState(false);
  const [split, setSplit] = useState(50);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [playing, setPlaying] = useState(false);

  function display(index: number) {
    const current = Math.max(0, Math.min(last, index));
    player.current?.seek(current * 1000 / fps);
    setFrame(current);
  }

  function seek(index: number) {
    const video = output.current!;
    video.pause();
    const current = Math.max(0, Math.min(last, index));
    // Seek inside the frame to allow for rounded time stamps in the container.
    video.currentTime = Math.min((current + 0.1) / fps, video.duration);
    display(current);
  }

  useLayoutEffect(() => {
    const modal = dialog.current!;
    modal.showModal();
    return () => { exporting.current?.abort(); modal.close(); };
  }, []);

  useLayoutEffect(() => {
    if (!playing) return;
    const video = output.current!;
    let id: number;
    // Follow decoded frames, including when the browser drops a frame.
    if (typeof video.requestVideoFrameCallback === "function") {
      const sample: VideoFrameRequestCallback = (_, metadata) => {
        if (video.paused) return;
        display(Math.round(metadata.mediaTime * fps));
        id = video.requestVideoFrameCallback(sample);
      };
      id = video.requestVideoFrameCallback(sample);
      return () => video.cancelVideoFrameCallback(id);
    }
    const tick = () => {
      if (video.paused) return;
      display(Math.floor(video.currentTime * fps));
      id = requestAnimationFrame(tick);
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [playing, fps, last]);

  useLayoutEffect(() => {
    if (ready || failed) return;
    const timer = window.setTimeout(() => setFailed(true), 15000);
    return () => window.clearTimeout(timer);
  }, [ready, failed]);

  async function saveOffline() {
    const video = output.current;
    if (!video || saving || playing || video.seeking) return;
    const job = new AbortController();
    exporting.current = job;
    setSaving(true);
    setMessage("");
    try {
      const { downloadReview } = await import("./offlineReview.js");
      if (job.signal.aborted) return;
      if (video.seeking || !video.paused || Math.min(last, Math.floor(video.currentTime * fps)) !== frame) {
        setMessage("Pause at the frame you want to share.");
        return;
      }
      if (!await downloadReview(source, video, frame, tr, job.signal, include?openNotes:[])) {
        setMessage("Video exceeds 32 MB. Download the video instead.");
      }
    } catch {
      if (!job.signal.aborted) setMessage("Could not create the review. Try again.");
    } finally {
      if (!job.signal.aborted) setSaving(false);
    }
  }

  const disabled = !ready || failed;
  return <dialog ref={dialog} className="motion-screen render-review" aria-label={tr("Compare export")}
    onKeyDown={event => {
      event.stopPropagation();
      if (disabled || event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        event.preventDefault();
        seek(frame + (event.key === "ArrowLeft" ? -1 : 1));
      }
    }} onCancel={close}>
    <header>
      <strong>{tr("Compare export")}</strong>
      <span>{width} × {height} · {fps} fps · {source.format.toUpperCase()}</span>
      <button type="button" className="notes-toggle" disabled={disabled} aria-pressed={showNotes}
        onClick={()=>{if(!showNotes)seek(frame);setShowNotes(!showNotes);}}>
        {tr("Frame notes")} · {openNotes.length}
      </button>
      <button type="button" disabled={disabled} aria-expanded={offline} className="offline-toggle"
        onClick={() => {
          if (!offline && playing) seek(frame);
          setInclude(false);
          setMessage("");
          setOffline(!offline);
        }}>{tr("Offline review")}</button>
      <button type="button" disabled={disabled} aria-pressed={wipe}
        onClick={() => { setSplit(50); setWipe(!wipe); }}>{tr("Split view")}</button>
      <button type="button" aria-label={tr("Close")} onClick={close}>×</button>
    </header>
    {offline && !failed && <div className="offline-actions">
      <p role="status">{tr(message || (playing ? "Pause at the frame you want to share." :
        "Includes the full video, audio if present, and this reference frame. Video limit: 32 MB."))}</p>
      {openNotes.length>0 && <label><input type="checkbox" checked={include} disabled={saving}
        onChange={e=>setInclude(e.target.checked)}/> {tr("Include open notes")} ({openNotes.length})</label>}
      <button type="button" disabled={disabled || saving || playing || seeking} onClick={saveOffline}>
        {saving ? tr("Exporting…") : tr("Save HTML")} · F{String(frame).padStart(3,"0")} ↓
      </button>
    </div>}
    <div className="review-workspace" data-notes={showNotes && !failed}>
    <div className="screen-views" data-compare={!wipe} data-wipe={wipe}>
      <section>
        <div><strong>{tr("Canvas at export")}</strong><output>{(frame / fps).toFixed(3)} s</output></div>
        <div className="render-board">
          <div style={{ width: "min(100cqw, " + 100 * width / height + "cqh)", aspectRatio: width / height }}>
            <DraftPlayer {...source.size} layers={source.layers} background={source.background}
              playback={player} duration={duration} stillMs={0}/>
          </div>
        </div>
      </section>
      <section>
        <div><strong>{source.format.toUpperCase()}</strong>{!wipe && <output>{width} × {height} · {fps} fps</output>}</div>
        {failed ? <p role="alert">{tr("Playback unavailable. Download the file to view it.")}</p> :
          <video style={wipe ? {clipPath:"inset(0 0 0 "+split+"%)"} : undefined}
            ref={output} src={source.url} muted playsInline preload="auto"
            onSeeking={() => { setSeeking(true); setMessage(""); }} onSeeked={() => setSeeking(false)}
            onLoadedData={() => setReady(true)} onError={() => { setWipe(false); setPlaying(false); setFailed(true); }}
            onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
            onEnded={() => display(last)}/>}
      </section>
      {wipe && <div className="render-wipe">
        <ReviewDivider split={split} setSplit={setSplit}/>
      </div>}
    </div>
    <FrameNotes review={review} frame={frame} seek={seek}/>
    </div>
    <footer>
      <button type="button" aria-label={tr("Previous frame")}
        onClick={() => seek(frame - 1)} disabled={disabled || frame === 0}>‹</button>
      <button type="button" className="motion-primary" disabled={disabled}
        aria-label={playing ? tr("Pause") : tr("Play")} onClick={() => {
          const video = output.current!;
          if (!video.paused) return seek(frame);
          if (frame === last) seek(0);
          video.play().catch(error => { if (error.name !== "AbortError") { setWipe(false); setFailed(true); } });
        }}>{playing ? "Ⅱ" : "▶"}</button>
      <button type="button" aria-label={tr("Next frame")} disabled={disabled || frame === last}
        onClick={() => seek(frame + 1)}>›</button>
      <div className="review-range">
        {review.notes.length>0 && <div className="note-ticks">
          {[...new Set(review.notes.map(n=>n.frame))].sort((a,b)=>a-b).map(f=>
            <button type="button" disabled={disabled} key={f} style={{left:100*f/Math.max(last,1)+"%"}}
              title={"F"+f} aria-label={tr("Go to frame")+" "+f} onClick={()=>{seek(f);setShowNotes(true);}}/>
          )}
        </div>}
        <input aria-label={tr("Review frame")} type="range" disabled={disabled} min={0} max={last}
          value={frame} onChange={event => seek(event.target.valueAsNumber)} />
      </div>
      <output>F{String(frame).padStart(3, "0")} / {last}</output>
      <a href={source.url} download={source.filename}>{tr("Download")} ↓</a>
    </footer>
  </dialog>;
}
