import { useMemo } from "react";
import { VideoScriptSchema } from "@openmotion/shared";
import { useT } from "../../i18n/locale.js";
import { useProjectStore } from "../../store/projectStore.js";
import { useUiStore } from "../../store/uiStore.js";
import { useChatStore } from "../../store/chatStore.js";
import { openSceneTool } from "../chat/videoSession.js";
import { StudioTools } from "../chat/StudioBar.js";

// A selected layer pins the editing target. Without a selection the playhead leads.
export function useSceneTarget(){
  const project=useProjectStore(s=>s.project);
  const selected=useUiStore(s=>s.selectedComponentId);
  const layer=useProjectStore(s=>s.components.find(c=>c.id===selected));
  const source=project?.tokens.videoSource;
  const script=useMemo(()=>{
    if(typeof source!=="string")return;
    try{return VideoScriptSchema.parse(JSON.parse(source));}catch{return;}
  },[source]);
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
  return {script,scenes,index,layer};
}

export function SceneContext(){
  const tr=useT();
  const target=useSceneTarget();
  const busy=useProjectStore(s=>s.loading || s.historyBusy);
  const streaming=useChatStore(s=>s.isStreaming);
  if(!target)return null;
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
      const ordinal=layer?.name.startsWith("FX · ")?useProjectStore.getState().components
        .filter(c=>c.sceneId===layer.sceneId && c.name.startsWith("FX · "))
        .sort((a,b)=>a.orderIndex-b.orderIndex).findIndex(c=>c.id===layer.id):-1;
      openSceneTool(mode,index,ordinal,layer?.name==="Caption"?"caption":"title");
    }}/>
  </div>;
}
