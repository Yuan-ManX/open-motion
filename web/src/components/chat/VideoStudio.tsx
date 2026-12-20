import { readVideoFile, videoFileTypes } from "./codeFile.js";
import { draftKey, removeDraft, retainDraft, useVideoDrafts } from "./videoDrafts.js";
import { VideoReview } from "./VideoReview.js";
import { ScenePoster } from "./ScenePoster.js";
import { useChatStore } from "../../store/chatStore.js";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { modal, type Entry } from "./videoSession.js";
import { MotionSceneEditor } from "./DraftStudio.js";
export { openVideo, openVideoScene, resumeScratch } from "./videoSession.js";
import {
  compileVideo, sceneTransitions, styleScene, matchesVideoSource, retimeVideo, frameMs, sampleVideo, videoFrames, VideoScriptSchema,
  type MotionDraft, type MotionSpec, type VideoScene, type VideoScript,
} from "@openmotion/shared";
import { apiPost } from "../../api/client.js";
import { useProjectStore } from "../../store/projectStore.js";
import { useUiStore } from "../../store/uiStore.js";
import { getSelectedModel } from "./ModelSelector.js";
import { DraftPlayer, type DraftPlayback } from "./DraftPlayer.js";
import "./video.css";

export function VideoStudio() {
  const entry=modal(s=>s.entry);
  return entry && <Composer {...entry}/>;
}

const format=(doc:VideoScript)=>JSON.stringify(doc,null,2);
function readSource(draft?:MotionDraft):VideoScript {
  if(draft) {
    const title=draft.title.replace(/[\r\n]+/g," ").slice(0,48);
    return {title,format:"16:9",fps:30,scenes:[{title,kind:"motion",caption:"",accent:"#ff7948",
      frames:Math.round(draft.durationMs*.03),tracks:draft.tracks}]};
  }
  const source=useProjectStore.getState().project?.tokens.videoSource;
  if(typeof source==="string") {
    try { return VideoScriptSchema.parse(JSON.parse(source)); }
    catch { return sampleVideo; }
  }
  return sampleVideo;
}

