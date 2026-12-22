import { createPortal } from "react-dom";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  previewTiming, sequenceFraction, sequenceSteps,
  type MotionComponent, type SequenceResult,
} from "@openmotion/shared";
import { apiPost } from "../../api/client.js";
import { useT } from "../../i18n/locale.js";
import { commitTrackTiming, useProjectStore } from "../../store/projectStore.js";
import { useUiStore } from "../../store/uiStore.js";
import { DraftPlayer, type DraftPlayback } from "../chat/DraftPlayer.js";
import { getSelectedModel } from "../chat/ModelSelector.js";
import { requestedPreset, resolvePreset, type TimingPattern } from "./timingLibrary.js";
import { TimingPresets } from "./TimingPresets.js";

type Props = {
  layers: MotionComponent[];
  selected: Set<string>;
  locked: Set<string>;
  disabled: boolean;
  stop: () => void;
};

const modes = ["Move together", "Align starts", "Stagger"] as const;
const origins={first:"First",last:"Last",center:"Center",edges:"Edges"};
const curves={linear:"Even",accelerate:"Speed up",decelerate:"Slow down",smooth:"Smooth"};
const valid=(v:string)=>v!=="" && Number.isSafeInteger(Number(v)) && Number(v)>=0 && Number(v)<=2147483647;
const close=()=>useUiStore.setState({trackTimingPrompt:undefined});

export function TrackTiming({layers,selected,locked,disabled,stop}:Props) {
  const tr = useT();
  const prompt=useUiStore(s=>s.trackTimingPrompt);
  const tracks=useMemo(()=>layers.filter(c => selected.has(c.id) && !locked.has(c.id))
    .sort((a,b) => a.orderIndex-b.orderIndex),[layers,selected,locked]);
  useLayoutEffect(()=>()=>{close();},[tracks]);
  return <>
    <button type="button" className="timing-trigger" disabled={disabled || !tracks.length}
      title={tr("Edit track timing")} aria-label={tr("Edit track timing")}
      onClick={()=>{stop();useUiStore.setState({trackTimingPrompt:""});}}>
      <span aria-hidden>≋</span> {selected.size} {tr("selected")} ▾
    </button>
    {prompt!==undefined && tracks.length>0 && createPortal(
      <TimingDialog layers={layers} tracks={tracks} disabled={disabled}
        skipped={selected.size-tracks.length} initial={prompt}/>,document.body)}
  </>;
}

