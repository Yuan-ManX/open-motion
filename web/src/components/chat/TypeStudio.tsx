import { StudioAgent } from "./StudioAgent.js";
import type { StudioToolbar } from "./StudioBar.js";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { compileScene, entranceFrames, typeEntrances, frameMs, textUnits, VideoScriptSchema, type MotionComponent,
  type TypeStyle, type TypeTarget, type VideoScene, type VideoScript } from "@openmotion/shared";
import { apiPost, requestError } from "../../api/client.js";
import { useT } from "../../i18n/locale.js";
import { ScenePoster } from "./ScenePoster.js";
import { DraftPlayer, type DraftPlayback } from "./DraftPlayer.js";
import { getSelectedModel } from "./ModelSelector.js";

type Shot=Exclude<VideoScene,{kind:"motion"}>;
const targets=["title","caption"] as const;
const names={title:"Title",caption:"Caption"};
const faces={sans:"Sans",serif:"Serif",mono:"Mono"};
const curves={
  rise:"M2 17C9 17 9 4 26 4",
  focus:"M2 17C16 17 12 4 26 4 M2 13C14 13 12 4 26 4 M2 9C13 9 12 4 26 4",
  reveal:"M2 17H7L22 4H26",
  spring:"M2 17C7 17 8 -3 14 5S20 5 26 6",
};
const clamp=(value:number,low=0,high=100)=>Math.min(high,Math.max(low,value));

function bounds(layer:MotionComponent,measure:CanvasRenderingContext2D|null) {
  const s=layer.style;
  const size=Number(s.fontSize);
  const face=String(s.fontFamily).startsWith("ui-monospace")?"mono":String(s.fontFamily).startsWith("Georgia")?"serif":"sans";
  const text=String(s._content);
  let width=textUnits(text,face==="mono")*size;
  if(measure){
    measure.font=s.fontWeight+" "+size+"px "+s.fontFamily;
    const spacing=face==="mono"?0:-.05*size;
    width=Math.max(10,measure.measureText(text).width+Array.from(text).length*spacing);
  }
  const left=Number(s.left)+(s.textAlign==="center"?(Number(s.width)-width)/2:0);
  return {left,top:Number(s.top),width,height:size*1.18,size,face,color:String(s.color)};
}

