import { createHash } from "node:crypto";
import { sampleSpatial, spatialGeometry, spatialPainter } from "@openmotion/shared";

// The program is identical for all projects. Scene data lives only in escaped
// attributes, never in executable source. The recorder invokes the same draw
// function explicitly while scripts in the document remain disabled.
const setup=`
const __name = fn => fn;
const geometry = ${spatialGeometry.toString()};
const sampler = ${sampleSpatial.toString()};
const painter = ${spatialPainter.toString()};
const views = Array.from(document.querySelectorAll("canvas[data-spatial]"),canvas=>{
  const {model,accent,frames}=JSON.parse(canvas.dataset.spatial);
  const draw=painter(canvas,model,accent,geometry(model.shape,model.mesh),frames,sampler);
  const target=canvas.parentElement;
  const image=capture ? document.createElement("img") : null;
  if(image){
    image.style.cssText=canvas.style.cssText;
    canvas.replaceWith(image);
  }
  let previous;
  return ()=>{
    const animation=target.getAnimations().find(a=>a instanceof CSSAnimation);
    const t=animation?.effect?.getComputedTiming().progress;
    if(t==null || t===previous)return;
    draw(t);
    previous=t;
    // With scripting disabled Chromium paints canvas fallback content. A decoded
    // image puts the same pixel buffer into the frame without enabling scripts.
    if(image){
      image.src=canvas.toDataURL("image/png");
      return image.decode();
    }
  };
});
const paint=()=>Promise.all(views.map(view=>view()));
`;
export const spatialCapture=`(()=>{const capture=true;${setup}window.__omDrawSpatial=paint;return paint();})()`;
export const spatialPlayback=`(()=>{const capture=false;${setup}function tick(){paint();requestAnimationFrame(tick);}tick();})()`;
export const spatialHash=createHash("sha256").update(spatialPlayback).digest("base64");
