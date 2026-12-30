import { useMemo, useRef, useState } from "react";
import { z } from "zod";
import { EffectStackSchema, looks, opticalLooks, sceneLook, type SceneEffect, type VideoScript } from "@openmotion/shared";
import { useT } from "../../i18n/locale.js";
import { downloadBlob } from "../../utils/download.js";
import { ScenePoster } from "./ScenePoster.js";

const storageKey="openmotion.looks.v1";
const limit=12;
const lookFile=z.strictObject({
  type:z.literal("openmotion.look"),version:z.literal(1),effects:EffectStackSchema.min(1),
});
const library=z.array(z.strictObject({
  name:z.string().trim().min(1).max(32),
  effects:EffectStackSchema.min(1),
})).max(limit);
type Collection=z.infer<typeof library>;
function read():Collection|null {
  try { return library.parse(JSON.parse(localStorage.getItem(storageKey)??"[]")); }
  catch { return null; }
}

export function LookShelf({script,index,stack,locked,apply}:{
  script:VideoScript;index:number;stack:SceneEffect[];locked:boolean;apply:(next:SceneEffect[],compare?:boolean)=>void;
}){
  const tr=useT();
  const [group,setGroup]=useState<"Film"|"Light & texture"|"Saved">("Film");
  const [items,setItems]=useState(read);
  const [name,setName]=useState("");
  const [saving,setSaving]=useState(false);
  const [deleting,setDeleting]=useState("");
  const [error,setError]=useState("");
  const file=useRef<HTMLInputElement>(null);
  const [incoming,setIncoming]=useState<SceneEffect[]>();
  const [opening,setOpening]=useState(false);
  const scene=script.scenes[index];
  const importedShot=useMemo(()=>incoming?{...scene,effects:incoming}:null,[scene,incoming]);
  async function openLook(input:File){
    setError("");setIncoming(undefined);setOpening(true);
    try {
      if(input.size>262144)throw new Error();
      const data=lookFile.parse(JSON.parse(await input.text()));
      setIncoming(data.effects);
    }catch{setError("Choose a valid OpenMotion look file up to 256 KB.");}
    finally{setOpening(false);}
  }
  function download(){
    // Only share the optical recipe. Do not include scene content or project identifiers.
    const pack=lookFile.parse({type:"openmotion.look",version:1,effects:stack});
    downloadBlob(new Blob([JSON.stringify(pack,null,2)],{type:"application/json"}),"openmotion.look.json");
  }
  // Posters are paused renders of this shot. Never compile extra scenes during playback.
  const samples=useMemo(()=>{
    const choices=group==="Saved"?items??[]:(group==="Film"?looks:opticalLooks).map(name=>({name,effects:sceneLook(name)}));
    return choices.map(({name,effects})=>({name,shot:{...scene,effects}}));
  },[group,items,scene]);
  function store(next:Collection){
    try {
      const current=read();
      if(!current)throw new Error();
      if(JSON.stringify(current)!==JSON.stringify(items)){
        setItems(current);setError("Looks changed in another tab. Try again.");return;
      }
      const data=library.parse(next);
      localStorage.setItem(storageKey,JSON.stringify(data));
      setItems(data);setSaving(false);setDeleting("");setName("");setError("");setGroup("Saved");
    } catch {setError("Browser storage is unavailable.");}
  }
  const full=items?.length===limit;
  return <fieldset disabled={locked || opening} className="look-shelf">
    <div className="look-bar">
      {(["Film","Light & texture","Saved"] as const).map(g=>
        <button type="button" key={g} aria-pressed={group===g} data-group={g}
          onClick={()=>{setGroup(g);setSaving(false);setDeleting("");setError("");setIncoming(undefined);}}>
          {tr(g)}{g==="Saved" && !!items?.length && " · "+items.length}
        </button>)}
      <button type="button" className="look-save" disabled={!stack.length || !items || full} aria-expanded={saving}
        onClick={()=>{setSaving(!saving);setDeleting("");setError("");setIncoming(undefined);}}>+ {tr("Save look")}</button>
      <input ref={file} hidden type="file" accept=".json,application/json" onChange={e=>{
        const input=e.target.files?.[0];e.target.value="";
        if(input){setSaving(false);setDeleting("");void openLook(input);}
      }}/>
      <button type="button" aria-label={tr("Import look")} title={tr("Import look")} onClick={()=>file.current?.click()}>↑</button>
      <button type="button" aria-label={tr("Export look")} title={tr("Export look")} disabled={!stack.length} onClick={download}>↓</button>
    </div>
    {incoming && importedShot && <div className="look-import">
      <ScenePoster scene={importedShot} script={script} index={index}/>
      <strong>{tr("Effects")} · {incoming.length}</strong>
      <button type="button" onClick={()=>setIncoming(undefined)}>{tr("Cancel")}</button>
      <button type="button" onClick={()=>{apply(incoming,true);setIncoming(undefined);}}>{tr("Compare")}</button>
    </div>}
    {saving && <form className="look-name" onSubmit={e=>{
      e.preventDefault();
      if(!items || !name.trim() || !stack.length)return;
      if(items.some(s=>s.name.toLowerCase()===name.trim().toLowerCase()))return setError("That name is already in use.");
      store([...items,{name:name.trim(),effects:stack}]);
    }}>
      <input autoFocus value={name} maxLength={32} aria-label={tr("Look name")} placeholder={tr("Look name")}
        onChange={e=>{setName(e.target.value);setError("");}}/>
      <button type="button" onClick={()=>{setSaving(false);setError("");}}>{tr("Cancel")}</button>
      <button disabled={!name.trim() || !stack.length}>{tr("Save")}</button>
    </form>}
    {error && <small role="alert">{tr(error)}</small>}
    {group==="Saved" && (!items?.length || full) && <small>{tr(!items?"Browser storage is unavailable.":full?
      "Remove a look to save another.":"Save a stack to reuse its masks and keyframes in this browser.")}</small>}
    <div className="fx-looks">
      {samples.map(({name,shot})=><div key={name} className="look-card">
        <button type="button" data-look={name} aria-pressed={JSON.stringify(shot.effects)===JSON.stringify(stack)}
          onClick={()=>{setDeleting("");apply(shot.effects);}}>
          <ScenePoster scene={shot} script={script} index={index}/>
          <span>{group==="Saved"?name:tr(name)}</span>
        </button>
        {group==="Saved" && items && (deleting===name ?
          <div className="look-confirm">
            <button type="button" onClick={()=>setDeleting("")}>{tr("Cancel")}</button>
            <button type="button" onClick={()=>store(items.filter(s=>s.name!==name))}>{tr("Delete")}</button>
          </div> :
          <button type="button" className="look-delete" aria-label={tr("Delete")+" "+name} onClick={()=>setDeleting(name)}>×</button>)}
      </div>)}
    </div>
  </fieldset>;
}
