import { remapCurves } from "../../motion/curves.js";
import { clips } from "../canvas/CanvasEmptyState.js";
import { ScenePoster } from "./ScenePoster.js";
import { StudioAgent } from "./StudioAgent.js";
import type { StudioToolbar } from "./StudioBar.js";
import { useT } from "../../i18n/locale.js";
import { modal, openVideo } from "./videoSession.js";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { create } from "zustand";
import { requestedPreset } from "../timeline/timingLibrary.js";
import { MotionSequence } from "./MotionSequence.js";
import { movingTrack, compileScene, frameMs, videoSizes, type VideoScript, EASING_PRESETS, type DraftTrack, type Pose, compileDraft, studies, study, type DraftResult, type MotionDraft, type MotionSpec } from "@openmotion/shared";
import { apiPost, requestError } from "../../api/client.js";
import { useProjectStore } from "../../store/projectStore.js";
import { useChatStore } from "../../store/chatStore.js";
import { useUiStore } from "../../store/uiStore.js";
import { getSelectedModel } from "./ModelSelector.js";
import { PosePath, PoseControls, insertPose } from "./PoseEditor.js";
import { DraftTiming } from "./DraftTiming.js";
import { BlendControl } from "./BlendControl.js";
import { arrangeTracks, AddLayer, LayerInspector, makeLayer, type Shape } from "./LayerInspector.js";
import { instanceCount, maxInstances, repeatTiming, videoTrackOffset, layerPrefix } from "@openmotion/shared";
import { DraftPlayer, type DraftPlayback } from "./DraftPlayer.js";
import "./draft.css";

interface Clip {
  initialTrack?:number;
  toolbar:StudioToolbar;
  script:VideoScript;
  index:number;
  onClose:()=>void;
  onApply:(doc:VideoScript)=>void;
}

export function MotionSceneEditor(clip:Clip) {
  const scene=clip.script.scenes[clip.index];
  if(scene.kind!=="motion") return null;
  const start=clip.script.scenes.slice(0,clip.index).reduce((sum,s)=>sum+s.frames,0);
  const durationMs=frameMs(start+scene.frames,clip.script.fps)-frameMs(start,clip.script.fps);
  return <Workspace entry={{clip,initialTrack:clip.initialTrack,sample:{title:scene.title,durationMs,tracks:scene.tracks}}}/>;
}

interface Entry {
  revise?:boolean;
  initialTrack?:number;
  clip?:Clip;
  prompt?: string;
  sample?: MotionDraft;
  onApplied?: () => void;
}

const studio = create<{entry: Entry | null}>(() => ({entry:null}));
export function useDraftOpen() { return studio(state => !!state.entry); }
export function openDraft(entry: Entry = {}) {
  useUiStore.getState().setIsPlaying(false);
  studio.setState({entry});
}

export function DraftStudio() {
  const entry = studio(s => s.entry);
  return entry && <Workspace entry={entry}/>;
}

type Point={draft:MotionDraft;focus:number;frame:number};
type Take = { number:number; previous?:MotionDraft; past?:Point[]; future?:Point[]; draft:MotionDraft; prompt:string; source:"model"|"local"|"study"; repaired?:boolean };

