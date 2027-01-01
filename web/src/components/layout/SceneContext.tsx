import { beginEdit, canRevise, sceneTime, selectPose, setLayerScope, useSceneEdit, type Source } from "../../store/sceneEdit.js";
import { clips } from "../canvas/CanvasEmptyState.js";
import { useMemo } from "react";
import { VideoScriptSchema, type VideoScript, videoFrames, matchesDraftSource, readDraftSource, sourceTrack, videoTrackOffset } from "@openmotion/shared";
import { useT } from "../../i18n/locale.js";
import { useProjectStore } from "../../store/projectStore.js";
import { useUiStore } from "../../store/uiStore.js";
import { useChatStore } from "../../store/chatStore.js";
import { openDraft } from "../chat/DraftStudio.js";
import { addMotionScene, openVideoAt, openVideoScene, openSceneTool, openSpatial } from "../chat/videoSession.js";
import { StudioTools } from "../chat/StudioBar.js";

// The header, inspector, palette and Agent all read the same immutable source.
const sources = new WeakMap<object, VideoScript | undefined>();
function readSource(tokens?:{videoSource?:unknown}){
  if(!tokens || typeof tokens.videoSource!=="string")return;
  if(!sources.has(tokens)){
    try {sources.set(tokens,VideoScriptSchema.parse(JSON.parse(tokens.videoSource)));}
    catch {sources.set(tokens,undefined);}
  }
  return sources.get(tokens);
}

// A selected layer pins the editing target. Without a selection the playhead leads.
export function useSceneTarget(){
  const project=useProjectStore(s=>s.project);
  const selected=useUiStore(s=>s.selectedComponentId);
  const layer=useProjectStore(s=>s.components.find(c=>c.id===selected));
  const script=readSource(project?.tokens);
  const scenes=project?.scenes;
  const pinned=scenes?.findIndex(s=>s.id===layer?.sceneId)??-1;
  const index=useUiStore(s=>{
    if(!script || !scenes)return -1;
    if(pinned>=0)return pinned;
    let end=0;
    for(const [i,scene] of scenes.entries()){
      end+=scene.durationMs??0;
      if(s.playheadMs<end)return i;
    }
    return scenes.length-1;
  });
  if(!script || !scenes || !script.scenes[index] || script.scenes.length!==scenes.length)return;
  const canInsert=scenes.length<8 && videoFrames(script)+12<=script.fps*60;
  return {script,scenes,index,layer,canInsert};
}

export function focusSource(target:Source,track?:number) {
  const {script,index}=target;
  const ui=useUiStore.getState();
  const start=script.scenes.slice(0,index).reduce((n,s)=>n+s.frames,0);
  const frame=Math.round(ui.playheadMs*script.fps/1000)-start;
  if(!beginEdit({script,index}))return false;
  if(track!==undefined) {
    sceneTime.setState({frame:Math.max(0,Math.min(script.scenes[index].frames-1,frame))});
    selectPose(track);
    setLayerScope(true);
  }
  return true;
}

export function useLinkedTrack(){
  const target=useSceneTarget();
  const components=useProjectStore(s=>s.components);
  const uiLocks=useUiStore(s=>s.lockedIds);
  const single=useUiStore(s=>s.selectedIds.size===1);
  if(!single || !target?.layer)return;
  const {layer,script,index}=target;
  const scene=script.scenes[index];
  if(scene.kind!=="motion" || !canRevise(script))return;
  const layers=components.filter(c=>c.sceneId===layer.sceneId);
  if(layers.some(c=>uiLocks.has(c.id)))return;
  const track=sourceTrack(scene.tracks,layers.indexOf(layer)-videoTrackOffset);
  if(track!==undefined)return ()=>focusSource(target,track);
}

export function useInlineSource(){
  const edit=useSceneEdit(s=>s.edit);
  const preview=useUiStore(s=>s.studyPreview);
  const target=useSceneTarget();
  const locked=useUiStore(s=>s.lockedIds);
  const components=useProjectStore(s=>s.components);
  const project=useProjectStore(s=>s.project);
  if(edit)return edit;
  if(!project){
    const script=clips.find(clip=>clip.title===preview);
    return script ? {script,index:0} : undefined;
  }
  if(!target || target.layer || components.some(layer=>layer.sceneId===target.scenes[target.index].id && locked.has(layer.id)))return;
  if(canRevise(target.script))return target;
}

