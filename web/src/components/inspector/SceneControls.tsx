import { arrangeTracks, LayerInspector } from "../chat/LayerInspector.js";
import { BlendControl } from "../chat/BlendControl.js";
import { SceneMask } from "./SceneMask.js";
import { Fragment, memo, useEffect, useMemo, useState } from "react";
import {
  instanceCount, maxInstances, movingTrack, repeatTiming, effectKinds, effectNames, newEffect, sceneLook, styleScene, typeEntrances,
  videoFrames, type SceneEffect, type VideoScene,
} from "@openmotion/shared";
import { PoseControls, insertPose } from "../chat/PoseEditor.js";
import { beginEdit, selectMask, changeScene, movePose, reviseTrack, sceneTime, selectPose, useSceneEdit, type Source } from "../../store/sceneEdit.js";
import { useT } from "../../i18n/locale.js";
import { ScenePoster } from "../chat/ScenePoster.js";

const grades=["Solar","Aurora","Blueprint"] as const;
const GradeShelf=memo(function GradeShelf({source}:{source:Source}) {
  const {script,index}=source;
  const tr=useT();
  const choices=useMemo(()=>grades.map(name=>({
    name,scene:{...script.scenes[index],effects:sceneLook(name)},
  })),[script,index]);
  return <div className="grade-shelf">
    {choices.map(({scene,name})=><button type="button" key={name} data-look={name}
      aria-pressed={JSON.stringify(scene.effects)===JSON.stringify(script.scenes[index].effects)}
      onClick={()=>changeScene(source,scene)}>
      <ScenePoster script={script} scene={scene} index={index}/><span>{tr(name)}</span>
    </button>)}
  </div>;
},(a,b)=>a.source.script===b.source.script && a.source.index===b.source.index);

function SceneTitle({value,update}:{value:string;update:(s:string)=>void}){
  const tr=useT();
  const [draft,write]=useState<string>();
  return <input type="text" aria-label={tr("Title")} maxLength={48} value={draft??value} onFocus={e=>e.target.select()}
    onChange={e=>{const next=e.target.value;write(next);if(next.trim() && !(e.nativeEvent as InputEvent).isComposing)update(next.trim());}}
    onCompositionEnd={e=>{if(e.currentTarget.value.trim())update(e.currentTarget.value.trim());}}
    onBlur={e=>{if(e.currentTarget.value.trim() && e.currentTarget.value.trim()!==value)update(e.currentTarget.value.trim());write(undefined);}}
    onKeyDown={e=>{if(e.key==="Enter" && !e.nativeEvent.isComposing)e.currentTarget.blur();}}/>;
}