function Workspace({entry}: {entry: Entry}) {
  const tr = useT();
  const clip=entry.clip;
  const discard=useRef<HTMLDialogElement>(null);
  const transferred=modal(s=>!clip && !!s.entry?.draft);

  const playback = useRef<DraftPlayback>(null);
  const request = useRef<AbortController | null>(null);
  const [snapshot] = useState(() => useProjectStore.getState());
  const [ids] = useState(() => {
    if(clip) return [];
    const {selectedIds,lockedIds,hiddenIds,soloedId} = useUiStore.getState();
    return snapshot.components.filter(c => selectedIds.has(c.id) && !lockedIds.has(c.id) && !hiddenIds.has(c.id) &&
      (!soloedId || c.id===soloedId)).sort((a,b)=>a.orderIndex-b.orderIndex).map(c=>c.id);
  });
  const [{hiddenIds,soloedId}] = useState(() => useUiStore.getState());
  const [selection,setSelection] = useState(!entry.sample && !!ids.length);
  const targetIds = useMemo(()=>selection ? ids : [],[selection,ids]);
  const existing = selection || (entry.revise ?? (snapshot.components.length===0));
  const projectId = !clip && existing ? snapshot.projectId ?? undefined : undefined;
  const width = clip?videoSizes[clip.script.format][0]:projectId ? Number(snapshot.project?.tokens.artboardWidth)||640 : 640;
  const height = clip?videoSizes[clip.script.format][1]:projectId ? Number(snapshot.project?.tokens.artboardHeight)||360 : 360;
  const [prompt,setPrompt] = useState(entry.prompt ?? "");
  const [takes,setTakes] = useState<Take[]>(entry.sample ? [
    {number:1,draft:entry.sample, prompt:"Create the "+entry.sample.title+" motion study", source:"study"}] : []);
  const [index,setIndex] = useState(0);
  const strip=useRef<HTMLDivElement>(null);
  const alternate = useRef<{takes:Take[];index:number;focus:number}>({takes:[],index:0,focus:0});
  const [busy,setBusy] = useState<"design"|"save"|null>(null);
  const [original,setOriginal] = useState(false);
  const [error,setError] = useState("");
  const mainTrack = (shot?: MotionDraft) => {
    const pattern=shot?.tracks.findIndex(t=>t.repeat)??-1;
    return pattern>=0?pattern:Math.max(0,shot?.tracks.findIndex(t=>t.kind==="text" && (t.font ?? 0)>30) ?? 0);
  };
  const [focus,setFocus] = useState(()=>entry.initialTrack??mainTrack(entry.sample));
  const [frame,setFrame]=useState(0);
  const [scope,setScope]=useState<"take"|"track"|"pose">(clip || entry.revise?"track":"take");
  const [path,setPath]=useState(false);
  const [layout,setLayout]=useState(false);
  const startBox=useRef<DraftTrack["box"]>();
  const [compare,setCompare]=useState(false);
  const [sequencing,setSequencing]=useState(false);
  const lastEdit=useRef({field:"",at:0});
  const take = takes[index];
  const draft = take?.draft;
  const source = useUiStore(s => s.health?.provider);
  function buildPreview(shot?:MotionDraft) {
    if(clip && shot) {
      // Keep the original timeline boundaries, transitions and aspect ratio.
      const scene=clip.script.scenes[clip.index];
      if(scene.kind!=="motion") return [];
      return compileScene(clip.script,clip.index,{...scene,tracks:shot.tracks}).components;
    }
    const base = selection ? snapshot.components : [];
    const layers = shot ? compileDraft(shot,projectId ?? "preview",base,targetIds,width,height) : base;
    return selection ? layers.filter(c => !hiddenIds.has(c.id) && (!soloedId || soloedId === c.id)) : layers;
  }
  const preview=useMemo(()=>buildPreview(original?undefined:draft),[draft,original,selection]);
  const reference=useMemo(()=>compare && take?.previous ? buildPreview(take.previous) : undefined,
    [compare,take?.previous,selection]);
  const track = draft?.tracks[focus];
  const sources=useMemo(()=>{
    const map=draft?.tracks.flatMap((t,i)=>Array<number>(t.repeat?.count??1).fill(i))??[];
    return clip?[...Array<undefined>(videoTrackOffset).fill(undefined),...map]:map;
  },[draft,clip]);
  const spare=maxInstances-(draft?instanceCount(draft.tracks):0);
  const active = Math.min(frame,(track?.frames.length??1)-1);
  function resetTools() {
    setFrame(0);setPath(false);setLayout(false);setCompare(false);setScope(clip?"track":"take");
    lastEdit.current.field="";
  }

  useLayoutEffect(() => {
    if(transferred)return;
    return () => request.current?.abort();
  },[transferred]);
  useLayoutEffect(()=>{
    const selected=strip.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    const list=strip.current;
    if(!selected || !list) return;
    const bounds=list.getBoundingClientRect(),box=selected.getBoundingClientRect();
    if(box.right>bounds.right) list.scrollLeft+=box.right-bounds.right;
    else if(box.left<bounds.left) list.scrollLeft-=bounds.left-box.left;
  },[take?.number,selection,original,sequencing,transferred]);

  const close = () => {
    if(sequencing){setSequencing(false);return;}
    if(busy==="save") return;
    if (clip) { clip.onClose(); return; }
    const dirty = [...takes, ...alternate.current.takes].some(t =>
      t.source !== "study" || t.past?.length || t.previous);
    if (dirty) discard.current?.showModal();
    else studio.setState({entry:null});
  };
  function addTake(next:Omit<Take,"number">) {
    const number = (takes.at(-1)?.number ?? 0) + 1;
    const updated = [...takes,{...next,number,previous:draft,past:[],future:[]}].slice(-8);
    resetTools();
    setTakes(updated); setIndex(updated.length-1); setFocus(mainTrack(next.draft)); setOriginal(false); setError("");
  }
  function edit(next:MotionDraft,field="") {
    if(!draft || busy || original) return;
    const id=field && [selection,take.number,focus,active,field].join("/");
    const at=performance.now();
    const group=id && lastEdit.current.field===id && at-lastEdit.current.at<700;
    lastEdit.current={field:id,at};
    const past=group ? take.past : [...(take.past??[]).slice(-39),{draft,focus,frame:active}];
    setTakes(takes.map((t,i)=>i===index?{...t,draft:next,past,future:[]}:t));
    setError("");
  }
  function travel(redo:boolean) {
    if(!draft || busy || original) return;
    const past=take.past??[],future=take.future??[];
    const point=(redo?future:past).at(-1);
    if(!point) return;
    const current={draft,focus,frame:active};
    const history=redo ? {past:[...past,current],future:future.slice(0,-1)}
      : {past:past.slice(0,-1),future:[...future,current]};
    setTakes(takes.map((t,i)=>i===index?{...t,...history,draft:point.draft}:t));
    setFocus(point.focus);setFrame(point.frame);setError("");lastEdit.current.field="";
    const t=point.draft.tracks[point.focus];
    playback.current?.seek(Math.round(repeatTiming(t).scene(t.frames[point.frame][0])*point.draft.durationMs/100));
  }
  function selectPose(i:number,frames=track.frames,source=track) {
    setFrame(i);
    playback.current?.seek(Math.round(repeatTiming(source).scene(frames[i][0])*draft.durationMs/100));
  }
  function updateTrack(updated:DraftTrack,field="") {
    edit({...draft,tracks:draft.tracks.map((t,i)=>i===focus?updated:t)},field);
  }
  function addLayer(kind:Shape){
    if(!draft || selection || draft.tracks.length>=32 || !spare)return;
    const added=makeLayer(kind,draft.tracks);
    edit({...draft,tracks:[...draft.tracks,added]});
    resetTools();setFocus(draft.tracks.length);setFrame(1);setScope("track");setLayout(true);
    playback.current?.seek(Math.round(draft.durationMs*.35));
  }
  function arrange(action:"forward"|"backward"|"duplicate"|"remove"){
    if(!track || selection)return;
    const result=arrangeTracks(draft.tracks,focus,action);
    if(!result)return;
    const {tracks,next}=result;
    edit({...draft,tracks});
    setFocus(next);
    if(action==="remove")resetTools();
  }
  function updatePose(i:number,pose:Pose,field:string) {
    const frames=track.frames.slice();
    frames[i]=pose;
    selectPose(i,frames);
    updateTrack({...track,frames},field);
  }
  function alterFrames(add:boolean) {
    const position=repeatTiming(track).source(100*(playback.current?.position()??0)/draft.durationMs);
    const revised=add ? insertPose(track,position,active) : {
      frames:track.frames.filter((_,i)=>i!==active),index:Math.min(active,track.frames.length-2),
    };
    if(!revised) {setError("Move the playhead to a wider gap first.");return;}
    const next={...track,frames:revised.frames,curves:remapCurves(track,revised.frames)};
    updateTrack(next);
    selectPose(revised.index,revised.frames,next);
  }
  function changeScope(value:boolean) {
    if (value === selection) return;
    resetTools();
    const other = alternate.current;
    alternate.current = {takes,index,focus};
    setSelection(value); setTakes(other.takes); setIndex(other.index); setFocus(other.focus); setOriginal(false); setError("");
  }
  async function generate() {
    if (!prompt.trim() || busy || tooMany || invalid || original) return;
    if(directsSequence){setSequencing(true);return;}
    const controller = new AbortController();
    request.current = controller;
    setBusy("design"); setError("");
    try {
      const result = await apiPost<DraftResult>("/chat/drafts",{
        trackIndex:draft && scope!=="take"?focus:undefined,
        poseIndex:draft && scope==="pose"?active:undefined,
        projectId:entry.revise?undefined:projectId,targetIds,prompt:prompt.trim(),
        previous:clip ? {...draft,durationMs:Math.max(500,Math.min(30000,draft.durationMs))} : draft,model:getSelectedModel() ?? undefined,
      },controller.signal);
      if (controller.signal.aborted) return;
      if(clip) result.draft.durationMs=draft.durationMs;
      if(draft && JSON.stringify(result.draft)===JSON.stringify(draft)) {
        setError("No changes. Try another direction.");return;
      }
      addTake({...result,prompt:prompt.trim()});
      if(scope!=="take" && draft) {
        setScope(scope);setFocus(focus);setPath(path);
        const selected=Math.min(active,result.draft.tracks[focus].frames.length-1);
        setFrame(selected);
        if(scope==="pose" || matchMedia("(prefers-reduced-motion: reduce)").matches)
          selectPose(selected,result.draft.tracks[focus].frames,result.draft.tracks[focus]);
        else playback.current?.playFrom(0);
      }
      setPrompt("");
    } catch (e) {
      if (!controller.signal.aborted) setError(requestError(e, tr, e instanceof Error ? e.message : "Draft generation failed."));
    } finally {
      request.current=null; setBusy(null);
    }
  }
  async function apply() {
    if (!take || busy) return;
    if(clip) {clip.onApply(pending??clip.script);return;}
    const current = useProjectStore.getState();
    if (current.historyBusy || current.loading || current.projectId!==snapshot.projectId ||
      current.components!==snapshot.components || current.project!==snapshot.project ||
      targetIds.some(id => useUiStore.getState().lockedIds.has(id)) ||
      (entry.revise && !selection && current.components.some(c=>useUiStore.getState().lockedIds.has(c.id)))) {
      setError("The canvas changed. Close and reopen the draft."); return;
    }
    setBusy("save"); setError("");
    try {
      const {spec,original:before} = await apiPost<{spec:MotionSpec; original?:MotionSpec}>("/chat/drafts/apply",{
        revise:entry.revise && !selection,projectId,targetIds,prompt:take.prompt,draft,expected:projectId ? {project:snapshot.project,components:snapshot.components} : undefined,
      });
      if (before) {
        useProjectStore.setState({projectId:spec.project.id, ...before, past:[], future:[], historyError:""});
      }
      useProjectStore.getState().applySpecUpdate(spec.components,spec.project);
      const ui = useUiStore.getState();
      ui.setCanvasSize({width,height});
      if (before) ui.setSoloedId(null);
      ui.setSelectedIds(targetIds);
      ui.setRightPanelCategory("design");
      if (window.innerWidth>=1024) ui.setRightPanelTab("layers");
      if (!selection) ui.triggerFitToScreen();
      useUiStore.setState({playbackRange:null,playbackSpeed:1});
      if (!before) void useChatStore.getState().loadMessages(spec.project.id);
      requestAnimationFrame(()=> {
        if (useProjectStore.getState().projectId === spec.project.id) ui.triggerReplay();
      });
      entry.onApplied?.();
      studio.setState({entry:null});
    } catch (e) {
      setError(requestError(e, tr, e instanceof Error ? e.message : "Could not apply draft."));
      setBusy(null);
    }
  }
  const invalidText = draft?.tracks.some(t => t.kind==="text" && !t.text?.trim());
  const animated=draft?.tracks.filter(movingTrack).length??0;
  const still=draft && !animated;
  const directsSequence=animated>=2 && scope==="take" && !layerPrefix.test(prompt.trim()) && prompt.length<=1200 &&
    (!!requestedPreset(prompt) || /stagger|cascade|center out|edges in|one by one|依次|错峰|错开|逐个|从中心向外|从两侧向内|順番に|時間差|中央から外へ|両端から|순차|차례로|시차|중앙에서 바깥으로|escalonad[ao]|en cascada|uno por uno|desde el centro/i.test(prompt));
  const invalid=invalidText||still;
  const previewDuration = preview.reduce((n,c)=>Math.max(n,c.delayMs+c.durationMs*(c.iterationCount==="infinite" ? 1 : c.iterationCount)),
    original || !draft ? 500 : draft.durationMs);
  const tooMany = targetIds.length>16;
  const pending=useMemo(()=>{
    if(!clip || !draft || JSON.stringify(draft.tracks)===JSON.stringify(entry.sample?.tracks))return;
    const scenes=clip.script.scenes.slice();
    const scene=scenes[clip.index];
    if(scene.kind!=="motion")return;
    // Keep a linked headline and scene title together, leaving custom names alone.
    const old=scene.tracks.filter(t=>t.kind==="text").sort((a,b)=>(b.font??0)-(a.font??0))[0];
    const next=draft.tracks.find(t=>t.kind==="text" && t.name===old?.name);
    const text=next?.text?.trim();
    const title=old?.text===scene.title && text && text.length<=48 && !/[\r\n]/.test(text)?text:scene.title;
    scenes[clip.index]={...scene,tracks:draft.tracks,title};
    return {...clip.script,scenes};
  },[clip,draft,entry.sample]);
  if(transferred)return null;
  const content=<>
    {sequencing && draft ? <MotionSequence draft={draft} layers={preview} render={buildPreview}
      width={width} height={height} fps={clip?.script.fps}
      background={projectId? String(snapshot.project?.tokens.artboardBackground??""):undefined}
      initial={directsSequence?prompt:""} close={()=>setSequencing(false)}
      accept={(next,description,origin)=>{
        addTake({draft:next,prompt:description,source:origin});
        setFocus(focus);setFrame(active);setSequencing(false);
        if(directsSequence) setPrompt("");
      }}/> : <>
    {clip ? clip.toolbar({index:clip.index,locked:!!busy || !!invalid,pending,
      undo:take?.past?.length && !original?()=>travel(false):undefined,
      redo:take?.future?.length && !original?()=>travel(true):undefined}) : <header>
      <strong><span>✦</span> {tr("Motion drafts")}</strong>
      {!!ids.length && <div className="draft-modes">
        <button aria-pressed={!selection} disabled={!!busy} onClick={()=>changeScope(false)}>{entry.revise?tr("Source layers"):snapshot.components.length ? tr("New project") : tr("New scene")}</button>
        {!!ids.length && <button aria-pressed={selection} disabled={!!busy} onClick={()=>changeScope(true)}>{tr("Selection ·")} {ids.length}</button>}
      </div>}
      <button className="draft-close" aria-label={tr("Close draft")} disabled={busy==="save"} onClick={close}>×</button>
    </header>}
    <div className="draft-body">
      <section>
        <div className="take-strip" ref={strip}>
          {takes.map((t,i)=><button key={t.number} title={t.prompt} aria-pressed={index===i && !original}
            disabled={!!busy} onClick={()=>{resetTools();setOriginal(false);setIndex(i);setFocus(mainTrack(t.draft));setError("");}}>{tr("Take")} {t.number}</button>)}
          {selection && <button disabled={!!busy} onClick={()=>{resetTools();setOriginal(true);}} aria-pressed={original || !draft}>{tr("Original")}</button>}
          {!selection && !draft && <span>{tr("Choose a starting point")}</span>}
          {draft && !selection && !original &&
            <AddLayer disabled={!!busy || draft.tracks.length>=32 || !spare} add={addLayer}/>}
          {animated>=2 && !original && <button className="sequence-launch" disabled={!!busy || invalid}
            title={tr("Arrange start times across tracks")} onClick={()=>setSequencing(true)}>{tr("≋ Sequence")}</button>}
          {take && !original && <button type="button" disabled={!!busy} title={tr("Keep this take and edit a copy")}
            onClick={()=>{addTake({...take});setFocus(focus);}}>{tr("+ Duplicate")}</button>}
        </div>
        {preview.length ? <DraftPlayer layers={preview} fps={clip?.script.fps} compareLayers={reference}
          layout={layout && !selection && !busy && !original && !compare && track ? {
            sources,focus,
            start:i=>{
              startBox.current=draft.tracks[i].box;
              lastEdit.current.field="";
              if(i!==focus){setFocus(i);setFrame(0);}
              setScope("track");
            },
            move:(dx,dy)=>{
              if(!startBox.current)return;
              const [x,y,w,h]=startBox.current;
              const clamp=(n:number)=>Math.max(-1600,Math.min(1600,Math.round(n*10)/10));
              updateTrack({...track,box:[clamp(x+dx),clamp(y+dy),w,h]},"layout");
            },
          }:undefined}
          overlay={path && !compare && !selection && track && !original && !busy ?
            <PosePath ratio={width/height} track={track} active={active} onSelect={selectPose} onEdit={updatePose}/> : undefined} width={width} height={height}
          background={projectId ? String(snapshot.project?.tokens.artboardBackground ?? "") : undefined}
          playback={playback} duration={previewDuration}/> :
          <div className="draft-choices">{studies.map((name,i)=>
            <button key={name} data-study={name} disabled={!!busy} onClick={()=>addTake({draft:study(name),prompt:"Create the "+name+" motion study",source:"study"})}>
              <ScenePoster scene={clips[i].scenes[0]} script={clips[i]} index={0}/>
              <span>{tr(name)}</span>↗
            </button>)}</div>}
        {draft && track && !original && <fieldset className="pose-panel" disabled={!!busy}>
          <div className="pose-actions">
            <strong title={track.name}>{track.name}</strong>
            {!selection && <button type="button" className="layout-toggle" aria-pressed={layout}
              title={tr("Drag a layer to move it. Alt-click to cycle overlaps.")}
              onClick={()=>{setLayout(!layout);setPath(false);setCompare(false);
                if(!layout)playback.current?.seek(playback.current.position());}}>{tr("Move")}</button>}
            {!selection && <button type="button" aria-pressed={path && !compare} onClick={()=>{
              setPath(!path||compare);setLayout(false);setCompare(false);if(!path||compare) selectPose(active);
            }}>{tr("Path")}</button>}
            {take.previous && <button type="button" aria-pressed={compare}
              onClick={()=>{setCompare(!compare);setPath(false);setLayout(false);}}>{tr("Compare")}</button>}
            {!clip && <>
              <button type="button" aria-label={tr("Undo motion edit")} title={tr("Undo")} disabled={!take.past?.length} onClick={()=>travel(false)}>↶</button>
              <button type="button" aria-label={tr("Redo motion edit")} title={tr("Redo")} disabled={!take.future?.length} onClick={()=>travel(true)}>↷</button>
            </>}
          </div>
          <DraftTiming key={String(selection)+"-"+take.number+"-"+focus} track={track} duration={draft.durationMs}
            active={active} setActive={setFrame} onSeek={ms=>playback.current?.seek(ms)}
            onChange={value=>updateTrack(value,"time")}/>
          <PoseControls track={track} active={active} onEdit={updatePose}/>
          <div className="pose-actions">
            <button disabled={active===0} aria-label={tr("Previous keyframe")} onClick={()=>selectPose(active-1)}>‹</button>
            <small>{tr("Keyframe")} {active+1} / {track.frames.length}</small>
            <button disabled={active===track.frames.length-1} aria-label={tr("Next keyframe")} onClick={()=>selectPose(active+1)}>›</button>
            <button className="pose-insert" disabled={track.frames.length>=16} onClick={()=>alterFrames(true)}>{tr("＋ Insert")}</button>
            <button disabled={track.frames.length<=2} onClick={()=>alterFrames(false)}>{tr("Remove")}</button>
          </div>
        </fieldset>}
        <div className="draft-foot">
          <span>{width} × {height}</span>
          <span>{preview.length} {preview.length===1 ? tr("layer") : tr("layers")}</span>
          <span>{preview.reduce((n,c)=>n+c.keyframes.length,0)} {tr("keyframes")}</span>
        </div>
      </section>
      <aside>
        <StudioAgent title={tr("Animate")} busy={!!busy || original} edit={setPrompt}
          target={scope!=="take" && track?track.name:draft?.title ?? (selection?tr("Selection ·")+" "+ids.length:tr("New scene"))}>
        <form onSubmit={e=>{ e.preventDefault(); void generate(); }}>
          <label htmlFor="draft-prompt">{take ? tr("Direct motion") : tr("Creative direction")}</label>
          {take && <div className="motion-scope" role="group" aria-label={tr("Agent edit scope")}>
            {(["take","track","pose"] as const).filter(key=>!clip || key!=="take").map(key=><button key={key} type="button" disabled={!!busy||original}
              aria-pressed={scope===key} onClick={()=>{setScope(key);if(key==="pose")selectPose(active);}}>
              {key==="take"?tr("Full take"):key==="track"?tr("Track"):tr("Key")+" "+(active+1)}
            </button>)}
          </div>}
          <textarea id="draft-prompt" maxLength={2400} value={prompt} disabled={!!busy||original}
            onChange={e=>{
              setPrompt(e.target.value);
              if(track && !selection && layerPrefix.test(e.target.value.trim()))setScope("track");
            }}
            placeholder={scope==="pose"?tr("X 24, Y -18, scale 1.1, opacity 90%"):scope==="track"?
            (selection?tr("Reverse and smooth this motion…"):tr("Layer: Echo 8 + Glow 6")):selection ? tr("Stagger a soft rise across the selection…") : draft ? tr("Make it slower with a blue glow…") : tr("A 4s orange orbital title, “NOVA”")}/>
          <div className="draft-presets">{(scope==="pose"?["Y -32","Scale 1.2","Opacity 60%"]:scope==="track"?
            selection?["Pulse","Reverse","Smooth"]:["Pulse","Reverse","Radial","Echo","Glow"]:
            selection ? ["Bounce","Spin","Pulse"] : draft ? ["Faster","Slower","Blue"] : studies).map(label=>{
            const example=label==="Radial"?tr("Layer: Radial 12 radius 90"):label==="Echo"?tr("Layer: Echo 8 + Glow 6"):
              label==="Glow"?tr("Layer: Glow #72D9FF 8"):label;
            return <button type="button" key={label} title={example} disabled={!!busy || original}
              onClick={e=>{setPrompt(example);e.currentTarget.form?.querySelector("textarea")?.focus();}}>{tr(label)}</button>;
          })}</div>
          <div className="draft-submit">
            <small>{take?.source==="model" ? (take.repaired ? tr("AI · repaired") : tr("AI model")) : source==="mock" || take?.source==="local" ? tr("Local studies") : getSelectedModel() || tr("Auto model")}</small>
            {busy==="design" ? <button key="cancel" type="button" onClick={e=>{ e.preventDefault(); request.current?.abort(); }}>{tr("Cancel")}</button> :
              <button key="generate" type="submit" disabled={!!busy || !prompt.trim() || tooMany || invalid || original}>{directsSequence?tr("Sequence"):take ? tr("Refine") : tr("Generate")} ↵</button>}
          </div>
        </form>
        {!take && source==="mock" && <small>{selection ? tr("Local motion presets with editable timing.") : tr("Local mode · Choose a study, title in quotes, color and duration. Connect a model in Settings for custom scenes.")}</small>}
        {busy==="design" && <div role="status" className="draft-running">{tr("Composing and checking motion…")}</div>}
        </StudioAgent>
        {still && <p role="alert">{tr("Keep at least one track moving.")}</p>}
        {invalidText && <p role="alert">{tr("Enter text for the empty text layer.")}</p>}
        {tooMany && <p role="alert">{tr("Select up to 16 unlocked layers.")}</p>}
        {error && <p role="alert">{error}</p>}
        {draft && track && <fieldset disabled={!!busy || original}>
          <legend>{draft.title}</legend>
          <label>{tr("Duration")} <output>{(draft.durationMs/1000).toFixed(2)}s</output></label>
          {!clip && <input type="range" min={500} max={Math.max(10000,draft.durationMs)} step={50} value={draft.durationMs} aria-label={tr("Draft duration")}
            onChange={e=>edit({...draft,durationMs:e.target.valueAsNumber},"duration")}/>}
          <label>{tr("Track")} <select aria-label={tr("Draft track")} value={focus} onChange={e=>{
            const i=Number(e.target.value);
            setFocus(i);setFrame(0);if(scope==="pose"||path)selectPose(0,draft.tracks[i].frames,draft.tracks[i]);
          }}>
            {draft.tracks.map((t,i)=><option key={i} value={i}>{t.name}{t.repeat?" ×"+t.repeat.count:""}</option>)}
          </select></label>
          {!selection && <div className="track-order">
            <output>{focus+1} / {draft.tracks.length}</output>
            <button type="button" aria-label={tr("Send backward")} title={tr("Send backward")} disabled={!focus} onClick={()=>arrange("backward")}>↓</button>
            <button type="button" aria-label={tr("Bring forward")} title={tr("Bring forward")} disabled={focus===draft.tracks.length-1} onClick={()=>arrange("forward")}>↑</button>
            <button type="button" disabled={draft.tracks.length>=32 || spare<instanceCount([track])} onClick={()=>arrange("duplicate")}>{tr("Duplicate")}</button>
            <button type="button" disabled={draft.tracks.length===1 || (movingTrack(track) && animated===1)}
              onClick={()=>arrange("remove")}>{tr("Remove")}</button>
          </div>}
          <LayerInspector track={track} tracks={draft.tracks} change={updateTrack}>
          {track.kind==="text" && <label>{tr("Text")} <input className="track-text" aria-label={tr("Track text")} value={track.text} maxLength={84}
            onChange={e=>updateTrack({...track,text:e.target.value},"text")}/></label>}
          <label>{tr("Easing")} <select aria-label={tr("Draft easing")} value={track.ease} onChange={e=>{
            const ease = e.target.value as typeof track.ease;
            updateTrack({...track,ease,curves:undefined});
          }}>{EASING_PRESETS.map(value=>
            <option key={value}>{value}</option>)}</select></label>
          {!selection && track.color && <>
            <BlendControl value={track.blend} change={blend=>updateTrack({...track,blend})}/>
            <div className="track-colors">
              <label>{tr("Color")} <input aria-label={tr("Track color")} type="color" value={track.color}
                onChange={e=>updateTrack({...track,color:e.target.value},"color")}/></label>
              {track.kind!=="text" && <label>{tr("Accent")} <input aria-label={tr("Accent")} type="color" value={track.accent??track.color}
                onChange={e=>updateTrack({...track,accent:e.target.value},"accent")}/></label>}
            </div>
          </>}
          </LayerInspector>
        </fieldset>}
        <div className="draft-commit">
          {clip && pending && <button className="clip-cancel" onClick={close}>{tr("Cancel")}</button>}
          {selection && <small>{tr("Replaces timing on {n} unlocked layers.",{n:ids.length})}</small>}
          <button disabled={!draft || !!busy || original || invalid} onClick={()=>void apply()}>
            {busy==="save" ? tr("Saving…") : clip ? tr("Apply to scene") : selection ? tr("Apply motion") : entry.revise?tr("Update layers"):projectId ? tr("Add to canvas") : tr("Create project")} →
          </button>
          {!clip && !selection && draft && <button className="send-video" disabled={!!busy || invalid}
            onClick={()=>openVideo("",draft,()=>{entry.onApplied?.();studio.setState({entry:null});})}>{tr("Use in video ↗")}</button>}
        </div>
      </aside>
    </div>
    </>}
  </>;
  function keys(e:React.KeyboardEvent) {
    if(clip && !sequencing)return;
    e.stopPropagation();
    if(!sequencing && (e.metaKey || e.ctrlKey) && e.key.toLowerCase()==="z" &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)){
      e.preventDefault();travel(e.shiftKey);
    }
  }
  if(clip)return <div className="clip-workspace" onKeyDown={keys}>{content}</div>;
  return <section className="draft-studio motion-workspace" aria-label={sequencing?tr("Sequence motion"):tr("Motion drafts")}
    onKeyDown={keys}>
    <dialog className="discard-script" ref={discard} aria-label={tr("Discard unsaved changes?")}>
      <strong>{tr("Discard unsaved changes?")}</strong>
      <div className="mt-4">
        <button onClick={()=>discard.current?.close()}>{tr("Keep editing")}</button>
        <button onClick={()=>studio.setState({entry:null})}>{tr("Discard")}</button>
      </div>
    </dialog>
    {content}
  </section>;
}
