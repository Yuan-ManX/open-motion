import { useT } from "../../i18n/locale.js";
import { useEffect, useRef, useState } from "react";
import { apiDelete, apiGet } from "../../api/client.js";
import { resetConversationView, useChatStore } from "../../store/chatStore.js";

type Summary={messages:number;projects:number;latest:string|null};

export function HistoryDialog({close}:{close:(cleared:boolean)=>void}) {
  const tr = useT();
  const dialog=useRef<HTMLDialogElement>(null);
  const [summary,setSummary]=useState<Summary|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const streaming=useChatStore(s=>s.isStreaming);
  useEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    let active=true;
    apiGet<Summary>("/chat/history").then(result=>{
      if(active) setSummary(result);
    }).catch(()=>{ if(active) setError("Could not load history. Try again."); });
    return ()=>{active=false;el.close();};
  },[]);
  async function clear() {
    if(!summary?.messages || busy || streaming) return;
    setBusy(true);
    try {
      await apiDelete<void>("/chat/history",{...summary,scope:"all-conversations"});
    } catch(e) {
      setError(e instanceof Error ? e.message : "Could not clear history.");
      setBusy(false);return;
    }
    resetConversationView();
    close(true);
  }
  return <dialog ref={dialog} role="dialog" className="history-dialog" aria-labelledby="history-title"
    onKeyDown={e=>e.stopPropagation()} onCancel={e=>{e.preventDefault();if(!busy)close(false);}}>
    <h2 id="history-title">{tr("Clear all chat history?")}</h2>
    {summary ? <p>{summary.messages ? tr("Remove {messages} messages from {projects} projects, including hidden chats.", {messages:summary.messages,projects:summary.projects}) : tr("No saved messages.")}</p>
      : !error && <p>{tr("Checking all projects…")}</p>}
    <p>{tr("Projects, layers, versions and exports will be kept.")}</p>
    {(error || streaming) && <p role="alert">{tr(error) || tr("Stop the active Agent turn first.")}</p>}
    <div>
      <button autoFocus disabled={busy} onClick={()=>close(false)}>{tr("Cancel")}</button>
      <button className="confirm-clear" disabled={!!error || busy || streaming || !summary?.messages} onClick={()=>void clear()}>
        {busy?tr("Clearing…"):tr("Clear all history")}
      </button>
    </div>
  </dialog>;
}
