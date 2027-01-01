import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { create } from "zustand";
import { frameMs, isOptical, type SceneEffect } from "@openmotion/shared";
import { useT } from "../../i18n/locale.js";
import { changeScene, scenePlayer, sceneTime, useSceneEdit } from "../../store/sceneEdit.js";
import { useEffectMask } from "../chat/EffectMaskEditor.js";
import { BlendControl } from "../chat/BlendControl.js";

const plane=create<{node:HTMLDivElement|null}>(()=>({node:null}));
const mount=(node:HTMLDivElement|null)=>plane.setState({node});

export function MaskPlane(){
  return <div ref={mount} className="effect-studio inline-mask-plane"/>;
}

export function SceneMask({effect,index}:{effect:SceneEffect;index:number}) {
  const tr=useT();
  const edit=useSceneEdit(s=>s.edit)!;
  const host=plane(s=>s.node);
  const anchor=useRef<HTMLDivElement>(null);
  const scene=edit.script.scenes[edit.index];
  const last=scene.frames-1;
  const frame=sceneTime(s=>Math.min(last,s.frame));
  const seek=(frame:number)=>scenePlayer.current?.seek(frameMs(frame,edit.script.fps));
  const gesture=useRef(0);
  function update(patch:Partial<SceneEffect>){
    const effects=scene.effects!.map((item,i)=>i===index?{...item,...patch}:item);
    changeScene(edit,{...scene,effects},"mask-"+index+"-"+gesture.current);
  }
  const mask=useEffectMask({
    mask:effect.mask,curve:effect.curve,frame,last,compare:edit.compare,
    busy:!!(edit.pending || edit.saving),seek,update:value=>update({mask:value}),
  });
  useLayoutEffect(()=>{
    const panel=anchor.current;
    panel?.scrollIntoView({block:"nearest"});
    const advance=()=>{gesture.current++;};
    window.addEventListener("pointerdown",advance,true);
    window.addEventListener("keydown",advance,true);
    return ()=>{
      window.removeEventListener("pointerdown",advance,true);
      window.removeEventListener("keydown",advance,true);
    };
  },[!!effect.mask]);
  return <div className="effect-studio inline-mask" ref={anchor}>
    {host && !edit.compare && createPortal(mask.overlay,host)}
    {mask.controls}
    {!mask.drawing && (isOptical(effect.kind) || ["tint","vignette","scanlines"].includes(effect.kind)) && <div className="layer-style-fields">
      <BlendControl value={effect.blend} change={blend=>update({blend})}/>
      {effect.color && <input type="color" aria-label={tr("Color")} value={effect.color}
        onChange={e=>update({color:e.target.value})}/>}
    </div>}
  </div>;
}
