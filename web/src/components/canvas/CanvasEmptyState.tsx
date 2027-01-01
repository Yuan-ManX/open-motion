import { beginEdit, scenePlayer, sceneTime, selectPose, trackLayout } from "../../store/sceneEdit.js";
import { useLayoutEffect, useMemo, useState } from "react";
import { compileScene, spatialStudy, studies, study, studyColors, type VideoScript } from "@openmotion/shared";
import { useT } from "../../i18n/locale.js";
import { requestError } from "../../api/client.js";
import { useChatStore } from "../../store/chatStore.js";
import { ensureCanvasProject, useProjectStore } from "../../store/projectStore.js";
import { useUiStore } from "../../store/uiStore.js";
import { DraftPlayer } from "../chat/DraftPlayer.js";
import { ScenePoster } from "../chat/ScenePoster.js";
import type { Shape } from "./InsertTools.js";

const shapes = [
  ["text", "Text", "M3 7V4h14v3m-7-3v12m-3 0h6"],
  ["rectangle", "Rectangle", "M3 4h14v12H3z"],
  ["circle", "Circle", "M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0"],
] as const;

export function CanvasEmptyState({insert}: {insert: (shape: Shape) => Promise<void>}) {
  const tr = useT();
  const [busy, setBusy] = useState(false);
  async function add(shape: Shape) {
    useUiStore.setState({studyPreview:null});
    setBusy(true);
    try {
      await insert(shape);
    } catch {
      useProjectStore.setState({historyError: tr("Could not insert layer.")});
    } finally {
      setBusy(false);
    }
  }
  return <div className="empty-layer-actions" role="group" aria-label={tr("Add layer")}
    onMouseDown={event=>event.stopPropagation()}>
    {shapes.map(([id,label,path])=>
      <button key={id} disabled={busy} onClick={()=>void add(id)}>
        <svg width="17" height="17" viewBox="0 0 20 20" fill="none" stroke="currentColor"
          strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path}/></svg>
        {tr(label)}
      </button>)}
  </div>;
}

export function StudyPreview({clip}: {clip:VideoScript}) {
  const playback=scenePlayer;
  const movie=useMemo(()=>compileScene(clip,0,clip.scenes[0]),[clip]);
  const sources=useMemo(()=>trackLayout(clip.scenes[0]),[clip]);
  useLayoutEffect(()=>{
    // Begin on a readable pose rather than an empty entrance frame.
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) playback.current?.seek(movie.durationMs*.68);
    else playback.current?.playFrom(movie.durationMs*.27);
  },[movie]);
  return <div className="study-preview" onMouseDown={event=>event.stopPropagation()}>
    <DraftPlayer monitor playback={playback} width={movie.width} height={movie.height}
      layout={sources.length ? {sources,focus:-1,start:track=>{
        const frame=Math.floor((playback.current?.position()??0)*clip.fps/1000);
        sceneTime.setState({frame});
        if(beginEdit({script:clip,index:0}))selectPose(track);
      },move:()=>{}} : undefined}
      duration={movie.durationMs} layers={movie.components} fps={clip.fps}
      onFrame={frame=>{if(sceneTime.getState().frame!==frame)sceneTime.setState({frame});}}/>
  </div>;
}

export function StudyControls({clip,insert}: {clip:VideoScript;insert:(shape:Shape)=>Promise<void>}) {
  const tr=useT();
  return (
    <div className="study-controls">
      <strong>{tr("Live Preview")} · {tr(clip.title)}</strong>
      <button className="edit-study" onClick={()=>void openStudy(clip,tr)}>{tr("Edit layers")} ↗</button>
      <button onClick={()=>useUiStore.setState({studyPreview:null})}>{tr("Blank canvas")}</button>
      <CanvasEmptyState insert={insert}/>
    </div>
  );
}

// Compile the same scene for both the thumbnail and its editable project.
function studyScript(name: typeof studies[number]): VideoScript {
  const draft = study(name);
  return {
    title: name, fps: 30, format: "16:9",
    scenes: [{ kind: "motion", title: name, caption: "", accent: studyColors[name],
      frames: Math.round(draft.durationMs * .03), tracks: draft.tracks }],
  };
}

export const clips = [...studies.map(studyScript), spatialStudy];

async function openStudy(script: VideoScript, tr: ReturnType<typeof useT>) {
  const state = useProjectStore.getState();
  if (state.loading || state.projectId || useChatStore.getState().isStreaming) return;
  try {
    await ensureCanvasProject(script);
  } catch (error) {
    if (!useProjectStore.getState().projectId) {
      useProjectStore.setState({historyError:requestError(error,tr,tr("Could not create project."))});
    }
  }
}

export function StarterClips() {
  const tr = useT();
  const selected = useUiStore(s => s.studyPreview);
  const loading = useProjectStore(s => s.loading);
  const running = useChatStore(s => s.isStreaming);
  return <div className="starter-clips" role="group" aria-label={tr("Motion studies")}>
    {clips.map(script => {
      const scene = script.scenes[0];
      const label = tr(scene.kind === "spatial" ? "3D stage" : script.title);
      const active = selected===script.title;
      return <div key={script.title} className="starter-item" data-active={active}>
        <button type="button" disabled={loading || running} className="starter-open"
          title={tr("Open {name} as a project", {name:label})}
          onClick={()=>void openStudy(script,tr)}>
          <ScenePoster script={script} scene={scene} index={0}/>
          <span className="clip-name">{label}<small>{scene.frames/script.fps}s</small></span>
        </button>
        <button type="button" disabled={loading || running} className="starter-preview"
          aria-pressed={active} title={tr("Preview {name}",{name:label})} aria-label={tr("Preview {name}",{name:label})}
          onClick={()=>useUiStore.setState({studyPreview:active?null:script.title})}>
          <svg width="13" height="13" viewBox="0 0 16 16" fill="currentColor" aria-hidden>
            <path d={active?"M4 4h8v8H4z":"M4 2l10 6-10 6z"}/>
          </svg>
        </button>
      </div>;
    })}
  </div>;
}