export function useStudioActions(){
  const target=useSceneTarget();
  const index=target?.index;
  const selected=useUiStore(s=>s.selectedIds.size>0);
  const hasLayers=useProjectStore(s=>s.components.length>0);
  const busy=useProjectStore(s=>s.loading || s.historyBusy);
  const streaming=useChatStore(s=>s.isStreaming);
  const append=!!target?.canInsert && !selected;
  const spatial=target?.script.scenes[target.index].kind==="spatial";
  return useMemo(()=>({
    disabled:busy || streaming,
    motionLabel:append?"Add motion":"Animate",
    videoLabel:"Scenes",
    motion:()=>append && index!==undefined ? addMotionScene(index) : openDraft(),
    video:()=>index===undefined ? openVideoAt(useUiStore.getState().playheadMs) : openVideoScene(index),
    spatial:()=>spatial && index!==undefined ? openVideoScene(index) : openSpatial(),
    code:()=>{
      if(index===undefined && hasLayers) useUiStore.getState().setRightPanelTab("code");
      else openSceneTool("script",index);
    },
  }),[index,append,busy,streaming,spatial,hasLayers]);
}

function SourceLayers({disabled}:{disabled:boolean}){
  const tr=useT();
  const project=useProjectStore(s=>s.project);
  const components=useProjectStore(s=>s.components);
  const selected=useUiStore(s=>s.selectedComponentId);
  const locks=useUiStore(s=>s.lockedIds);
  const draft=useMemo(()=>project && readDraftSource(project.tokens),[project]);
  const linked=useMemo(()=>!!project && !!draft && matchesDraftSource({project,components},draft),[project,components,draft]);
  if(!draft)return null;
  const revise=linked && !components.some(c=>locks.has(c.id));
  return <div className="scene-context">
    <label><b>{tr("Source layers")} · {draft.tracks.length}</b><small>{components.length} {tr("layers")}</small></label>
    <nav><button type="button" data-edit-source disabled={disabled} onClick={()=>{
      const initialTrack=linked?sourceTrack(draft.tracks,components.findIndex(c=>c.id===selected)):undefined;
      useUiStore.getState().setIsPlaying(false);
      openDraft({sample:draft,revise,initialTrack});
    }}>{tr(revise?"Edit source layers":"Open source as a copy")} ↗</button></nav>
  </div>;
}

export function SceneContext(){
  const tr=useT();
  const target=useSceneTarget();
  const busy=useProjectStore(s=>s.loading || s.historyBusy);
  const streaming=useChatStore(s=>s.isStreaming);
  if(!target)return <SourceLayers disabled={busy||streaming}/>;
  const {script,scenes,index,layer}=target;
  const scene=script.scenes[index];
  return <div className="scene-context">
    <label>
      <b style={{borderColor:scene.accent}}>{String(index+1).padStart(2,"0")}</b>
      <select value={index} aria-label={tr("Scene")} onChange={e=>{
        const i=Number(e.target.value);
        const ui=useUiStore.getState();
        ui.setIsPlaying(false);ui.clearSelection();ui.setPlaybackRange(null);
        const start=scenes.slice(0,i).reduce((n,s)=>n+(s.durationMs??0),0);
        ui.setPlayheadMs(start+Math.floor((scenes[i].durationMs??0)*.55));
      }}>
        {scenes.map((s,i)=><option key={s.id} value={i}>{s.name}</option>)}
      </select>
      <small>{(scene.frames/script.fps).toFixed(2)}s</small>
    </label>
    <StudioTools layers={scene.kind==="motion"} locked={busy||streaming} go={mode=>{
      const ordinal=mode==="design" && layer && scene.kind==="motion" ?
        sourceTrack(scene.tracks,useProjectStore.getState().components.filter(c=>c.sceneId===layer.sceneId).findIndex(c=>c.id===layer.id)-videoTrackOffset)??-1 :
        layer?.name.startsWith("FX · ")?useProjectStore.getState().components
        .filter(c=>c.sceneId===layer.sceneId && c.name.startsWith("FX · "))
        .sort((a,b)=>a.orderIndex-b.orderIndex).findIndex(c=>c.id===layer.id):-1;
      if(mode==="design" && scene.kind==="motion" && focusSource(target,ordinal>=0?ordinal:undefined))return;
      openSceneTool(mode,index,ordinal,layer?.name==="Caption"?"caption":"title");
    }}/>
  </div>;
}
