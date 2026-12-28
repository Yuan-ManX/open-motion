import { create } from "zustand";
import { useUiStore } from "../../store/uiStore.js";
import type { StudioMode } from "./StudioBar.js";
import type { MotionDraft, TypeTarget } from "@openmotion/shared";

export interface Entry {brief:string;position?:number;mode?:StudioMode;ordinal?:number;field?:TypeTarget;spatial?:boolean;scratch?:boolean;sceneIndex?:number; draft?:MotionDraft; onSaved?:()=>void}
export const modal=create<{entry:null|Entry}>(()=>({entry:null}));
export function openVideo(brief="",draft?:MotionDraft,onSaved?:()=>void) { modal.setState({entry:{brief,draft,onSaved}}); }
export function openVideoAt(position:number) { modal.setState({entry:{brief:"",position}}); }
export function resumeScratch(spatial=false) { modal.setState({entry:{brief:"",scratch:true,spatial}}); }
export function openVideoScene(sceneIndex:number,brief="",onSaved?:()=>void) {
  modal.setState({entry:{brief,sceneIndex,onSaved}});
}

export function openSpatial(brief="",onSaved?:()=>void) { modal.setState({entry:{brief,spatial:true,onSaved}}); }

export function openSceneTool(mode:StudioMode,sceneIndex?:number,ordinal=-1,field:TypeTarget="title"){
  const ui=useUiStore.getState();
  ui.setIsPlaying(false);
  modal.setState({entry:{brief:"",sceneIndex,position:ui.playheadMs,mode,ordinal,field}});
}

export function openSceneEffects(sceneIndex?:number){
  openSceneTool("effects",sceneIndex);
}
