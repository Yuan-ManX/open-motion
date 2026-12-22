import { SpatialCanvas } from "../canvas/SpatialCanvas.js";
import { memo, useLayoutEffect, useMemo, useRef } from "react";
import type { VideoScene, VideoScript } from "@openmotion/shared";
import { compileVideo } from "@openmotion/shared";
import { renderSpec } from "../../motion/cssRenderer.js";

// Render one paused pose per card without any extra playback clocks.
export const ScenePoster=memo(function ScenePoster({scene,format,fps}:{
  scene:VideoScene; format:VideoScript["format"]; fps:VideoScript["fps"];
}) {
  const host=useRef<HTMLSpanElement>(null);
  const board=useRef<HTMLSpanElement>(null);
  const {width,height,durationMs,css,nodes}=useMemo(()=>{
    const movie=compileVideo({title:scene.title,format,fps,scenes:[scene]},"poster");
    return {...movie,...renderSpec(movie.components)};
  },[scene,format,fps]);
  useLayoutEffect(()=>{
    const viewport=host.current!;
    const resize=()=>{
      const scale=Math.min(viewport.clientWidth/width,viewport.clientHeight/height);
      board.current!.style.transform="translate(-50%,-50%) scale("+scale+")";
    };
    const observer=new ResizeObserver(resize);
    observer.observe(viewport);
    resize();
    return ()=>observer.disconnect();
  },[width,height]);
  return <span ref={host} aria-hidden="true" className="scene-poster">
    <style>{css}</style>
    <span ref={board} style={{width,height}}>
      {nodes.map(n=><span key={n.componentId} className={n.className}
        style={{animationPlayState:"paused",animationDelay:-.72*durationMs+"ms"}}>{n.spatial ? <SpatialCanvas value={n.spatial} poster/> : n.content}</span>)}
    </span>
  </span>;
});
