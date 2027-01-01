import { curveCommand, curveSlots, remapCurves } from "../motion/curves.js";
import { create } from "zustand";
import { useMemo } from "react";
import {
  compileScene, frameMs, matchesVideoSource, repeatTiming, VideoScriptSchema, type SegmentCurve,
  videoTrackOffset, type DraftResult, type DraftTrack, type MotionSpec, type Pose, type VideoScript, type VideoScene,
} from "@openmotion/shared";
import { apiPost, requestError } from "../api/client.js";
import { useUiStore } from "./uiStore.js";
import { ensureCanvasProject, useProjectStore } from "./projectStore.js";
import { useChatStore } from "./chatStore.js";
import type { useT } from "../i18n/locale.js";
import type { DraftPlayback } from "../components/chat/DraftPlayer.js";

type Translate = ReturnType<typeof useT>;
export type Source = { script:VideoScript; index:number };
type Focus = {track:number;pose:number};
type Snapshot = Source & {selection?:Focus;maskIndex?:number};
type Edit = Snapshot & {
  base:VideoScript;
  expected?:MotionSpec;
  past:Snapshot[];
  future:Snapshot[];
  prompts:string[];
  wholeLayer?:boolean;
  loop?:boolean;
  field?:string;
  compare:boolean;
  pending?:AbortController;
  saving?:boolean;
  error?:string;
};

export const useSceneEdit = create<{edit:Edit|null}>(()=>({edit:null}));
const current = () => useSceneEdit.getState().edit;
const set = (edit:Edit|null) => useSceneEdit.setState({edit});

// The preview stage and the timeline share a single clock. Do not rerender
// hundreds of track nodes on every animation frame.
export const scenePlayer: {current:DraftPlayback|null} = {current:null};
export const sceneTime = create<{frame:number}>(()=>({frame:0}));

const matching = new WeakMap<MotionSpec["components"],{project:MotionSpec["project"];matches:boolean}>();
export function canRevise(script:VideoScript) {
  const {components,project} = useProjectStore.getState();
  if (!project) return true;
  const cached = matching.get(components);
  if (cached?.project === project) return cached.matches;
  const matches = project.tokens.videoSource != null && matchesVideoSource({project,components},script);
  matching.set(components,{project,matches});
  return matches;
}

export function beginEdit(source:Source) {
  if (current()) return current();
  const {project,components,historyBusy,loading} = useProjectStore.getState();
  if (historyBusy || loading || useChatStore.getState().isStreaming || !canRevise(source.script)) return;
  const ui = useUiStore.getState();
  if (project && components.some(layer=>layer.sceneId===project.scenes[source.index]?.id && ui.lockedIds.has(layer.id))) return;
  ui.setIsPlaying(false);
  ui.setSidebarCollapsed(true);
  if (window.innerWidth>=1024) ui.setRightPanelTab("layers");
  const edit:Edit = {...source,base:source.script,expected:project ? {project,components}:undefined,
    past:[],future:[],prompts:[],compare:false};
  set(edit);
  return edit;
}

const snapshot = ({script,index,selection,maskIndex}:Edit):Snapshot => ({script,index,selection,maskIndex});

function revise(edit:Edit, scene:VideoScene, field?:string, prompt?:string) {
  if (edit!==current() || edit.saving) return;
  const scenes=edit.script.scenes.slice();
  scenes[edit.index]=scene;
  const checked=VideoScriptSchema.safeParse({...edit.script,scenes});
  if (!checked.success) {
    set({...edit,pending:undefined,error:"Check the scene values."});
    return;
  }
  if (JSON.stringify(checked.data)===JSON.stringify(edit.script)) {
    set({...edit,pending:undefined,error:prompt ? "No changes to review." : undefined});
    return;
  }
  const focus=edit.selection;
  const track=focus && scene.kind==="motion" && scene.tracks[focus.track];
  const selection=track ? {...focus,pose:Math.min(focus.pose,track.frames.length-1)} : undefined;
  const before=edit.script.scenes[edit.index].effects;
  const maskIndex=edit.maskIndex;
  const keepMask=maskIndex!==undefined && scene.effects?.length===before?.length && scene.effects?.[maskIndex] &&
    scene.effects[maskIndex].kind===before?.[maskIndex]?.kind && scene.effects[maskIndex].enabled!==false;
  set({...edit,selection,maskIndex:keepMask?maskIndex:undefined,script:checked.data,field,error:undefined,pending:undefined,future:[],
    prompts:prompt ? [...edit.prompts.slice(-5),prompt] : edit.prompts,
    past:field && field===edit.field ? edit.past : [...edit.past.slice(-29),snapshot(edit)]});
}

