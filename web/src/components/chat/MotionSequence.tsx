import { StudioAgent } from "./StudioAgent.js";
import { useT } from "../../i18n/locale.js";
import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import {
  minimumSpan, movingTrack, sequenceSteps, sequenceTracks, timingIssue,
  type MotionDraft, type MotionComponent, type SequencePlan, type SequenceResult,
} from "@openmotion/shared";
import { DraftPlayer, type DraftPlayback } from "./DraftPlayer.js";
import { apiPost, requestError } from "../../api/client.js";
import { getSelectedModel } from "./ModelSelector.js";
import { useUiStore } from "../../store/uiStore.js";
import { TimingPresets } from "../timeline/TimingPresets.js";
import { requestedPreset, resolvePreset, type TimingPattern } from "../timeline/timingLibrary.js";
import "./sequence.css";

interface Props {
  draft:MotionDraft;
  layers:MotionComponent[];
  render:(draft:MotionDraft)=>MotionComponent[];
  width:number;
  height:number;
  fps?:number;
  background?:string;
  initial:string;
  close:()=>void;
  accept:(draft:MotionDraft,prompt:string,source:SequenceResult["source"])=>void;
}

const origins={first:"First",last:"Last",center:"Center",edges:"Edges"} as const;
const curves={linear:"Even",accelerate:"Speed up",decelerate:"Slow down",smooth:"Smooth"} as const;
const seconds=(n:number)=>(n/1000).toFixed(2)+"s";

interface Timing {
  plan:SequencePlan;
  selected:number[];
  source:SequenceResult["source"];
}

const familiesByName={
  ring:/\brings?\b|圆环|光环|圆圈|リング|링|\baros?\b/i, text:/\b(text|titles?|letters?)\b|文字|标题|文本|テキスト|タイトル|텍스트|제목|\b(?:textos?|títulos?)\b/i,
  bar:/\bbars?\b|柱子|条形|柱状|バー|막대|\bbarras?\b/i, orb:/\borbs?\b|球体|小球|구체|\besferas?\b/i,
  glow:/\bglows?\b|光晕|光彩|광채|resplandor/i, panel:/\bpanels?\b|面板|パネル|패널|paneles/i,
};

// Resolve explicit family names locally before the user reviews the selection.
function initialSelection(draft:MotionDraft,moving:number[],prompt:string) {
  if(!prompt || requestedPreset(prompt) || /except|exclude|without|\bnot\b|除了?|排除|不要|别动|以外|除く|제외|빼고|excepto|sin incluir/i.test(prompt)) return moving;
  const kinds=Object.entries(familiesByName).filter(([,pattern])=>pattern.test(prompt)).map(([kind])=>kind);
  return kinds.length ? moving.filter(i=>kinds.includes(draft.tracks[i].kind)) : moving;
}

