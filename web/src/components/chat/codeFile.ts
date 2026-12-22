import { VideoScriptSchema, type VideoScene, type VideoScript } from "@openmotion/shared";

const languages:Record<string,string>={
  js:"JavaScript",mjs:"JavaScript",jsx:"JSX",ts:"TypeScript",tsx:"TSX",py:"Python",
  css:"CSS",html:"HTML",glsl:"GLSL",wgsl:"WGSL",rs:"Rust",go:"Go",java:"Java",swift:"Swift",txt:"Text",
};
export const videoFileTypes=[".json",...Object.keys(languages).map(ext=>"."+ext)].join(",");

export async function readVideoFile(file:File,current:VideoScript):Promise<VideoScript> {
  const ext=file.name.split(".").at(-1)?.toLowerCase()??"";
  if(ext==="json") {
    if(file.size>512000) throw new Error("Select a JSON file up to 500 KB.");
    try { return VideoScriptSchema.parse(JSON.parse(await file.text())); }
    catch { throw new Error("Invalid OpenMotion video script."); }
  }
  if(!Object.hasOwn(languages,ext)) throw new Error("Choose a video JSON, code file or plain text snippet.");
  if(file.size>65536) throw new Error("Select a smaller snippet of up to 64 lines.");

  // Source files are displayed verbatim as text, never evaluated or sent to a model on import.
  const text=(await file.text()).replace(/\r\n?/g,"\n").replace(/\n$/,"");
  if(!text.trim() || /[\0\uFFFD]/.test(text)) throw new Error("Select a non-empty UTF-8 text file.");
  const lines=text.split("\n");
  if(lines.length>64) throw new Error("Use up to 64 lines per video. No lines were imported.");
  const long=lines.findIndex(line=>line.length>72);
  if(long>=0) throw new Error("Line "+(long+1)+" exceeds 72 characters. Shorten it before importing.");
  const title=file.name.replace(/[\r\n]/g," ").trim().slice(0,48) || languages[ext];
  const scenes:VideoScene[]=[];
  for(let i=0;i<lines.length;i+=8) {
    const block=lines.slice(i,i+8);
    const from=String(i+1).padStart(2,"0");
    const to=String(i+block.length).padStart(2,"0");
    scenes.push({
      kind:"code", title, caption:languages[ext]+"   /   L"+from+"–"+to, accent:current.scenes[0].accent,
      lines:block, lineStart:i+1, frames:Math.round((2+block.length*.55)*current.fps),
      transition:i===0?"cut":"fade",
    });
  }
  return VideoScriptSchema.parse({title,format:current.format,fps:current.fps,scenes});
}