function Composer({brief:initial,draft,onSaved,sceneIndex,scratch}:Entry) {
  const file=useRef<HTMLInputElement>(null);
  const strip=useRef<HTMLDivElement>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const discard=useRef<HTMLDialogElement>(null);
  const player=useRef<DraftPlayback>(null);
  const request=useRef<AbortController|null>(null);
  const local=useUiStore(s=>s.health?.provider==="mock");
  const [brief,setBrief]=useState(initial);
  const [base]=useState(()=>useProjectStore.getState());
  const key=draftKey(scratch?null:base.projectId);
  const [restored]=useState(()=>draft?undefined:useVideoDrafts.getState().items[key]);
  const [original]=useState(()=>VideoScriptSchema.parse(scratch?sampleVideo:readSource(draft)));
  const [script,setScript]=useState(()=>restored?.script??original);
  const [stale]=useState(()=>!!restored && JSON.stringify(restored.original)!==JSON.stringify(original));
  const fromProject=!draft && !scratch && typeof base.project?.tokens.videoSource==="string";
  const [canUpdate]=useState(()=>{
    if(stale || !fromProject || !base.project) return false;
    try {
      const stored=VideoScriptSchema.parse(JSON.parse(String(base.project.tokens.videoSource)));
      return matchesVideoSource({project:base.project,components:base.components},stored);
    } catch {return false;}
  });
  const [copy,setCopy]=useState(!canUpdate || !!restored?.copy);
  const focused=sceneIndex!==undefined && !!script.scenes[sceneIndex];
  const [loop,setLoop]=useState(focused);
  const [scoped,setScoped]=useState(focused);
  const drag=useRef<{x:number;pointer:number;moving:boolean}|null>(null);
  const suppressClick=useRef(false);
  const [over,setOver]=useState<number|null>(null);
  const changed=useMemo(()=>JSON.stringify(original)!==JSON.stringify(script),[original,script]);
  const [source,setSource]=useState(()=>format(script));
  type Step={doc:VideoScript;index:number};
  const [past,setPast]=useState<Step[]>([]);
  const [future,setFuture]=useState<Step[]>([]);
  const lastEdit=useRef({field:"",time:0});
  const [motion,setMotion]=useState(false);
  const [code,setCode]=useState(false);
  const [active,setActive]=useState(focused?sceneIndex:Math.min(restored?.active??0,script.scenes.length-1));
  const [busy,setBusy]=useState<"write"|"save"|"open"|null>(null);
  const [error,setError]=useState("");
  const [issue,setIssue]=useState("");
  const [review,setReview]=useState<{script:VideoScript;repaired?:boolean;sceneIndex?:number;imported?:"json"|"code"}|null>(null);
  const [status,setStatus]=useState(restored?"Draft resumed · this tab":"");
  const [storageError,setStorageError]=useState(false);
  const seekAfterEdit=useRef<number|null>(null);
  const previewCut=useRef(false);
  const movie=useMemo(()=>compileVideo(script,"preview"),[script]);
  const total=videoFrames(script);
  const scene=script.scenes[active];
  const first=(i:number,doc=script)=>doc.scenes.slice(0,i).reduce((n,s)=>n+s.frames,0);
  const rejectReview=()=>{
    seekAfterEdit.current=frameMs(first(active)+Math.floor(scene.frames*.68),script.fps);
    setReview(null);
  };
  const close=()=>{
    if(review) {rejectReview();return;}
    if(busy==="save") return;
    if(changed || issue || restored) {
      request.current?.abort();
      discard.current?.showModal();
    } else modal.setState({entry:null});
  };
  useLayoutEffect(()=>{
    const el=dialog.current!;
    el.showModal();
    if(restored || focused) select(active);
    if(focused) {
      el.querySelector<HTMLTextAreaElement>("#video-brief")?.focus({preventScroll:true});
    }
    return ()=>{el.close();request.current?.abort();};
  },[]);
  useLayoutEffect(()=>{
    if(seekAfterEdit.current!==null) {
      if(previewCut.current) {
        const lead=loop ? 0 : Math.round(script.fps*.48);
        const start=frameMs(Math.max(0,first(active)-lead),script.fps);
        if(matchMedia("(prefers-reduced-motion: reduce)").matches) player.current?.seek(start);
        else player.current?.playFrom(start);
        previewCut.current=false;
      } else player.current?.seek(seekAfterEdit.current);
      seekAfterEdit.current=null;
    }
  },[movie,review]);

  useLayoutEffect(()=>{
    strip.current?.children[active]?.scrollIntoView({block:"nearest",inline:"nearest"});
  },[active,review]);
  function select(i:number) {
    setActive(i);
    player.current?.seek(frameMs(first(i)+Math.floor(script.scenes[i].frames*.68),script.fps));
  }
  function remember(field="") {
    const time=performance.now();
    if(!field || field!==lastEdit.current.field || time-lastEdit.current.time>800) {
      setPast(list=>[...list.slice(-29),{doc:script,index:active}]);
    }
    lastEdit.current={field,time};
    setFuture([]);
  }
  function travel(redo:boolean) {
    const stack=redo?future:past;
    const target=stack.at(-1);
    if(!target || busy || issue) return;
    const step={doc:script,index:active};
    if(redo) {setFuture(stack.slice(0,-1));setPast([...past,step]);}
    else {setPast(stack.slice(0,-1));setFuture([...future,step]);}
    lastEdit.current.field="";
    display(target.doc,target.index);
  }
  function dropIndex(x:number,y:number) {
    const host=strip.current;
    if(!host) return null;
    const rect=host.getBoundingClientRect();
    if(y<rect.top || y>rect.bottom || x<rect.left || x>rect.right) return null;
    const cards=Array.from(host.children);
    const target=cards.findIndex(el=>x<=el.getBoundingClientRect().right+3);
    return target===-1 ? cards.length-1 : target;
  }
  function move(from:number,to:number) {
    if(busy || issue || from===to) return;
    const scenes=[...script.scenes];
    scenes.splice(to,0,...scenes.splice(from,1));
    replace({...script,scenes},to);
  }
  function replace(doc:VideoScript,i=0,field="") {
    const checked=VideoScriptSchema.safeParse(doc);
    if(!checked.success) {
      const problem=checked.error.issues[0];
      setError(problem.path.includes("frames")?"Use 12–900 whole frames per scene.":
        problem.path.includes("values")?"Use 2–14 chart values between 0 and 100.":
        problem.path.includes("lines")?"Use 1–8 code lines with up to 72 characters each.":problem.message);
      return;
    }
    if(JSON.stringify(doc)!==JSON.stringify(script)) remember(field);
    display(doc,i);
  }
  function display(doc:VideoScript,i:number) {
    setActive(i);setScript(doc);setSource(format(doc));setIssue("");setError("");setStatus("");
    seekAfterEdit.current=frameMs(first(i,doc)+Math.floor(doc.scenes[i].frames*.68),doc.fps);
  }
  function editSource(text:string) {
    setSource(text);setError("");setStatus("");
    try {
      const result=VideoScriptSchema.safeParse(JSON.parse(text));
      if(!result.success) {
        const e=result.error.issues[0];
        setIssue([e.path.join("."),e.message].filter(Boolean).join(" · "));return;
      }
      const doc=result.data;
      if(JSON.stringify(doc)!==JSON.stringify(script)) remember("script");
      const i=Math.min(active,doc.scenes.length-1);
      setScript(doc);setActive(i);setIssue("");
      if(loop) seekAfterEdit.current=frameMs(first(i,doc)+Math.floor(doc.scenes[i].frames*.68),doc.fps);
    } catch(e) {
      setIssue(e instanceof SyntaxError ? e.message.slice(0,130) : "Invalid JSON");
    }
  }
  function change(next:VideoScene) {
    replace({...script,scenes:script.scenes.map((s,i)=>i===active?next:s)},active,active+":"+Object.keys(next).find(k=>Reflect.get(next,k)!==Reflect.get(scene,k)));
  }
  function arrange(mode:"copy"|"delete"|"left"|"right"|"add") {
    const scenes=[...script.scenes];
    let i=active;
    if(mode==="delete") { scenes.splice(i,1); i=Math.min(i,scenes.length-1); }
    else if(mode==="add"||mode==="copy") {
      scenes.splice(++i,0,mode==="copy"?scene:{...sampleVideo.scenes[0],title:"New scene",caption:""});
    } else {
      i+=mode==="left"?-1:1;
      [scenes[i],scenes[active]]=[scene,scenes[i]];
    }
    replace({...script,scenes},i);
  }
  async function write() {
    if(!brief.trim() || issue || busy) return;
    const controller=new AbortController();
    request.current=controller;
    setBusy("write");setError("");setStatus("");
    try {
      const result=await apiPost<{script:VideoScript;repaired?:boolean;source:string}>("/chat/video",{
        previous:script,sceneIndex:scoped?active:undefined,prompt:brief.trim(),model:getSelectedModel()??undefined,
      },controller.signal);
      if(controller.signal.aborted) return;
      const proposal=VideoScriptSchema.parse(result.script);
      if(JSON.stringify(proposal)===JSON.stringify(VideoScriptSchema.parse(script))) {
        setStatus("No changes to review.");return;
      }
      if(scoped || fromProject || changed || draft || result.source==="model") {
        setReview({script:proposal,repaired:result.repaired,sceneIndex:scoped?active:undefined});
      } else {
        setLoop(false);replace(proposal);setBrief("");setCode(false);
      }
    } catch(e) {
      if(!controller.signal.aborted) setError(e instanceof Error?e.message:"Could not write script.");
    } finally { setBusy(null); request.current=null; }
  }
  async function save(render:boolean) {
    if(busy || issue) return;
    setBusy("save");setError("");
    try {
      const current=useProjectStore.getState();
      if(!copy && (base.project!==current.project || base.components!==current.components || current.historyBusy)){
        throw new Error("The canvas changed. Reopen or save as a copy.");
      }
      if(copy) {
        const spec=await apiPost<MotionSpec>("/chat/video/create",script);
        useProjectStore.setState({...spec,projectId:spec.project.id,past:[],future:[],historyError:"",loading:false});
      } else if(changed) {
        const spec=await apiPost<MotionSpec>("/chat/video/update",{
          script,expected:{project:base.project,components:base.components},
        });
        current.applySpecUpdate(spec.components,spec.project);
        void useChatStore.getState().loadMessages(spec.project.id);
      }
      const ui=useUiStore.getState();
      ui.setCanvasSize({width:movie.width,height:movie.height});
      ui.setSelectedIds([]);ui.setRightPanelCategory("design");ui.setRightPanelTab("layers");
      ui.setSidebarCollapsed(true);
      useUiStore.setState({playbackRange:null,playbackSpeed:1});
      ui.triggerFitToScreen();
      if(restored) removeDraft(key);
      onSaved?.();
      modal.setState({entry:null});
      if(render) ui.setExportOpen(true);
      else requestAnimationFrame(()=>ui.triggerReplay());
    } catch(e) { setError(e instanceof Error?e.message:"Could not create project.");setBusy(null); }
  }
  function download() {
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([format(script)],{type:"application/json"}));
    link.download="openmotion.video.json";link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }
  return <><dialog ref={dialog} className="draft-studio video-studio" role="dialog" aria-label="Code to video"
    onKeyDown={e=>{
      e.stopPropagation();
      if(!review && (e.ctrlKey||e.metaKey) && e.key.toLowerCase()==="z" &&
        !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)){
        e.preventDefault();travel(e.shiftKey);
      }
    }} onCancel={e=>{e.preventDefault();close();}}>
    <dialog ref={discard} className="discard-script" aria-label="Discard unsaved changes?"
      onCancel={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
      <strong>Close the studio?</strong>
      <p>{draft?"Your original motion draft will stay unchanged.":issue?"Fix the script before keeping a draft.":"Keep this script in this tab without changing your project."}</p>
      {storageError && <p role="alert">Cannot store this draft. Keep editing or download the JSON.</p>}
      <div>
        <button onClick={()=>discard.current?.close()}>Keep editing</button>
        {!draft && !issue && <button className="keep-draft" onClick={()=>{
          if(retainDraft(key,restored?.original??original,script,active,copy)) modal.setState({entry:null});
          else setStorageError(true);
        }}>Keep draft</button>}
        <button onClick={()=>{if(restored) removeDraft(key);modal.setState({entry:null});}}>Discard</button>
      </div>
    </dialog>
    {review ? <VideoReview original={script} proposal={review.script} sceneIndex={review.sceneIndex}
      imported={!!review.imported} repaired={review.repaired} onReject={rejectReview} onApply={doc=>{
        if(review.sceneIndex===undefined) {setLoop(false);setScoped(false);}
        replace(doc,review.sceneIndex??0);
        if(!review.imported) setBrief("");
        setReview(null);setCode(review.imported==="json");
      }}/> : <>
    <header>
      <strong><span>&lt;/&gt;</span> Code to video</strong>
      <button disabled={!past.length||!!busy||!!issue} title="Undo (⌘/Ctrl Z)" aria-label="Undo script" onClick={()=>travel(false)}>↶</button>
      <button disabled={!future.length||!!busy||!!issue} title="Redo (⇧⌘/Ctrl Z)" aria-label="Redo script" onClick={()=>travel(true)}>↷</button>
      <input ref={file} hidden type="file" accept={videoFileTypes} onChange={async e=>{
        const item=e.target.files?.[0];
        e.target.value="";
        if(!item || busy || issue) return;
        setBusy("open");setError("");setStatus("");
        try {
          const imported=await readVideoFile(item,script);
          const kind=item.name.toLowerCase().endsWith(".json")?"json":"code";
          if(JSON.stringify(imported)===JSON.stringify(VideoScriptSchema.parse(script))) {
            setStatus("Already open.");
            setCode(kind==="json");
          } else setReview({script:imported,imported:kind});
        } catch(error) {
          setError(error instanceof Error?error.message:"Could not read file.");
        } finally {setBusy(null);}
      }}/>
      <button disabled={!!busy||!!issue} title="Import video JSON or up to 64 lines of code locally"
        onClick={()=>file.current?.click()}>↑ Code / JSON</button>
      <button disabled={!!issue} onClick={download}>↓ JSON</button>
      <button className="draft-close" aria-label="Close video studio" disabled={busy==="save"} onClick={close}>×</button>
    </header>
    <div className="draft-body">
      <section>
        <div className="video-meta">
          <input aria-label="Video title" key={script.title} disabled={!!busy || !!issue} defaultValue={script.title} maxLength={48}
            onBlur={e=>{const title=e.target.value.trim();e.target.value=script.title;if(title!==script.title)replace({...script,title},active);}}
            onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur();}}/>
          <small>{movie.width} × {movie.height} · {total} frames</small>
          <select aria-label="Aspect ratio" disabled={!!busy || !!issue} value={script.format}
            onChange={e=>replace({...script,format:e.target.value as VideoScript["format"]},active)}>
            {["16:9","9:16","1:1"].map(r=><option key={r}>{r}</option>)}
          </select>
          <select aria-label="Frame rate" disabled={!!busy || !!issue} value={script.fps}
            onChange={e=>{
              const next=retimeVideo(script,Number(e.target.value) as VideoScript["fps"]);
              if(next.scenes.some(s=>s.frames<12||s.frames>900)) {
                setError("That rate would put a scene outside 12–900 frames. Adjust its duration first.");return;
              }
              replace(next,active);
            }}>
            {[12,24,25,30,60].map(n=><option key={n} value={n}>{n} fps</option>)}
          </select>
        </div>
        <DraftPlayer playback={player} layers={movie.components} width={movie.width} height={movie.height}
          loopStart={loop ? frameMs(first(active),script.fps) : 0}
          loopEnd={loop ? frameMs(first(active+1),script.fps) : movie.durationMs}
          duration={movie.durationMs} fps={script.fps} onFrame={frame=>{
            if (!strip.current) return;
            for (const [i,s] of script.scenes.entries()) {
              const el=strip.current.children[i] as HTMLElement | undefined;
              const elapsed=frame-first(i);
              const playing=elapsed>=0 && elapsed<s.frames;
              if (el && (playing || el.hasAttribute("data-playing"))) {
                el.toggleAttribute("data-playing",playing);
                el.style.setProperty("--elapsed",playing ? (100*elapsed/s.frames)+"%" : "0%");
              }
            }
          }}/>
        <div className="video-strip" ref={strip}>
          {script.scenes.map((s,i)=><button key={i} aria-pressed={i===active} title={s.title}
            disabled={!!busy} data-over={over===i}
            onPointerDown={e=>{
              suppressClick.current=false;
              if(issue || !e.isPrimary || e.button!==0 || e.pointerType==="touch") return;
              drag.current={x:e.clientX,pointer:e.pointerId,moving:false};
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={e=>{
              const grab=drag.current;
              if(!grab || grab.pointer!==e.pointerId || !strip.current) return;
              if(!grab.moving && Math.abs(grab.x-e.clientX)<5) return;
              grab.moving=true;
              const host=strip.current;
              const rect=host.getBoundingClientRect();
              if(e.clientX>rect.right-18) host.scrollLeft+=16;
              if(e.clientX<rect.left+18) host.scrollLeft-=16;
              setOver(dropIndex(e.clientX,e.clientY));
            }}
            onPointerUp={e=>{
              const grab=drag.current;
              if(!grab || grab.pointer!==e.pointerId) return;
              if(grab.moving) {
                suppressClick.current=true;
                // Pointer-up can arrive before the final hover render.
                const target=dropIndex(e.clientX,e.clientY);
                if(target!==null) move(i,target);
              }
              drag.current=null;setOver(null);
            }}
            onLostPointerCapture={()=>{drag.current=null;setOver(null);}}
            style={{borderTopColor:s.accent}} onClick={e=>{
              if(e.detail===0 || !suppressClick.current) select(i);
              suppressClick.current=false;
            }}>
            <ScenePoster scene={s} format={script.format} fps={script.fps}/>
            <small>{String(i+1).padStart(2,"0")}  /  {s.frames}f{s.transition && s.transition!=="cut" ? " · "+s.transition : ""}</small><b>{s.title}</b>
          </button>)}
        </div>
        <div className="draft-foot">
          <fieldset className="scene-actions" aria-label="Arrange selected scene" disabled={!!issue||!!busy}>
            <button aria-label="Move earlier" disabled={!active} onClick={()=>arrange("left")}>←</button>
            <button aria-label="Move later" disabled={active===script.scenes.length-1} onClick={()=>arrange("right")}>→</button>
            <button disabled={script.scenes.length>=8} onClick={()=>arrange("add")}>+ Add</button>
            <button disabled={script.scenes.length>=8} onClick={()=>arrange("copy")}>Duplicate</button>
            <button disabled={script.scenes.length<=1} onClick={()=>arrange("delete")}>Delete</button>
          </fieldset>
          <button aria-pressed={loop} className="loop-scene" onClick={()=>{
            if(!loop) player.current?.seek(frameMs(first(active),script.fps));
            setLoop(!loop);
          }}>↻ Loop scene {active+1}</button>
        </div>
      </section>
      <aside>
        <form onSubmit={e=>{e.preventDefault();void write();}}>
          <div className="video-scope">
            <label htmlFor="video-brief">{local?"Outline":"Direct with AI"}</label>
            <div className="draft-modes">
              <button type="button" disabled={!!busy} aria-pressed={!scoped} onClick={()=>setScoped(false)}>Full video</button>
              <button type="button" disabled={!!busy} aria-pressed={scoped} onClick={()=>setScoped(true)}>Scene {active+1} only</button>
            </div>
          </div>
          <textarea id="video-brief" value={brief} maxLength={2400} onChange={e=>setBrief(e.target.value)} disabled={!!busy}
            onKeyDown={e=>{
              if((e.metaKey || e.ctrlKey) && e.key==="Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();void write();
              }
            }}
            placeholder={scoped?(local?'"Nova"  #74abff  wipe\nCaption: A new beginning'+
              (scene.kind==="chart"?"\nValues: 24, 56, 92":scene.kind==="code"?"\nLines: t = frame / fps | draw(t)":"") :"Describe the change. Timing stays fixed."):local?"Launch\nCode: Plot | x = sin(t)\nChart: Reach | 24, 56, 92":"Describe a video or ask for a change…"}/>
          <div className="draft-submit">
            <small>{local?"Local · ⌘ / Ctrl ↵":getSelectedModel() || "Auto model"}</small>
            {busy==="write"?<button key="cancel" type="button" onClick={e=>{e.preventDefault();request.current?.abort();}}>Cancel</button>:
              <button key="write" type="submit" disabled={!!busy || !!issue || !brief.trim()}>{scoped?"Update scene":local?"Build scenes":"Write script"} ↗</button>}
          </div>
        </form>
        <div className="draft-modes">
          <button aria-pressed={!code} disabled={!!issue} onClick={()=>setCode(false)}>Scene {active+1}</button>
          <button aria-pressed={code} onClick={()=>setCode(true)}>Script</button>
          <button disabled={!!busy} onClick={()=>replace(sampleVideo)}>Example</button>
        </div>
        {code ? <>
          <textarea aria-label="Video script" className="program" disabled={!!busy} value={source} spellCheck={false}
            maxLength={512000} onChange={e=>editSource(e.target.value)}/>
          {issue && <div role="alert">{issue} <button onClick={()=>{setSource(format(script));setIssue("");}}>Restore valid script</button></div>}
        </> : <fieldset disabled={!!busy} className="scene-fields" key={active+"-"+scene.kind}>
          <label>Layout<select aria-label="Scene layout" value={scene.kind} onChange={e=>{
            const template:VideoScene=sampleVideo.scenes.find(s=>s.kind===e.target.value) ?? {
              ...sampleVideo.scenes[0],kind:"motion",tracks:[
                {kind:"orb",name:"Star",color:scene.accent,box:[250,110,140,140],ease:"smooth",
                  frames:[[0,-120,0,.3,0,0],[50,0,0,1,0,1],[100,90,0,.7,0,1]]},
              ],
            };
            change({...template,...(scene.transition ? {transition:scene.transition} : {}),title:scene.title,caption:scene.caption,accent:scene.accent,frames:scene.frames});
          }}><option value="signal">Signal</option><option value="motion">Motion layers</option><option value="code">Code</option><option value="chart">Chart</option></select></label>
          <label>Transition<select aria-label="Scene transition" value={scene.transition??"cut"} onChange={e=>{
            previewCut.current=true;
            change({...scene,transition:e.target.value as VideoScene["transition"]});
          }}>{sceneTransitions.map(effect=><option key={effect} value={effect}>
            {{cut:"Cut",fade:"Fade through black",wipe:"Wipe",curtain:"Curtain"}[effect]}
          </option>)}</select></label>
          <label>Title<input maxLength={48} key={scene.title} defaultValue={scene.title}
            onBlur={e=>{const title=e.target.value.trim();e.target.value=scene.title;if(title!==scene.title) change(styleScene(scene,title,scene.accent));}}
            onKeyDown={e=>{if(e.key==="Enter") e.currentTarget.blur();}}/></label>
          <label>Caption<input value={scene.caption} maxLength={72} onChange={e=>change({...scene,caption:e.target.value})}/></label>
          <div className="scene-timing">
            <label>Frames<input type="number" key={scene.frames} min={12} max={900} defaultValue={scene.frames}
              onBlur={e=>{const value=e.currentTarget.valueAsNumber;e.currentTarget.value=String(scene.frames);if(value!==scene.frames)change({...scene,frames:value});}}
              onKeyDown={e=>{if(e.key==="Enter") e.currentTarget.blur();}}/></label>
            <label>Sec<input type="number" aria-label="Scene duration in seconds" min={12/script.fps} max={900/script.fps}
              step="any" key={scene.frames+"/"+script.fps} defaultValue={Number((scene.frames/script.fps).toFixed(3))}
              onBlur={e=>{
                const frames=Math.round(e.currentTarget.valueAsNumber*script.fps);
                e.currentTarget.value=String(Number((scene.frames/script.fps).toFixed(3)));
                if(frames!==scene.frames) change({...scene,frames});
              }} onKeyDown={e=>{if(e.key==="Enter") e.currentTarget.blur();}}/></label>
            <label>Accent<input type="color" value={scene.accent} onChange={e=>change(styleScene(scene,scene.title,e.target.value))}/></label>
          </div>
          {scene.kind==="code" && <textarea aria-label="Code lines" spellCheck={false} value={scene.lines.join("\n")}
            onChange={e=>change({...scene,lines:e.target.value.split("\n")})}/>}
          {scene.kind==="chart" && <label>Values<input defaultValue={scene.values.join(", ")} key={scene.values.join(",")}
            onBlur={e=>{const input=e.currentTarget.value;e.currentTarget.value=scene.values.join(", ");
              change({...scene,values:input.split(/[,，]/).map(v=>v.trim()?Number(v):NaN)});}}
            onKeyDown={e=>{if(e.key==="Enter") e.currentTarget.blur();}}/></label>}
          {scene.kind==="motion" && <button type="button" className="video-trigger" onClick={()=>{
            player.current?.seek(frameMs(first(active)+Math.floor(scene.frames*.68),script.fps));
            setMotion(true);
          }}>
            Edit motion · {scene.tracks.length} {scene.tracks.length===1?"track":"tracks"} ↗
          </button>}
        </fieldset>}
        <div className="draft-commit">
          {error && <p role="alert">{error}</p>}
          {canUpdate && <label className="save-copy"><input type="checkbox" checked={copy} disabled={!!busy}
            onChange={e=>setCopy(e.target.checked)}/> Save as a new project</label>}
          <small role="status">{stale?"The project changed since this draft. Save a copy to keep both.":fromProject&&!canUpdate?"Canvas differs from the script. Only a new copy can be saved.":
            busy==="write"?"Writing and checking scenes…":status || (copy?"":changed?"A version will be saved before updating.":"Up to date")}</small>
          <div><button disabled={!!issue||!!busy} onClick={()=>void save(false)}>{copy?"Create project":changed?"Save changes":"Back to canvas"}</button>
            <button disabled={!!issue||!!busy} onClick={()=>void save(true)}>{copy?"Create & export":changed?"Save & export":"Export"} →</button></div>
        </div>
      </aside>
    </div>
    </>}
  </dialog>
  {motion && scene.kind==="motion" && <MotionSceneEditor script={script} index={active}
    onClose={()=>setMotion(false)} onApply={tracks=>{
      const scenes=script.scenes.slice();
      scenes[active]={...scene,tracks};
      replace({...script,scenes},active);
      setMotion(false);
    }}/>}
  </>;
}
