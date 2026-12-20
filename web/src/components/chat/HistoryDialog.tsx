import { useEffect, useRef, useState } from "react";
import { apiDelete, apiGet } from "../../api/client.js";
import { resetConversationView, useChatStore } from "../../store/chatStore.js";

type Summary={messages:number;projects:number;latest:string|null};

export function HistoryDialog({close}:{close:(cleared:boolean)=>void}) {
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
    <h2 id="history-title">Clear all chat history?</h2>
    {summary ? <p>{summary.messages ? `Permanently remove ${summary.messages} message${summary.messages===1?"":"s"} across ${summary.projects} project${summary.projects===1?"":"s"}, including chats outside this view.` : "No saved messages."}</p>
      : !error && <p>Checking all projects…</p>}
    <p>Projects, layers, versions and exports will be kept.</p>
    {(error || streaming) && <p role="alert">{error || "Stop the active Agent turn first."}</p>}
    <div>
      <button autoFocus disabled={busy} onClick={()=>close(false)}>Cancel</button>
      <button className="confirm-clear" disabled={!!error || busy || streaming || !summary?.messages} onClick={()=>void clear()}>
        {busy?"Clearing…":"Clear all history"}
      </button>
    </div>
  </dialog>;
}
