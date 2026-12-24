import { create } from "zustand";
import type { MotionDraft } from "@openmotion/shared";

export interface Entry {brief:string;position?:number;spatial?:boolean;scratch?:boolean;sceneIndex?:number; draft?:MotionDraft; onSaved?:()=>void}
export const modal=create<{entry:null|Entry}>(()=>({entry:null}));
export function openVideo(brief="",draft?:MotionDraft,onSaved?:()=>void) { modal.setState({entry:{brief,draft,onSaved}}); }
export function openVideoAt(position:number) { modal.setState({entry:{brief:"",position}}); }
export function resumeScratch(spatial=false) { modal.setState({entry:{brief:"",scratch:true,spatial}}); }
export function openVideoScene(sceneIndex:number,brief="",onSaved?:()=>void) {
  modal.setState({entry:{brief,sceneIndex,onSaved}});
}

export function openSpatial(brief="",onSaved?:()=>void) { modal.setState({entry:{brief,spatial:true,onSaved}}); }
