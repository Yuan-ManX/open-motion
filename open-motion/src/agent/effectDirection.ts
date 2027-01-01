import type { LlmMessage, LlmProvider } from "./provider/types.js";
import { readBlend } from "./blend.js";
import { maskAt, curveProgress, BlendModeSchema, newEffect, newEffectMask, EffectStackSchema, sceneLook, VideoScriptSchema, type SceneEffect, type VideoScript } from "@openmotion/shared";

export const effectGuide=`Optional scene effects: ordered array of up to six {kind,amount,enabled?,color?,keys?,mask?,curve?}. Kinds: mono, contrast, saturate, blur, tint, vignette, scanlines, warm, invert. Amount is strength 0-100 at frame zero. Only tint needs a hex color. Keys are up to 12 {at,amount} in strictly increasing normalized time 0 < at <= 1 (last visible frame), interpolated linearly unless curve is "smooth", "in" or "out". The same curve applies between mask keys. Optional mask: {shape:"ellipse", "rectangle" or "polygon", x,y,width,height,feather,inverted?,keys?,points?}. x,y are center percentages 0-100, width,height are percentages 4-200, feather 0-100 fades inward, inverted applies outside. Mask keys use {at,x,y,width,height} with the same normalized timing rules, independent of strength. Only polygon masks require points: 3-16 {x,y} local percentages from 0 to 100, feather must be 0. Animate the path by including points in mask keys with the same vertex count and order. Omitted key points inherit the initial shape. Preserve existing effects and masks unless asked. Return the full stack when editing it.`;

