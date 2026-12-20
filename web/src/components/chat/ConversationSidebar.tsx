import { HistoryDialog } from "./HistoryDialog.js";
import { draftKey, removeDraft, useVideoDrafts } from "./videoDrafts.js";
import { openVideo, resumeScratch } from "./VideoStudio.js";
import { useCallback, useEffect, useRef, useState } from "react";
import { useProjectStore } from "../../store/projectStore.js";
import { useUiStore } from "../../store/uiStore.js";
import { useChatStore } from "../../store/chatStore.js";
import { apiGet } from "../../api/client.js";
import * as api from "../../api/endpoints.js";
import "./projects.css";

type Item = {messageCount:number;lastMessageAt:string|null;id:string; name:string; updatedAt:string; layerCount:number; sceneCount:number; videoFps:number|null; durationMs:number|null};
type Action = {kind:"create"} | {kind:"rename"|"delete"|"options"; item:Item};

export function ConversationSidebar({showAgent}:{showAgent:()=>void}) {
  const drafts=useVideoDrafts(s=>s.items);
  const collapsed = useUiStore(s=>s.sidebarCollapsed);
  const collapse = useUiStore(s=>s.setSidebarCollapsed);
  const width = useUiStore(s=>s.sidebarWidth);
  const projectId = useProjectStore(s=>s.projectId);
  const count = useProjectStore(s=>s.components.length);
  const name = useProjectStore(s=>s.project?.name);
  const videoSource = useProjectStore(s=>s.project?.tokens.videoSource);
  const locked = useProjectStore(s=>s.loading || s.historyBusy);
  const streaming = useChatStore(s=>s.isStreaming);
  const [items,setItems] = useState<Item[]>([]);
  const [loading,setLoading] = useState(true);
  const [query,setQuery] = useState("");
  const messageCount=useChatStore(s=>s.messages.length);
  const [view,setView]=useState<"all"|"videos"|"history">("all");
  const [clearing,setClearing]=useState(false);
  const [notice,setNotice]=useState("");
  useEffect(()=>{
    if(!notice) return;
    const id=setTimeout(()=>setNotice(""),3500);
    return ()=>clearTimeout(id);
  },[notice]);
  const [alphabetic,setAlphabetic] = useState(false);
  const [action,setAction] = useState<Action|null>(null);
  const [value,setValue] = useState("");
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState("");
  const request = useRef(0);
  const disabled = busy || locked || streaming;

  const refresh = useCallback(async ()=>{
    const id = ++request.current;
    try {
      const result = await apiGet<Item[]>("/projects?view=summary");
      if (request.current === id) setItems(result);
    } catch {
      if (request.current === id) setError("Could not refresh projects.");
    } finally {
      if (request.current === id) setLoading(false);
    }
  },[]);
  useEffect(()=>{
    if (collapsed) { setAction(null); return; }
    const timer=setTimeout(()=>void refresh(),100);
    const focus=()=>void refresh();
    window.addEventListener("focus",focus);
    return ()=>{ ++request.current; clearTimeout(timer); window.removeEventListener("focus",focus); };
  },[collapsed,projectId,count,name,videoSource,streaming,messageCount,refresh]);

  if (collapsed) return null;
  const filtered=items.filter(item=>
    (view==="all" || (view==="videos" ? item.videoFps || drafts[draftKey(item.id)] : item.messageCount)) &&
    item.name.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const scratch=view!=="history" && drafts.scratch?.script.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase());
  if(view==="history") filtered.sort((a,b)=>String(b.lastMessageAt).localeCompare(String(a.lastMessageAt)));
  if (alphabetic) filtered.sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true}));
  const open = async (id:string)=>{
    const state=useProjectStore.getState();
    if (state.projectId!==id) await state.loadProject(id);
    if (useProjectStore.getState().projectId!==id) throw new Error("Could not open project.");
    if (window.innerWidth<1300) collapse(true);
  };
  async function run(work:()=>Promise<void>) {
    if (disabled) return;
    setBusy(true); setError("");
    try { await work(); setAction(null); await refresh(); }
    catch(e) { setError(e instanceof Error ? e.message : "Project update failed."); await refresh(); }
    finally { setBusy(false); }
  }
  async function submit() {
    const next=value.trim();
    if (!next || !action) return;
    if (action.kind==="create") {
      const added=await api.createProject({name:next});
      setView("all");setQuery(""); await open(added.id);
    } else if (action.kind==="rename") {
      const saved=await api.updateProject(action.item.id,{name:next});
      const state=useProjectStore.getState();
      if (state.projectId===saved.id && state.project) {
        state.applySpecUpdate(state.components,{...state.project,name:saved.name,updatedAt:saved.updatedAt});
      }
      setQuery("");
    }
  }
  const cancel=<button type="button" disabled={busy} onClick={()=>{setAction(null);setError("");}}>Cancel</button>;
  const form=<form className="library-edit" onSubmit={e=>{e.preventDefault();void run(submit);}}>
    <input aria-label="Project name" autoFocus value={value} onFocus={e=>e.target.select()}
      placeholder="Project name" maxLength={120} disabled={busy} onChange={e=>setValue(e.target.value)}/>
    <div>{cancel}<button className="primary" disabled={disabled || !value.trim()}>{action?.kind==="create"?"Create":"Save"}</button></div>
  </form>;
  return <aside aria-label="Projects" className="library bg-panel border-r border-edge" style={{width}}
    onKeyDown={e=>{
      if(e.key==="Escape" && !busy) {
        e.stopPropagation();
        if(action) setAction(null); else if(query) setQuery(""); else collapse(true);
      }
    }}>
    <header><strong>Projects</strong><small>{filtered.length}</small>
      <button aria-label="Refresh projects" title="Refresh" disabled={busy} onClick={()=>{setError("");void refresh();}}>↻</button>
      <button aria-label="Close projects" onClick={()=>collapse(true)}>×</button>
    </header>
    {action?.kind==="create" ? form : <button className="primary" disabled={disabled}
      onClick={()=>{setValue("");setAction({kind:"create"});}}>＋ New project</button>}
    <div className="library-filter">
      <input type="search" aria-label="Search projects" placeholder="Search projects" value={query}
        onChange={e=>{setQuery(e.target.value);setAction(null);}}/>
      <button title="Sort projects" onClick={()=>setAlphabetic(!alphabetic)}>{alphabetic?"A–Z":"Recent"}</button>
    </div>
    <div className="library-kinds" role="group" aria-label="Project views">
      {(["all","videos","history"] as const).map(key=><button key={key} aria-pressed={view===key}
        onClick={()=>{setView(key);setAction(null);}}>{key==="all"?"All":key==="videos"?"Videos":"History"}</button>)}
    </div>
    {error && <p role="alert">{error}</p>}
    <div className="library-list">
      {scratch && <button className="resume-draft" disabled={disabled} onClick={resumeScratch}>
        <b>{drafts.scratch.script.title}</b><span>Resume draft ↗</span>
      </button>}
      {!scratch && !filtered.length && <p>{loading?"Loading…":query?"No matches":view==="videos"?"No videos yet":view==="history"?"No chat history":"No projects yet"}</p>}
      {filtered.map(item=>{
        const pending=drafts[draftKey(item.id)];
        const current=item.id===projectId;
        const mode=action && "item" in action && action.item.id===item.id ? action.kind : null;
        return <article key={item.id} data-current={current}>
          {mode==="rename" ? form : <>
            <div className="library-item">
              <button disabled={disabled} onClick={()=>void run(async()=>{
                await open(item.id);
                if(view==="history") {
                  if(current) await useChatStore.getState().loadMessages(item.id);
                  showAgent();
                }
              })} aria-current={current?"page":undefined} title={item.name}>
                <b>{item.name}</b>
                {view==="history" ? <small>{item.messageCount} {item.messageCount===1?"message":"messages"} · {new Date(item.lastMessageAt!).toLocaleDateString()}</small> : item.videoFps ? <small className="library-video">▶ {(Number(item.durationMs)/1000).toFixed(2)}s · {item.videoFps} fps · {item.sceneCount} {item.sceneCount===1?"scene":"scenes"}</small> :
                <small>{item.layerCount} {item.layerCount===1?"layer":"layers"} · {item.sceneCount>0 && item.sceneCount+" scenes · "}
                  {new Date(item.updatedAt).toLocaleDateString(undefined,{month:"short",day:"numeric"})}</small>}
              </button>
              <button aria-label={"Options for "+item.name} aria-expanded={!!mode} disabled={disabled}
                onClick={()=>setAction(mode?null:{kind:"options",item})}>•••</button>
            </div>
            {pending && view!=="history" && <button className="resume-draft" disabled={disabled}
              onClick={()=>void run(async()=>{await open(item.id);openVideo();})}>
              <span>Resume draft ↗</span>
              <small>{new Date(pending.updated).toLocaleTimeString(undefined,{hour:"2-digit",minute:"2-digit"})}</small>
            </button>}
            {mode==="options" && <div className="library-actions">
              {!pending && !!item.videoFps && <button className="library-script" disabled={disabled}
                onClick={()=>void run(async()=>{await open(item.id);openVideo();})}>Edit video script ↗</button>}
              <button disabled={disabled} onClick={()=>{setValue(item.name);setAction({kind:"rename",item});}}>Rename</button>
              <button disabled={disabled} onClick={()=>void run(async()=>{const copy=await api.duplicateProject(item.id);setQuery("");if(view==="history") setView("all");await open(copy.id);})}>Duplicate</button>
              <button disabled={disabled} className="danger" onClick={()=>setAction({kind:"delete",item})}>Delete</button>
            </div>}
            {mode==="delete" && <div className="library-edit"><p>Delete project, layers{pending?", draft":""} and chat permanently?</p>
              <div>{cancel}<button disabled={disabled} className="danger" onClick={()=>void run(async()=>{
                await api.deleteProject(item.id);
                removeDraft(draftKey(item.id));
                const state=useProjectStore.getState();
                if(state.projectId===item.id) state.reset();
              })}>Delete project</button></div>
            </div>}
          </>}
        </article>;
      })}
    </div>
    <footer>
      {notice && <span role="status">{notice}</span>}
      <button className="clear-history" disabled={disabled || loading || !items.some(item=>item.messageCount)} onClick={()=>{setAction(null);setClearing(true);}}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true">
          <path d="M4 6h16M9 6V3h6v3m3 0-1 15H7L6 6m4 4v7m4-7v7"/>
        </svg>Clear all history
      </button>
    </footer>
    {clearing && <HistoryDialog close={cleared=>{
      setClearing(false);
      if(cleared) {
        setItems(list=>list.map(item=>({...item,messageCount:0,lastMessageAt:null})));
        setNotice("All chat history cleared");void refresh();
      }
    }}/>}
  </aside>;
}
