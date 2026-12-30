import { create } from "zustand";
import { useUiStore } from "../../store/uiStore.js";
import type { StudioMode } from "./StudioBar.js";
import type { MotionDraft, TypeTarget } from "@openmotion/shared";

export interface Entry {
  brief:string;
  position?:number;
  mode?:StudioMode;
  ordinal?:number;
  field?:TypeTarget;
  spatial?:boolean;
  scratch?:boolean;
  sceneIndex?:number;
  insertMotion?:boolean;
  draft?:MotionDraft;
  onSaved?:()=>void;
}

export const useComposition=create<{entry:null|Entry}>(()=>({entry:null}));

function enter(entry:Entry){
  const ui=useUiStore.getState();
  if(useComposition.getState().entry)return;
  ui.setIsPlaying(false);
  ui.setSidebarCollapsed(true);
  useComposition.setState({entry});
}

export function openComposition(brief="",draft?:MotionDraft,onSaved?:()=>void){
  enter({brief,draft,onSaved,mode:draft?"design":undefined});
}
export function directLayers(brief:string,sceneIndex?:number,ordinal?:number,onSaved?:()=>void){
  enter({brief,sceneIndex,ordinal,onSaved,mode:"design",position:useUiStore.getState().playheadMs});
}
export function resumeScratch(spatial=false){
  enter({brief:"",scratch:true,spatial});
}
export function openCompositionScene(sceneIndex:number,brief="",onSaved?:()=>void){
  enter({brief,sceneIndex,onSaved,position:useUiStore.getState().playheadMs});
}
export function openSpatial(brief="",onSaved?:()=>void){
  enter({brief,spatial:true,onSaved});
}
export function openSceneTool(mode:StudioMode,sceneIndex?:number,ordinal=-1,field:TypeTarget="title"){
  enter({brief:"",sceneIndex,position:useUiStore.getState().playheadMs,mode,ordinal,field});
}
export function openSceneEffects(sceneIndex?:number){
  openSceneTool("effects",sceneIndex);
}
export function addMotionScene(sceneIndex:number,brief="",onSaved?:()=>void){
  enter({brief,sceneIndex,onSaved,position:useUiStore.getState().playheadMs,insertMotion:true});
}
