import { useState, type ReactNode } from "react";
import type { VideoScript } from "@openmotion/shared";
import { useT } from "../../i18n/locale.js";

export type StudioMode = "scenes" | "design" | "effects" | "timing" | "script";
export type ToolState = {
  index:number;
  pending?:VideoScript;
  locked?:boolean;
  select?:(index:number)=>void;
};
export type StudioToolbar = (state:ToolState)=>ReactNode;
type Destination = {mode:StudioMode; index:number};

const icons = {
  scenes:"M3 5h18v14H3z M9 5v14 M15 5v14",
  text:"M4 8V5h16v3 M12 5v14 M8 19h8",
  layers:"M3 8l9-5 9 5-9 5z M3 12l9 5 9-5 M3 16l9 5 9-5",
  effects:"M3 7h8 M15 7h6 M3 17h3 M10 17h11 M11 4h4v6h-4z M6 14h4v6H6z",
  timing:"M3 6h8 M8 12h9 M14 18h7 M3 4v4 M8 10v4 M14 16v4",
  script:"M7 7l-5 5 5 5 M17 7l5 5-5 5 M14 4l-4 16",
};

export function StudioBar({mode,script,index,pending,locked,select,navigate,close,actions}:ToolState & {
  mode:StudioMode; script:VideoScript; actions?:ReactNode;
  navigate:(next:StudioMode,index:number,doc?:VideoScript)=>void;
  close:()=>void;
}) {
  const tr=useT();
  const [destination,setDestination]=useState<Destination>();
  const layers=script.scenes[index].kind==="motion";
  const items=[
    ["scenes","Scenes","scenes"],
    ["design",layers?"Layers":"Text",layers?"layers":"text"],
    ["effects","Effects","effects"],
    ["timing","Timing","timing"],
    ["script","Script","script"],
  ] as const;
  function go(next:StudioMode,i=index){
    if(locked)return;
    if(next===mode && i===index)return;
    if(next===mode && select)return select(i);
    if(pending)setDestination({mode:next,index:i});
    else navigate(next,i);
  }
  function finish(doc?:VideoScript){
    if(!destination)return;
    navigate(destination.mode,destination.index,doc);
    setDestination(undefined);
  }
  if(destination && pending)return <header className="studio-bar studio-decision">
    <strong role="status">{tr("Keep these edits?")}</strong>
    <button onClick={()=>setDestination(undefined)}>{tr("Keep editing")}</button>
    <button disabled={locked} onClick={()=>finish()}>{tr("Discard")}</button>
    <button className="studio-accept" disabled={locked} onClick={()=>finish(pending)}>{tr("Apply")} ↗</button>
  </header>;
  return <header className="studio-bar">
    <label className="studio-shot">
      <b>{String(index+1).padStart(2,"0")}</b>
      <select aria-label={tr("Scene")} value={index} disabled={locked}
        onChange={e=>go(mode,Number(e.target.value))}>
        {(pending??script).scenes.map((s,i)=><option key={i} value={i}>{s.title}</option>)}
      </select>
    </label>
    <nav aria-label={tr("Code to video")}>
      {items.map(([id,label,icon])=><button key={id} data-tool={id} aria-pressed={mode===id}
        className={id==="design"&&!layers?"type-trigger":id==="timing"?"scene-timing-open":undefined}
        title={tr(id==="design"&&!layers?"Edit text":id==="timing"?"Scene timing":label)}
        disabled={locked && mode!==id} onClick={()=>go(id)}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24">
          <path d={icons[icon]} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
        </svg>{tr(label)}
      </button>)}
    </nav>
    <div className="studio-actions">
      {actions}
      <button className="draft-close" aria-label={tr(actions?"Close video studio":"Cancel")} onClick={close}>×</button>
    </div>
  </header>;
}