function TimingDialog({layers,tracks,skipped,disabled,initial}:{
  layers:MotionComponent[];tracks:MotionComponent[];skipped:number;disabled:boolean;initial:string;
}) {
  const tr=useT();
  const dialog=useRef<HTMLDialogElement>(null);
  const player=useRef<DraftPlayback>(null);
  const request=useRef<AbortController>();
  const project=useProjectStore(s=>s.project)!;
  const size=useUiStore(s=>s.canvasSize);
  const local=useUiStore(s=>s.health?.provider==="mock");
  const [requested]=useState(()=>{
    const name=requestedPreset(initial);
    return name ? resolvePreset(name,tracks.length) : undefined;
  });
  const preset=typeof requested==="object" ? requested : undefined;
  const [mode,setMode]=useState<typeof modes[number]>(preset?"Stagger":"Move together");
  const first=Math.min(...tracks.map(c=>c.delayMs));
  const [start,setStart]=useState(String(first));
  const [gap,setGap]=useState(String(preset?.gap??80));
  const [origin,setOrigin]=useState<TimingPattern["origin"]>(preset?.origin??"first");
  const [curve,setCurve]=useState<TimingPattern["curve"]>(preset?.curve??"linear");
  const [compare,setCompare]=useState(false);
  const [prompt,setPrompt]=useState(initial);
  const [pending,setPending]=useState(false);
  const [error,setError]=useState(typeof requested==="string"?requested:"");
  const [notice,setNotice]=useState("");
  useLayoutEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    return ()=>{request.current?.abort();el.close();};
  },[]);
  const stagger=mode==="Stagger";
  const anchor=valid(start) ? Number(start) : first;
  const validGap=gap!=="" && Number.isFinite(Number(gap)) && Number(gap)>=0 && Number(gap)<=75000;
  const steps=sequenceSteps(origin,tracks.length);
  const spreadMs=Math.round((validGap?Number(gap):0)*steps);
  const {bars,preview,end}=useMemo(()=>{
    const changes=new Map(tracks.map((c,i)=>{
      const offset=stagger ? Math.round(spreadMs*sequenceFraction(i,tracks.length,{origin,curve}))
        : mode==="Move together" ? c.delayMs-first : 0;
      return [c.id,anchor+offset];
    }));
    const bars=tracks.map(c=>({
      name:c.name,start:changes.get(c.id)!,old:c.delayMs,
      duration:c.durationMs*(c.iterationCount==="infinite" ? 1 : c.iterationCount),
    }));
    const end=Math.max(...bars.map(b=>Math.max(b.start,b.old)+b.duration));
    const preview=layers.map(c=>changes.has(c.id)?{...c,delayMs:changes.get(c.id)!}:c);
    return {bars,preview,end};
  },[layers,tracks,mode,stagger,origin,curve,spreadMs,anchor,first]);
  const timing=useMemo(()=>previewTiming(preview,project),[preview,project]);
  const duration=compare ? Math.max(timing.duration,previewTiming(layers,project).duration) : timing.duration;
  const canApply=valid(start) && (!stagger || validGap) && bars.every(b=>valid(String(b.start))) &&
    bars.some(b=>b.old!==b.start) && !disabled && !pending && !error;

  function select(pattern:TimingPattern){
    setOrigin(pattern.origin);
    setCurve(pattern.curve);
    setGap(String(pattern.gap));
    setMode("Stagger");
    setError("");
    setNotice("");
  }

  const outsideWindow=anchor+spreadMs>=75000;
  const presetName=requestedPreset(prompt);
  const canDirect=!pending && !disabled && prompt.trim() && tracks.length>=2 && tracks.length<=32 &&
    valid(start) && (!!presetName || (validGap && !outsideWindow));
  async function direct(){
    if(!canDirect)return;
    if(presetName){
      const preset=resolvePreset(presetName,tracks.length);
      if(typeof preset==="string")return setError(preset);
      select(preset);
      setNotice("Timing updated");
      return;
    }
    const controller=new AbortController();
    request.current=controller;
    setPending(true);
    setError("");
    setNotice("");
    try{
      const result=await apiPost<SequenceResult>("/chat/drafts/sequence",{
        startsOnly:true,count:tracks.length,prompt:prompt.trim(),model:getSelectedModel()??undefined,
        durationMs:75000,minSpanMs:1,
        plan:{origin,curve,startMs:anchor,finishMs:75000,spreadMs},
      },controller.signal);
      if(controller.signal.aborted)return;
      const plan=result.plan;
      const n=sequenceSteps(plan.origin,tracks.length);
      select({...plan,gap:Number((plan.spreadMs/n).toFixed(6))});
      setStart(String(plan.startMs));
      setNotice(result.repaired?"Timing corrected and checked":"Timing updated");
    }catch(e){
      if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Could not plan timing.");
    }finally{
      if(!controller.signal.aborted)setPending(false);
    }
  }

  const limit=error.match(/^Reduce the spread to (\d+) ms or less to keep keyframes apart\.$/);
  return <dialog className="track-timing" ref={dialog} aria-label={tr("Edit track timing")}
    onKeyDown={e=>e.stopPropagation()} onCancel={close}>
    <form onSubmit={async e=>{
      e.preventDefault();
      if(!canApply)return;
      if(await commitTrackTiming(layers,preview))close();
      else setError("Could not save timing. Reopen the project.");
    }}>
      <header><strong>{tr("Edit track timing")}</strong><span>{tracks.length} {tr("tracks")}</span>
        <button type="button" aria-label={tr("Cancel")} onClick={close}>×</button></header>
      <div className="timing-layout">
        <section>
          <DraftPlayer playback={player} width={size.width} height={size.height} duration={duration}
            layers={preview} compareLayers={compare?layers:undefined} fps={timing.fps}
            background={String(project.tokens.artboardBackground||"")}/>
          <div className="timing-subhead">
            <strong>{tr("Start order")}</strong>
            <button type="button" aria-pressed={compare} onClick={()=>setCompare(!compare)}>{tr("Compare")}</button>
            <button type="button" onClick={()=>player.current?.playFrom(Math.max(0,anchor-150))}>↻ {tr("Replay")}</button>
          </div>
          <div className="timing-chart">
            {bars.map((bar,i)=><button type="button" key={tracks[i].id} className="timing-row"
              onClick={()=>player.current?.seek(bar.start)} title={tr("Go to frame")}>
              <span>{bar.name}</span><span className="timing-lane">
                <i style={{left:100*bar.old/end+"%",width:100*bar.duration/end+"%"}}/>
                <b style={{left:100*bar.start/end+"%",width:100*bar.duration/end+"%"}}/>
              </span><output>{bar.start} ms</output>
            </button>)}
          </div>
        </section>
        <aside>
          {tracks.length>=2 && tracks.length<=32 && <div className="timing-direct">
            <label htmlFor="timing-prompt">✦ {tr("Direct timing")}</label>
            <textarea id="timing-prompt" value={prompt} disabled={pending} maxLength={1200}
              placeholder={tr("From the center, 60 ms apart, speed up…")}
              onChange={e=>{setPrompt(e.target.value);setError("");setNotice("");}}
              onKeyDown={e=>{
                if(e.key==="Enter" && !e.shiftKey && !e.nativeEvent.isComposing){e.preventDefault();void direct();}
              }}/>
            <div className="timing-subhead">
              <small>{presetName?tr("Saved presets"):outsideWindow?tr("Keep starts below 75 s for the Agent."):notice?tr(notice):local?tr("Local timing"):getSelectedModel()||tr("Auto model")}</small>
              {pending?<button type="button" onClick={()=>{request.current?.abort();setPending(false);}}>{tr("Cancel")}</button>:
                <button type="button" disabled={!canDirect}
                  onClick={direct}>{tr("Preview ↵")}</button>}
            </div>
          </div>}
          <fieldset disabled={pending || disabled} onChange={()=>setError("")}>
            <TimingPresets count={tracks.length} select={select}
              pattern={stagger && validGap?{origin,curve,gap:Number(gap)}:null}/>
            <div className="timing-modes">{modes.map(m=>
              <button type="button" key={m} aria-pressed={mode===m} disabled={m!=="Move together" && tracks.length<2}
                onClick={()=>{setMode(m);setError("");}}>{tr(m)}</button>)}</div>
            <div className="timing-fields">
              <label>{tr("Start")} (ms)<input type="number" min="0" required value={start}
                onChange={e=>setStart(e.target.value)}/></label>
              <button type="button" onClick={()=>setStart(String(Math.round(useUiStore.getState().playheadMs)))}>{tr("At playhead")}</button>
              {stagger && <>
                <label>{tr(curve==="linear"?"Spacing":"Mean gap")} (ms)<input type="number" min="0" step="any" max="75000"
                  required value={gap} onChange={e=>setGap(e.target.value)}/></label>
                <button type="button" onClick={()=>setOrigin(({first:"last",last:"first",center:"edges",edges:"center"} as const)[origin])}>⇅ {tr("Reverse")}</button>
              </>}
            </div>
            {stagger && <div className="timing-curve">
              <label>{tr("Start order")}<select value={origin} onChange={e=>setOrigin(e.target.value as typeof origin)}>
                {Object.entries(origins).map(([id,label])=><option value={id} key={id}
                  disabled={tracks.length<3 && (id==="center"||id==="edges")}>{tr(label)}</option>)}
              </select></label>
              <label>{tr("Spacing curve")}<select value={curve} onChange={e=>setCurve(e.target.value as typeof curve)}>
                {Object.entries(curves).map(([id,label])=><option value={id} key={id}>{tr(label)}</option>)}
              </select></label>
              <small>{tr("Total stagger")} · {spreadMs} ms</small>
            </div>}
          </fieldset>
        </aside>
      </div>
      <footer>
        {error?<small role="alert">{limit
          ? tr("Use a total stagger of {ms} ms or less.",{ms:limit[1]}) : tr(error)}</small>:
          <small role="status">{skipped?tr("Skipping {n} locked tracks",{n:skipped}):tr("Durations stay fixed")}</small>}
        <button type="button" onClick={close}>{tr("Cancel")}</button>
        <button className="motion-primary" disabled={!canApply}>{tr("Apply")}</button>
      </footer>
    </form>
  </dialog>;
}
