import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { compileVideo, frameMs, sceneTrackCount, timeScene, type VideoScript } from "@openmotion/shared";
import { useT } from "../../i18n/locale.js";
import { TimingPresets } from "../timeline/TimingPresets.js";
import { type TimingPattern } from "../timeline/timingLibrary.js";
import { DraftPlayer, type DraftPlayback } from "./DraftPlayer.js";

export function SceneTiming({script,active,initial,only,close,apply}:{
  script:VideoScript; active:number; initial:TimingPattern; only:boolean;
  close:()=>void; apply:(script:VideoScript,index:number)=>void;
}) {
  const tr=useT();
  const modal=useRef<HTMLDialogElement>(null);
  const player=useRef<DraftPlayback>(null);
  const [pattern,select]=useState<TimingPattern>({origin:initial.origin,curve:initial.curve,gap:initial.gap});
  const [gap,setGap]=useState(String(initial.gap));
  const [selected,setSelected]=useState(()=>script.scenes.map((_,i)=>!only || i===active));
  const [focus,setFocus]=useState(()=>only || timeScene(script.scenes[active],script.fps,initial)
    ? active : Math.max(0,script.scenes.findIndex(s=>timeScene(s,script.fps,initial))));
  const [compare,setCompare]=useState(false);
  const rows=useMemo(()=>script.scenes.map(scene=>timeScene(scene,script.fps,pattern)),[script,pattern]);
  const proposal=useMemo(()=>({...script,scenes:script.scenes.map((s,i)=>selected[i]?rows[i]?.scene??s:s)}),[script,selected,rows]);
  const changed=proposal.scenes.filter((s,i)=>JSON.stringify(s)!==JSON.stringify(script.scenes[i])).length;
  const available=rows.filter(Boolean).length;
  const checked=rows.filter((r,i)=>r&&selected[i]).length;
  const original=useMemo(()=>compileVideo(script,"original"),[script]);
  const preview=useMemo(()=>compileVideo(proposal,"timing"),[proposal]);
  const start=frameMs(script.scenes.slice(0,focus).reduce((n,s)=>n+s.frames,0),script.fps);
  const end=frameMs(script.scenes.slice(0,focus+1).reduce((n,s)=>n+s.frames,0),script.fps);
  const valid=gap!=="" && Number(gap)>=0 && Number(gap)<=75000;
  useLayoutEffect(()=>{
    const el=modal.current!;
    el.showModal();
    return ()=>el.close();
  },[]);
  useLayoutEffect(()=>{
    if(matchMedia("(prefers-reduced-motion: reduce)").matches) player.current?.seek(start+(end-start)*.34);
    else player.current?.playFrom(start);
  },[start,end,preview]);

  return <dialog ref={modal} className="track-timing shot-rhythm" aria-label={tr("Scene timing")}
    onCancel={close} onKeyDown={e=>e.stopPropagation()}>
    <header><strong>{tr("Scene timing")}</strong><span>{script.fps} fps · {tr("Timing locked")}</span>
      <button aria-label={tr("Close")} onClick={close}>×</button></header>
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
      <aside>
        <TimingPresets count={Math.max(...script.scenes.map(sceneTrackCount))} pattern={valid?pattern:null}
          select={p=>{select({origin:p.origin,curve:p.curve,gap:p.gap});setGap(String(p.gap));}}/>
        <label className="scene-gap">{tr("Mean gap")} (ms)
          <input type="number" min={0} max={75000} step="any" value={gap} onChange={e=>{
            setGap(e.target.value);
            if(e.target.validity.valid && e.target.value) select({...pattern,gap:e.target.valueAsNumber});
          }}/>
        </label>
        <div className="timing-subhead"><strong>{tr("Scenes")} · {checked}/{script.scenes.length}</strong>
          <button disabled={!available} onClick={()=>setSelected(rows.map(()=>checked!==available))}>
            {checked===available?tr("Clear selection"):tr("Select all")}
          </button>
        </div>
        <div className="scene-timing-list">
          {rows.map((row,i)=><div key={i}>
            <input type="checkbox" aria-label={tr("Scene")+" "+(i+1)} checked={!!row && selected[i]} disabled={!row}
              onChange={()=>{setSelected(selected.map((v,j)=>j===i?!v:v));setFocus(i);}}/>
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
      <button className="motion-primary" disabled={!valid || !changed} onClick={()=>apply(proposal,focus)}>
        {tr("Apply")} · {changed}
      </button>
    </footer>
  </dialog>;
}
