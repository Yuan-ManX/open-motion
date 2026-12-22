import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { sequenceFraction } from "@openmotion/shared";
import { useT } from "../../i18n/locale.js";
import { downloadBlob } from "../../utils/download.js";
import { importRows, libraryLimit, packData, readPack, type Preset, type TimingPattern } from "./timingLibrary.js";

export function PatternIcon({pattern}:{pattern:TimingPattern}) {
  return <svg viewBox="0 0 68 35" aria-hidden="true">{Array.from({length:7},(_,i)=>
    <rect key={i} x={2+sequenceFraction(i,7,pattern)*36} y={1+i*5} width={27} height={3} rx={1.5}/>
  )}</svg>;
}

export function PresetTransfer({items,close,save}:{
  items:Preset[]; close:()=>void; save:(next:Preset[])=>boolean;
}) {
  const tr=useT();
  const modal=useRef<HTMLDialogElement>(null);
  const file=useRef<HTMLInputElement>(null);
  const [incoming,setIncoming]=useState<Preset[]|null>(null);
  const [selected,setSelected]=useState<string[]>([]);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(false);
  const rows=incoming?importRows(items,incoming):items.map(preset=>({preset,duplicate:false}));
  const available=rows.filter(row=>!row.duplicate).map(row=>row.preset);
  const chosen=available.filter(p=>selected.includes(p.name));
  const capacity=libraryLimit-items.length;
  const full=incoming && chosen.length>capacity;
  useLayoutEffect(()=>{
    const node=modal.current!;
    node.showModal();
    return ()=>node.close();
  },[]);

  async function load(input:File) {
    setLoading(true);
    setError("");
    try {
      const data=await readPack(input);
      setIncoming(data);
      setSelected(importRows(items,data).filter(row=>!row.duplicate).map(row=>row.preset.name));
    } catch {
      setIncoming(null);
      setSelected([]);
      setError("Choose a valid OpenMotion timing file (up to 32 KB).");
    } finally {
      setLoading(false);
    }
  }

  function confirm() {
    if(!chosen.length || full || loading) return;
    if(incoming) {
      if(!save([...items,...chosen])) return setError("Could not save presets. Reopen the library.");
    } else {
      downloadBlob(new Blob([packData(chosen)],{type:"application/json"}),"openmotion.timing.json");
    }
    close();
  }

  return createPortal(<dialog className="preset-transfer" ref={modal} aria-label={tr("Share presets")}
    onCancel={event=>{event.stopPropagation();close();}} onKeyDown={event=>event.stopPropagation()} onClick={event=>event.stopPropagation()}>
    <header>
      <strong>{tr("Share presets")}</strong>
      <button type="button" aria-label={tr("Close")} onClick={close}>×</button>
    </header>
    <div className="preset-actions">
      <input hidden ref={file} type="file" accept=".json,application/json" onChange={e=>{
        const picked=e.target.files?.[0];
        e.target.value="";
        if(picked) void load(picked);
      }}/>
      <button type="button" disabled={loading} onClick={()=>file.current?.click()}>↑ {tr("Open timing file")}</button>
      {incoming && <button type="button" disabled={loading} onClick={()=>{
        setIncoming(null);setSelected([]);setError("");
      }}>{tr("Back")}</button>}
    </div>
    <p>{tr(incoming?"Existing presets stay intact. Conflicting names get a number.":
      "Files contain only preset names, direction, curve and spacing.")}</p>
    <div className="preset-actions">
      <strong>{incoming?tr("Import preview"):tr("Saved presets")}</strong>
      {available.length>0 && <button type="button" onClick={()=>setSelected(chosen.length===available.length?[]:available.map(p=>p.name))}>
        {tr(chosen.length===available.length?"Clear selection":"Select all")}
      </button>}
    </div>
    <div className="preset-list">
      {!rows.length && <p>{tr("Save a preset or open a timing file.")}</p>}
      {rows.map(({preset,duplicate})=><label key={preset.name} data-duplicate={duplicate}>
        <input type="checkbox" checked={!duplicate && selected.includes(preset.name)} disabled={duplicate}
          onChange={e=>setSelected(e.target.checked?[...selected,preset.name]:selected.filter(n=>n!==preset.name))}/>
        <PatternIcon pattern={preset}/>
        <span>{preset.name}</span>
        <small>{duplicate?tr("Already saved") : +preset.gap.toFixed(2)+" ms"}</small>
      </label>)}
    </div>
    {(error || full) && <p role="alert">{error?tr(error):tr("Choose up to {n} more presets.",{n:capacity})}</p>}
    <footer>
      <span>{items.length} / {libraryLimit} · {tr("Saved presets")}</span>
      <button type="button" disabled={loading || !chosen.length || !!full} onClick={confirm}>
        {tr(incoming?"Import ({n})":"Download ({n})",{n:chosen.length})}
      </button>
    </footer>
  </dialog>,document.body);
}
