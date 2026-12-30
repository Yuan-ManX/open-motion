import { useMemo } from "react";
import { VideoScriptSchema, type VideoScript, videoFrames, matchesDraftSource, readDraftSource, sourceTrack, videoTrackOffset } from "@openmotion/shared";
import { useT } from "../../i18n/locale.js";
import { useProjectStore } from "../../store/projectStore.js";
import { useUiStore } from "../../store/uiStore.js";
import { useChatStore } from "../../store/chatStore.js";
import { editSelection } from "../chat/DraftStudio.js";
import { directLayers, openCompositionScene, openSceneTool } from "../chat/videoSession.js";
import { StudioTools, type StudioMode } from "../chat/StudioBar.js";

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

function trackIndex(target:ReturnType<typeof useSceneTarget>){
  if(!target?.layer)return -1;
  const {script,index,layer}=target;
  const scene=script.scenes[index];
  const layers=useProjectStore.getState().components.filter(c=>c.sceneId===layer.sceneId);
  return scene.kind==="motion"?sourceTrack(scene.tracks,layers.findIndex(c=>c.id===layer.id)-videoTrackOffset)??-1:-1;
}

function editTool(target:ReturnType<typeof useSceneTarget>,mode:StudioMode){
  const layer=target?.layer;
  const ordinal=mode==="design"?trackIndex(target):layer?.name.startsWith("FX · ")?
    useProjectStore.getState().components.filter(c=>c.sceneId===layer.sceneId && c.name.startsWith("FX · "))
      .sort((a,b)=>a.orderIndex-b.orderIndex).findIndex(c=>c.id===layer.id):-1;
  openSceneTool(mode,target?.index,ordinal,layer?.name==="Caption"?"caption":"title");
}

export function useStudioActions(){
  const target=useSceneTarget();
  const busy=useProjectStore(s=>s.loading || s.historyBusy);
  const streaming=useChatStore(s=>s.isStreaming);
  const selected=useUiStore(s=>s.selectedIds.size>0);
  const project=useProjectStore(s=>s.project);
  const legacy=useMemo(()=>project && readDraftSource(project.tokens),[project]);
  return {
    target,disabled:busy || streaming,
    tools:target && <StudioTools canvas={()=>useUiStore.getState().triggerFitToScreen()} layers={target.script.scenes[target.index].kind==="motion"} locked={busy||streaming} go={mode=>editTool(target,mode)}/>,
    label:target || legacy?"Composition":"New composition",
    open:()=>{
      if(target)return editTool(target,target.layer?.name.startsWith("FX · ")?"effects":
        target.script.scenes[target.index].kind==="motion"?"design":"scenes");
      if(legacy)return editSource(legacy);
      openSceneTool("design");
    },
    code:()=>{
      if(!target && !legacy && useProjectStore.getState().components.length){
        useUiStore.getState().setRightPanelTab("code");
        return;
      }
      editTool(target,"script");
    },
    preview:(prompt:string,onSaved:()=>void)=>{
      if(target){
        const track=trackIndex(target);
        if(track>=0)return directLayers(prompt,target.index,track,onSaved);
        return openCompositionScene(target.index,prompt,onSaved);
      }
      if(legacy){
        const {components}=useProjectStore.getState();
        const track=sourceTrack(legacy.tracks,components.findIndex(layer=>layer.id===useUiStore.getState().selectedComponentId));
        return directLayers(prompt,0,track,onSaved);
      }
      if(selected && useProjectStore.getState().components.length)return editSelection(prompt,onSaved);
      directLayers(prompt,undefined,undefined,onSaved);
    }
  };
}

function editSource(draft:NonNullable<ReturnType<typeof readDraftSource>>){
  const {project,components}=useProjectStore.getState();
  const ui=useUiStore.getState();
  const linked=project && matchesDraftSource({project,components},draft);
  const initialTrack=linked?sourceTrack(draft.tracks,components.findIndex(c=>c.id===ui.selectedComponentId)):undefined;
  openSceneTool("design",0,initialTrack);
}

function SourceLayers({disabled}:{disabled:boolean}){
  const tr=useT();
  const project=useProjectStore(s=>s.project);
  const components=useProjectStore(s=>s.components);
  const locks=useUiStore(s=>s.lockedIds);
  const draft=useMemo(()=>project && readDraftSource(project.tokens),[project]);
  const linked=useMemo(()=>!!project && !!draft && matchesDraftSource({project,components},draft),[project,components,draft]);
  if(!draft)return null;
  const revise=linked && !components.some(c=>locks.has(c.id));
  return <div className="scene-context">
    <label><b>{tr("Source layers")} · {draft.tracks.length}</b><small>{components.length} {tr("layers")}</small></label>
    <nav><button type="button" data-edit-source disabled={disabled} onClick={()=>editSource(draft)}>{tr(revise?"Edit source layers":"Open source as a copy")} ↗</button></nav>
  </div>;
}

export function SceneContext(){
  const tr=useT();
  const target=useSceneTarget();
  const busy=useProjectStore(s=>s.loading || s.historyBusy);
  const streaming=useChatStore(s=>s.isStreaming);
  if(!target)return <SourceLayers disabled={busy||streaming}/>;
  const {script,scenes,index}=target;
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

  </div>;
}
