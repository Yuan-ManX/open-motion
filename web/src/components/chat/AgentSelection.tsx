import { curveProgress, maskAt, effectAmount, effectNames, frameMs, repeatTiming, type SceneEffect } from "@openmotion/shared";
import { useT } from "../../i18n/locale.js";
import { trackCurve } from "../../motion/curves.js";
import { scenePlayer, sceneTime, changeCurve, selectPose, setLayerScope, useSceneEdit } from "../../store/sceneEdit.js";
import { useUiStore } from "../../store/uiStore.js";
import { CurveButton, CurvePresets } from "../timeline/CurveDock.js";

function EffectSelection({effect,frames,fps}:{effect:SceneEffect;frames:number;fps:number}){
  const tr=useT();
  const frame=sceneTime(s=>Math.min(frames-1,s.frame));
  const at=frame/(frames-1);
  const mask=effect.mask;
  const box=mask && maskAt(mask,at,t=>curveProgress(effect.curve,t));
  const jump=(frame:number)=>scenePlayer.current?.seek(frameMs(frame,fps));
  return <section className="agent-interval">
    <div className="interval-focus"><i style={{background:effect.color??"var(--accent)"}}/>
      <strong>ƒx　{tr(effectNames[effect.kind])}</strong><span>F{String(frame).padStart(3,"0")}</span>
    </div>
    <div className="effect-summary">
      <span>{tr("Strength")}</span><b>{Math.round(effectAmount(effect,at))}%</b>
      {box && <>
        <span>{tr("Mask")} · X / Y</span><b>{Math.round(box.x)}% / {Math.round(box.y)}%</b>
        <span>{tr("Width")} × {tr("Height")}</span><b>{Math.round(box.width)}% × {Math.round(box.height)}%</b>
      </>}
    </div>
    {mask && <div className="effect-keys">
      {[0,...(mask.keys??[]).map(k=>Math.max(1,Math.round(k.at*(frames-1))))].map((f,i)=>
        <button key={i} type="button" onClick={()=>jump(f)} aria-pressed={frame===f}>◆ {f}f</button>)}
    </div>}
  </section>;
}

export function AgentSelection() {
  const edit=useSceneEdit(s=>s.edit);
  const tr=useT();
  const scene=edit?.script.scenes[edit.index];
  const open=useUiStore(s=>s.curvesOpen);
  const fx=edit?.maskIndex!==undefined && scene?.effects?.[edit.maskIndex];
  if(edit && scene && fx)return <EffectSelection effect={fx} frames={scene.frames} fps={edit.script.fps}/>;
  if(!edit?.selection || scene?.kind!=="motion")return null;
  const {pose,track:index}=edit.selection;
  const track=scene.tracks[index];
  const i=Math.min(pose,track.frames.length-2);
  const a=track.frames[i],b=track.frames[i+1];
  const frame=(j:number)=>Math.round(repeatTiming(track).scene(track.frames[j][0])*scene.frames/100);
  const busy=!!(edit.pending || edit.saving);
  const value=(n:number)=>Number(n.toFixed(2));
  const columns=[
    ["X",a[1],b[1],"px"],["Y",a[2],b[2],"px"],["Scale",a[3]*100,b[3]*100,"%"],
    ["Rotation",a[4],b[4],"°"],["Opacity",a[5]*100,b[5]*100,"%"],
  ] as const;
  const differences=columns.filter(([,x,y])=>x!==y);
  return <section className="agent-interval">
    <div className="interval-focus">
      <i style={{background:track.color}}/>
      <strong>{track.name}</strong>
      <span>{track.repeat?"×"+track.repeat.count:""} {track.frames.length} ◆</span>
    </div>
    <div className="agent-scopes">
      <button disabled={busy} onClick={()=>selectPose()}>{tr("Scene")}</button>
      <button disabled={busy} aria-pressed={!!edit.wholeLayer} onClick={()=>setLayerScope(true)}>{tr("Layer")}</button>
      <button disabled={busy} aria-pressed={!edit.wholeLayer} onClick={()=>setLayerScope(false)}>{tr("Keyframe")} {pose+1}</button>
    </div>
    <div className="interval-frames">
      <button disabled={busy} aria-pressed={pose===i} onClick={()=>selectPose(index,i)}>{frame(i)}f</button>
      <span><b>{frame(i+1)-frame(i)}f</b></span>
      <button disabled={busy} aria-pressed={pose===i+1} onClick={()=>selectPose(index,i+1)}>{frame(i+1)}f</button>
    </div>
    {differences.length ? differences.map(([label,x,y,unit])=><div className="interval-delta" key={label}>
      <span>{tr(label)}</span><span>{value(x)}{unit}</span><small>→</small><span>{value(y)}{unit}</span>
    </div>) : <small>{tr("Hold")}</small>}
    <div className="interval-tune">
      <strong>{tr("Segment easing")}</strong>
      <CurveButton/>
    </div>
    {!open && <CurvePresets value={trackCurve(track,i)} disabled={busy} change={changeCurve}/>}
  </section>;
}
