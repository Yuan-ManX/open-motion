import { curveCommand, layerCurveKeys, segmentIndex } from "../../motion/curves.js";
import { useLayoutEffect, useMemo } from "react";
import type { MotionComponent } from "@openmotion/shared";
import { editPose, layerOffset, poseCommand } from "../../motion/pose.js";
import { saveLayerKeys, useFrameCue } from "../../store/projectStore.js";
import { useUiStore } from "../../store/uiStore.js";
import { useT } from "../../i18n/locale.js";

function canPreview(layer:MotionComponent,s:ReturnType<typeof useUiStore.getState>) {
  return s.selectedIds.size===1 && !s.lockedIds.has(layer.id) && !s.hiddenIds.has(layer.id)
    && (!s.soloedId || s.soloedId===layer.id) && s.playheadMs>=layer.delayMs &&
    (layer.iterationCount==="infinite" || s.playheadMs<=layer.delayMs+layer.durationMs*layer.iterationCount);
}

export function previewFrameCommand(layer:MotionComponent,text:string) {
  const ui=useUiStore.getState();
  if(!canPreview(layer,ui))return false;
  const command=poseCommand(text);
  const curve=layer.keyframes.length>=2 && curveCommand(text);
  if(!command && !curve)return false;
  ui.setIsPlaying(false);
  ui.setPlayheadMs(ui.playheadMs);
  const at=layerOffset(layer,ui.playheadMs);
  let proposal=layer;
  if(curve) {
    proposal={...layer,keyframes:layerCurveKeys(layer,segmentIndex(layer,at),curve)};
    useUiStore.setState({curvesOpen:true});
  }
  if(command)for(const [key,value] of command) proposal={...proposal,keyframes:editPose(proposal,key,at,value)};
  useFrameCue.setState({cue:{layer,proposal,time:ui.playheadMs}});
  return true;
}

export function FramePrompt({layer,text,clear,busy}:{layer:MotionComponent;text:string;clear:()=>void;busy:boolean}) {
  const tr=useT();
  const cue=useFrameCue(s=>s.cue);
  const eligible=useUiStore(s=>canPreview(layer,s));
  const command=useMemo(()=>poseCommand(text),[text]);
  const cancel=()=>useFrameCue.setState({cue:null});
  useLayoutEffect(()=>cancel,[text,layer,eligible]);
  const curve=layer.keyframes.length>=2 && curveCommand(text);
  if(!eligible || (!command&&!curve))return null;
  if(!cue)return <button className="agent-draft frame-prompt" type="button" disabled={busy} onClick={()=>previewFrameCommand(layer,text)}>
    <span>◇　{tr(curve?"Segment easing":"Preview keyframe")}</span><span>↗</span>
  </button>;
  return <div className="frame-cue">
    <span>◆ {Math.round(cue.time)} ms</span>
    <button type="button" disabled={busy} onClick={cancel}>{tr("Cancel")}</button>
    <button type="button" disabled={busy} onClick={async()=>{
      if(useFrameCue.getState().cue!==cue)return;
      if(await saveLayerKeys(layer,cue.proposal.keyframes)) {
        useUiStore.getState().setTimelineCommand("reveal:all");
        clear();
      }
    }}>{tr("Apply")}</button>
  </div>;
}
