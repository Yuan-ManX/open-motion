import { blendLabels, BlendModeSchema } from "@openmotion/shared";

const aliases:Record<keyof typeof blendLabels,string[]>={
  normal:["正常","通常","표준"],
  screen:["滤色","スクリーン","스크린","trama"],
  multiply:["正片叠底","乗算","곱하기","multiplicar"],
  overlay:["叠加","オーバーレイ","오버레이","superponer"],
  lighten:["变亮","比較(明)","밝게 하기","aclarar"],
  darken:["变暗","比較(暗)","어둡게 하기","oscurecer"],
  "color-dodge":["颜色减淡","覆い焼きカラー","색상 닷지","sobreexponer color"],
  "color-burn":["颜色加深","焼き込みカラー","색상 번","subexponer color"],
  "soft-light":["柔光","ソフトライト","소프트 라이트","luz suave"],
  "hard-light":["强光","ハードライト","하드 라이트","luz fuerte"],
  difference:["差值","差の絶対値","차이","diferencia"],
  exclusion:["排除","除外","제외","exclusión"],
  hue:["色相","색조","tono"],
  saturation:["饱和度","彩度","채도","saturación"],
  color:["颜色","カラー","색상"],
  luminosity:["明度","輝度","광도","luminosidad"],
};

// Match longer names first, so "color" cannot consume "color dodge".
const choices=BlendModeSchema.options.flatMap(mode=>
  [mode,blendLabels[mode].toLowerCase(),...aliases[mode]].map(label=>({mode,label}))
).sort((a,b)=>b.label.length-a.label.length);

export function readBlend(command:string){
  const prefix=/(?:\bblend(?: mode)?|混合(?:模式)?|描画モード|合成|혼합(?: 모드)?|mezcla|modo de fusión)\s*[:：=]?\s*/iu.exec(command);
  if(!prefix)return;
  const value=command.slice(prefix.index+prefix[0].length);
  const lower=value.toLowerCase();
  const choice=choices.find(({label})=>lower.startsWith(label) && !/^[a-z-]/.test(lower.slice(label.length)));
  if(!choice)throw new Error("Unknown blend mode");
  return {mode:choice.mode,token:prefix[0]+value.slice(0,choice.label.length)};
}
