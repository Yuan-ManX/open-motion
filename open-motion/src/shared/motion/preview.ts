import type { MotionComponent, MotionProject } from "./spec.js";

// Use one complete pass for infinite tracks, just like the editor ruler.
export function previewTiming(layers:MotionComponent[], project:MotionProject) {
  const duration = layers.reduce((end,c)=>Math.max(end,
    c.delayMs+c.durationMs*(c.iterationCount==="infinite"?1:c.iterationCount)),1);
  const rate=Number(project.tokens.videoFps);
  const fps=[12,24,25,30,60].includes(rate)?rate:undefined;
  const lastFrame=fps?Math.max(0,Math.round(duration*fps/1000)-1):duration-1;
  const fromFrame=(index:number)=>fps?index*1000/fps:index;
  const sample=(ms:number)=>fromFrame(Math.max(0,Math.min(lastFrame,Math.round(fps?ms*fps/1000:ms))));
  // Avoid fades and wipes at shot boundaries, even in a multi-scene project.
  const first=project.scenes[0]?.durationMs;
  const automatic=sample(Math.min(duration,first || duration)*.68);
  const saved=project.tokens.reducedMotionPosterMs;
  const poster=typeof saved==="number" && Number.isFinite(saved) ? sample(saved) : automatic;
  return {duration,fps,automatic,poster,sample};
}

// Canvas exports hold brief animations for half a second. Frame scripts keep their exact length.
export function videoDurationMs(layers: MotionComponent[], project: MotionProject) {
  return Math.max(previewTiming(layers, project).duration, project.tokens.videoSource ? 1 : 500);
}

export function videoFrameCount(durationMs: number, fps: number) {
  return Math.max(1, Math.round(durationMs * fps / 1000));
}

// Resolve an optional timecode without sending the project or prompt to a provider.
export function posterFromPrompt(prompt:string, layers:MotionComponent[], project:MotionProject, scene?:number|null) {
  const timing=previewTiming(layers,project);
  const text=prompt.normalize("NFKC").toLowerCase();
  const frame=text.match(/(?:\b(?:frame|f|fotograma)|フレーム|프레임)\s*#?\s*(\d+)|(?:第\s*)?(\d+)\s*(?:帧|フレーム|프레임)/);
  const time=text.match(/(\d+(?:[.,]\d+)?)\s*(ms\b|毫秒|ミリ秒|밀리초|s\b|seconds?\b|segundos?\b|秒|초)/);
  if(frame) return timing.sample(Number(frame[1]||frame[2])*1000/(timing.fps??60));
  if(time) return timing.sample(Number(time[1].replace(",","."))*(/^(?:ms|毫秒|ミリ秒|밀리초)$/.test(time[2])?1:1000));
  if(scene && project.scenes[scene-1]?.durationMs) {
    const start=project.scenes.slice(0,scene-1).reduce((sum,s)=>sum+(s.durationMs??0),0);
    return timing.sample(start+project.scenes[scene-1].durationMs!*.68);
  }
  return timing.poster;
}
