import { MaskPlane } from "../inspector/SceneMask.js";
import { AddLayer, makeLayer } from "../chat/LayerInspector.js";
import { CurveButton } from "../timeline/CurveDock.js";
import { useLayoutEffect, useMemo, useRef } from "react";
import { PosePath } from "../chat/PoseEditor.js";
import { compileScene, frameMs, repeatTiming, instanceCount, maxInstances, type DraftTrack } from "@openmotion/shared";
import { useT } from "../../i18n/locale.js";
import { useUiStore } from "../../store/uiStore.js";
import {
  applyEdit, compareScene, editHistory, endEdit, scenePlayer, sceneTime,
  selectMask, movePose, selectPose, trackLayout, reviseTrack, switchScene, changeScene,
  useSceneEdit, useSceneMovie, beginEdit, type Source,
} from "../../store/sceneEdit.js";
import { DraftPlayer } from "../chat/DraftPlayer.js";

export function SceneBar() {
  const tr=useT();
  const edit=useSceneEdit(s=>s.edit)!;
  const busy=!!(edit.saving||edit.pending);
  const scene=edit.script.scenes[edit.index];
  const locks=useUiStore(s=>s.lockedIds);
  const dirty=JSON.stringify(edit.base)!==JSON.stringify(edit.script);
  useLayoutEffect(()=>{
    function key(e:KeyboardEvent){
      if(e.isComposing || e.defaultPrevented || document.querySelector('dialog[open],[role=dialog]'))return;
      const typing=(e.target as HTMLElement)?.closest("input,textarea,select,[contenteditable]");
      const code=e.key.toLowerCase();
      if((e.metaKey || e.ctrlKey) && code==="s") {
        e.preventDefault();void applyEdit(tr);
      } else if(!typing && (e.metaKey || e.ctrlKey) && code==="z"){
        e.preventDefault();editHistory(e.shiftKey);
      } else if(!typing && code==="escape" && !busy && !dirty) endEdit();
    }
    window.addEventListener("keydown",key);
    return ()=>window.removeEventListener("keydown",key);
  },[busy,dirty,tr]);
  return <div className="editor-top scene-bar">
    {edit.script.scenes.length>1 ? <select className="scene-jump" value={edit.index} aria-label={tr("Scene")} disabled={busy}
      onChange={e=>switchScene(Number(e.target.value))}>
      {edit.script.scenes.map((s,i)=><option key={i} value={i}
        disabled={edit.expected?.components.some(c=>c.sceneId===edit.expected!.project.scenes[i].id && locks.has(c.id))}>
        {String(i+1).padStart(2,"0")}　{s.title}</option>)}
    </select> : <span><i style={{background:scene.accent}}/>{scene.title}</span>}
    {scene.kind==="motion" && <AddLayer disabled={busy || scene.tracks.length>=32 || instanceCount(scene.tracks)>=maxInstances}
      add={shape=>{
        const item=makeLayer(shape,scene.tracks);
        changeScene(edit,{...scene,tracks:[...scene.tracks,item]});
        selectPose(scene.tracks.length,1);
      }}/>}
    <button onClick={()=>editHistory()} disabled={busy || !edit.past.length} aria-label={tr("Undo")} title={tr("Undo")}>↶</button>
    <button onClick={()=>editHistory(true)} disabled={busy || !edit.future.length} aria-label={tr("Redo")} title={tr("Redo")}>↷</button>
    <button className="wipe-toggle" aria-pressed={edit.compare} onClick={compareScene}>{tr("Compare")}</button>
    <button disabled={edit.saving} onClick={endEdit}>{tr("Cancel")}</button>
    <button className="scene-apply" disabled={busy} onClick={()=>void applyEdit(tr)}>
      {tr(edit.saving ? "Saving…" : edit.expected ? "Apply" : "Create project")}
    </button>
  </div>;
}

