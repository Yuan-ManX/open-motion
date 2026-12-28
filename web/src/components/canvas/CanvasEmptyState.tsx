import { useMemo, useState } from "react";
import { compileDraft, studies, study } from "@openmotion/shared";
import { useT } from "../../i18n/locale.js";
import { useChatStore } from "../../store/chatStore.js";
import { DraftPlayer } from "../chat/DraftPlayer.js";
import { openDraft } from "../chat/DraftStudio.js";
import { openSpatial, openVideo } from "../chat/videoSession.js";

export function CanvasEmptyState(){
  const tr=useT();
  const streaming=useChatStore(s=>s.isStreaming);
  const [active,setActive]=useState<typeof studies[number]>("Orbit");
  const draft=useMemo(()=>study(active),[active]);
  const layers=useMemo(()=>compileDraft(draft,"sample",[],[],640,360),[draft]);
  return <div data-empty-state className="motion-start" onMouseDown={e=>e.stopPropagation()} onWheel={e=>e.stopPropagation()}>
    <section>
      <div className="study-nav">
        <span>{tr("Motion studies")}</span>
        {studies.map(name=><button key={name} aria-pressed={name===active} onClick={()=>setActive(name)}>{tr(name)}</button>)}
      </div>
      <DraftPlayer compact layers={layers} width={640} height={360} duration={draft.durationMs}/>
      <div className="study-open">
        <button disabled={streaming} onClick={()=>openVideo("",draft)}>{tr("Remix")} {tr(active)} →</button>
        <button disabled={streaming} onClick={()=>openDraft()}>{tr("✦ Design with AI")}</button>
        <button disabled={streaming} onClick={()=>openSpatial()}>{tr("◇ 3D stage")}</button>
      </div>
    </section>
  </div>;
}