export function TypeStudio({script,index,original,initial,close,apply,toolbar}:{
  toolbar:StudioToolbar;script:VideoScript;index:number;original:Shot;initial:TypeTarget;close:()=>void;apply:(doc:VideoScript)=>void;
}) {
  const tr=useT();
  const request=useRef<AbortController>();
  const [shot,setShot]=useState(original);
  const [target,select]=useState<TypeTarget>(initial);
  const [mode,setMode]=useState<"edit"|"compare"|"play">("edit");
  const [inline,setInline]=useState(false);
  // Title and caption can each target a different set of scenes.
  const [excluded,setExcluded]=useState<Partial<Record<TypeTarget,number[]>>>({});
  const skip=excluded[target]??[];
  function setSkip(indices?:number[]){
    setExcluded(previous=>({...previous,[target]:indices}));
  }
  const [brief,setBrief]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const drag=useRef<{id:number;x:number;y:number;cx:number;cy:number;scale:number;resize?:{dx:number;dy:number;size:number}}>();
  const [guides,setGuides]=useState({x:false,y:false});
  const [beforeAgent,setBeforeAgent]=useState<Shot>();
  const playback=useRef<DraftPlayback>(null);
  const [replay,setReplay]=useState(0);
  const before=useMemo(()=>compileScene(script,index,original),[original,script,index]);
  const movie=useMemo(()=>compileScene(script,index,shot),[shot,script,index]);
  const {width,height}=movie;
  const style=shot.typography?.[target]??{};
  const timing=entranceFrames(shot.frames,script.fps,style.enterMs);
  const settled=frameMs(Math.floor(shot.frames*.68),script.fps);
  useLayoutEffect(()=>{
    if(mode==="edit")return;
    if(matchMedia("(prefers-reduced-motion: reduce)").matches)playback.current?.seek(settled);
    else playback.current?.playFrom(0);
  },[mode,replay,settled]);
  const measure=useMemo(()=>document.createElement("canvas").getContext("2d"),[]);
  const boxes=targets.map(field=>{
    const layer=movie.components.find(c=>c.name===(field==="title"?"Headline":"Caption"));
    return {field,rect:layer?bounds(layer,measure):null};
  });
  const box=boxes.find(item=>item.field===target)?.rect;
  const size=style.size??Math.round(box?.size??18);
  const color=box?.color??(shot.kind==="spatial"?shot.accent:"#e2dde8");
  const eligible=script.scenes.filter((s,i)=>s.kind!=="motion" && !!(i===index?shot:s)[target]).length;
  const sync=!!excluded[target] && !!shot[target] && !!Object.keys(style).length;
  const scenes=useMemo(()=>script.scenes.map((s,i)=>{
    if(i===index)return shot;
    if(s.kind==="motion")return s;
    let typography=s.typography;
    for(const field of targets){
      const patch=shot.typography?.[field];
      const omitted=excluded[field];
      if(!patch || !shot[field] || !s[field] || !omitted || omitted.includes(i))continue;
      typography={...typography,[field]:{...typography?.[field],...patch}};
    }
    return typography===s.typography?s:{...s,typography};
  }),[script,shot,index,excluded]);
  const proposal=useMemo(()=>({...script,scenes}),[script,scenes]);
  const changed=scenes.filter((s,i)=>s!==script.scenes[i] && JSON.stringify(s)!==JSON.stringify(script.scenes[i])).length;
  const valid=!!shot.title.trim();
  useLayoutEffect(()=>()=>request.current?.abort(),[]);
  function focus(field:TypeTarget) {
    if(target!==field){select(field);setInline(false);setError("");setBeforeAgent(undefined);setBrief("");}
    setMode("edit");
  }
  function update(field:TypeTarget,patch:TypeStyle) {
    setBeforeAgent(undefined);
    setShot(prev=>({...prev,typography:{...prev.typography,[field]:{...prev.typography?.[field],...patch}}}));
    setMode("edit");
  }
  function previewEntrance(){
    setMode(mode==="compare"?"compare":"play");
    setReplay(v=>v+1);
  }
  function changeEntrance(patch:TypeStyle){
    update(target,patch);
    previewEntrance();
  }
  function reset(){
    const typography={...shot.typography};
    delete typography[target];
    setShot({...shot,typography:Object.keys(typography).length?typography:undefined});
    setBeforeAgent(undefined);setSkip();setMode("edit");
  }
  function write(value:string) {
    setBeforeAgent(undefined);setShot(prev=>({...prev,[target]:value}));setMode("edit");
  }
  async function direct(){
    if(!brief.trim() || busy || !valid)return;
    const controller=new AbortController();
    request.current=controller;
    setBusy(true);setError("");
    try {
      const result=await apiPost<{script:VideoScript}>("/chat/video",{
        previous:{...script,scenes:[shot]},sceneIndex:0,textTarget:target,
        prompt:brief.trim(),model:getSelectedModel()??undefined,
      },controller.signal);
      if(controller.signal.aborted)return;
      const next=VideoScriptSchema.parse(result.script).scenes[0];
      if(next.kind==="motion" || next.kind!==shot.kind)throw new Error("Unknown scene.");
      setBeforeAgent(shot);setShot(next);setBrief("");
      const after=next.typography?.[target];
      if(after?.entrance!==style.entrance || after?.enterMs!==style.enterMs)previewEntrance();
      else setMode("edit");
    } catch(e){
      if(!controller.signal.aborted)setError(requestError(e, tr, e instanceof Error?e.message:"Could not write script."));
    } finally {setBusy(false);}
  }
  const textProps={value:shot[target],maxLength:target==="title"?48:72,disabled:busy,
    onChange:(e:React.ChangeEvent<HTMLInputElement>)=>write(e.target.value)};
  return <>
    {toolbar({index,locked:busy || !valid,pending:changed?proposal:undefined})}
    <div className="timing-layout">
      <section>
        <div className="type-bar">
          <button aria-pressed={mode==="edit"} onClick={()=>setMode("edit")}>{tr("Edit")}</button>
          <button aria-pressed={mode==="play"} onClick={()=>setMode("play")}>▶ {tr("Preview")}</button>
          <button aria-pressed={mode==="compare"} onClick={()=>setMode("compare")}>{tr("Compare")}</button>
          <small>{width} × {height}</small>
        </div>
        <DraftPlayer key={mode} width={width} height={height} duration={movie.durationMs} fps={script.fps}
          layers={movie.components} compareLayers={mode==="compare"?before.components:undefined}
          playback={playback} stillMs={mode==="edit"?settled:undefined}
          overlay={mode==="edit" && !busy && <>
            <div className="type-safe" aria-hidden="true"/>
            {guides.x && <i className="type-axis vertical"/>}
            {guides.y && <i className="type-axis"/>}
            {boxes.map(({field,rect})=>{
              if(!rect || (!shot[field] && !(inline && target===field)))return null;
              const {left,top,width:w,height:h}=rect;
              const selected=target===field;
              const position={left,top,width:w,height:h};
              if(inline && selected)return <input key={field} autoFocus className="type-inline"
                style={{...position,left:Math.min(left,width-120),width:Math.min(width,Math.max(w+rect.size,120)),fontSize:rect.size,color:rect.color,fontFamily:rect.face==="mono"?"monospace":rect.face==="serif"?"Georgia":"Arial"}}
                {...textProps} onFocus={e=>e.target.select()} onBlur={()=>setInline(false)}
                onKeyDown={e=>{if(e.nativeEvent.isComposing)return;
                  if(e.key==="Escape" || e.key==="Enter"){e.preventDefault();setInline(false);}}}/>;
              const cx=(left+w/2)/width*100,cy=(top+h/2)/height*100;
              return <button key={field} type="button" style={position} className="type-box" aria-pressed={selected}
                aria-label={tr(names[field])} onClick={()=>focus(field)} onDoubleClick={()=>setInline(true)}
                onKeyDown={e=>{
                  if(e.key==="Enter"){e.preventDefault();focus(field);setInline(true);return;}
                  if(!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(e.key))return;
                  e.preventDefault();focus(field);
                  const step=e.shiftKey?10:1;
                  const x=e.key==="ArrowLeft"?-step:e.key==="ArrowRight"?step:0;
                  const y=e.key==="ArrowUp"?-step:e.key==="ArrowDown"?step:0;
                  update(field,x?{x:clamp(cx+x*100/width)}:{y:clamp(cy+y*100/height)});
                }}
                onPointerDown={e=>{
                  if(!e.isPrimary || e.button!==0)return;
                  focus(field);
                  const scale=e.currentTarget.parentElement!.getBoundingClientRect().width/width;
                  const corner=(e.target as HTMLElement).dataset.corner;
                  const resize=corner ? {
                    dx:(corner.endsWith("e")?1:-1)*w*scale/2,
                    dy:(corner.startsWith("s")?1:-1)*h*scale/2,
                    size:rect.size,
                  } : undefined;
                  drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,cx,cy,scale,resize};
                  e.currentTarget.setPointerCapture(e.pointerId);
                }}
                onPointerMove={e=>{
                  const d=drag.current;
                  if(!d || e.pointerId!==d.id)return;
                  const dx=e.clientX-d.x,dy=e.clientY-d.y;
                  if(Math.abs(dx)+Math.abs(dy)<2)return;
                  if(d.resize){
                    // Project the drag onto the original diagonal to keep the center fixed.
                    const {dx:x,dy:y,size}=d.resize;
                    const factor=1+(dx*x+dy*y)/(x*x+y*y);
                    update(field,{x:clamp(d.cx),y:clamp(d.cy),size:clamp(Math.round(size*factor),10,160)});
                    return;
                  }
                  const x=d.cx+100*dx/d.scale/width,y=d.cy+100*dy/d.scale/height;
                  const snapX=Math.abs(x-50)*width*d.scale<500,snapY=Math.abs(y-50)*height*d.scale<500;
                  setGuides({x:snapX,y:snapY});
                  update(field,{x:snapX?50:clamp(Math.round(x*10)/10),y:snapY?50:clamp(Math.round(y*10)/10)});
                }}
                onLostPointerCapture={()=>{drag.current=undefined;setGuides({x:false,y:false});}}>
                {selected && ["nw","ne","sw","se"].map(corner=>
                  <i key={corner} data-corner={corner} title={tr("Font size")}/>)}
              </button>;
            })}
          </>}/>
        <small>{tr(mode==="compare"?"Drag to compare":mode==="play"?"Preview":"Drag to move · Double-click to edit · Arrow keys to nudge")}</small>
        <fieldset className="type-motion" aria-label={tr("Entrance")} disabled={busy || !shot[target]}>
          <div className="type-presets">
            {typeEntrances.map(entrance=>
              <button key={entrance} data-entrance={entrance} aria-pressed={(style.entrance??"rise")===entrance}
                onClick={()=>changeEntrance({entrance})}>
                <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden="true">
                  <path d={curves[entrance]} fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"/>
                </svg>
                {tr(entrance[0].toUpperCase()+entrance.slice(1))}
              </button>)}
          </div>
          <label className="type-duration">
            {tr("Entrance")}
            <input type="range" aria-label={tr("Entrance duration")} min="2" max={timing.max} value={timing.count}
              onChange={e=>changeEntrance({enterMs:Math.round(e.target.valueAsNumber*1000/script.fps)})}/>
            <output>{timing.fitted && tr("Fitted")+" · "}{timing.count}f · {Math.round(timing.count*1000/script.fps)} ms</output>
          </label>
        </fieldset>
        {sync && <div className="type-shots">
          {scenes.map((s,i)=>s.kind==="motion" || !s[target]?null:
            <button key={i} aria-pressed={!skip.includes(i)} disabled={i===index || busy}
              onClick={()=>setSkip(skip.includes(i)?skip.filter(j=>j!==i):[...skip,i])}>
              <ScenePoster scene={s} script={script} index={i}/>
              <span>{skip.includes(i)?"○":"✓"} {String(i+1).padStart(2,"0")} · {s.title}</span>
            </button>)}
        </div>}
      </section>
      <aside>
        <fieldset disabled={busy} className="type-controls">
          <div className="type-switch">{targets.map(field=>
            <button key={field} aria-pressed={target===field} onClick={()=>focus(field)}>
              {tr(names[field])}{excluded[field] && shot[field] && shot.typography?.[field] && " ✓"}
            </button>)}</div>
          <label className="type-text"><input {...textProps} aria-label={tr(names[target])} placeholder={tr(names[target])}/>
            <small>{shot[target].length}/{textProps.maxLength}</small></label>
          <div className="type-fonts">{(["sans","serif","mono"] as const).map(face=>
            <button key={face} aria-pressed={face===(style.face??box?.face??"mono")} onClick={()=>update(target,{face})}>
              <b data-face={face}>Aa</b>{tr(faces[face])}
            </button>)}</div>
          <div className="type-size">
            <input type="color" aria-label={tr("Color")} value={color} onChange={e=>update(target,{color:e.target.value})}/>
            <input aria-label={tr("Font size")} type="range" min="10" max="160" value={size}
              onChange={e=>update(target,{size:e.target.valueAsNumber})}/>
            <output>{Math.round(box?.size??size)} px</output>
          </div>
          {box && style.size!==undefined && box.size<style.size-.5 && <small>{tr("Text scaled to fit the frame.")}</small>}
          <div className="type-position">
            <button onClick={()=>update(target,{x:50,y:15})}>{tr("Top")}</button>
            <button onClick={()=>update(target,{x:50,y:50})}>{tr("Center")}</button>
            <button onClick={()=>update(target,{x:50,y:85})}>{tr("Bottom")}</button>
            <button onClick={reset}>{tr("Reset")}</button>
          </div>
        </fieldset>
        <StudioAgent title={tr("Text")} target={shot.title+" · "+tr(names[target])} preview={{script:proposal,index}}
          busy={busy} edit={setBrief} suggestions={["Focus, 600ms, #ffad78", "Fade, 400ms"]}>
        <form onSubmit={e=>{e.preventDefault();void direct();}}>
          <label htmlFor="type-prompt">✦ {tr("Agent")} · {tr(names[target])}</label>
          <textarea id="type-prompt" maxLength={400} placeholder={tr("Focus, 600ms, #ffad78")} value={brief}
            disabled={busy} onChange={e=>setBrief(e.target.value)}/>
          <div className="type-bar">
            {beforeAgent && <button type="button" disabled={busy} onClick={()=>{
              setShot(beforeAgent);setBeforeAgent(undefined);setMode("edit");
            }}>{tr("Undo Agent edit")}</button>}
            <button className="type-send" type={busy?"button":"submit"} key={busy?"stop":"send"}
              disabled={!busy && (!brief.trim() || !valid)} onClick={()=>{if(busy)request.current?.abort();}}>
              {busy?tr("Cancel"):tr("Update text")+" ↗"}
            </button>
          </div>
          {error && <small role="alert">{tr(error)}</small>}
        </form>
        </StudioAgent>
        {eligible>1 && !!shot[target] && <label className="type-match">
          <input type="checkbox" checked={sync} disabled={busy || !Object.keys(style).length} onChange={e=>setSkip(e.target.checked?[]:undefined)}/>
          {tr("Match this style across scenes")} · {sync?eligible-skip.length:eligible}
        </label>}
      </aside>
    </div>
    <footer>
      <small role="status">{!valid?tr("Enter a title."):tr("Timing locked")}</small>
      <button onClick={close}>{tr("Cancel")}</button>
      <button className="motion-primary" disabled={!valid || !changed || busy}
        onClick={()=>apply(VideoScriptSchema.parse(proposal))}>{tr("Apply")} · {changed}</button>
    </footer>
  </>;
}