export function SceneStage(){
  const edit=useSceneEdit(s=>s.edit)!;
  const {script,index,base,compare,expected}=edit;
  const movie=useSceneMovie(edit);
  const startBox=useRef<DraftTrack["box"]>();
  const shot=script.scenes[index];
  const selected=edit.selection;
  const track=shot.kind==="motion" && selected ? shot.tracks[selected.track] : undefined;
  const sources=useMemo(()=>trackLayout(shot),[shot]);
  const interactive=edit.maskIndex===undefined && !compare && !edit.pending && !edit.saving && shot.kind==="motion";
  const segment=track && selected ? Math.min(selected.pose,track.frames.length-2) : 0;
  const loopMs=(index:number)=>track && edit.loop ? repeatTiming(track).scene(track.frames[index][0])*movie.durationMs/100 : undefined;
  const before=useMemo(()=>compileScene(base,index,base.scenes[index]),[base,index]);
  const tr=useT();
  useLayoutEffect(()=>{
    const start=frameMs(base.scenes.slice(0,index).reduce((sum,s)=>sum+s.frames,0),base.fps);
    const at=useUiStore.getState().playheadMs-start;
    const pose=expected && at>=0 && at<before.durationMs ? at : before.durationMs*.56;
    const initial=useSceneEdit.getState().edit?.selection;
    const original=useSceneEdit.getState().edit?.script.scenes[index]??base.scenes[index];
    if(initial && original.kind==="motion"){
      const item=original.tracks[initial.track];
      const percentage=repeatTiming(item).scene(item.frames[initial.pose][0]);
      scenePlayer.current?.seek(frameMs(Math.min(original.frames-1,Math.round(percentage*original.frames/100)),base.fps));
    }
    else if (expected || matchMedia("(prefers-reduced-motion: reduce)").matches) scenePlayer.current?.seek(pose);
    else scenePlayer.current?.playFrom(pose);
  },[base,index,before,expected]);
  return <div className="scene-stage">
    <div className="scene-film">
      <DraftPlayer monitor playback={scenePlayer} loopStart={loopMs(segment)} loopEnd={loopMs(segment+1)} layers={movie.components} width={movie.width} height={movie.height}
        layout={interactive && shot.kind==="motion"?{
          sources,focus:selected?.track??-1,
          start:i=>{startBox.current=shot.tracks[i].box;selectPose(i);},
          move:(dx,dy)=>{
            if(!startBox.current)return;
            const [x,y,w,h]=startBox.current;
            const clamp=(v:number)=>Math.max(-1600,Math.min(1600,Math.round(v*10)/10));
            reviseTrack({box:[clamp(x+dx),clamp(y+dy),w,h]},"layout");
          },
        }:undefined}
        overlay={edit.maskIndex!==undefined ? <MaskPlane/> : interactive && track && selected ?
          <PosePath ratio={movie.width/movie.height} track={track} active={selected.pose}
            onSelect={i=>selectPose(selected.track,i)} onEdit={movePose}/> : undefined}
        compareLayers={compare?before.components:undefined} duration={movie.durationMs} fps={script.fps}
        onFrame={frame=>{if(frame!==sceneTime.getState().frame)sceneTime.setState({frame});}}/>
    </div>
    {edit.error && <div role="alert">{tr(edit.error)}</div>}
  </div>;
}

function SceneCursor({frames}:{frames:number}) {
  const cursor=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    function sync(){
      if(cursor.current)cursor.current.style.left=sceneTime.getState().frame/frames*100+"%";
    }
    sync();return sceneTime.subscribe(sync);
  },[frames]);
  return <div className="scene-cursor" ref={cursor}/>;
}

