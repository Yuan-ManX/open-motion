import { useEffect, useState } from "react";
import { useT } from "../../i18n/locale.js";
import { PresetTransfer, PatternIcon } from "./PresetTransfer.js";
import { findPreset, library, libraryLimit, readLibrary, storageKey, type Preset, type TimingPattern } from "./timingLibrary.js";

const examples:Preset[] = [
  {name:"Cascade",origin:"first",curve:"linear",gap:80},
  {name:"Ripple",origin:"center",curve:"smooth",gap:120},
  {name:"Converge",origin:"edges",curve:"accelerate",gap:100},
  {name:"Backflow",origin:"last",curve:"decelerate",gap:65},
];

export function TimingPresets({count,pattern,select}:{
  count:number; pattern:TimingPattern|null; select:(preset:TimingPattern)=>void;
}) {
  const tr=useT();
  const [items,setItems]=useState(readLibrary);
  const [name,setName]=useState("");
  const [sharing,setSharing]=useState(false);
  const [editing,setEditing]=useState(false);
  const [message,setMessage]=useState("");
  const [removing,setRemoving]=useState("");
  useEffect(()=>{
    const sync=(e:StorageEvent)=>{
      if(e.key===storageKey || e.key===null) {
        setItems(readLibrary());
        setSharing(false);
        setRemoving("");
      }
    };
    window.addEventListener("storage",sync);
    return ()=>window.removeEventListener("storage",sync);
  },[]);
  function store(next:Preset[]){
    const checked=library.safeParse(next);
    if(!checked.success) {
      setMessage("Check the preset name and spacing.");
      return false;
    }
    if(JSON.stringify(items)!==JSON.stringify(readLibrary())){
      setItems(readLibrary());
      setSharing(false);
      setMessage("Could not save presets. Reopen the library.");
      return false;
    }
    try {
      localStorage.setItem(storageKey,JSON.stringify(checked.data));
      setItems(checked.data);
      setEditing(false);
      setRemoving("");
      setName("");
      setMessage("");
      return true;
    } catch {setMessage("Browser storage is unavailable.");return false;}
  }
  function save(){
    if(!items || !pattern || !name.trim()) return;
    if(findPreset(items,name)) return setMessage("That name is already in use.");
    store([...items,{name:name.trim(),...pattern}]);
  }
  const unavailable=(p:Preset)=>count<2 || (count<3 && (p.origin==="center" || p.origin==="edges"));
  return <div className="timing-presets">
    <div className="timing-subhead"><strong>{tr("Timing presets")}</strong>
      <button type="button" disabled={!items} className="timing-share" aria-label={tr("Share presets")} title={tr("Share presets")}
        onClick={()=>{setRemoving("");setEditing(false);setMessage("");setSharing(true);}}>
        <svg viewBox="0 0 20 20" width="15" height="15" aria-hidden="true" stroke="currentColor" strokeWidth="1.7" fill="none" strokeLinejoin="round" strokeLinecap="round">
          <path d="M6 15V3m-4 4 4-4 4 4m4-2v12m-4-4 4 4 4-4"/>
        </svg>{tr("Share")}
      </button>
      <button type="button" disabled={!pattern || !items || items.length>=libraryLimit}
        aria-expanded={editing} onClick={()=>{setEditing(!editing);setMessage("");setRemoving("");}}>
        + {tr("Save preset")}
      </button>
    </div>
    {sharing && items && <PresetTransfer items={items} close={()=>setSharing(false)} save={store}/>}
    <div className="timing-examples">
      {examples.map(p=><button type="button" key={p.name} disabled={unavailable(p)}
        aria-pressed={pattern?.origin===p.origin && pattern.curve===p.curve && pattern.gap===p.gap}
        onClick={()=>select(p)}>
        <PatternIcon pattern={p}/>
        {tr(p.name)}
      </button>)}
    </div>
    {editing && <div className="timing-save">
      <input autoFocus aria-label={tr("Preset name")} placeholder={tr("Preset name")} maxLength={40}
        value={name} onChange={e=>{setName(e.target.value);setMessage("");}}
        onKeyDown={e=>{
          if(e.key==="Enter" && !e.nativeEvent.isComposing){e.preventDefault();save();}
          if(e.key==="Escape"){e.preventDefault();setEditing(false);}
        }}/>
      <button type="button" disabled={!name.trim() || !pattern} onClick={save}>{tr("Save")}</button>
    </div>}
    {items && items.length>0 && <div className="timing-saved">
      {items.map(p=><div key={p.name}>
        <button type="button" disabled={unavailable(p)} onClick={()=>{select(p);setRemoving("");}}>
          <span>{p.name}</span><small>{+p.gap.toFixed(2)} ms</small>
        </button>
        {removing===p.name ? <>
          <button type="button" onClick={()=>setRemoving("")}>{tr("Cancel")}</button>
          <button type="button" onClick={()=>store(items.filter(item=>item.name!==p.name))}>{tr("Delete")}</button>
        </> : <button type="button" aria-label={tr("Delete preset {name}",{name:p.name})}
          onClick={()=>setRemoving(p.name)}>×</button>}
      </div>)}
    </div>}
    <small role="status">{tr(!items ? "Browser storage is unavailable." : message ||
      (items.length===libraryLimit ? "Preset library full" : "Presets stay in this browser."))}</small>
  </div>;
}
