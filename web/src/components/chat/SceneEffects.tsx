import { StudioAgent } from "./StudioAgent.js";
import { useEffectMask } from "./EffectMaskEditor.js";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { EffectStackSchema, compileScene, effectAmount, effectCurves, effectKinds, effectNames, frameMs, isOptical, lightCenterX, newEffect,
  type SceneEffect, type VideoScript } from "@openmotion/shared";
import { apiPost, requestError } from "../../api/client.js";
import { getSelectedModel } from "./ModelSelector.js";
import { useT } from "../../i18n/locale.js";
import { DraftPlayer, type DraftPlayback } from "./DraftPlayer.js";
import { LookShelf } from "./LookShelf.js";
import { BlendControl } from "./BlendControl.js";
import type { StudioToolbar } from "./StudioBar.js";

function LightHandle({value,move,leak}:{value:number; move:(n:number)=>void; leak:boolean}){
  const tr=useT();
  const handle=useRef<{id:number;start:number;width:number;value:number}>();
  const x=lightCenterX(value);
  const label=tr("Move light");
  const set=(next:number)=>move(Math.max(0,Math.min(100,Math.round(next*10)/10)));
  return <div className="fx-guide">
    <button className="fx-light" type="button" role="slider" aria-label={label} title={label}
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={Number(value.toFixed(1))}
      style={{left:"clamp(22px, "+x+"%, 100% - 22px)",top:leak?"40%":"50%"}}
      onKeyDown={e=>{
        const step=e.shiftKey?10:1;
        if(e.key==="ArrowRight" || e.key==="ArrowUp")set(value+step);
        else if(e.key==="ArrowLeft" || e.key==="ArrowDown")set(value-step);
        else if(e.key==="Home")set(0);
        else if(e.key==="End")set(100);
        else return;
        e.preventDefault();e.stopPropagation();
      }}
      onPointerDown={e=>{
        if(!e.isPrimary || e.button!==0)return;
        const width=e.currentTarget.parentElement!.getBoundingClientRect().width;
        handle.current={id:e.pointerId,width,start:e.clientX,value:Math.max(25,Math.min(75,value))};
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={e=>{
        const d=handle.current;
        if(d?.id===e.pointerId && d.width)set(d.value+50*(e.clientX-d.start)/d.width);
      }}
      onLostPointerCapture={()=>{handle.current=undefined;}}>
      {x<0?"←":x>100?"→":"↔"}
    </button>
  </div>;
}

type Props={
  start?:{frame?:number;effect:number};
  script:VideoScript; index:number; toolbar:StudioToolbar;
  close:()=>void; apply:(doc:VideoScript,frame:number)=>void;
};

export function SceneEffects({start,script,index,toolbar,close,apply}:Props){
  const tr=useT();
  const player=useRef<DraftPlayback>(null);
  const scene=script.scenes[index];
  const request=useRef<AbortController>();
  const [brief,setBrief]=useState("");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const last=scene.frames-1;
  const [frame,setFrame]=useState(0);
  const [stack,setStack]=useState<SceneEffect[]>(scene.effects??[]);
  const [selected,setSelected]=useState(start && stack[start.effect]?start.effect:0);
  const [targets,setTargets]=useState<number[]>([]);
  const [position,setPosition]=useState(false);
  type Snapshot={stack:SceneEffect[];selected:number;frame:number;targets:number[];position:boolean};
  const [past,setPast]=useState<Snapshot[]>([]);
  const [future,setFuture]=useState<Snapshot[]>([]);
  const recorded=useRef(false);
  const [compare,setCompare]=useState(false);
  const drag=useRef<{id:number;x:number;y:number;frame:number;amount:number;w:number;h:number}>();
  const before=useMemo(()=>compileScene(script,index,scene),[script,index,scene]);
  const preview=useMemo(()=>compileScene(script,index,{...scene,effects:stack}),[script,index,scene,stack]);
  const proposal=useMemo(()=>{
    const value=JSON.stringify(stack);
    let changed=0;
    const scenes=script.scenes.map((s,i)=>{
      if((!targets.includes(i) && i!==index) || value===JSON.stringify(s.effects??[]))return s;
      changed++;
      const shot={...s};
      if(stack.length)shot.effects=stack;
      else delete shot.effects;
      return shot;
    });
    return {doc:{...script,scenes},changed};
  },[stack,targets,script,index]);

  function seek(f:number){player.current?.seek(frameMs(f,script.fps));}
  useLayoutEffect(()=>{
    seek(start?.frame??Math.round(last*.55));
    return ()=>request.current?.abort();
  },[]);
  async function direct(){
    if(!brief.trim() || busy)return;
    const controller=new AbortController();
    request.current=controller;
    setBusy(true);setError("");
    try {
      const result=await apiPost<{script:VideoScript}>("/chat/video",{
        previous:{...script,scenes:[{...scene,effects:stack}]},sceneIndex:0,effectsOnly:true,
        prompt:brief.trim(),model:getSelectedModel()??undefined,
      },controller.signal);
      if(controller.signal.aborted)return;
      const next=EffectStackSchema.parse(result.script.scenes[0].effects);
      load(next,Math.max(0,next.length-1));setBrief("");setPosition(false);
      setCompare(true);
    } catch(e){
      if(!controller.signal.aborted)setError(requestError(e, tr, e instanceof Error?e.message:"Could not write script."));
    } finally {setBusy(false);}
  }
  function restore(redo:boolean){
    const list=redo?future:past;
    const step=list.at(-1);
    if(!step)return;
    (redo?setPast:setFuture)(items=>[...items,{stack,selected,frame,targets,position}]);
    (redo?setFuture:setPast)(list.slice(0,-1));
    setStack(step.stack);setSelected(step.selected);seek(step.frame);
    setTargets(step.targets);setPosition(step.position);
    setCompare(false);setError("");
  }
  // A continuous drag contributes one snapshot, regardless of pointer update rate.
  function load(next:SceneEffect[],focus=0){
    if(!recorded.current){
      setPast(items=>[...items.slice(-39),{stack,selected,frame,targets,position}]);
      recorded.current=true;
    }
    setFuture([]);
    setError("");setStack(next);
    setSelected(focus);
  }
  function route(next:number[]){
    load(stack,selected);
    setTargets(next);
  }
  function duplicate(){
    const next=stack.slice();
    next.splice(selected+1,0,stack[selected]);
    load(next,selected+1);
  }
  function move(i:number,delta:number){
    const next=stack.slice();
    next.splice(i+delta,0,...next.splice(i,1));
    load(next,i+delta);
  }
  function patch(i:number,changes:Partial<SceneEffect>){
    load(stack.map((s,j)=>i===j?{...s,...changes}:s),selected);
  }
  const fx=stack[selected];
  const maskEditor=useEffectMask({
    mask:fx?.mask,curve:fx?.curve,last,frame,busy,compare,seek,
    update:mask=>{setCompare(false);if(mask!==fx.mask)patch(selected,{mask});},
  });
  const locked=busy || maskEditor.drawing;
  useLayoutEffect(()=>{
    function reset(){recorded.current=false;}
    window.addEventListener("pointerdown",reset,true);
    window.addEventListener("keydown",reset,true);
    return ()=>{
      window.removeEventListener("pointerdown",reset,true);
      window.removeEventListener("keydown",reset,true);
    };
  },[]);
  const optical=!!fx && isOptical(fx.kind);
  const travel=optical && position;
  const channel=travel?{amount:fx.position??50,keys:fx.positionKeys,curve:fx.curve}:fx;
  const keys=channel?.keys??[];
  const setBase=(amount:number)=>patch(selected,travel?{position:amount}:{amount});
  const setKeys=(values:typeof keys)=>{
    const next=values.length?values:undefined;
    patch(selected,travel?{positionKeys:next}:{keys:next});
  };
  const at=frame/last;
  const current=keys.find(k=>Math.max(1,Math.round(k.at*last))===frame);
  const value=channel?effectAmount(channel,at):0;
  const strength=Math.round(value);
  const full=keys.length>=12 && !current && frame>0;
  function change(value:number,add=false){
    seek(frame);
    if(!frame || (!add && !keys.length))return setBase(value);
    if(full)return;
    const next=keys.filter(k=>k!==current);
    next.push({at,amount:value});
    setKeys(next.sort((a,b)=>a.at-b.at));
  }
  function moveKey(index:number,f:number,value:number){
    const amount=Math.max(0,Math.min(100,Math.round(value)));
    if(!index){
      seek(0);setBase(amount);return;
    }
    const min=Math.floor((keys[index-2]?.at??0)*last)+1;
    const max=keys[index]?Math.ceil(keys[index].at*last)-1:last;
    const target=min<=max?Math.max(min,Math.min(max,Math.round(f))):keys[index-1].at*last;
    seek(Math.round(target));
    setKeys(keys.map((k,i)=>i===index-1?{at:target/last,amount}:k));
  }
  function toggleKey(){
    seek(frame);
    if(!current)return change(strength,true);
    const next=keys.filter(k=>k!==current);
    setKeys(next);
  }
  return <>
    {toolbar({index,frame,locked,pending:proposal.changed?proposal.doc:undefined,
      undo:past.length?()=>restore(false):undefined,
      redo:future.length?()=>restore(true):undefined})}
    <div className="timing-layout" data-drawing={!!maskEditor.drawing}>
      <section>
        <div className="fx-header">
          <strong>{scene.title}</strong>
          <button aria-pressed={compare} disabled={locked || (!proposal.changed && !compare)}
            onClick={()=>setCompare(!compare)}>{tr("Compare")}</button>
          <button disabled={locked} onClick={()=>player.current?.playFrom(0)}>↻ {tr("Replay")}</button>
        </div>
        <DraftPlayer playback={player} overlay={<>
          {maskEditor.overlay}
          {travel && !locked && !full && !compare && fx.enabled!==false && (fx.kind==="sweep" || fx.kind==="flare") &&
            <LightHandle value={value} move={change} leak={fx.kind==="flare"}/>}
        </>} layers={preview.components} compareLayers={compare?before.components:undefined}
          width={preview.width} height={preview.height} duration={preview.durationMs} fps={script.fps} onFrame={setFrame}/>
        {fx && maskEditor.controls}
        <LookShelf script={script} index={index} stack={stack} locked={locked}
          apply={(effects,review=false)=>{seek(frame);setCompare(review);setPosition(false);load(effects);}}/>
      </section>
      <aside>
        <fieldset className="fx-tools" disabled={locked}>
          <div className="fx-header">
            <strong>{tr("Effects")} · {stack.length}/6</strong>
            <select value="" aria-label={tr("Add effect")} disabled={stack.length>=6}
              onChange={e=>{
                const kind=e.target.value as SceneEffect["kind"];
                setPosition(false);load([...stack,newEffect(kind)],stack.length);
              }}>
              <option disabled value="">+ {tr("Add effect")}</option>
              {effectKinds.map(kind=><option key={kind} value={kind}>{tr(effectNames[kind])}</option>)}
            </select>
          </div>
          <div className="fx-stack">
            {!fx && <small>{tr("Choose a look or add an effect.")}</small>}
            {stack.map((item,i)=><div key={i} data-active={selected===i}>
              <input type="checkbox" checked={item.enabled!==false} aria-label={tr(effectNames[item.kind])}
                onChange={e=>patch(i,{enabled:e.target.checked})}/>
              <button aria-pressed={selected===i} onClick={()=>{setSelected(i);setPosition(false);}}>{tr(effectNames[item.kind])}
                {item.mask && <span title={tr("Mask")}> ◩</span>}{(item.keys || item.mask?.keys || item.positionKeys) && <span> ◆</span>}</button>
              {i===selected && <button type="button" aria-label={tr("Duplicate effect")} title={tr("Duplicate effect")}
                disabled={stack.length===6} onClick={duplicate}>⧉</button>}
              <button aria-label={tr("Move up")} disabled={!i} onClick={()=>move(i,-1)}>↑</button>
              <button aria-label={tr("Move down")} disabled={i===stack.length-1} onClick={()=>move(i,1)}>↓</button>
              <button aria-label={tr("Remove")} onClick={()=>load(stack.filter((_,j)=>i!==j),
                Math.max(0,selected>i || selected===stack.length-1?selected-1:selected))}>×</button>
            </div>)}
          </div>
          {fx && <div className="fx-adjust" data-channel={travel?"position":"strength"}>
            {(optical || ["tint","vignette","scanlines"].includes(fx.kind)) && <div className="fx-style">
              <BlendControl value={fx.blend} change={blend=>patch(selected,{blend})}/>
              {(optical || fx.kind==="tint") && <input type="color" aria-label={tr("Color")} value={fx.color??(optical?"#ffffff":"#8f72ff")}
                onChange={e=>patch(selected,{color:e.target.value})}/>}
            </div>}
            {optical && <div className="fx-params">
              <label>{tr("Size")}<input type="range" min="1" max="100" value={fx.size??30}
                onChange={e=>patch(selected,{size:e.target.valueAsNumber})}/><output>{fx.size??30}</output></label>
              {fx.kind==="sweep" && <label>{tr("Angle")}<input type="range" min="-45" max="45" value={fx.angle??0}
                onChange={e=>patch(selected,{angle:e.target.valueAsNumber})}/><output>{fx.angle??0}°</output></label>}
            </div>}
            <div className="fx-header">
              {optical?<div className="fx-channels">
                <button type="button" aria-pressed={!travel} onClick={()=>setPosition(false)}>{tr("Strength")}</button>
                <button type="button" aria-pressed={travel} onClick={()=>setPosition(true)}>{tr("Position")}</button>
              </div>:<strong>{tr("Strength")}</strong>}
              <output>{strength}%</output>
            </div>
            <input type="range" min="0" max="100" value={strength} disabled={full}
              aria-label={tr(travel?"Position":"Strength")} onPointerDown={()=>seek(frame)} onChange={e=>change(e.target.valueAsNumber)}/>
            <div className="fx-curve">
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                <polyline points={Array.from({length:101},(_,i)=>i+","+(100-effectAmount(channel,i/100))).join(" ")}
                  fill="none" stroke={travel?"#72dbca":"#ffa67a"} strokeWidth="1.6" vectorEffect="non-scaling-stroke"/>
              </svg>
              <i style={{left:at*100+"%"}}/>
              {[{at:0,amount:channel.amount},...keys].map((k,i)=>{
                const f=k.at?Math.max(1,Math.round(k.at*last)):0;
                return <button key={i} title={"F"+f+" · "+k.amount+"%"} aria-label={tr("Keyframe")+" "+f}
                  aria-pressed={f===frame} style={{left:k.at*100+"%",top:100-k.amount+"%"}}
                  onClick={e=>{if(!e.detail)seek(f);}}
                  onKeyDown={e=>{
                    const step=e.shiftKey?10:1;
                    const dx=e.key==="ArrowLeft"?-step:e.key==="ArrowRight"?step:0;
                    const dy=e.key==="ArrowUp"?step:e.key==="ArrowDown"?-step:0;
                    if(dx || dy){e.preventDefault();moveKey(i,f+dx,k.amount+dy);}
                  }}
                  onPointerDown={e=>{
                    if(e.button!==0 || !e.isPrimary)return;
                    const rect=e.currentTarget.parentElement!.getBoundingClientRect();
                    drag.current={id:e.pointerId,x:e.clientX,y:e.clientY,frame:f,amount:k.amount,w:rect.width,h:rect.height};
                    e.currentTarget.setPointerCapture(e.pointerId);
                    seek(f);
                  }}
                  onPointerMove={e=>{
                    const d=drag.current;
                    if(!d || d.id!==e.pointerId)return;
                    moveKey(i,d.frame+(e.clientX-d.x)*last/d.w,d.amount-(e.clientY-d.y)*100/d.h);
                  }}
                  onLostPointerCapture={()=>{drag.current=undefined;}}/>;
              })}
            </div>
            <div className="fx-header">
              <output>F{String(frame).padStart(3,"0")}</output>
              <select className="fx-easing" aria-label={tr("Easing")} value={fx.curve??"linear"}
                onChange={e=>{seek(frame);patch(selected,{curve:e.target.value as SceneEffect["curve"]});}}>
                {Object.entries(effectCurves).map(([value,label])=><option key={value} value={value}>{tr(label)}</option>)}
              </select>
              <button disabled={!frame || full} className="fx-key" onClick={toggleKey}>
                {current?"− ":"+ "}{tr("Keyframe")}</button>
            </div>
            {full && <small>{tr("Remove a keyframe to add another.")}</small>}
          </div>}
        </fieldset>
        <StudioAgent title={tr("Effects")} target={scene.title} busy={locked} edit={setBrief} preview={{script:proposal.doc,index}}
          suggestions={["FX: Sweep 80% + Grid 25%", "FX: Glow 55%"]}>
        <form className="fx-direct" onSubmit={e=>{e.preventDefault();void direct();}}>
          <textarea maxLength={400} disabled={locked} aria-label={tr("Agent")}
            placeholder={tr("FX: Sweep 80% + Grid 25%")} value={brief} onChange={e=>setBrief(e.target.value)}/>
          {busy?<button key="stop" type="button" onClick={()=>request.current?.abort()}>{tr("Cancel")}</button>:
            <button key="send" type="submit" disabled={locked || !brief.trim()}>{tr("Agent")} ↗</button>}
        </form>
        {error && <small role="alert">{tr(error)}</small>}
        </StudioAgent>
        {script.scenes.length>1 && <fieldset className="fx-destinations" disabled={locked}>
          <label className="fx-sync">
            <input type="checkbox" checked={targets.length===script.scenes.length-1}
              ref={el=>{if(el)el.indeterminate=targets.length>0 && targets.length<script.scenes.length-1;}}
              onChange={e=>route(e.target.checked?script.scenes.map((_,i)=>i).filter(i=>i!==index):[])}/>
            {tr("Replace effects on all scenes")}
          </label>
          <div>{script.scenes.map((s,i)=>i!==index && <button type="button" key={i} title={s.title}
            aria-pressed={targets.includes(i)} onClick={()=>route(targets.includes(i)?targets.filter(v=>v!==i):[...targets,i])}>
            {i+1} · {s.title}</button>)}</div>
        </fieldset>}
        <button className="fx-clear" disabled={locked || !stack.length} onClick={()=>load([])}>{tr("Reset all effects")}</button>
      </aside>
    </div>
    <footer>
      <small>{tr("One undo restores all scenes.")}</small>
      <button disabled={maskEditor.drawing} onClick={close}>{tr("Cancel")}</button>
      <button className="motion-primary" disabled={locked || !proposal.changed} onClick={()=>apply(proposal.doc,frame)}>
        {tr("Apply")} · {proposal.changed}
      </button>
    </footer>
  </>;
}