export function changeScene(source:Source, scene:VideoScene, field?:string) {
  const edit=beginEdit(source);
  if (edit && !edit.pending) revise(edit,scene,field);
}

export function editHistory(redo=false) {
  const edit=current();
  if (!edit || edit.pending || edit.saving) return;
  const {past,future}=edit;
  const step=redo ? future.at(-1) : past.at(-1);
  if (!step) return;
  set({...edit,...step,field:undefined,error:undefined,loop:false,
    past:redo ? [...past,snapshot(edit)] : past.slice(0,-1), future:redo ? future.slice(0,-1) : [...future,snapshot(edit)]});
  if(step.selection)selectPose(step.selection.track,step.selection.pose);
}

export function switchScene(index:number) {
  const edit=current();
  if(!edit || edit.pending || edit.saving || !edit.script.scenes[index])return;
  const spec=edit.expected;
  if(spec?.components.some(c=>c.sceneId===spec.project.scenes[index].id && useUiStore.getState().lockedIds.has(c.id)))return;
  set({...edit,index,selection:undefined,maskIndex:undefined,field:undefined,wholeLayer:false,loop:false,error:undefined});
}

export function selectMask(index:number) {
  const edit=current();
  if(!edit || edit.saving || edit.pending)return;
  scenePlayer.current?.seek(scenePlayer.current.position());
  useUiStore.getState().setRightPanelTab("layers");
  set({...edit,selection:undefined,field:undefined,loop:false,compare:false,wholeLayer:false,
    maskIndex:edit.maskIndex===index?undefined:index});
}

export function setLayerScope(wholeLayer:boolean) {
  const edit=current();
  if(edit?.selection && !edit.pending && !edit.saving)set({...edit,wholeLayer});
}

export function changeCurve(value:SegmentCurve|null,prompt?:string) {
  const edit=current();
  if(!edit?.selection || edit.pending || edit.saving)return;
  const shot=edit.script.scenes[edit.index];
  if(shot.kind!=="motion")return;
  const {track,pose}=edit.selection;
  const item=shot.tracks[track];
  const interval=Math.min(pose,item.frames.length-2);
  const curves=curveSlots(item,interval,value);
  const tracks=shot.tracks.map((t,i)=>i===track ? {...item,curves} : t);
  revise(edit,{...shot,tracks},undefined,prompt);
}

export function loopSegment(enabled:boolean) {
  const edit=current();
  if(!edit?.selection)return;
  const scene=edit.script.scenes[edit.index];
  if(scene.kind!=="motion")return;
  const track=scene.tracks[edit.selection.track];
  const i=Math.min(edit.selection.pose,track.frames.length-2);
  const ms=repeatTiming(track).scene(track.frames[i][0])*frameMs(scene.frames,edit.script.fps)/100;
  set({...edit,loop:enabled});
  if(enabled)scenePlayer.current?.playFrom(ms);
  else scenePlayer.current?.seek(ms);
}

export function compareScene() {
  const edit=current();
  if (edit) set({...edit,compare:!edit.compare});
}

export function endEdit() {
  const edit=current();
  if (!edit || edit.saving) return;
  edit.pending?.abort();
  set(null);
}

