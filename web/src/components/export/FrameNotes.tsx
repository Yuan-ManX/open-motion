import { useRef, useState } from "react";
import { useT } from "../../i18n/locale.js";
import type { FrameNote, useFrameNotes } from "./reviewNotes.js";

export function FrameNotes({frame,seek,review}:{
  frame:number; seek:(frame:number)=>void; review:ReturnType<typeof useFrameNotes>;
}){
  const tr=useT();
  const {notes,store,receive,status,saved}=review;
  const [edit,setEdit]=useState<FrameNote>();
  const [at,setAt]=useState<number>();
  const [text,setText]=useState("");
  const [remove,setRemove]=useState<FrameNote>();
  const input=useRef<HTMLTextAreaElement>(null);
  const file=useRef<HTMLInputElement>(null);
  const [pending,setPending]=useState(false);
  function reset(){
    setEdit(undefined);setAt(undefined);setText("");setRemove(undefined);
  }
  function submit(){
    if(!text.trim())return;
    const entry={frame:at??frame,text:text.trim(),resolved:edit?.resolved??false};
    if(store(edit?notes.map(n=>n===edit?entry:n):[...notes,entry]))reset();
  }
  const label=(index:number)=>"F"+String(index).padStart(3,"0");
  return <aside className="frame-notes">
    <div className="notes-tools">
      <strong>{tr("Frame notes")} · {notes.filter(n=>!n.resolved).length}/{notes.length}</strong>
      <button type="button" disabled={pending} onClick={()=>file.current?.click()}>{tr("Import feedback")}</button>
      <input hidden ref={file} type="file" accept=".json,application/json" onChange={async e=>{
        const selected=e.target.files?.[0];
        e.target.value="";
        if(selected){setPending(true);await receive(selected);setPending(false);}
      }}/>
    </div>
    <div className="note-compose">
      <textarea ref={input} maxLength={500} value={text} rows={2} aria-label={tr("Add a note")} placeholder={tr("Add a note")}
        onFocus={()=>{if(!text)seek(edit?.frame??frame);}}
        onChange={e=>{setText(e.target.value);setAt(e.target.value?(at??frame):edit?.frame);}}
        onKeyDown={e=>{
          if(e.key==="Enter" && (e.metaKey||e.ctrlKey) && !e.nativeEvent.isComposing){e.preventDefault();submit();}
        }}/>
      <div>
        {(text || edit) && <button type="button" onClick={reset}>{tr("Cancel")}</button>}
        <button type="button" disabled={!text.trim()} onClick={submit}>{edit?tr("Save"):tr("Add a note")} · {label(at??frame)}</button>
      </div>
    </div>
    <small role="status">{tr(status || (saved?"Saved in this browser.":"Temporary notes. Browser storage unavailable."))}</small>
    <div className="note-list">
      {[...notes].sort((a,b)=>a.frame-b.frame).map(n=>
        <div key={notes.indexOf(n)} data-current={frame===n.frame} data-resolved={n.resolved}>
          <button type="button" className="note-jump" onClick={()=>seek(n.frame)}><b>{label(n.frame)}</b>{n.text}</button>
          <div>
            {remove===n ? <>
              <button type="button" onClick={()=>setRemove(undefined)}>{tr("Cancel")}</button>
              <button type="button" onClick={()=>{
                if(store(notes.filter(item=>item!==n))) {if(edit===n)reset();else setRemove(undefined);}
              }}>{tr("Delete")}</button>
            </> : <>
              <button type="button" disabled={edit===n} onClick={()=>store(notes.map(item=>item===n?{...n,resolved:!n.resolved}:item))}>
                {n.resolved?tr("Reopen"):tr("Resolve")}
              </button>
              <button type="button" disabled={!!text} onClick={()=>{
                input.current?.focus();seek(n.frame);setEdit(n);setText(n.text);setAt(n.frame);
              }}>{tr("Edit")}</button>
              <button type="button" aria-label={tr("Delete")+" "+label(n.frame)} onClick={()=>setRemove(n)}>×</button>
            </>}
          </div>
        </div>)}
    </div>
  </aside>;
}
