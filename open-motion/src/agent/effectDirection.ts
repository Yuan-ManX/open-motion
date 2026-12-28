import type { LlmMessage, LlmProvider } from "./provider/types.js";
import { newEffectMask, EffectStackSchema, sceneLook, VideoScriptSchema, type SceneEffect, type VideoScript } from "@openmotion/shared";

export const effectGuide=`Optional scene effects: ordered array of up to six {kind,amount,enabled?,color?,keys?,mask?,curve?}. Kinds: mono, contrast, saturate, blur, tint, vignette, scanlines, warm, invert. Amount is strength 0-100 at frame zero. Only tint needs a hex color. Keys are up to 12 {at,amount} in strictly increasing normalized time 0 < at <= 1 (last visible frame), interpolated linearly unless curve is "smooth", "in" or "out". The same curve applies between mask keys. Optional mask: {shape:"ellipse", "rectangle" or "polygon", x,y,width,height,feather,inverted?,keys?,points?}. x,y are center percentages 0-100, width,height are percentages 4-200, feather 0-100 fades inward, inverted applies outside. Mask keys use {at,x,y,width,height} with the same normalized timing rules, independent of strength. Only polygon masks require points: 3-16 {x,y} local percentages from 0 to 100, feather must be 0. Animate the path by including points in mask keys with the same vertex count and order. Omitted key points inherit the initial shape. Preserve existing effects and masks unless asked. Return the full stack when editing it.`;

const command=/^(?:fx|effects?|效果|特效|エフェクト|효과|efectos?)\s*[:：]\s*(.+)$/iu;
const names:Record<string,SceneEffect["kind"]>={
  mono:"mono",monochrome:"mono",黑白:"mono",モノクロ:"mono",흑백:"mono",monocromo:"mono",
  blur:"blur",模糊:"blur",ぼかし:"blur",흐림:"blur",desenfoque:"blur",
  tint:"tint",染色:"tint",着色:"tint",색조:"tint",tinte:"tint",
  contrast:"contrast",对比度:"contrast",コントラスト:"contrast",대비:"contrast",contraste:"contrast",
  saturate:"saturate",saturation:"saturate",饱和度:"saturate",彩度:"saturate",채도:"saturate","saturación":"saturate",
  scanlines:"scanlines",扫描线:"scanlines",走査線:"scanlines",주사선:"scanlines","líneas":"scanlines",
  invert:"invert",反色:"invert",反転:"invert",반전:"invert",invertir:"invert",
  warm:"warm",warmth:"warm",暖调:"warm",暖色:"warm",온기:"warm",calidez:"warm",
  vignette:"vignette",暗角:"vignette",ビネット:"vignette",비네트:"vignette","viñeta":"vignette",
};

// Explicit FX instructions are deterministic, including when a provider is configured.
export function directEffects(prompt:string,video:VideoScript,index?:number){
  const match=prompt.trim().match(command);
  if(!match)return;
  const value=match[1].normalize("NFKC").trim().toLowerCase();
  let preset:SceneEffect[]|undefined;
  if(/^(noir|黑白电影|ノワール|누아르|cine negro)$/.test(value))preset=sceneLook("Noir");
  else if(/^(prism|棱镜|プリズム|프리즘|prisma)$/.test(value))preset=sceneLook("Prism");
  else if(/^(spotlight|聚光灯|スポットライト|스포트라이트|foco)$/.test(value))preset=sceneLook("Spotlight");
  else if(/^(dusk|暮色|夕暮れ|황혼|ocaso)$/.test(value))preset=sceneLook("Dusk");
  else if(/^(dream|梦境|夢|꿈|sueño)$/.test(value))preset=sceneLook("Dream");
  else if(/^(signal loss|信号丢失|信号ロスト|신호 손실|sin señal)$/.test(value))preset=sceneLook("Signal loss");
  else if(/^(clear|清空|クリア|지우기|borrar)$/.test(value))preset=[];
  const region=value.match(/(ellipse|椭圆|楕円|타원|elipse|rectangle|矩形|長方形|사각형|rectángulo|polygon|多边形|多角形|다각형|polígono)\s*(outside|反选|反転|반전|exterior)?$/u);
  const mask=region?newEffectMask(
    /^(ellipse|椭圆|楕円|타원|elipse)$/.test(region[1])?"ellipse":
    /^(polygon|多边形|多角形|다각형|polígono)$/.test(region[1])?"polygon":"rectangle"
  ):undefined;
  if(region?.[2] && mask)mask.inverted=true;
  const parts=value.slice(0,region?.index).trim().match(/^([^\s\d#]+)\s*(#[a-f0-9]{6})?\s*(\d{1,3})%?(?:\s*(?:→|->|至|到)\s*(\d{1,3})%?)?$/);
  const scenes=video.scenes.map((scene,i)=>{
    if(index!==undefined && i!==index)return scene;
    if(preset)return {...scene,effects:preset};
    if(!parts || !Object.hasOwn(names,parts[1]))throw new Error("Unknown effect");
    const [,label,color,start,end]=parts;
    const kind=names[label];
    if(color && kind!=="tint")throw new Error("Only tint accepts a color");
    const fx:SceneEffect={kind,amount:Number(start),...(mask?{mask}:{}),...(color?{color}:{}),
      ...(end!==undefined?{keys:[{at:1,amount:Number(end)}]}:{})};
    return {...scene,effects:[...scene.effects??[],fx]};
  });
  return VideoScriptSchema.parse({...video,scenes});
}

// The model receives only shot metadata and the current stack, never the source artwork.
export async function directEffectStack(provider:LlmProvider,prompt:string,video:VideoScript,index:number,signal:AbortSignal){
  const {kind,frames,accent,effects}=video.scenes[index];
  const messages:LlmMessage[]=[
    {role:"system",content:effectGuide+" Return just the JSON array, not a scene. Use [] to remove all effects."},
    {role:"user",content:JSON.stringify({prompt,kind,frames,fps:video.fps,accent,effects:effects??[]})},
  ];
  for(let attempt=0;attempt<2;attempt++){
    signal.throwIfAborted();
    const reply=await provider.chat({messages,tools:[],signal});
    signal.throwIfAborted();
    try {
      if(reply.text.length>8192)throw new Error();
      const stack=EffectStackSchema.parse(JSON.parse(reply.text.trim().replace(/^```(?:json)?\s*|\s*```$/gi,"")));
      const scenes=video.scenes.map((s,i)=>i===index?{...s,effects:stack}:s);
      return {script:VideoScriptSchema.parse({...video,scenes}),source:"model",repaired:attempt>0};
    } catch {
      messages.push({role:"user",content:"Return only a valid effects array. Check amounts, kind and key order."});
    }
  }
  throw new Error("Invalid effects");
}