export async function directScene(prompt:string, model:string|null, tr:Translate) {
  const edit=current();
  if (!edit || edit.pending || edit.saving || !prompt.trim()) return false;
  const curve=curveCommand(prompt);
  if(edit.selection && curve && !edit.wholeLayer){
    changeCurve(curve,prompt.trim());
    useUiStore.setState({curvesOpen:true});
    return !current()?.error;
  }
  const controller=new AbortController();
  const {index,script}=edit;
  set({...edit,pending:controller,error:undefined});
  try {
    const shot=script.scenes[index];
    if(edit.selection && shot.kind==="motion") {
      const {track,pose}=edit.selection;
      const result=await apiPost<DraftResult>("/chat/drafts",{
        previous:{title:shot.title,tracks:shot.tracks,durationMs:Math.max(500,Math.min(30000,frameMs(shot.frames,script.fps)))},
        targetIds:[],trackIndex:track,poseIndex:edit.wholeLayer?undefined:pose,prompt:prompt.trim(),model:model??undefined,
      },controller.signal);
      const active=current();
      if(active?.pending!==controller)return false;
      const value=result.draft.tracks[track];
      const tracks=shot.tracks.map((t,i)=>i!==track ? t : edit.wholeLayer ? value :
        {...t,frames:t.frames.map((f,j)=>j===pose ? value.frames[pose] : f)});
      revise(active,{...shot,tracks},undefined,prompt.trim());
      if(!current()?.error)selectPose(track,Math.min(pose,value.frames.length-1));
      return !current()?.error;
    }
    const target=edit.maskIndex;
    const result=await apiPost<{script:VideoScript}>("/chat/video",{
      ...(target!==undefined ? {effectsOnly:true,effectTarget:{effectIndex:target,frame:Math.min(shot.frames-1,sceneTime.getState().frame)}} : {}),
      previous:script,sceneIndex:index,prompt:prompt.trim(),model:model??undefined,
    },controller.signal);
    const active=current();
    if (active?.pending!==controller) return false;
    // A scoped command is only allowed to change the pinned scene.
    const scene=VideoScriptSchema.parse(result.script).scenes[index];
    if (!scene) throw new Error(tr("Check the scene values."));
    if(target!==undefined){
      const fx=scene.effects?.[target];
      if(!fx || fx.kind!==shot.effects?.[target]?.kind)throw new Error(tr("Check the scene values."));
      revise(active,{...shot,effects:shot.effects.map((item,i)=>i===target?fx:item)},undefined,prompt.trim());
    } else revise(active,scene,undefined,prompt.trim());
    return !current()?.error;
  } catch (error) {
    const active=current();
    if (active?.pending===controller) set({...active,pending:undefined,
      error:requestError(error,tr,error instanceof Error ? error.message : tr("Could not write script."))});
    return false;
  }
}

export function stopRequest() {
  const edit=current();
  if (edit?.pending) {
    edit.pending.abort();
    set({...edit,pending:undefined});
  }
}

export function useSceneMovie(source:Source) {
  const {script,index}=source;
  return useMemo(()=>compileScene(script,index,script.scenes[index]),[script,index]);
}