export function SceneControls({source,disabled}:{source:Source;disabled:boolean}) {
  const tr=useT();
  const {index,script}=source;
  const scene=script.scenes[index];
  const fx=scene.effects??[];
  const editing=useSceneEdit(s=>!!s.edit);
  const maskIndex=useSceneEdit(s=>s.edit?.maskIndex);
  const selection=useSceneEdit(s=>s.edit?.selection);
  const track=selection && scene.kind==="motion" ? scene.tracks[selection.track] : undefined;
  const [message,tell]=useState("");
  const [compositionOpen, setCompositionOpen] = useState(true);
  const [effectsOpen, setEffectsOpen] = useState(true);
  useEffect(() => {
    if (maskIndex !== undefined) setEffectsOpen(true);
  }, [maskIndex]);
  const update=(value:VideoScene,field?:string)=>changeScene(source,value,field);
  const recolor=(color:string)=>update(styleScene(scene,scene.title,color),"accent");
  const length=Math.min(900,script.fps*60-videoFrames(script)+scene.frames);
  const changeEffects=(effects:SceneEffect[],field?:string)=>update({...scene,effects},field);
  const letters=scene.kind==="motion"?scene.tracks.find(t=>t.kind==="text"):true;
  function arrange(action:Parameters<typeof arrangeTracks>[2]) {
    if(scene.kind!=="motion" || !selection)return;
    const result=arrangeTracks(scene.tracks,selection.track,action);
    if(!result)return;
    update({...scene,tracks:result.tracks});
    selectPose(result.next,Math.min(result.tracks[result.next].frames.length-1,selection.pose));
  }
  return <fieldset disabled={disabled} className="scene-controls">
    {track && selection && <section className="pose-panel inline-pose">
      <div className="dock-label"><strong>{track.name}</strong>
        <small>{tr("Keyframe")} {selection.pose+1}/{track.frames.length}</small>
        <button type="button" title={tr("Clear selection")} onClick={()=>selectPose()}>×</button></div>
      <PoseControls track={track} active={selection.pose} onEdit={movePose}/>
      <div className="pose-nav">
        <button disabled={!selection.pose} onClick={()=>selectPose(selection.track,selection.pose-1)} aria-label={tr("Previous keyframe")}>‹</button>
        <button disabled={selection.pose>=track.frames.length-1} onClick={()=>selectPose(selection.track,selection.pose+1)} aria-label={tr("Next keyframe")}>›</button>
        <button className="add-pose" disabled={track.frames.length>=16} onClick={()=>{
          const frame=sceneTime.getState().frame;
          const current=track.frames[selection.pose][0];
          const timing=repeatTiming(track);
          const at=Math.round(timing.scene(current)*scene.frames/100)===frame ? current : timing.source(100*frame/scene.frames);
          const added=insertPose(track,at,selection.pose);
          if(!added){tell("Move the playhead to a wider gap first.");return;}
          tell("");reviseTrack({frames:added.frames});selectPose(selection.track,added.index);
        }}>＋ {tr("Keyframe")}</button>
        <button disabled={track.frames.length<=2} onClick={()=>{
          const frames=track.frames.filter((_,i)=>i!==selection.pose);
          tell("");reviseTrack({frames});selectPose(selection.track,Math.min(frames.length-1,selection.pose));
        }} aria-label={tr("Remove keyframe")}>− ◆</button>
      </div>
      {message && <small role="alert">{tr(message)}</small>}
      {scene.kind==="motion" && <div className="layer-design" key={selection.track+"-"+track.name}>
        <LayerInspector track={track} tracks={scene.tracks} change={reviseTrack}>
          {track.kind==="text" && <label>{tr("Text")}
            <input type="text" aria-label={tr("Track text")} maxLength={84} defaultValue={track.text}
              key={track.text} onKeyDown={e=>{
                if(e.key==="Escape")e.currentTarget.value=track.text??"";
                if((e.key==="Escape"||e.key==="Enter")&&!e.nativeEvent.isComposing)e.currentTarget.blur();
              }} onBlur={e=>{
                const text=e.currentTarget.value.trim();
                if(text && text!==track.text)reviseTrack({text});
                else e.currentTarget.value=track.text??"";
              }}/>
          </label>}
          <div className="layer-style-fields">
            <BlendControl value={track.blend} change={blend=>reviseTrack({blend})}/>
            <input type="color" aria-label={tr("Track color")} value={track.color}
              onChange={e=>reviseTrack({color:e.target.value},"color")}/>
            {track.kind!=="text" && <input type="color" aria-label={tr("Accent")} value={track.accent??track.color}
              onChange={e=>reviseTrack({accent:e.target.value},"track-accent")}/>}
          </div>
        </LayerInspector>
        <div className="track-order">
          <button type="button" aria-label={tr("Send backward")} title={tr("Send backward")} disabled={!selection.track} onClick={()=>arrange("backward")}>↓</button>
          <button type="button" aria-label={tr("Bring forward")} title={tr("Bring forward")} disabled={selection.track===scene.tracks.length-1} onClick={()=>arrange("forward")}>↑</button>
          <button type="button" disabled={scene.tracks.length>=32 || instanceCount(scene.tracks)+instanceCount([track])>maxInstances}
            onClick={()=>arrange("duplicate")}>{tr("Duplicate")}</button>
          <button type="button" disabled={!scene.tracks.some(t=>t!==track && movingTrack(t))} onClick={()=>arrange("remove")}>{tr("Remove")}</button>
        </div>
      </div>}
    </section>}
    <div className="dock-label">
      <button type="button" className="dock-toggle" aria-expanded={compositionOpen}
        onClick={() => setCompositionOpen(!compositionOpen)}>
        <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><path d="m8 2 7 3.5L8 9 1 5.5zM1 8.5 8 12l7-3.5M1 11.5 8 15l7-3.5"/></svg>
        {tr("Composition")}
      </button><small>{script.fps} fps · {script.format}</small>
    </div>
    {compositionOpen && <>
      {letters && <label><span>{tr("Title")}</span>
        <SceneTitle value={scene.title} update={title=>update(styleScene(scene,title,scene.accent),"title")}/>
      </label>}
      <label><span>{tr("Duration")}</span>
        <input type="range" min={12} max={length} step={1} value={scene.frames}
          onChange={e=>update({...scene,frames:e.currentTarget.valueAsNumber},"frames")}/>
        <output>{(scene.frames/script.fps).toFixed(2)}s</output>
      </label>
      <div className="scene-palette"><span>{tr("Accent")}</span>
        {["#ff8459","#ffce72","#77e8cd","#79acff","#bd95fd","#ff81b4"].map(color=>
          <button key={color} aria-label={color} style={{background:color}} aria-pressed={scene.accent.toLowerCase()===color}
            onClick={()=>recolor(color)}/>)}
        <label title={tr("Accent")}><input type="color" aria-label={tr("Accent")} value={scene.accent}
          onChange={e=>recolor(e.target.value)}/></label>
      </div>
      {scene.kind==="spatial" ? (["orbit","tilt","zoom"] as const).map((name,i)=>
        <label key={name}><span>{tr(["Orbit","Tilt","Zoom"][i])}</span>
          <input type="range" min={[-720,-90,40][i]} max={[720,90,160][i]} value={scene.model[name]}
            onChange={e=>update({...scene,model:{...scene.model,[name]:e.currentTarget.valueAsNumber}},name)}/>
          <output>{scene.model[name]}{name==="zoom"?"%":"°"}</output></label>) :
        scene.kind!=="motion" && <label><span>{tr("Entrance")}</span>
          <select value={scene.typography?.title?.entrance??"rise"} onChange={e=>{
            const entrance=typeEntrances.find(key=>key===e.target.value);
            update({...scene,typography:{...scene.typography,title:{...scene.typography?.title,entrance}}});
          }}>{typeEntrances.map(name=><option key={name} value={name}>{tr(name[0].toUpperCase()+name.slice(1))}</option>)}</select></label>}
    </>}
    <div className="dock-label">
      <button type="button" className="dock-toggle" aria-expanded={effectsOpen}
        onClick={() => setEffectsOpen(!effectsOpen)}>
        <span className="fx-symbol" aria-hidden>ƒx</span>{tr("Effects")}
      </button><small>{fx.length} / 6</small>
      <select aria-label={tr("Add effect")} disabled={fx.length>=6} value="" onChange={e=>{
        const kind=effectKinds.find(k=>k===e.target.value);
        if(kind) {
          setEffectsOpen(true);
          changeEffects([...fx,newEffect(kind)]);
        }
      }}><option value="" disabled>＋</option>
        {effectKinds.map(kind=><option key={kind} value={kind}>{tr(effectNames[kind])}</option>)}
      </select>
    </div>
    {effectsOpen && <>
      <GradeShelf source={source}/>
      {fx.map((item,i)=><Fragment key={i+"-"+item.kind}>
      <div className="scene-fx-row">
        <label><input type="checkbox" checked={item.enabled!==false}
          onChange={e=>changeEffects(fx.map((f,j)=>i===j?{...f,enabled:e.target.checked}:f))}/>
          {tr(effectNames[item.kind])}</label>
        <input type="range" min={0} max={100} step={1} disabled={item.enabled===false}
          aria-label={tr(effectNames[item.kind])+" · "+tr("Strength")} value={item.amount}
          onChange={e=>changeEffects(fx.map((f,j)=>i===j?{...f,amount:e.target.valueAsNumber}:f),"amount-"+i)}/>
        <output>{Math.round(item.amount)}%</output>
        <button type="button" className="mask-switch" data-masked={!!item.mask} aria-pressed={maskIndex===i}
          disabled={item.enabled===false} title={tr("Mask")} aria-label={tr("Mask")+" · "+tr(effectNames[item.kind])}
          onClick={()=>{if(beginEdit(source))selectMask(i);}}>
          <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden>
            <path d="M3 3h14v14H3z" strokeDasharray="3 2"/><circle cx="10" cy="10" r="4"/>
          </svg>
        </button>
        <button aria-label={tr("Remove")+" · "+tr(effectNames[item.kind])}
          onClick={()=>changeEffects(fx.filter((_,j)=>j!==i))}>×</button>
      </div>
      {maskIndex===i && <SceneMask effect={item} index={i}/>}
      </Fragment>)}
      {editing && fx.length>0 && <button className="reset-stack" onClick={()=>changeEffects([])}>{tr("Reset all effects")}</button>}
    </>}
  </fieldset>;
}
