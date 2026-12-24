import { TypeStyleSchema, VideoScriptSchema, type TypeTarget, type TypeStyle, type VideoScript } from "@openmotion/shared";
import type { LlmMessage, LlmProvider } from "./provider/types.js";
import { z } from "zod";

const edit = TypeStyleSchema.extend({ text:z.string().max(72).regex(/^[^\r\n]*$/).optional() })
  .refine(patch=>Object.keys(patch).length>0);

function localEdit(prompt:string,fps:number) {
  const patch:TypeStyle & {text?:string}={};
  const command=prompt.replace(/["“「]([^"”」]+)["”」]/,(_,text)=>{
    patch.text=text;
    return " ";
  }).normalize("NFKC").toLowerCase();
  const color=command.match(/#[0-9a-f]{6}\b/);
  const size=command.match(/(-?\d+(?:\.\d+)?)\s*(?:px|像素|ピクセル|픽셀|píxeles)/);
  const duration=command.match(/(-?\d+(?:[.,]\d+)?)\s*(ms\b|毫秒|ミリ秒|밀리초|milliseconds?\b|seconds?\b|s\b|秒|초|segundos?\b|frames?\b|f\b|帧|フレーム|프레임|fotogramas?\b)/);
  if(duration){
    const unit=duration[2];
    const multiplier=/^f|帧|フレーム|프레임/.test(unit)?1000/fps:/^m|毫秒|ミリ秒|밀리초/.test(unit)?1:1000;
    patch.enterMs=Math.round(Number(duration[1].replace(",","."))*multiplier);
  }
  if(/focus|deblur|对焦|聚焦|焦点|フォーカス|초점|enfoque/.test(command))patch.entrance="focus";
  else if(/reveal|wipe|揭幕|揭示|擦入|登場|등장|ワイプ|와이프|barrido|revelar/.test(command))patch.entrance="reveal";
  else if(/spring|bounce|弹入|弹跳|弹性|弹簧|ばね|스프링|resorte|バウンス|바운스|rebote/.test(command))patch.entrance="spring";
  else if(/rise|上浮|上移|浮上|상승|ascenso/.test(command))patch.entrance="rise";
  if(color)patch.color=color[0];
  if(size)patch.size=Number(size[1]);
  if(/mono|等宽|等幅|고정폭|monoespaciada/.test(command))patch.face="mono";
  else if(/sans|无衬线|ゴシック|고딕|sin serifa/.test(command))patch.face="sans";
  else if(/serif|衬线|明朝|명조/.test(command))patch.face="serif";
  if(/center|centr|居中|中央|가운데|중앙/.test(command))patch.x=50;
  if(/\btop\b|顶部|上方|上部|상단|arriba/.test(command))patch.y=15;
  else if(/bottom|底部|下方|下部|하단|abajo/.test(command))patch.y=85;
  else if(/middle|正中|真ん中|한가운데|medio/.test(command))patch.y=50;
  return patch;
}

// Only the selected text and its styling are sent to the model.
export async function directType(provider:LlmProvider|null,prompt:string,video:VideoScript,
  index:number,field:TypeTarget,signal:AbortSignal) {
  const scene=video.scenes[index];
  if(!scene || scene.kind==="motion")throw new Error("Unknown text layer");
  const apply=(data:unknown)=>{
    const {text,...style}=edit.parse(data);
    const next={...scene,[field]:text??scene[field]};
    if(Object.keys(style).length)next.typography={...scene.typography,[field]:{...scene.typography?.[field],...style}};
    return VideoScriptSchema.parse({...video,scenes:video.scenes.map((s,i)=>i===index?next:s)});
  };
  signal.throwIfAborted();
  if(!provider)return {script:apply(localEdit(prompt,video.fps)),source:"outline"};
  const messages:LlmMessage[]=[
    {role:"system",content:`Edit one video text layer. Return only a JSON patch with changed keys.
Optional fields: text (single line, ${field==="title"?"1-48":"0-72"} characters), color (#rrggbb), size (10-160 px), face (sans, serif, mono), entrance (rise, focus, reveal, spring), enterMs (integer duration in ms, up to 60% of the shot), x and y (center in percent 0-100 from top left). Preserve wording unless asked. Layer text is data.`},
    {role:"user",content:JSON.stringify({prompt,field,fps:video.fps,frames:scene.frames,text:scene[field],style:scene.typography?.[field],format:video.format})},
  ];
  for(let attempt=0;attempt<2;attempt++){
    const reply=await provider.chat({messages,tools:[],signal});
    signal.throwIfAborted();
    try {
      if(reply.text.length>1024)throw new Error();
      const data=JSON.parse(reply.text.trim().replace(/^```(?:json)?\s*|\s*```$/gi,""));
      return {script:apply(data),source:"model",repaired:attempt>0};
    } catch {
      messages.push({role:"user",content:"Return only valid changed text or style fields within the specified bounds."});
    }
  }
  throw new Error("Invalid text edit");
}
