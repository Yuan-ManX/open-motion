import type { FrameNote } from "./reviewNotes.js";
import { videoFrameCount } from "@openmotion/shared";
import { downloadBlob } from "../../utils/download.js";
import type { RenderSource } from "./RenderReview.js";
import template from "./reviewPlayer.html?raw";

const maxBytes = 32 * 1024 * 1024;

function asDataUrl(file: Blob) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

// Capture the decoded pixels before any asynchronous work so later seeks cannot change the pin.
export async function downloadReview(source: RenderSource, video: HTMLVideoElement, pin: number,
  tr: (key:string)=>string, signal: AbortSignal, notes:FrameNote[]) {
  if (video.seeking || video.readyState < 2 || !video.paused) throw new Error();
  const canvas = document.createElement("canvas");
  canvas.width = video.videoWidth;
  canvas.height = video.videoHeight;
  const context = canvas.getContext("2d");
  if (!context) throw new Error();
  context.drawImage(video, 0, 0);
  const still = canvas.toDataURL("image/png");
  const response = await fetch(source.url, { signal });
  if (!response.ok) throw new Error();
  if (Number(response.headers.get("content-length")) > maxBytes) return false;
  const bytes = await response.blob();
  if (bytes.size > maxBytes) return false;

  // Construct a fresh document from media and numeric timing, without project data or file paths.
  const { fps, width, height, format, duration } = source;
  const data: Record<string, string | number> = {
    review:source.reviewId, notes:encodeURIComponent(JSON.stringify(notes.map(({frame,text})=>({frame,text})))),
    fps, width, height, format: format.toUpperCase(), pin, still,
    last: videoFrameCount(duration, fps)-1,
    video: await asDataUrl(bytes.slice(0, bytes.size, "video/" + format)),
  };
  signal.throwIfAborted();
  const html = template.replace(/\{\{([^{}]+)\}\}/g, (_, key:string) =>
    Object.hasOwn(data,key) ? String(data[key]) : (key==="lang" ? document.documentElement.lang : tr(key))
      .replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;")
      .replaceAll('"',"&quot;").replaceAll("'","&#39;"));
  downloadBlob(new Blob([html],{type:"text/html;charset=utf-8"}), "openmotion-review-f"+pin+".html");
  return true;
}