export function MotionSequence({draft,layers,render,width,height,fps,background,initial,close,accept}:Props) {
  const tr = useT();
  const {durationMs,tracks}=draft;
  const moving=useMemo(()=>tracks.flatMap((t,i)=>movingTrack(t)?[i]:[]),[tracks]);
  const [current,setCurrent]=useState<Timing>(()=>{
    const selected=initialSelection(draft,moving,initial);
    const spreadMs=Math.min(Math.round(durationMs*.3),durationMs-minimumSpan(draft,selected));
    return {selected,source:"local",plan:{origin:"first",curve:"linear",startMs:0,finishMs:durationMs,spreadMs}};
  });
  const {plan,selected,source}=current;
  const [past,setPast]=useState<Timing[]>([]);
  const [future,setFuture]=useState<Timing[]>([]);
  const drag=useRef<"start"|"moving"|null>(null);
  const [compare,setCompare]=useState(false);
  const [prompt,setPrompt]=useState(initial);
  const [pending,setPending]=useState(false);
  const [notice,setNotice]=useState("");
  const [error,setError]=useState("");
  const anchor=useRef<number|undefined>(undefined);
  const controller=useRef<AbortController|undefined>(undefined);
  const play=useRef<DraftPlayback>(null);
  const timeline=useRef<HTMLDivElement>(null);
  const local=useUiStore(s=>s.health?.provider==="mock");
  const count=selected.length;
  const minSpanMs=minimumSpan(draft,selected);
  const issue=timingIssue(plan,count,durationMs,minSpanMs);
  const maxSpread=Math.max(0,plan.finishMs-plan.startMs-minSpanMs);
  const prompts=[
    tr("Center out, {ms} ms each",{ms:Math.min(60,Math.floor(maxSpread/Math.max(1,sequenceSteps("center",count))))}),
    tr("Reverse, total spread {ms} ms",{ms:Math.min(500,maxSpread)}),
    tr("Simultaneous"),
  ];
  const timingError=error||issue;
  const limit=timingError.match(/^Reduce the spread to (\d+) ms or less to keep keyframes apart\.$/);
  const steps=sequenceSteps(plan.origin,count);
  const candidate=useMemo(()=>issue?draft:sequenceTracks(draft,selected,plan),[draft,selected,plan,issue]);
  const preview=useMemo(()=>candidate===draft?layers:render(candidate),[candidate,layers,render]);
  const changed=candidate.tracks.some((t,i)=>t!==tracks[i] && t.frames.some(([at],k)=>Math.abs(at-tracks[i].frames[k][0])>1e-7));
  const families=[...new Set(moving.map(i=>tracks[i].kind))];
  const group=families.find(kind=>selected.every(i=>tracks[i].kind===kind)&&moving.filter(i=>tracks[i].kind===kind).length===count);
  useLayoutEffect(()=>()=>controller.current?.abort(),[]);

  function commit(next:Timing,merge=false) {
    if(!merge) setPast(items=>[...items.slice(-39),current]);
    setCurrent(next);setFuture([]);setNotice("");setError("");
  }
  function travel(redo:boolean) {
    const from=redo?future:past;
    if(pending || !from.length) return;
    (redo?setPast:setFuture)(items=>[...items,current]);
    (redo?setFuture:setPast)(from.slice(0,-1));
    setCurrent(from.at(-1)!);setNotice("");setError("");
    anchor.current=undefined;
  }
  function update(patch:Partial<SequencePlan>,merge=false) {
    if(Object.entries(patch).every(([key,value])=>plan[key as keyof SequencePlan]===value)) return;
    commit({...current,plan:{...plan,...patch}},merge);
  }
  function choose(indices:number[]) {
    const paired=plan.origin==="center"||plan.origin==="edges";
    commit({...current,selected:indices,plan:indices.length===2 && paired?{...plan,origin:"first"}:plan});
  }
  function scrub(e:PointerEvent<HTMLButtonElement>) {
    const box=e.currentTarget.getBoundingClientRect();
    play.current?.seek(Math.round(durationMs*Math.max(0,Math.min(1,(e.clientX-box.left)/box.width))));
  }
  function toggle(index:number,range:boolean) {
    const next=new Set(selected);
    const from=range && anchor.current!==undefined?anchor.current:index;
    const add=!next.has(index);
    for(const i of moving) {
      if(i>=Math.min(index,from) && i<=Math.max(index,from)) {
        if(add) next.add(i); else next.delete(i);
      }
    }
    anchor.current=index;
    choose(moving.filter(i=>next.has(i)));
  }
  function replay(start:number) {
    if(matchMedia("(prefers-reduced-motion: reduce)").matches) play.current?.seek(start);
    else play.current?.playFrom(0);
  }
  function applyPattern(pattern:TimingPattern) {
    const spreadMs=Math.round(pattern.gap*sequenceSteps(pattern.origin,count));
    const next={...plan,origin:pattern.origin,curve:pattern.curve,spreadMs};
    const problem=timingIssue(next,count,durationMs,minSpanMs);
    if(problem) return setError(problem);
    commit({...current,plan:next,source:"local"});
    replay(plan.startMs);
  }
  const presetName=requestedPreset(prompt);
  async function direct() {
    if(pending || !prompt.trim() || count<2) return;
    if(presetName){
      const preset=resolvePreset(presetName,count);
      if(typeof preset==="string")return setError(preset);
      return applyPattern(preset);
    }
    const abort=new AbortController();
    controller.current=abort;
    setPending(true);setError("");setNotice("");
    try {
      const result=await apiPost<SequenceResult>("/chat/drafts/sequence",{
        prompt:prompt.trim(), count, durationMs, minSpanMs, plan, model:getSelectedModel()??undefined,
      },abort.signal);
      if(abort.signal.aborted) return;
      commit({...current,plan:result.plan,source:result.source});
      setNotice(result.repaired?"Timing corrected and checked":"Timing updated");
      replay(result.plan.startMs);
    } catch(e) {
      if(!abort.signal.aborted) setError(requestError(e, tr, e instanceof Error?e.message:"Could not plan timing."));
    } finally {
      if(!abort.signal.aborted) setPending(false);
    }
  }

  return <>
    <header>
      <strong><span>≋</span> {tr("Sequence")}</strong>
      <small>{draft.title} · {seconds(durationMs)}</small>
      <button className="draft-close" aria-label={tr("Close sequence")} onClick={close}>×</button>
    </header>
    <div className="draft-body sequence-body" onKeyDown={e=>{
      if((e.metaKey || e.ctrlKey) && e.key.toLowerCase()==="z" &&
         !(e.target instanceof HTMLTextAreaElement || (e.target instanceof HTMLInputElement && ["number","text"].includes(e.target.type)))) {
        e.preventDefault();travel(e.shiftKey);
      }
    }}>
      <section>
        <DraftPlayer playback={play} layers={preview} width={width} height={height} fps={fps}
          duration={durationMs} background={background} compareLayers={compare?layers:undefined}
          onTime={ms=>timeline.current?.style.setProperty("--cursor",Math.min(100,100*ms/durationMs)+"%")}/>
        <div className="sequence-tools">
          <strong>{count} / {moving.length} {tr("tracks")}</strong>
          {families.length>1 && <select aria-label={tr("Select track family")} disabled={pending}
            value={count===moving.length?"all":group??"custom"} onChange={e=>{
              anchor.current=undefined;
              choose(moving.filter(i=>e.target.value==="all"||tracks[i].kind===e.target.value));
            }}>
            <option disabled value="custom">{tr("Custom")}</option>
            <option value="all">{tr("All moving")}</option>
            {families.map(kind=><option key={kind} value={kind}>{tr(kind)} · {moving.filter(i=>tracks[i].kind===kind).length}</option>)}
          </select>}
          <button aria-pressed={compare} onClick={()=>setCompare(!compare)}>{tr("Compare")}</button>
          <button aria-label={tr("Replay sequence")} onClick={()=>play.current?.playFrom(0)}>{tr("↻ Replay")}</button>
        </div>
        <div className="sequence-list" ref={timeline}>
          <div className="sequence-ruler">
            <button disabled={pending} onClick={()=>{anchor.current=undefined;choose(count===moving.length?[]:moving);}}>
              {count===moving.length?tr("Clear selection"):tr("Select all")}
            </button>
            <div>{[0,.25,.5,.75,1].map(f=><span key={f}>{seconds(f*durationMs)}</span>)}</div>
          </div>
          {moving.map(i=>{
            const track=candidate.tracks[i];
            const first=track.frames[0][0],last=track.frames.at(-1)![0];
            const from=Math.round(first*durationMs/100),to=Math.round(last*durationMs/100);
            return <div className="sequence-row" key={i} data-on={selected.includes(i)}
              style={{"--tone":track.color??"#ff9c68"} as CSSProperties}>
              <button disabled={pending} role="checkbox" aria-checked={selected.includes(i)}
                title={track.name+" · "+tr("Shift-click to select a range")} onClick={e=>toggle(i,e.shiftKey)}>
                <i aria-hidden="true">{selected.includes(i)?"✓":""}</i><span>{track.name}</span>
              </button>
              <button className="sequence-lane" aria-label={tr("Scrub {name} or press Enter to seek to its start",{name:track.name})}
                title={from+"–"+to+" ms · Drag to scrub"}
                onPointerDown={e=>{
                  if(e.button!==0) return;
                  e.currentTarget.setPointerCapture(e.pointerId);scrub(e);
                }}
                onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId)) scrub(e);}}
                onClick={e=>{if(!e.detail) play.current?.seek(from);}}>
                <span style={{left:first+"%",width:(last-first)+"%"}}/>
                {track.frames.map(([at],k)=><i key={k} style={{left:at+"%"}}/>)}
              </button>
              <small>{from} ms</small>
            </div>;
          })}
        </div>
      </section>
      <aside>
        <StudioAgent title={tr("Timing")} target={draft.title} busy={pending} edit={setPrompt}>
        <form onSubmit={e=>{e.preventDefault();void direct();}}>
          <label htmlFor="sequence-prompt">{tr("Direct timing")}</label>
          <textarea id="sequence-prompt" value={prompt} disabled={pending} maxLength={1200}
            onChange={e=>{setPrompt(e.target.value);setNotice("");setError("");}}
            placeholder={tr("From the center, 60 ms apart, speed up…")}/>
          <div className="draft-presets">{prompts.map((value,i)=>
            <button key={value} type="button" disabled={pending || (i===0&&count<3)} onClick={()=>setPrompt(value)}>
              {tr(["Center out","Reverse","Sync"][i])}</button>)}</div>
          <div className="draft-submit">
            <small>{presetName?tr("Saved presets"):local?tr("Local timing"):getSelectedModel()||tr("Auto model")}</small>
            {pending?<button type="button" onClick={e=>{e.preventDefault();controller.current?.abort();setPending(false);}}>{tr("Cancel")}</button>:
              <button type="submit" disabled={count<2 || !prompt.trim()}>{tr("Preview ↵")}</button>}
          </div>
        </form>
        </StudioAgent>
        <fieldset disabled={pending}>
          <legend>{tr("Start order")}</legend>
          <details className="sequence-presets">
            <summary>{tr("Timing presets")}</summary>
            <TimingPresets count={count} select={applyPattern} pattern={issue || !steps?null:{
              origin:plan.origin,curve:plan.curve,gap:plan.spreadMs/steps,
            }}/>
          </details>
          <div className="sequence-order">{(Object.keys(origins) as SequencePlan["origin"][]).map(key=>
            <button key={key} aria-pressed={plan.origin===key} disabled={count<3 && (key==="center"||key==="edges")}
              onClick={()=>update({origin:key})}>
              <svg viewBox="0 0 52 30" aria-hidden="true">{[0,1,2,3,4].map(i=>{
                const x=key==="first"?i:key==="last"?4-i:key==="edges"?2*Math.min(i,4-i):2*Math.abs(2-i);
                return <rect key={i} x={x*6+2} y={2+i*5.5} width={24} height={3} rx={1.5}/>;
              })}</svg>{tr(origins[key])}
            </button>)}</div>
          <label>{tr("Spacing")}<select aria-label={tr("Spacing curve")} value={plan.curve}
            onChange={e=>update({curve:e.target.value as SequencePlan["curve"]})}>
            {Object.entries(curves).map(([key,label])=><option key={key} value={key}>{tr(label)}</option>)}
          </select></label>
          <div className="sequence-time">
            {(["startMs","finishMs","spreadMs"] as const).map((key,i)=><label key={key}>{tr(["Start","Finish","Spread"][i])} (ms)
              <input type="number" aria-label={key} key={plan[key]} min={0} max={durationMs} defaultValue={plan[key]}
                onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur();}}
                onBlur={e=>{
                  const value=e.currentTarget.valueAsNumber;
                  e.currentTarget.value=String(plan[key]);
                  if(Number.isFinite(value)) update({[key]:Math.min(durationMs,Math.max(0,Math.round(value)))});
                }}/>
            </label>)}
          </div>
          <input type="range" aria-label={tr("Total stagger")} min={0} max={maxSpread} value={Math.min(maxSpread,plan.spreadMs)}
            onPointerDown={()=>{drag.current="start";}}
            onLostPointerCapture={()=>{drag.current=null;}}
            onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;}}
            onChange={e=>{
              update({spreadMs:e.target.valueAsNumber},drag.current==="moving");
              if(drag.current) drag.current="moving";
            }}/>
          {!issue && <small>{tr("{n} groups",{n:steps+1})} · {plan.curve==="linear"?tr("{ms} ms apart",{ms:(plan.spreadMs/steps).toFixed(1)}):tr("variable gaps")} · {tr("{ms} ms each",{ms:plan.finishMs-plan.startMs-plan.spreadMs})}</small>}
        </fieldset>
        <div className="sequence-history">
          <button disabled={pending || !past.length} onClick={()=>travel(false)}>↶ {tr("Undo")}</button>
          <button disabled={pending || !future.length} onClick={()=>travel(true)}>↷ {tr("Redo")}</button>
        </div>
        <div className="draft-commit">
          {timingError?<p role="alert">{limit
            ? tr("Reduce the spread to {ms} ms or less to keep keyframes apart.",{ms:limit[1]})
            : tr(timingError)}</p>:<small role="status">{tr(notice||"Only timing changes. Poses stay intact.")}</small>}
          <div>
            <button onClick={close}>{tr("Back")}</button>
            <button disabled={pending || !!timingError || !changed} onClick={()=>accept(candidate,
              "Sequence "+count+" tracks · "+origins[plan.origin]+" · "+plan.spreadMs+" ms spread",source)}>{tr("Keep take →")}</button>
          </div>
        </div>
      </aside>
    </div>
  </>;
}
