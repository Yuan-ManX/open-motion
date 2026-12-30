import { SceneEffects } from "./SceneEffects.js";
import { CompositionTimeline } from "./CompositionTimeline.js";
import { StudioBar, type ToolState, type StudioMode, type StudioToolbar } from "./StudioBar.js";
import { TypeStudio } from "./TypeStudio.js";
import { useT } from "../../i18n/locale.js";
import { CameraPath } from "./CameraPath.js";
import { CloudModel } from "./CloudModel.js";
import { SpatialPose, SpatialControls } from "./SpatialControls.js";
import { readGlb } from "./spatialFile.js";
import { readVideoFile, videoFileTypes } from "./codeFile.js";
import { draftKey, removeDraft, retainDraft, useVideoDrafts } from "./videoDrafts.js";
import { VideoReview } from "./VideoReview.js";
import { SceneTiming } from "./SceneTiming.js";
import { findPreset, readLibrary, requestedPreset, type TimingPattern } from "../timeline/timingLibrary.js";
import { ScenePoster } from "./ScenePoster.js";
import { useChatStore } from "../../store/chatStore.js";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { useComposition, type Entry } from "./videoSession.js";
import { MotionSceneEditor } from "./DraftStudio.js";
import {
  canInitializeComposition, readDraftSource, instanceCount, videoTrackOffset, compileVideo, studies, study, studyColors, spatialStudy, sceneTransitions, styleScene, matchesVideoSource, retimeVideo, frameMs, sampleVideo, videoFrames, VideoScriptSchema,
  type DraftResult, type TypeTarget, type Spatial, type MotionDraft, type MotionSpec, type VideoScene, type VideoScript,
} from "@openmotion/shared";
import { apiPost } from "../../api/client.js";
import { useProjectStore } from "../../store/projectStore.js";
import { useUiStore } from "../../store/uiStore.js";
import { getSelectedModel } from "./ModelSelector.js";
import { DraftPlayer, type DraftPlayback } from "./DraftPlayer.js";
import "./video.css";


type Panels={agent:boolean;timeline:boolean};
export function CompositionEditor(panels:Panels) {
  const entry=useComposition(s=>s.entry);
  return entry && <Composer {...entry} {...panels}/>;
}

const format=(doc:VideoScript)=>JSON.stringify(doc,null,2);
function motionShot(draft:MotionDraft,fps:number):VideoScene {
  const title=draft.title.replace(/[\r\n]+/g," ").trim().slice(0,48);
  const accent=draft.tracks.find(t=>t.kind==="glow")?.color;
  return {title,kind:"motion",caption:"",accent:accent && /^#[a-f0-9]{6}$/i.test(accent)?accent:"#ff7948",
    frames:Math.max(12,Math.round(draft.durationMs*fps/1000)),tracks:draft.tracks};
}
function readSource(draft?:MotionDraft):VideoScript {
  if(draft){
    const scene=motionShot(draft,30);
    return {title:scene.title,format:"16:9",fps:30,scenes:[scene]};
  }
  const project=useProjectStore.getState().project;
  const legacy=project && readDraftSource(project.tokens);
  if(legacy){
    const ratio=Number(project!.tokens.artboardWidth)/Number(project!.tokens.artboardHeight);
    return {...readSource(legacy),format:ratio<.8?"9:16":ratio>1.25?"16:9":"1:1"};
  }
  const source=project?.tokens.videoSource;
  if(typeof source==="string") {
    try { return VideoScriptSchema.parse(JSON.parse(source)); }
    catch { /* Invalid sources may only be opened as a new composition. */ }
  }
  return readSource(study("Orbit"));
}

function sceneAt(script:VideoScript,ms:number) {
  let frames=0;
  for(const [i,scene] of script.scenes.entries()){
    frames+=scene.frames;
    if(ms<frameMs(frames,script.fps))return i;
  }
  return script.scenes.length-1;
}

function SceneLibrary({script,index,insert,disabled}:{
  script:VideoScript;index:number;insert:(scene:VideoScene)=>void;disabled:boolean;
}) {
  const tr=useT();
  const choices=useMemo(()=>{
    const {fps}=script;
    const remaining=60*fps-videoFrames(script);
    const templates:[string,VideoScene][]=[
      ["Signal",{...sampleVideo.scenes[0],title:tr("New scene"),caption:"",frames:Math.round(2.5*fps)}],
      ["3D stage",{...spatialStudy.scenes[0],frames:fps*5}],
      ["Code",{...sampleVideo.scenes[1],frames:fps*3}],
      ["Chart",{...sampleVideo.scenes[2],frames:Math.round(2.5*fps)}],
    ];
    for(const name of studies){
      const draft=study(name,name,studyColors[name],"scene");
      templates.push([name,{kind:"motion",title:name,caption:"",accent:studyColors[name],
        frames:Math.round(draft.durationMs*fps/1000),tracks:draft.tracks}]);
    }
    return templates.map(([label,template])=>{
      const scene={...template,frames:Math.max(12,Math.min(template.frames,remaining))};
      const scenes=script.scenes.slice();
      scenes.splice(index,0,scene);
      return {label,scene,preview:{...script,scenes}};
    });
  },[script,index,tr]);
  return <div className="video-strip scene-library" aria-label={tr("New scene")} role="group">
    {choices.map(({label,scene,preview})=>
      <button key={label} disabled={disabled} data-insert={label} style={{borderTopColor:scene.accent}}
        onClick={()=>insert(scene)}>
        <ScenePoster script={preview} scene={scene} index={index}/>
        <small>+ {scene.frames}f</small><b>{tr(label)}</b>
      </button>)}
  </div>;
}