export async function applyEdit(tr:Translate) {
  const edit=current();
  if (!edit || edit.pending || edit.saving) return;
  const {script,index,expected}=edit;
  const frame=sceneTime.getState().frame;
  const store=useProjectStore.getState();
  const ui=useUiStore.getState();
  const valid=()=>useProjectStore.getState().session===store.session;
  const saving={...edit,saving:true,error:undefined};
  set(saving);
  try {
    if (expected) {
      if (store.components!==expected.components || store.project!==expected.project || store.historyBusy || store.loading)
        throw new Error(tr("The canvas changed. Reopen or save as a copy."));
      if (JSON.stringify(edit.base)!==JSON.stringify(script)) {
        const saved=await apiPost<MotionSpec>("/chat/video/update",{expected,script});
        if (!valid()) return;
        if (useProjectStore.getState().components!==expected.components) {
          await store.loadProject(expected.project.id);
          return;
        }
        store.applySpecUpdate(saved.components,saved.project);
        void useChatStore.getState().loadMessages(saved.project.id);
      }
    } else {
      await ensureCanvasProject(script);
      if (!valid()) return;
    }
    const start=script.scenes.slice(0,index).reduce((total,scene)=>total+scene.frames,0);
    if(edit.selection){
      const saved=useProjectStore.getState();
      const sceneId=saved.project?.scenes[index]?.id;
      const ordinal=trackLayout(script.scenes[index]).indexOf(edit.selection.track);
      const layer=saved.components.filter(c=>c.sceneId===sceneId)[ordinal];
      if(layer){
        ui.selectComponent(layer.id);
        ui.setTimelineCommand("reveal:all");
      }
    }
    ui.setIsPlaying(false);
    ui.setPlaybackRange(null);
    ui.setPlayheadMs(frameMs(start+Math.min(frame,script.scenes[index].frames-1),script.fps));
    if (window.innerWidth<1024) ui.setRightPanelCollapsed(true);
    set(null);
  } catch (e) {
    if (valid()) set({...edit,error:requestError(e,tr,e instanceof Error ? e.message : tr("Could not create project."))});
  } finally {
    if (current()===saving) set(null);
  }
}

useProjectStore.subscribe((state,previous)=>{
  if (state.session!==previous.session) {
    useUiStore.setState({curvesOpen:false});
    current()?.pending?.abort();
    set(null);
  }
});

export function trackLayout(scene:VideoScene) {
  if(scene.kind!=="motion")return [];
  const ids=scene.tracks.flatMap((track,i)=>Array<number>(track.repeat?.count??1).fill(i));
  return [...Array<undefined>(videoTrackOffset).fill(undefined),...ids];
}

export function selectPose(track?:number,pose?:number) {
  const edit=current();
  if(!edit || edit.pending || edit.saving)return;
  const scene=edit.script.scenes[edit.index];
  if(track===undefined || scene.kind!=="motion" || !scene.tracks[track]){
    set({...edit,selection:undefined,field:undefined,wholeLayer:false,loop:false});
    return;
  }
  const frames=scene.tracks[track].frames;
  const timing=repeatTiming(scene.tracks[track]);
  const time=timing.source(sceneTime.getState().frame*100/scene.frames);
  const index=pose??frames.reduce((a,f,i)=>Math.abs(f[0]-time)<Math.abs(frames[a][0]-time)?i:a,0);
  if(!frames[index])return;
  set({...edit,selection:{track,pose:index},field:undefined,maskIndex:undefined,loop:false});
  const frame=Math.min(scene.frames-1,Math.round(timing.scene(frames[index][0])*scene.frames/100));
  scenePlayer.current?.seek(frameMs(frame,edit.script.fps));
}

export function reviseTrack(patch:Partial<DraftTrack>,field?:string) {
  const edit=current();
  if(!edit?.selection || edit.pending || edit.saving)return;
  const scene=edit.script.scenes[edit.index];
  if(scene.kind!=="motion")return;
  const selected=edit.selection.track;
  const original=scene.tracks[selected];
  if(patch.frames && patch.frames.length!==original.frames.length && !("curves" in patch))
    patch={...patch,curves:remapCurves(original,patch.frames)};
  const tracks=scene.tracks.map((track,i)=>i===selected?{...track,...patch}:track);
  revise(edit,{...scene,tracks},field);
}

export function movePose(i:number,pose:Pose,field:string) {
  const edit=current();
  if(!edit?.selection)return;
  const scene=edit.script.scenes[edit.index];
  if(scene.kind!=="motion")return;
  const frames=scene.tracks[edit.selection.track].frames.slice();
  frames[i]=pose;
  reviseTrack({frames},"pose-"+i+"-"+field);
}
