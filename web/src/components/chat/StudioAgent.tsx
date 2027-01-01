import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { VideoScript } from "@openmotion/shared";
import { ScenePoster } from "./ScenePoster.js";
import { createPortal } from "react-dom";
import { useT } from "../../i18n/locale.js";

export const AgentSlot = createContext<HTMLDivElement | null>(null);

type Shot = {script: VideoScript; index: number};
export const ActiveShot = createContext<Shot | null>(null);

type Request = { target: string; text: string };
const Requests = createContext<{ items: Request[]; add: (request: Request) => void } | null>(null);

// Keep the request trail for this composition only. Editor commands are not
// normal chat turns and must never be sent again to the project chat API.
export function StudioSession({children}: {children: ReactNode}) {
  const [items, setItems] = useState<Request[]>([]);
  return <Requests.Provider value={{items, add: item => setItems(prev => [...prev.slice(-15), item])}}>
    {children}
  </Requests.Provider>;
}

export function StudioAgent({title, target, children, suggestions, edit, busy, status, preview}: {
  title: string;
  target: string;
  preview?: Shot;
  children: ReactNode;
  suggestions?: readonly string[];
  edit?: (text: string) => void;
  busy?: boolean;
  status?: ReactNode;
}) {
  const tr = useT();
  const host = useContext(AgentSlot);
  const history = useContext(Requests);
  const active = useContext(ActiveShot);
  const shot = preview ?? active;
  const scene = shot?.script.scenes[shot.index];
  const body = useRef<HTMLDivElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight;
  }, [history?.items, host]);
  if (!host) return null;
  const field = () => body.current?.querySelector<HTMLTextAreaElement | HTMLInputElement>("textarea,input[type=text],input:not([type])");
  const recall = (text: string) => {
    edit?.(text);
    field()?.focus({preventScroll:true});
  };
  return createPortal(<div className="studio-agent">
    <div className="scope-title">
      <svg width="16" height="16" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden><path d="M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5"/><circle cx="10" cy="10" r="2"/></svg>
      <strong>{title}</strong><span title={target}>{target}</span>
    </div>
    {shot && scene && <div className="agent-scene-card">
      <ScenePoster script={shot.script} index={shot.index} scene={scene}/>
      <div>
        <small>{tr("Active scene")} · {String(shot.index+1).padStart(2,"0")} / {shot.script.scenes.length}</small>
        <strong>{scene.title}</strong>
        <small>{(scene.frames/shot.script.fps).toFixed(2)}s · {shot.script.fps} fps · {shot.script.format}</small>
      </div>
    </div>}
    <div className="scope-feed" ref={feed}>
      {!!history?.items.length && <h4>{tr("Recent requests")}</h4>}
      {history?.items.map(({text,target},i)=><button key={i} disabled={!edit || busy}
        title={tr("Edit prompt")} onClick={()=>recall(text)}><small>{target}</small>{text}</button>)}
    </div>
    <div className="scope-suggestions">
      {edit && suggestions?.map(text=><button key={text} type="button" disabled={busy}
        onClick={()=>recall(text)} title={text}>{text}</button>)}
    </div>
    <div className="scope-form" ref={body} onSubmitCapture={()=>{
      const text = field()?.value.trim();
      if (text && !busy) history?.add({target, text});
    }} onKeyDown={e=>{
      if (e.target instanceof HTMLTextAreaElement && e.key==="Enter" && !e.shiftKey &&
        !e.nativeEvent.isComposing && e.keyCode!==229 && !busy) {
        e.preventDefault();
        e.stopPropagation();
        const form = e.target.form;
        const submit = form?.querySelector<HTMLButtonElement>("button[type=submit]:enabled");
        if (submit) form?.requestSubmit(submit);
      }
    }}>
      {children}
      {status}
    </div>
  </div>, host);
}
