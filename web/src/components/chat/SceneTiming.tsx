import { StudioAgent } from "./StudioAgent.js";
import { apiPost, requestError } from "../../api/client.js";
import { getSelectedModel } from "./ModelSelector.js";
import type { StudioToolbar } from "./StudioBar.js";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { compileVideo, frameMs, sceneTrackCount, sequenceSteps, timeScene, type VideoScript, type SequenceResult } from "@openmotion/shared";
import { useT } from "../../i18n/locale.js";
import { TimingPresets } from "../timeline/TimingPresets.js";
import { type TimingPattern } from "../timeline/timingLibrary.js";
import { DraftPlayer, type DraftPlayback } from "./DraftPlayer.js";

export function SceneTiming({script,active,initial,only,fromPrompt,close,apply,toolbar}:{
  toolbar:StudioToolbar;script:VideoScript; active:number; initial:TimingPattern; only:boolean;fromPrompt:boolean;
  close:()=>void; apply:(script:VideoScript,index:number)=>void;
}) {
  const tr=useT();
  const player=useRef<DraftPlayback>(null);
  const [pattern,select]=useState<TimingPattern>({origin:initial.origin,curve:initial.curve,gap:initial.gap});
  const [gap,setGap]=useState(String(initial.gap));
  const [selected,setSelected]=useState(()=>script.scenes.map((_,i)=>!only || i===active));
  const [focus,setFocus]=useState(()=>only || timeScene(script.scenes[active],script.fps,initial)
    ? active : Math.max(0,script.scenes.findIndex(s=>timeScene(s,script.fps,initial))));
  const [touched,setTouched]=useState(fromPrompt);
  const [compare,setCompare]=useState(false);
  const rows=useMemo(()=>script.scenes.map(scene=>timeScene(scene,script.fps,pattern)),[script,pattern]);
  const proposal=useMemo(()=>!touched?script:({...script,scenes:script.scenes.map((s,i)=>selected[i]?rows[i]?.scene??s:s)}),[script,selected,rows,touched]);
  const changed=proposal.scenes.filter((s,i)=>JSON.stringify(s)!==JSON.stringify(script.scenes[i])).length;
  const available=rows.filter(Boolean).length;
  const checked=rows.filter((r,i)=>r&&selected[i]).length;
  const original=useMemo(()=>compileVideo(script,"original"),[script]);
  const preview=useMemo(()=>compileVideo(proposal,"timing"),[proposal]);
  const start=frameMs(script.scenes.slice(0,focus).reduce((n,s)=>n+s.frames,0),script.fps);
  const end=frameMs(script.scenes.slice(0,focus+1).reduce((n,s)=>n+s.frames,0),script.fps);
  const valid=gap!=="" && Number(gap)>=0 && Number(gap)<=75000;
  useLayoutEffect(()=>{
    if(matchMedia("(prefers-reduced-motion: reduce)").matches) player.current?.seek(start+(end-start)*.34);
    else player.current?.playFrom(start);
  },[start,end,preview]);

  const [brief, setBrief] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const request = useRef<AbortController>();
  useLayoutEffect(() => () => request.current?.abort(), []);
  const target = selected[focus] && rows[focus] ? focus : rows.findIndex((r,i)=>r && selected[i]);
  async function direct() {
    if (!brief.trim() || pending || !valid || target < 0) return;
    const controller = new AbortController();
    request.current = controller;
    setPending(true);
    setError("");
    try {
      const scene = script.scenes[target];
      const count = sceneTrackCount(scene);
      const durationMs = frameMs(scene.frames, script.fps);
      const {plan} = await apiPost<SequenceResult>("/chat/drafts/sequence", {
        prompt:brief.trim(), count, durationMs, model:getSelectedModel() ?? undefined,
        minSpanMs: Math.ceil(durationMs * .45),
        plan: {origin:pattern.origin, curve:pattern.curve, startMs:0, finishMs:durationMs,
          spreadMs:rows[target]!.spreadMs},
      },controller.signal);
      if (controller.signal.aborted) return;
      const steps = sequenceSteps(plan.origin,count);
      if (!steps) return setError(tr("Center and edges need at least three tracks."));
      const mean = Math.round(plan.spreadMs / steps * 100) / 100;
      select({gap:mean, origin:plan.origin, curve:plan.curve});
      setGap(String(mean));
      setTouched(true);
      setBrief("");
    } catch (e) {
      if (!controller.signal.aborted) setError(requestError(e, tr, e instanceof Error ? e.message : tr("Could not write script.")));
    } finally {
      setPending(false);
    }
  }

  return <>
    <StudioAgent title={tr("Timing")} busy={pending} preview={{script:proposal,index:focus}}
      target={checked === 1 ? script.scenes[target].title : tr("Scenes")+" · "+checked}
      edit={setBrief} suggestions={["Reverse, 60ms", "Center out, 80ms"]}>
      <form onSubmit={e=>{e.preventDefault();void direct();}}>
        <textarea aria-label={tr("Direct timing")} value={brief} maxLength={1200}
          onChange={e=>setBrief(e.target.value)} disabled={pending || target<0}
          placeholder={tr("From the center, 60 ms apart, speed up…")}/>
        <div className="draft-submit"><small>{tr("Scenes")} · {checked}</small>
          {pending?<button type="button" onClick={()=>request.current?.abort()}>{tr("Cancel")}</button>:
          <button disabled={!brief.trim() || !valid || target<0} type="submit">{tr("Preview ↵")}</button>}
        </div>
        {error && <small role="alert">{error}</small>}
      </form>
    </StudioAgent>
    {toolbar({index:focus,select:only && checked<=1?undefined:setFocus,locked:pending || !valid,pending:touched && changed?proposal:undefined})}
    <div className="timing-layout">
      <section>
        <DraftPlayer playback={player} layers={preview.components} width={preview.width} height={preview.height}
          fps={script.fps} duration={preview.durationMs} loopStart={start} loopEnd={end}
          compareLayers={compare?original.components:undefined}/>
        <div className="timing-subhead">
          <strong>{tr("Scene")} {focus+1} · {script.scenes[focus].title}</strong>
          <button aria-pressed={compare} onClick={()=>setCompare(!compare)}>{tr("Compare")}</button>
          <button onClick={()=>player.current?.playFrom(start)}>↻ {tr("Replay")}</button>
        </div>
        <small>{tr("Cuts and transitions stay in place.")}</small>
      </section>
      <aside ref={node=>{node?.toggleAttribute("inert",pending);}}>
        <TimingPresets count={Math.max(...script.scenes.map(sceneTrackCount))} pattern={valid?pattern:null}
          select={p=>{setTouched(true);select({origin:p.origin,curve:p.curve,gap:p.gap});setGap(String(p.gap));}}/>
        <label className="scene-gap">{tr("Mean gap")} (ms)
          <input type="number" min={0} max={75000} step="any" value={gap} onChange={e=>{
            setTouched(true);setGap(e.target.value);
            if(e.target.validity.valid && e.target.value) select({...pattern,gap:e.target.valueAsNumber});
          }}/>
        </label>
        <div className="timing-subhead"><strong>{tr("Scenes")} · {checked}/{script.scenes.length}</strong>
          <button disabled={!available} onClick={()=>{setTouched(true);setSelected(rows.map(()=>checked!==available));}}>
            {checked===available?tr("Clear selection"):tr("Select all")}
          </button>
        </div>
        <div className="scene-timing-list">
          {rows.map((row,i)=><div key={i}>
            <input type="checkbox" aria-label={tr("Scene")+" "+(i+1)} checked={!!row && selected[i]} disabled={!row}
              onChange={()=>{setTouched(true);setSelected(selected.map((v,j)=>j===i?!v:v));setFocus(i);}}/>
            <button onClick={()=>setFocus(i)} aria-pressed={focus===i}>
              <span>{String(i+1).padStart(2,"0")} · {script.scenes[i].title}</span>
              <small>{!row?tr("Skipped"):!selected[i]?"—":(row.fit?tr("Fitted")+" · ":"")+row.spreadMs+" ms"}</small>
            </button>
          </div>)}
        </div>
        <small>{tr("Short shots use a smaller gap. Single tracks and 3D cameras are skipped.")}</small>
      </aside>
    </div>
    <footer><small role="status">{!valid?tr("Check the preset name and spacing."):!changed?tr("No changes to review."):tr("One undo restores all scenes.")}</small>
      <button onClick={close}>{tr("Cancel")}</button>
      <button className="motion-primary" disabled={pending || !valid || !changed} onClick={()=>apply(proposal,focus)}>
        {tr("Apply")} · {changed}
      </button>
    </footer>
  </>;
}