export function SceneTracks({preview}:{preview?:Source}){
  const tr=useT();
  const edit=useSceneEdit(s=>s.edit);
  const source=edit??preview!;
  const {script,index}=source;
  const pick=(track:number,pose?:number)=>{
    if(edit || beginEdit(source))selectPose(track,pose);
  };
  const {frames}=script.scenes[index];
  const movie=useSceneMovie(source);
  function scrub(e:React.PointerEvent<HTMLDivElement>){
    const box=e.currentTarget.getBoundingClientRect();
    const offset=Math.min(1,Math.max(0,(e.clientX-box.left)/box.width));
    scenePlayer.current?.seek(frameMs(Math.min(frames-1,Math.round(offset*frames)),script.fps));
  }
  const scene=script.scenes[index];
  const sources=trackLayout(scene);
  const tracks=movie.components.flatMap((layer,i)=>{
    const source=sources[i];
    if(source===undefined || scene.kind!=="motion")return [{layer,source,name:layer.name,keys:layer.keyframes.map(k=>k.offset)}];
    if(sources[i-1]===source)return [];
    const track=scene.tracks[source];
    return [{layer,source,name:track.name+(track.repeat?" ×"+track.repeat.count:""),keys:track.frames.map(f=>repeatTiming(track).scene(f[0])/100)}];
  }).sort((a,b)=>Number(b.name.startsWith("FX ·"))-Number(a.name.startsWith("FX ·")));
  const effects=scene.effects?.flatMap((f,i)=>f.enabled===false?[]:[i])??[];
  const moving=useRef<{id:number;x:number;percent:number}>();
  function retime(source:number,j:number,pct:number) {
    if(!edit || scene.kind!=="motion" || edit.pending || edit.saving)return;
    const track=scene.tracks[source];
    const next=track.frames.slice();
    const lo=j?next[j-1][0]+.25:0;
    const hi=next[j+1]?next[j+1][0]-.25:100;
    const f=next[j];
    const at=Math.min(hi,Math.max(lo,Number(pct.toFixed(4))));
    if(at===f[0])return;
    next[j]=[at,f[1],f[2],f[3],f[4],f[5]];
    reviseTrack({frames:next},"retime-"+source+"-"+j);
    const frame=Math.min(frames-1,Math.round(repeatTiming({...track,frames:next}).scene(at)*frames/100));
    scenePlayer.current?.seek(frameMs(frame,script.fps));
  }
  const rows=useRef<HTMLDivElement>(null);
  const active=edit?.maskIndex!==undefined ? effects.indexOf(edit.maskIndex) :
    tracks.findIndex(t=>t.source!==undefined && t.source===edit?.selection?.track);
  useLayoutEffect(()=>{
    const list=rows.current;
    const current=list?.querySelector<HTMLElement>(preview?'[data-lead=true]':'button[aria-pressed=true]');
    if (!list || !current) return;
    const offset=current.getBoundingClientRect().top-list.getBoundingClientRect().top;
    const rowHeight = current.offsetHeight;
    const ruler = list.querySelector<HTMLElement>(".scene-names small")?.offsetHeight ?? rowHeight;
    if (!rowHeight) return;
    if (offset < ruler || offset + rowHeight > list.clientHeight) {
      const context = Math.max(0, Math.floor((list.clientHeight - ruler - rowHeight) / (2 * rowHeight)));
      const desired = list.scrollTop + offset - ruler - context * rowHeight;
      // Keep full rows below the sticky ruler, even near the end of the list.
      const limit = Math.floor((list.scrollHeight - list.clientHeight) / rowHeight) * rowHeight;
      const minimum = list.scrollTop + offset + rowHeight - list.clientHeight;
      list.scrollTop = Math.max(minimum, Math.min(desired, limit));
    }
  },[active,preview?.script]);
  return <section className="scene-timeline">
    <header><strong>{tr("Timeline")}</strong><span>{tracks.length} {tr("layers")}</span>
      {edit?.selection && <CurveButton/>}
      <small>{script.fps} fps　·　{frames}f</small></header>
    <div className="scene-rows" ref={rows}>
      <div className="scene-names"><small>{tr("Scene")} {index+1}</small>
        {tracks.map(({name,source},i)=>i<effects.length ?
          <button key={i} data-effect-index={effects[i]} title={name} aria-pressed={edit?.maskIndex===effects[i]}
            onClick={()=>selectMask(effects[i])}><i/><span>{name}</span></button> : source===undefined ? <div key={i} title={name}><i/><span>{name}</span></div>:
          <button key={i} data-lead={name===scene.title} data-track-index={source} title={name} aria-pressed={edit?.selection?.track===source}
            onClick={()=>pick(source)}><i/><span>{name}</span></button>)}
      </div>
      <div className="scene-ticks" onPointerDown={e=>{
        if(e.button!==0)return;
        e.currentTarget.setPointerCapture(e.pointerId);scrub(e);
      }} onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))scrub(e);}}>
        <div>{Array.from({length:9},(_,i)=><small key={i}>{Math.round(frames*i/8)}f</small>)}</div>
        {tracks.map(({keys,source},i)=><div key={i} data-selected={active===i}><div>
          {keys.map((offset,j)=>source===undefined ? <i key={j} style={{left:offset*100+"%"}}/>:
            <button key={j} style={{left:offset*100+"%"}} aria-label={tr("Keyframe")+" "+(j+1)}
              aria-pressed={edit?.selection?.track===source && edit?.selection.pose===j}
              disabled={!!edit?.saving||!!edit?.pending}
              onPointerDown={e=>{
                e.stopPropagation();
                if(!e.isPrimary || e.button!==0)return;
                pick(source,j);
                moving.current={id:e.pointerId,x:e.clientX,percent:offset*100};
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={e=>{
                const from=moving.current;
                if(!from || from.id!==e.pointerId || scene.kind!=="motion" || !e.currentTarget.hasPointerCapture(e.pointerId))return;
                const dx=e.clientX-from.x;
                if(Math.abs(dx)<2)return;
                const percent=from.percent+100*dx/e.currentTarget.parentElement!.getBoundingClientRect().width;
                const at=e.shiftKey?percent:Math.round(percent*frames/100)*100/frames;
                retime(source,j,j?repeatTiming(scene.tracks[source]).source(at):at);
              }}
              onLostPointerCapture={()=>{moving.current=undefined;}}
              onKeyDown={e=>{
                if(scene.kind!=="motion" || !["ArrowLeft","ArrowRight"].includes(e.key))return;
                e.preventDefault();
                pick(source,j);
                const at=offset*100+(e.key==="ArrowLeft"?-1:1)*(e.shiftKey?10:1)*100/frames;
                retime(source,j,j?repeatTiming(scene.tracks[source]).source(at):at);
              }}
              onClick={e=>{if(!e.detail)pick(source,j);}}/>)}
        </div></div>)}
        <SceneCursor frames={frames}/>
      </div>
    </div>
  </section>;
}