export const compositingGuide=`Additional effects: sweep (light beam), flare (light leak), grid and dots. All four accept color (#rrggbb), size (1..100), position (0..100, default 50) and independent positionKeys in the same {at,amount} format as strength keys. For a moving beam set position:0, positionKeys:[{"at":1,"amount":100}], blend:"screen". Only sweep has angle (-45..45 degrees). These four and tint, vignette, scanlines support blend: ${BlendModeSchema.options.join(", ")}.`;
const command=/^(?:fx|effects?|效果|特效|エフェクト|효과|efectos?)\s*[:：]\s*([\s\S]+)$/iu;
const names:Record<string,SceneEffect["kind"]>={
  sweep:"sweep",beam:"sweep","light beam":"sweep",光束:"sweep",光線:"sweep",광선:"sweep",haz:"sweep","haz de luz":"sweep",
  flare:"flare","light leak":"flare",漏光:"flare",光漏れ:"flare",빛샘:"flare",destello:"flare","fuga de luz":"flare",
  grid:"grid",网格:"grid",グリッド:"grid",격자:"grid",cuadrícula:"grid",
  dots:"dots",halftone:"dots",网点:"dots",網点:"dots",망점:"dots",semitono:"dots",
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

export class EffectLimitError extends Error {}

// Explicit FX instructions are deterministic, including when a provider is configured.
export function directEffects(prompt:string,video:VideoScript,index?:number){
  const match=prompt.trim().match(command);
  if(!match)return;
  const parts=match[1].normalize("NFKC").toLowerCase().split("+").map(part=>part.trim());
  if(parts.length>7)throw new EffectLimitError();
  if(parts.some(p=>!p))throw new Error("Invalid stack");
  const edits=parts.map(parseEffect);
  const scenes=video.scenes.map((scene,i)=>{
    if(index!==undefined && i!==index)return scene;
    let effects=scene.effects??[];
    for(const item of edits){
      if(Array.isArray(item))effects=item;
      else effects=[...effects,item];
      if(effects.length>6)throw new EffectLimitError();
    }
    return {...scene,effects};
  });
  return VideoScriptSchema.parse({...video,scenes});
}

function parseEffect(value:string,index:number):SceneEffect | SceneEffect[]{
  let preset:SceneEffect[]|undefined;
  if(/^(solar|日耀|太陽|태양|solar cálido)$/.test(value))preset=sceneLook("Solar");
  else if(/^(aurora|极光|オーロラ|오로라)$/.test(value))preset=sceneLook("Aurora");
  else if(/^(blueprint|蓝图|青写真|청사진|plano)$/.test(value))preset=sceneLook("Blueprint");
  else if(/^(newsprint|报纸|新聞|신문|periódico)$/.test(value))preset=sceneLook("Newsprint");
  else if(/^(crosslight|交叉光|交差光|교차광|luz cruzada)$/.test(value))preset=sceneLook("Crosslight");
  else if(/^(eclipse|日食|日蚀|일식)$/.test(value))preset=sceneLook("Eclipse");
  else if(/^(noir|黑白电影|ノワール|누아르|cine negro)$/.test(value))preset=sceneLook("Noir");
  else if(/^(prism|棱镜|プリズム|프리즘|prisma)$/.test(value))preset=sceneLook("Prism");
  else if(/^(spotlight|聚光灯|スポットライト|스포트라이트|foco)$/.test(value))preset=sceneLook("Spotlight");
  else if(/^(dusk|暮色|夕暮れ|황혼|ocaso)$/.test(value))preset=sceneLook("Dusk");
  else if(/^(dream|梦境|夢|꿈|sueño)$/.test(value))preset=sceneLook("Dream");
  else if(/^(signal loss|信号丢失|信号ロスト|신호 손실|sin señal)$/.test(value))preset=sceneLook("Signal loss");
  else if(/^(clear|清空|クリア|지우기|borrar)$/.test(value))preset=[];
  if(preset){
    if(index)throw new Error("Start with the look");
    return preset;
  }
  // Parse modifiers separately to keep position animation independent of opacity.
  const params:Partial<SceneEffect>={};
  const blend=readBlend(value);
  if(blend){
    params.blend=blend.mode;
    value=value.replace(blend.token," ");
  }
  value=value.replace(/(?:position|位置|위치|posición)\s*(\d{1,3})%?(?:\s*(?:→|->|至|到)\s*(\d{1,3})%?)?/u,(_,a,b)=>{
    params.position=Number(a);params.positionKeys=b===undefined?undefined:[{at:1,amount:Number(b)}];return " ";
  }).replace(/(?:size|大小|サイズ|크기|tamaño)\s*(\d{1,3})%?/u,(_,v)=>{params.size=Number(v);return " ";})
    .replace(/(?:angle|角度|각도|ángulo)\s*(-?\d{1,3})°?/u,(_,v)=>{params.angle=Number(v);return " ";}).trim();
  const region=value.match(/(ellipse|椭圆|楕円|타원|elipse|rectangle|矩形|長方形|사각형|rectángulo|polygon|多边形|多角形|다각형|polígono)\s*(outside|反选|反転|반전|exterior)?$/u);
  const mask=region?newEffectMask(
    /^(ellipse|椭圆|楕円|타원|elipse)$/.test(region[1])?"ellipse":
    /^(polygon|多边形|多角形|다각형|polígono)$/.test(region[1])?"polygon":"rectangle"
  ):undefined;
  if(region?.[2] && mask)mask.inverted=true;
  const fields=value.slice(0,region?.index).trim().replace(/\s+/g," ").match(/^([^\s\d#]+(?: [^\s\d#]+)*)\s*(#[a-f0-9]{6})?\s*(?:(\d{1,3})%?(?:\s*(?:→|->|至|到)\s*(\d{1,3})%?)?)?$/);
  if(!fields || !Object.hasOwn(names,fields[1]))throw new Error("Unknown effect");
  const [,label,color,start,end]=fields;
  const fx=newEffect(names[label]);
  if(color && fx.kind!=="tint" && !fx.color)throw new Error("Unsupported color");
  return {...fx,...params,...(start?{amount:Number(start)}:{}),...(mask?{mask}:{}),...(color?{color}:{}),
    ...(end!==undefined?{keys:[{at:1,amount:Number(end)}]}:{})};
}

// Numeric edits address one effect and one visible frame, even without a model.
export function effectAtFrame(effect:SceneEffect,frame:number,last:number,text:string):SceneEffect|undefined {
  const input=text.trim().normalize("NFKC");
  const at=frame/last;
  const current=(k:{at:number})=>Math.max(1,Math.round(k.at*last))===frame;
  const strength=/^(?:strength|强度|強度|強さ|강도|intensidad)\s*[:=]?\s*(\d+(?:\.\d+)?)%?$/i.exec(input);
  if(strength) {
    const amount=Number(strength[1]);
    if(!frame || !effect.keys?.length)return {...effect,amount};
    const keys=[...effect.keys.filter(k=>!current(k)),{at,amount}].sort((a,b)=>a.at-b.at);
    return {...effect,keys};
  }
  const original=effect.mask??newEffectMask("ellipse");
  if(/^(?:invert mask|反转蒙版|反选蒙版|反选|反転|마스크 반전|반전|マスクを反転|invertir máscara)$/i.test(input))
    return {...effect,mask:{...original,inverted:!original.inverted}};
  const fields=[
    ["x",/^x$/i],["y",/^y$/i],["width",/^(width|宽度|幅|너비|ancho)$/i],
    ["height",/^(height|高度|高さ|높이|alto)$/i],["feather",/^(feather|羽化|ぼかし|페더|desvanecer)$/i],
  ] as const;
  const patch:Partial<Record<typeof fields[number][0],number>>={};
  for(const part of input.split(/[,;\n]/)){
    const match=/^([^\d:=]+?)\s*[:=]?\s*(\d+(?:\.\d+)?)%?$/.exec(part.trim());
    if(!match)return;
    const name=fields.find(([,pattern])=>pattern.test(match[1]))?.[0];
    if(!name || name in patch)return;
    patch[name]=Number(match[2]);
  }
  const {feather=original.feather,...bounds}=patch;
  if(!frame || !original.keys?.length || !Object.keys(bounds).length)
    return {...effect,mask:{...original,feather,...bounds}};
  const pose=maskAt(original,at,t=>curveProgress(effect.curve,t));
  const keys=[...original.keys.filter(k=>!current(k)),{...pose,...bounds,at}].sort((a,b)=>a.at-b.at);
  return {...effect,mask:{...original,feather,keys}};
}

// The model receives only shot metadata and the current stack, never the source artwork.
export async function directEffectStack(provider:LlmProvider,prompt:string,video:VideoScript,index:number,signal:AbortSignal,
  target?:{effectIndex:number;frame:number}){
  const {kind,frames,accent,effects}=video.scenes[index];
  const selected=target && effects?.[target.effectIndex];
  const task=selected ? " Edit this one effect at frame "+target!.frame+" (zero-based). Preserve its kind. Return an array of exactly one effect." :
    " Return just the JSON array, not a scene. Use [] to remove all effects.";
  const messages:LlmMessage[]=[
    {role:"system",content:effectGuide+" "+compositingGuide+task},
    {role:"user",content:JSON.stringify({prompt,kind,frames,fps:video.fps,accent,effects:selected?[selected]:effects??[]})},
  ];
  for(let attempt=0;attempt<2;attempt++){
    signal.throwIfAborted();
    const reply=await provider.chat({messages,tools:[],signal});
    signal.throwIfAborted();
    try {
      if(reply.text.length>8192)throw new Error();
      const stack=EffectStackSchema.parse(JSON.parse(reply.text.trim().replace(/^```(?:json)?\s*|\s*```$/gi,"")));
      if(selected && (stack.length!==1 || stack[0].kind!==selected.kind))throw new Error("Wrong target");
      const next=selected ? effects!.map(item=>item===selected?stack[0]:item) : stack;
      const scenes=video.scenes.map((s,i)=>i===index?{...s,effects:next}:s);
      return {script:VideoScriptSchema.parse({...video,scenes}),source:"model",repaired:attempt>0};
    } catch {
      messages.push({role:"user",content:"Return only a valid effects array. Check amounts, kind and key order."});
    }
  }
  throw new Error("Invalid effects");
}