function Composer({brief:initial,position,mode,ordinal,field,insertMotion,draft,onSaved,sceneIndex,scratch,spatial,agent,timeline}:Entry & Panels) {
  const tr = useT();
  const file=useRef<HTMLInputElement>(null);
  const strip=useRef<HTMLDivElement>(null);
  const workspace=useRef<HTMLDivElement>(null);
  const discard=useRef<HTMLDialogElement>(null);
  const player=useRef<DraftPlayback>(null);
  const request=useRef<AbortController|null>(null);
  const local=useUiStore(s=>s.health?.provider==="mock");
  const [brief,setBrief]=useState(initial);
  const [adding,setAdding]=useState(false);
  const returnMode=useRef<"scenes"|"script">("scenes");
  const [base,setBase]=useState(()=>useProjectStore.getState());
  const [key,setKey]=useState(()=>draftKey(scratch?null:base.projectId,spatial));
  const [restored,setRestored]=useState(()=>draft?undefined:useVideoDrafts.getState().items[key]);
  const [original,setOriginal]=useState(()=>VideoScriptSchema.parse(spatial?spatialStudy:scratch?restored?.original??sampleVideo:readSource(draft)));
  const [script,setScript]=useState(()=>restored?.script??original);
  const [stale,setStale]=useState(()=>!!restored && JSON.stringify(restored.original)!==JSON.stringify(original));
  const [fromProject,setFromProject]=useState(()=>!spatial && !draft && !scratch && !!base.project &&
    (typeof base.project.tokens.videoSource==="string" || !!readDraftSource(base.project.tokens) || !base.components.length));
  const [canUpdate,setCanUpdate]=useState(()=>{
    if(stale || !fromProject || !base.project) return false;
    if(base.components.some(c=>useUiStore.getState().lockedIds.has(c.id)))return false;
    if(canInitializeComposition({project:base.project,components:base.components}))return true;
    try {
      const stored=VideoScriptSchema.parse(JSON.parse(String(base.project.tokens.videoSource)));
      return matchesVideoSource({project:base.project,components:base.components},stored);
    } catch {return false;}
  });
  const [initialized,setInitialized]=useState(()=>canUpdate && !!base.project?.tokens.videoSource);
  const [copy,setCopy]=useState(!canUpdate || !!restored?.copy);
  const focused=sceneIndex!==undefined && !!script.scenes[sceneIndex];
  const [loop,setLoop]=useState(focused);
  const [append,setAppend]=useState(!!insertMotion && !restored);
  const [scoped,setScoped]=useState(focused || script.scenes[restored?.active??0]?.kind==="spatial");
  const drag=useRef<{x:number;y:number;pointer:number;moving:boolean}|null>(null);
  const suppressClick=useRef(false);
  const [over,setOver]=useState<number|null>(null);
  const savedSource=useMemo(()=>JSON.stringify(original),[original]);
  const changed=useMemo(()=>savedSource!==JSON.stringify(script),[savedSource,script]);
  const [source,setSource]=useState(()=>format(script));
  type Step={doc:VideoScript;index:number};
  const [past,setPast]=useState<Step[]>([]);
  const [future,setFuture]=useState<Step[]>([]);
  const lastEdit=useRef({field:"",time:0});
  const resumeAt=canUpdate && !restored && position!==undefined ? position : undefined;
  const [active,setActive]=useState(()=>{
    if(focused)return sceneIndex;
    if(resumeAt===undefined)return Math.min(restored?.active??0,script.scenes.length-1);
    return sceneAt(script,resumeAt);
  });
  const [revision,setRevision]=useState(0);
  const lastTrack=useRef<{scene:number;track:number}>();
  const initialFrame=resumeAt===undefined?undefined:Math.ceil((resumeAt+1)*script.fps/1000)-1-script.scenes.slice(0,active).reduce((n,s)=>n+s.frames,0);
  const layerFrame=useRef(initialFrame!==undefined && initialFrame>=0 && initialFrame<script.scenes[active].frames?initialFrame:undefined);

  const [view,setView]=useState<
    {mode:"scenes"|"script"} | {mode:"effects";start?:{frame?:number;effect:number}} | {mode:"design";field:TypeTarget;track?:number} |
    {mode:"timing";pattern:TimingPattern;only:boolean;fromPrompt:boolean}
  >(()=>{
    if(restored && mode!=="script")return {mode:"scenes"};
    if(mode==="script")return {mode};
    if(mode==="design")return {mode,field:field??"title",track:canUpdate && ordinal!==undefined && ordinal>=0?ordinal:undefined};
    if(mode==="timing")return {mode,pattern:{origin:"first",curve:"linear",gap:80},only:true,fromPrompt:false};
    if(mode!=="effects")return {mode:"scenes"};
    const scene=script.scenes[active];
    const before=script.scenes.slice(0,active).reduce((sum,s)=>sum+s.frames,0);
    const relative=Math.ceil(((position??0)+1)*script.fps/1000)-1-before;
    const frame=relative>=0 && relative<scene.frames?relative:undefined;
    const enabled=(scene.effects??[]).flatMap((fx,i)=>fx.enabled===false?[]:[i]);
    const effect=enabled[ordinal??-1]??enabled[0]??0;
    return {mode:"effects",start:{frame,effect}};
  });
  const code=view.mode==="script";
  const editing=view.mode==="effects" || view.mode==="design" || view.mode==="timing";
  const setCode=(show:boolean)=>setView({mode:show?"script":"scenes"});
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
  const canInsert=script.scenes.length<8 && total+12<=60*script.fps;
  const scene=script.scenes[active];
  const [cameraAt,setCameraAt]=useState(0);
  const cameraHead=useRef<HTMLDivElement>(null);
  const cameraKey=scene.kind==="spatial"?scene.model.path?.find(k=>k.at===cameraAt):undefined;
  useLayoutEffect(()=>{setCameraAt(0);},[active,review]);
  const currentShot=useRef(scene);
  const pose=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{currentShot.current=scene;},[scene]);
  const first=(i:number,doc=script)=>doc.scenes.slice(0,i).reduce((n,s)=>n+s.frames,0);
  const rejectReview=()=>{
    seekAfterEdit.current=frameMs(first(active)+Math.floor(scene.frames*.68),script.fps);
    setReview(null);
  };
  const close=()=>{
    if(review) {rejectReview();return;}
    if(busy==="save")return;
    if(editing){navigate(returnMode.current,active);return;}
    if(adding){setAdding(false);return;}
    if(changed || issue || restored) {
      request.current?.abort();
      discard.current?.showModal();
    } else useComposition.setState({entry:null});
  };
  useLayoutEffect(()=>{
    const el=workspace.current!;
    if(resumeAt!==undefined && sceneAt(script,resumeAt)===active)player.current?.seek(Math.min(resumeAt,movie.durationMs-1));
    else if(restored || focused)select(active);
    if(focused || initial || insertMotion) {
      el.querySelector<HTMLTextAreaElement>("#video-brief")?.focus({preventScroll:true});
    }
    return ()=>request.current?.abort();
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
  },[movie,review,editing,view.mode]);

  useLayoutEffect(()=>{
    const el=strip.current;
    const selected=el?.children[active] as HTMLElement|undefined;
    if(el && selected){
      const outer=el.getBoundingClientRect(),inner=selected.getBoundingClientRect();
      if(inner.top<outer.top || inner.bottom>outer.bottom)el.scrollTop+=inner.top-outer.top;
      if(inner.left<outer.left || inner.right>outer.right)el.scrollLeft+=inner.left-outer.left;
    }
  },[active,review,view.mode,adding]);
  function select(i:number) {
    setActive(i);setAdding(false);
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
    setRevision(n=>n+1);
  }
  function dropIndex(x:number,y:number) {
    const host=strip.current;
    if(!host) return null;
    const rect=host.getBoundingClientRect();
    if(y<rect.top || y>rect.bottom || x<rect.left || x>rect.right) return null;
    const cards=Array.from(host.children);
    const vertical=host.scrollHeight>host.clientHeight || getComputedStyle(host).flexDirection==="column";
    const target=cards.findIndex(el=>vertical?y<=el.getBoundingClientRect().bottom+3:x<=el.getBoundingClientRect().right+3);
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
      return false;
    }
    if(JSON.stringify(doc)!==JSON.stringify(script)) remember(field);
    display(doc,i);
    return true;
  }
  function display(doc:VideoScript,i:number) {
    setAdding(false);setActive(i);setScript(doc);setSource(format(doc));setIssue("");setError("");setStatus("");
    seekAfterEdit.current=frameMs(first(i,doc)+Math.floor(doc.scenes[i].frames*.68),doc.fps);
  }
  function editSource(text:string) {
    setAdding(false);setSource(text);setError("");setStatus("");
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
  async function loadMesh(file:File){
    if(scene.kind!=="spatial" || busy || issue || currentShot.current!==scene)return;
    setBusy("open");setError("");
    try {
      const {mesh,motion,parts}=await readGlb(file);
      if(currentShot.current!==scene)return;
      const imported:Spatial=motion?{...motion,shape:"mesh",mesh}:{...scene.model,shape:"mesh",mesh,zoom:100};
      changeModel(imported,"mesh");
      setCameraAt(0);
      setStatus(motion?"Motion GLB · path retimed to this scene":tr("Merged mesh parts · {n}",{n:parts}));
      setScoped(true);
    } catch(e){setError(e instanceof Error?e.message:"Could not import geometry.");}
    finally{setBusy(null);}
  }
  const cameraTime=(at:number)=>frameMs(first(active)+Math.round(at*(scene.frames-1)/100),script.fps);
  function changePath(model:Spatial,at:number,field:string){
    changeModel(model,field);
    setCameraAt(at);
    seekAfterEdit.current=cameraTime(at);
  }
  function changeModel(model:Spatial,field:string) {
    if(scene.kind!=="spatial")return;
    const time=player.current?.position()??0;
    const lens=["zoom","tilt","light","pose"].includes(field);
    if(lens && cameraKey){
      const prop=field==="pose"?"tilt":field as "tilt"|"zoom"|"light";
      const path=scene.model.path?.map(k=>k===cameraKey?{...k,[prop]:model[prop]}:k);
      model={...scene.model,path,...(field==="pose"?{yaw:model.yaw}:{})};
    }
    const scenes=script.scenes.slice();
    scenes[active]={...scene,model};
    replace({...script,scenes},active,field?active+":"+field+":"+(lens?cameraKey?.at??0:0):"");
    if(lens && model.path?.length)seekAfterEdit.current=cameraTime(cameraKey?.at??0);
    else if(time>=frameMs(first(active),script.fps) && time<frameMs(first(active+1),script.fps))seekAfterEdit.current=time;
  }
  function insert(next:VideoScene) {
    if(!canInsert || busy || issue)return;
    const scenes=script.scenes.slice();
    scenes.splice(active+1,0,next);
    replace({...script,scenes},active+1);
    setAppend(false);setScoped(true);setCode(false);
  }
  function arrange(mode:"copy"|"delete"|"left"|"right") {
    const scenes=[...script.scenes];
    let i=active;
    if(mode==="delete") { scenes.splice(i,1); i=Math.min(i,scenes.length-1); }
    else if(mode==="copy")scenes.splice(++i,0,scene);
    else {
      i+=mode==="left"?-1:1;
      [scenes[i],scenes[active]]=[scene,scenes[i]];
    }
    replace({...script,scenes},i);
  }
  function openTiming(name?:string) {
    const pattern=name?findPreset(readLibrary()??[],name):{origin:"first" as const,curve:"linear" as const,gap:80};
    if(!pattern) return setError(tr("Preset not found in this browser."));
    player.current?.seek(player.current.position());
    setError("");
    setAdding(false);setView({mode:"timing",pattern,only:!name || scoped,fromPrompt:!!name});
  }
  async function write() {
    if(!brief.trim() || issue || busy) return;
    setAdding(false);
    const named=!append && requestedPreset(brief);
    if(named) return openTiming(named);
    const controller=new AbortController();
    request.current=controller;
    setBusy("write");setError("");setStatus("");
    try {
      if(append){
        if(!canInsert){setError(tr("No room for another scene."));return;}
        const result=await apiPost<DraftResult>("/chat/drafts",{
          targetIds:[],prompt:brief.trim(),model:getSelectedModel()??undefined,
        },controller.signal);
        if(controller.signal.aborted)return;
        const next=motionShot(result.draft,script.fps);
        if(next.frames>900 || total+next.frames>script.fps*60){
          setError(tr("The motion is too long. Try a shorter duration."));return;
        }
        const scenes=script.scenes.slice();
        scenes.splice(active+1,0,next);
        if(!replace({...script,scenes},active+1))return;
        setAppend(false);setScoped(true);setBrief("");setLoop(true);
        return;
      }
      const result=await apiPost<{script:VideoScript;repaired?:boolean;source:string}>("/chat/video",{
        previous:script,sceneIndex:scoped?active:undefined,prompt:brief.trim(),model:getSelectedModel()??undefined,
      },controller.signal);
      if(controller.signal.aborted) return;
      const proposal=VideoScriptSchema.parse(result.script);
      if(JSON.stringify(proposal)===JSON.stringify(VideoScriptSchema.parse(script))) {
        setStatus("No changes to review.");return;
      }
      if(scoped || fromProject || changed || draft || result.source==="effects" || result.source==="model") {
        setReview({script:proposal,repaired:result.repaired,sceneIndex:scoped?active:undefined});
      } else {
        setLoop(false);replace(proposal);setBrief("");setCode(false);
      }
    } catch(e) {
      if(!controller.signal.aborted) setError(e instanceof Error?e.message:"Could not write script.");
    } finally { setBusy(null); request.current=null; }
  }
  function cursorFor(state:ToolState,doc:VideoScript) {
    const position=state.player?.current?.position();
    const offset=first(state.index,doc);
    const local=view.mode==="effects" || view.mode==="design";
    const frame=position===undefined?offset+(state.frame??0):
      Math.max(0,Math.ceil((position+1)*doc.fps/1000)-1)+(local?offset:0);
    return Math.max(0,Math.min(frame,videoFrames(doc)-1));
  }
  function focusCanvas(doc:VideoScript,frame:number,track?:number){
    const {project,components}=useProjectStore.getState();
    const ui=useUiStore.getState();
    const cursor=frameMs(frame,doc.fps);
    const index=sceneAt(doc,cursor);
    const scene=doc.scenes[index];
    const remembered=lastTrack.current;
    const current=track??(remembered?.scene===index?remembered.track:undefined);
    const matching=components.filter(c=>c.sceneId===project?.scenes[index]?.id);
    const ordinal=scene.kind==="motion" && current!==undefined && scene.tracks[current]?
      videoTrackOffset+instanceCount(scene.tracks.slice(0,current)):-1;
    ui.selectComponent(matching[ordinal]?.id??null);
    ui.setIsPlaying(false);
    ui.setPlayheadMs(cursor);
    ui.triggerFitToScreen();
  }
  async function save(destination:"save"|"export"|"canvas",doc:VideoScript,state:ToolState) {
    if(busy || issue) return;
    const dirty=!initialized || JSON.stringify(doc)!==JSON.stringify(original);
    const frame=cursorFor(state,doc);
    setBusy("save");setError("");
    try {
      const current=useProjectStore.getState();
      if(!copy && (base.project!==current.project || base.components!==current.components || current.historyBusy ||
        current.components.some(c=>useUiStore.getState().lockedIds.has(c.id)))){
        throw new Error("The canvas changed. Reopen or save as a copy.");
      }
      if(copy) {
        const spec=await apiPost<MotionSpec>("/chat/video/create",doc);
        useProjectStore.setState({...spec,projectId:spec.project.id,past:[],future:[],historyError:"",loading:false});
      } else if(dirty) {
        const spec=await apiPost<MotionSpec>("/chat/video/update",{
          script:doc,expected:{project:base.project,components:base.components},
        });
        current.applySpecUpdate(spec.components,spec.project);
        void useChatStore.getState().loadMessages(spec.project.id);
      }
      const ui=useUiStore.getState();
      ui.setCanvasSize({width:movie.width,height:movie.height});
      if(restored) removeDraft(key);
      onSaved?.();
      if(destination!=="canvas"){
        setBase(useProjectStore.getState());setOriginal(doc);setInitialized(true);
        setKey(draftKey(useProjectStore.getState().projectId));
        setCanUpdate(true);setFromProject(true);setCopy(false);setStale(false);setRestored(undefined);
        setBusy(null);setStatus("Saved");
        if(destination==="export")ui.setExportOpen(true);
        return;
      }
      ui.setRightPanelCategory("design");
      if(window.innerWidth>=1024)ui.setRightPanelTab("layers");
      else useUiStore.setState({rightPanelTab:"layers",rightPanelCollapsed:true});
      useUiStore.setState({playbackRange:null,playbackSpeed:1,timelineActive:true});
      focusCanvas(doc,frame,state.track);
      useComposition.setState({entry:null});
    } catch(e) { setError(e instanceof Error?e.message:"Could not create project.");setBusy(null); }
  }
  function download() {
    const link=document.createElement("a");
    link.href=URL.createObjectURL(new Blob([format(script)],{type:"application/json"}));
    link.download="openmotion.video.json";link.click();
    setTimeout(()=>URL.revokeObjectURL(link.href),1000);
  }
  function navigate(mode:StudioMode,index:number,doc?:VideoScript,frame?:number) {
    if(busy || issue)return;
    const next=doc??script;
    const ms=frame===undefined?player.current?.position():frameMs(frame,next.fps);
    const relative=ms!==undefined && sceneAt(next,ms)===index?
      Math.max(0,Math.min(next.scenes[index].frames-1,Math.ceil((ms+1)*next.fps/1000)-1-first(index,next))):undefined;
    setAdding(false);
    if(doc){
      if(!replace(doc,index))return;
      if(view.mode==="timing" && view.fromPrompt)setBrief("");
    } else if(editing){
      setActive(index);
      seekAfterEdit.current=frameMs(first(index)+Math.floor(script.scenes[index].frames*.68),script.fps);
    }
    if(mode==="timing")openTiming();
    else if(mode==="design"){
      const scene=next.scenes[index];
      const saved=lastTrack.current;
      const track=saved?.scene===index && scene.kind==="motion" && scene.tracks[saved.track]?saved.track:undefined;
      layerFrame.current=relative;
      setView({mode,field:view.mode==="design"?view.field:"title",track});
    }else if(mode==="effects"){
      setView({mode,start:{effect:0,frame:relative}});
    }else {
      if(relative!==undefined)seekAfterEdit.current=frameMs(first(index,next)+relative,next.fps);
      setView({mode});
    }
  }
  const agentForm=(
        <form className="scene-agent" onSubmit={e=>{e.preventDefault();void write();}}>
          <div className="video-scope">
            <label htmlFor="video-brief">{tr("Agent")}</label>
            <div className="draft-modes">
              <button type="button" disabled={!!busy} aria-pressed={!append && !scoped} onClick={()=>{setAppend(false);setScoped(false);}}>{tr("Composition")}</button>
              <button type="button" disabled={!!busy} aria-pressed={!append && scoped} onClick={()=>{setAppend(false);setScoped(true);}}>{tr("Scene {n} only",{n:active+1})}</button>
              <button type="button" className="append-motion" disabled={!!busy || !canInsert} aria-pressed={append}
                onClick={()=>setAppend(true)}>+ {tr("Scene")}</button>
            </div>
          </div>
          {append && <small>{tr("Insert after scene {n}",{n:active+1})}</small>}
          <textarea id="video-brief" value={brief} maxLength={2400} onChange={e=>setBrief(e.target.value)} disabled={!!busy}
            onKeyDown={e=>{
              if((e.metaKey || e.ctrlKey) && e.key==="Enter" && !e.nativeEvent.isComposing) {
                e.preventDefault();void write();
              }
            }}
            placeholder={append?tr("A 4s orange orbital title, “NOVA”"):scoped && scene.kind==="spatial"?tr("Gold coil, orbit 180°, light sweep"):scoped?(local?'"Nova"  #74abff  wipe\nCaption: A new beginning'+
              (scene.kind==="chart"?"\nValues: 24, 56, 92":scene.kind==="code"?"\nLines: t = frame / fps | draw(t)":"") :tr("Describe the change. Timing stays fixed.")):local?"Launch\nCode: Plot | x = sin(t)\nChart: Reach | 24, 56, 92":tr("Describe a video or ask for a change…")}/>
          <div className="draft-submit">
            <small>{!append && requestedPreset(brief)?tr("Saved presets"):local?tr("Local · ⌘ / Ctrl ↵"):getSelectedModel() || tr("Auto model")}</small>
            {busy==="write"?<button key="cancel" type="button" onClick={e=>{e.preventDefault();request.current?.abort();}}>{tr("Cancel")}</button>:
              <button key="write" type="submit" disabled={!!busy || !!issue || !brief.trim()}>{append?tr("New scene"):requestedPreset(brief)?tr("Scene timing"):scoped?tr("Update scene"):local?tr("Build scenes"):tr("Write script")} ↗</button>}
          </div>
        </form>
  );
  const toolbar:StudioToolbar=state=>{
    const {pending,index}=state;
    const doc=pending??script;
    const locked=!!state.locked || !!busy;
    const dirty=!initialized || (pending?JSON.stringify(doc)!==savedSource:changed);
    const choose=(i:number)=>{
      if(state.select)state.select(i);
      else if(index!==i)navigate(view.mode,i,pending);
    };
    function undo(){
      if(!pending)return travel(false);
      setFuture([{doc:pending,index}]);
      if(view.mode==="timing" && view.fromPrompt)setView({...view,fromPrompt:false});
      setRevision(n=>n+1);
    }
    return <>
    <StudioBar {...state} mode={view.mode} script={script}
      canvas={initialized && !copy?()=>void save("canvas",doc,state):undefined} dirty={dirty}
      navigate={(next,i,proposal)=>{
        if(state.track!==undefined)lastTrack.current={scene:index,track:state.track};
        navigate(next,i,proposal,i===index?cursorFor(state,doc):undefined);
      }} close={close} actions={<>
      <button className="studio-undo" disabled={locked || (!state.undo && !pending && !past.length)}
        title={tr("Undo")} aria-label={tr(state.undo?"Undo":"Undo script")} onClick={state.undo??undo}>↶</button>
      <button className="studio-redo" disabled={locked || (!state.redo && (!!pending || !future.length))}
        title={tr("Redo")} aria-label={tr(state.redo?"Redo":"Redo script")} onClick={state.redo??(()=>travel(true))}>↷</button>
      <button className="studio-save" disabled={locked || (!copy && !dirty)} onClick={()=>void save("save",doc,state)}>
        {tr(copy?(fromProject?"Save copy":"Create project"):dirty?"Save":"Saved")}
      </button>
      <button className="studio-export" disabled={locked} onClick={()=>void save("export",doc,state)}
        aria-label={tr(copy?"Create & export":dirty?"Save & export":"Export")}><span>{tr("Export")} </span>↗</button>
    </>}/>
    <aside className="story-rail" aria-label={tr("Scenes")}>
      <div className="story-heading"><strong>{tr("Scenes")} · {doc.scenes.length}</strong>
        <small>{(videoFrames(doc)/doc.fps).toFixed(2)}s</small>
      </div>
        {adding ? <SceneLibrary script={script} index={active+1} insert={insert} disabled={!!issue || !!busy || !canInsert}/> :
        <div className="video-strip" ref={strip}>
          {doc.scenes.map((s,i)=><button key={i} aria-pressed={i===index} title={s.title}
            disabled={locked} data-over={over===i}
            onPointerDown={e=>{
              suppressClick.current=false;
              if(editing || issue || !e.isPrimary || e.button!==0 || e.pointerType==="touch") return;
              drag.current={x:e.clientX,y:e.clientY,pointer:e.pointerId,moving:false};
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={e=>{
              const grab=drag.current;
              if(!grab || grab.pointer!==e.pointerId || !strip.current) return;
              if(!grab.moving && Math.hypot(grab.x-e.clientX,grab.y-e.clientY)<5) return;
              grab.moving=true;
              const host=strip.current;
              const rect=host.getBoundingClientRect();
              if(e.clientY>rect.bottom-18)host.scrollTop+=16;
              if(e.clientY<rect.top+18)host.scrollTop-=16;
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
              if(e.detail===0 || !suppressClick.current) choose(i);
              suppressClick.current=false;
            }}>
            <ScenePoster scene={s} script={script} index={i}/>
            <small>{String(i+1).padStart(2,"0")}  /  {s.frames}f{!!s.effects?.length && " · FX "+s.effects.length}{s.transition && s.transition!=="cut" ? " · "+s.transition : ""}</small><b>{s.title}</b>
          </button>)}
        </div>}
      <div className="composition-agent">
        <div className="agent-heading"><strong>✦ {tr("Agent")}</strong><span>{doc.scenes[index].title}</span></div>
        {state.agent}
      </div>
    </aside>
    {timeline && <CompositionTimeline {...state} script={doc} mode={view.mode} locked={locked} choose={choose}/>}
    </>;
  };
  useLayoutEffect(()=>{
    if(view.mode==="scenes" || view.mode==="script")returnMode.current=view.mode;
    if(workspace.current)workspace.current.scrollTop=0;
  },[view.mode,review]);
  // Tool changes can unmount the focused control before the next keystroke.
  useLayoutEffect(()=>{
    const root=workspace.current!;
    if(document.activeElement===document.body && !discard.current?.open){
      root.querySelector<HTMLButtonElement>('.studio-bar [aria-pressed="true"]')?.focus({preventScroll:true});
    }
  },[view.mode,active,revision,review]);
  useLayoutEffect(()=>{
    const root=workspace.current!;
    function shortcut(e:KeyboardEvent){
      if(!root.isConnected || document.querySelector("dialog[open]") || useUiStore.getState().settingsOpen || e.defaultPrevented || e.isComposing || !(e.ctrlKey||e.metaKey) || e.altKey)return;
      const key=e.key.toLowerCase();
      const target=e.target;
      if(key==="z"){
        if(target instanceof HTMLTextAreaElement || (target instanceof HTMLInputElement &&
          !["range","checkbox","color"].includes(target.type)))return;
      }else if(key!=="s" && key!=="e")return;
      e.preventDefault();
      const bar=root.querySelector(".studio-bar");
      if(discard.current?.open || !bar)return;
      if(key==="z"){
        bar.querySelector<HTMLButtonElement>(e.shiftKey?".studio-redo":".studio-undo")?.click();
        return;
      }
      if(target instanceof HTMLInputElement)target.blur();
      const button=key==="s"?".studio-save":".studio-export";
      requestAnimationFrame(()=>{
        if(root.isConnected && !discard.current?.open && bar.isConnected)bar.querySelector<HTMLButtonElement>(button)?.click();
      });
    }
    window.addEventListener("keydown",shortcut,true);
    return ()=>window.removeEventListener("keydown",shortcut,true);
  },[]);
  const layout=view.mode==="effects"?"track-timing effect-studio":view.mode==="timing"?"track-timing shot-rhythm":view.mode==="design"?
    scene.kind==="motion"?"draft-studio motion-workspace":"track-timing type-studio":"draft-studio video-studio";
  return <div ref={workspace} data-agent={agent} data-timeline={timeline} data-mode={view.mode} data-saving={busy==="save"} className={"video-workspace "+layout} role="region" aria-label={tr("Composition")}
    onKeyDown={e=>{
      e.stopPropagation();
      if(e.key!=="Escape" || e.defaultPrevented || e.nativeEvent.isComposing || discard.current?.open)return;
      e.preventDefault();
      const back=workspace.current?.querySelector<HTMLButtonElement>(".studio-bar .draft-close");
      if(back)back.click();else close();
    }}>
    <dialog ref={discard} className="discard-script" aria-label={tr("Discard unsaved changes?")}
      onCancel={e=>e.stopPropagation()} onKeyDown={e=>e.stopPropagation()}>
      <strong>{tr("Close the studio?")}</strong>
      <p>{draft && !initialized?tr("Your original motion draft will stay unchanged."):issue?tr("Fix the script before keeping a draft."):tr("Keep this script in this tab without changing your project.")}</p>
      {storageError && <p role="alert">{tr("Cannot store this draft. Keep editing or download the JSON.")}</p>}
      <div>
        <button onClick={()=>discard.current?.close()}>{tr("Keep editing")}</button>
        {(!draft || initialized) && !issue && <button className="keep-draft" onClick={()=>{
          if(retainDraft(key,restored?.original??original,script,active,copy)) useComposition.setState({entry:null});
          else setStorageError(true);
        }}>{tr("Keep draft")}</button>}
        <button onClick={()=>{if(restored) removeDraft(key);useComposition.setState({entry:null});}}>{tr("Discard")}</button>
      </div>
    </dialog>
    {busy==="save" && <div className="studio-saving" role="status">{tr("Saving…")}</div>}
    {editing && error && <button className="studio-error" role="alert" onClick={()=>setError("")}>{tr(error)} ×</button>}
    {view.mode==="effects" ? <SceneEffects key={active+"-"+revision} script={script} index={active} start={view.start}
      toolbar={toolbar} close={close} apply={(doc,frame)=>{
        navigate(returnMode.current,active,doc);
        seekAfterEdit.current=frameMs(first(active,doc)+frame,doc.fps);
      }}/> :
    view.mode==="design" ? (scene.kind==="motion" ?
      <MotionSceneEditor startFrame={layerFrame.current} prompt={initial && mode==="design" && active===(sceneIndex??0) && !changed?brief:undefined} initialTrack={view.track} key={active+"-"+revision} script={script} index={active} toolbar={toolbar}
        onClose={close} onApply={doc=>navigate(returnMode.current,active,doc)}/> :
      <TypeStudio key={active+"-"+revision} script={script} index={active} original={scene} initial={view.field}
        toolbar={toolbar} close={close} apply={doc=>navigate(returnMode.current,active,doc)}/>
    ) : view.mode==="timing" ? <SceneTiming key={active+"-"+revision} script={script} active={active} initial={view.pattern} only={view.only} fromPrompt={view.fromPrompt}
      toolbar={toolbar} close={close} apply={(doc,index)=>navigate(returnMode.current,index,doc)}/> :
    review ? <VideoReview original={script} proposal={review.script} sceneIndex={review.sceneIndex}
      imported={!!review.imported} repaired={review.repaired} onReject={rejectReview} onApply={doc=>{
        if(review.sceneIndex===undefined) {setLoop(false);setScoped(false);}
        replace(doc,review.sceneIndex??0);
        if(!review.imported) setBrief("");
        setReview(null);setCode(review.imported==="json" || (code && !review.imported));
        if(doc.scenes[review.sceneIndex??0].kind==="spatial") setScoped(true);
      }}/> : <>
    {toolbar({agent:agentForm,player,index:active,locked:!!busy || !!issue,select})}
    <div className="draft-body">
      <section>
        <div className="video-meta">
          <label htmlFor="studio-title">{tr("Project")}</label>
          <input id="studio-title" aria-label={tr("Project")} key={script.title} disabled={!!busy || !!issue} defaultValue={script.title} maxLength={48}
            onBlur={e=>{const title=e.target.value.trim();e.target.value=script.title;if(title!==script.title)replace({...script,title},active);}}
            onKeyDown={e=>{if(e.key==="Enter")e.currentTarget.blur();}}/>
          <small>{movie.width} × {movie.height} · {total} {tr("frames")}</small>
          <select aria-label={tr("Aspect ratio")} disabled={!!busy || !!issue} value={script.format}
            onChange={e=>replace({...script,format:e.target.value as VideoScript["format"]},active)}>
            {["16:9","9:16","1:1"].map(r=><option key={r}>{r}</option>)}
          </select>
          <select aria-label={tr("Frame rate")} disabled={!!busy || !!issue} value={script.fps}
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
          onScrub={frame=>{
            if(busy || issue)return;
            setAdding(false);
            setActive(sceneAt(script,frameMs(frame,script.fps)));
          }}
          onEditText={(layer,frame)=>{
            const i=sceneAt(script,frameMs(frame,script.fps));
            if(busy || issue || script.scenes[i].kind==="motion")return;
            select(i);setView({mode:"design",field:layer});
          }}
          overlay={!code && scene.kind==="spatial" && !busy && !issue && <SpatialPose
            handle={pose} model={cameraKey?{...scene.model,tilt:cameraKey.tilt}:scene.model} change={changeModel}
            pause={()=>player.current?.seek(player.current.position())}/>}
          loopStart={loop ? frameMs(first(active),script.fps) : 0}
          loopEnd={loop ? frameMs(first(active+1),script.fps) : movie.durationMs}
          duration={movie.durationMs} fps={script.fps} onFrame={frame=>{
            if(cameraHead.current){
              const elapsed=frame-first(active);
              cameraHead.current.hidden=elapsed<0||elapsed>=scene.frames;
              cameraHead.current.style.left=100*elapsed/(scene.frames-1)+"%";
            }
            if(pose.current)pose.current.hidden=frame<first(active) || frame>=first(active+1);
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
        {!code && scene.kind==="spatial" && <SpatialControls model={scene.model} frames={scene.frames} fps={script.fps} point={cameraKey}
          disabled={!!busy||!!issue} change={changeModel}
          seek={frame=>player.current?.seek(frameMs(first(active)+frame,script.fps))}
          load={loadMesh}/>}
        <div className="draft-foot">
          <fieldset className="scene-actions" aria-label={tr("Arrange selected scene")} disabled={!!issue||!!busy}>
            <button className="add-scene" disabled={!canInsert && !adding} aria-expanded={adding}
              onClick={()=>setAdding(!adding)}>{tr(adding?"Cancel":"+ Add")}</button>
            {adding ? <span>{tr("Insert after scene {n}",{n:active+1})}</span> : <>
              <button aria-label={tr("Move earlier")} disabled={!active} onClick={()=>arrange("left")}>←</button>
              <button aria-label={tr("Move later")} disabled={active===script.scenes.length-1} onClick={()=>arrange("right")}>→</button>
              <button disabled={!canInsert || total+scene.frames>script.fps*60} onClick={()=>arrange("copy")}>{tr("Duplicate")}</button>
              <button disabled={script.scenes.length<=1} onClick={()=>arrange("delete")}>{tr("Delete")}</button>
            </>}
          </fieldset>
          <button aria-pressed={loop} className="loop-scene" onClick={()=>{
            if(!loop) player.current?.seek(frameMs(first(active),script.fps));
            setLoop(!loop);
          }}>{tr("↻ Loop scene")} {active+1}</button>
        </div>
      </section>
      <aside>
        {code ? <>
          <div className="draft-modes script-files">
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
            <button disabled={!!busy||!!issue} title={tr("Import video JSON or up to 64 lines of code locally")}
              onClick={()=>file.current?.click()}>{tr("↑ Code / JSON")}</button>
            <button disabled={!!issue} onClick={download}>↓ JSON</button>
            <button disabled={!!busy || !!issue} onClick={()=>replace(sampleVideo)}>{tr("Example")}</button>
          </div>
          <textarea aria-label={tr("Composition code")} className="program" disabled={!!busy} value={source} spellCheck={false}
            maxLength={512000} onChange={e=>editSource(e.target.value)}/>
          {issue && <div role="alert">{issue} <button onClick={()=>{setSource(format(script));setIssue("");}}>{tr("Restore valid script")}</button></div>}
        </> : <>
        <fieldset disabled={!!busy} className="scene-fields" key={active+"-"+scene.kind}>
          <label>{tr("Layout")}<select aria-label={tr("Scene layout")} value={scene.kind} onChange={e=>{
            const template:VideoScene=e.target.value==="spatial"?spatialStudy.scenes[0]:
              sampleVideo.scenes.find(s=>s.kind===e.target.value) ?? {
                ...sampleVideo.scenes[0],kind:"motion",tracks:study("Orbit",scene.title,scene.accent,"scene").tracks,
              };
            if(template.kind==="spatial")setScoped(true);
            change({...template,
              ...(scene.effects?{effects:scene.effects}:{}),
              ...(template.kind!=="motion" && scene.kind!=="motion" && scene.typography ? {typography:scene.typography}:{}),
              ...(template.kind!=="motion" && template.kind!=="spatial" && "stagger" in scene && scene.stagger ? {stagger:scene.stagger}:{}),
              ...(scene.transition ? {transition:scene.transition} : {}),title:scene.title,caption:scene.caption,accent:scene.accent,frames:scene.frames});
          }}><option value="signal">{tr("Signal")}</option><option value="spatial">{tr("3D stage")}</option><option value="motion">{tr("Motion layers")}</option><option value="code">{tr("Code")}</option><option value="chart">{tr("Chart")}</option></select></label>
          <label>{tr("Transition")}<select aria-label={tr("Scene transition")} value={scene.transition??"cut"} onChange={e=>{
            previewCut.current=true;
            change({...scene,transition:e.target.value as VideoScene["transition"]});
          }}>{sceneTransitions.map(effect=><option key={effect} value={effect}>
            {tr({cut:"Cut",fade:"Fade through black",wipe:"Wipe",curtain:"Curtain"}[effect])}
          </option>)}</select></label>
          <label>{tr("Title")}<input maxLength={48} key={scene.title} defaultValue={scene.title}
            onBlur={e=>{const title=e.target.value.trim();e.target.value=scene.title;if(title!==scene.title) change(styleScene(scene,title,scene.accent));}}
            onKeyDown={e=>{if(e.key==="Enter") e.currentTarget.blur();}}/></label>
          <label>{tr("Caption")}<input value={scene.caption} maxLength={72} onChange={e=>change({...scene,caption:e.target.value})}/></label>
          <div className="scene-timing">
            <label>{tr("Frames")}<input type="number" key={scene.frames} min={12} max={900} defaultValue={scene.frames}
              onBlur={e=>{const value=e.currentTarget.valueAsNumber;e.currentTarget.value=String(scene.frames);if(value!==scene.frames)change({...scene,frames:value});}}
              onKeyDown={e=>{if(e.key==="Enter") e.currentTarget.blur();}}/></label>
            <label>{tr("Sec")}<input type="number" aria-label={tr("Scene duration in seconds")} min={12/script.fps} max={900/script.fps}
              step="any" key={scene.frames+"/"+script.fps} defaultValue={Number((scene.frames/script.fps).toFixed(3))}
              onBlur={e=>{
                const frames=Math.round(e.currentTarget.valueAsNumber*script.fps);
                e.currentTarget.value=String(Number((scene.frames/script.fps).toFixed(3)));
                if(frames!==scene.frames) change({...scene,frames});
              }} onKeyDown={e=>{if(e.key==="Enter") e.currentTarget.blur();}}/></label>
            <label>{tr("Accent")}<input type="color" value={scene.accent} onChange={e=>change(styleScene(scene,scene.title,e.target.value))}/></label>
          </div>
          {scene.kind==="spatial" && <CameraPath model={scene.model} frames={scene.frames} head={cameraHead}
            selected={cameraKey?.at??0} update={changePath}
            position={()=>Math.min(100,Math.max(0,((player.current?.position()??0)*script.fps/1000-first(active))*100/(scene.frames-1)))}
            select={at=>{setCameraAt(at);player.current?.seek(cameraTime(at));}}/>}
          {scene.kind==="code" && <textarea aria-label={tr("Code lines")} spellCheck={false} value={scene.lines.join("\n")}
            onChange={e=>change({...scene,lines:e.target.value.split("\n")})}/>}
          {scene.kind==="chart" && <label>{tr("Values")}<input defaultValue={scene.values.join(", ")} key={scene.values.join(",")}
            onBlur={e=>{const input=e.currentTarget.value;e.currentTarget.value=scene.values.join(", ");
              change({...scene,values:input.split(/[,，]/).map(v=>v.trim()?Number(v):NaN)});}}
            onKeyDown={e=>{if(e.key==="Enter") e.currentTarget.blur();}}/></label>}
        </fieldset>

        {!append && scene.kind==="spatial"&&<CloudModel project={base.projectId??"scratch"} prompt={brief} load={loadMesh} disabled={!!busy||!!issue}/>}
        </>}
        <div className="draft-commit studio-info">
          {error && <p role="alert">{error}</p>}
          {canUpdate && <label className="save-copy"><input type="checkbox" checked={copy} disabled={!!busy}
            onChange={e=>setCopy(e.target.checked)}/> {tr("Save as a new project")}</label>}
          <small role="status">{stale?tr("The project changed since this draft. Save a copy to keep both."):fromProject&&!canUpdate?tr("Canvas differs from the script. Only a new copy can be saved."):
            busy==="write"?tr("Writing and checking scenes…"):tr(status) || (copy?"":tr(changed?"A version will be saved before updating.":"Up to date"))}</small>
        </div>
      </aside>
    </div>
    </>}
  </div>;
}
