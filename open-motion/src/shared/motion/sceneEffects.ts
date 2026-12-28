import { easingBezier } from "./easing.js";
import { EffectMaskSchema, maskProperties, maskStyle } from "./effectMask.js";
import { z } from "zod";
import type { Keyframe } from "./spec.js";

export const effectKinds=["mono","contrast","saturate","blur","tint","vignette","scanlines","warm","invert"] as const;
export const effectNames={
  mono:"Monochrome",contrast:"Contrast",saturate:"Saturation",blur:"Blur",tint:"Tint",
  vignette:"Vignette",scanlines:"Scanlines",warm:"Warmth",invert:"Invert",
};
export const effectCurves={linear:"Linear",smooth:"Smooth",in:"Ease in",out:"Ease out"};
const curve=z.enum(["linear","smooth","in","out"]);
const amount=z.number().min(0).max(100);
export const SceneEffectSchema=z.strictObject({
  kind:z.enum(effectKinds),
  amount,
  curve:curve.optional(),
  mask:EffectMaskSchema.optional(),
  enabled:z.boolean().optional(),
  color:z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  keys:z.array(z.strictObject({at:z.number().positive().max(1),amount})).min(1).max(12)
    .refine(keys=>keys.every((k,i)=>!i || k.at>keys[i-1].at),"Order keys by time").optional(),
});
export const EffectStackSchema=z.array(SceneEffectSchema).max(6);
export type SceneEffect=z.infer<typeof SceneEffectSchema>;
export const looks=["Noir","Dusk","Signal loss","Dream","Spotlight","Prism"] as const;
export type SceneLook=typeof looks[number];
export function sceneLook(name:SceneLook):SceneEffect[]{
  switch(name){
    case "Noir":return [{kind:"mono",amount:100},{kind:"contrast",amount:55},{kind:"vignette",amount:72}];
    case "Dusk":return [{kind:"warm",amount:27},{kind:"tint",color:"#e06033",amount:17},{kind:"contrast",amount:32},{kind:"vignette",amount:56}];
    case "Signal loss":return [{kind:"saturate",amount:70},{kind:"tint",color:"#2085da",amount:17},
      {kind:"scanlines",amount:58},{kind:"invert",amount:0,keys:[{at:.5,amount:0},{at:.56,amount:80},{at:.63,amount:0}]}];
    case "Spotlight":return [{kind:"tint",color:"#040617",amount:83,curve:"smooth",
      mask:{shape:"ellipse",x:23,y:46,width:56,height:84,feather:54,inverted:true,
        keys:[{at:.28,x:23,y:46,width:56,height:84},{at:.72,x:73,y:48,width:63,height:104}]}}];
    case "Prism":return [
      {kind:"saturate",amount:52},
      {kind:"invert",amount:94,curve:"smooth",
        mask:{shape:"polygon",x:0,y:50,width:8,height:100,feather:0,
          points:[{x:0,y:0},{x:22,y:0},{x:8,y:100},{x:0,y:100}],
          keys:[{at:.68,x:56,y:50,width:65,height:100,
            points:[{x:42,y:0},{x:100,y:0},{x:58,y:100},{x:0,y:100}]},
            {at:1,x:100,y:50,width:6,height:100,
              points:[{x:90,y:0},{x:100,y:0},{x:100,y:100},{x:76,y:100}]}]}},
    ];
    case "Dream":return [{kind:"blur",amount:94,keys:[{at:.35,amount:0}]},
      {kind:"tint",color:"#b193ff",amount:22},{kind:"saturate",amount:46},{kind:"vignette",amount:35}];
  }
}

// Fix the Bezier time handles at thirds so the inspector and CSS share the same progress.
export function curveProgress(curve:SceneEffect["curve"],t:number){
  switch(curve){
    case "in":return t*t;
    case "out":return t*(2-t);
    case "smooth":return t*t*(3-2*t);
    default:return t;
  }
}

// Times use the first and last visible frames so edits survive retiming.
export function effectAmount(effect:SceneEffect,at:number){
  let left={at:0,amount:effect.amount};
  for(const next of effect.keys??[]){
    if(at<=next.at)return left.amount+(next.amount-left.amount)*curveProgress(effect.curve,(at-left.at)/(next.at-left.at));
    left=next;
  }
  return left.amount;
}

export function effectFrames(effect:SceneEffect,frames:number,width:number,height:number):Keyframe[]{
  const {mask,curve}=effect;
  const easing=curve && curve!=="linear"
    ? easingBezier([1/3,curve==="out"?2/3:0],[2/3,curve==="in"?1/3:1])
    : undefined;
  // Separate CSS property tracks prevent an opacity key from restarting the mask's easing.
  const opacity=new Map([[0,effect.amount],...(effect.keys??[]).map(k=>[k.at,k.amount] as const)]);
  const geometry=new Set([0,...(mask?.keys??[]).map(k=>k.at)]);
  const times=[...new Set([...opacity.keys(),...geometry])].sort((a,b)=>a-b);
  const keys:Keyframe[]=times.map(at=>({
    offset:at*(frames-1)/frames,
    properties:{
      ...(opacity.has(at)?{opacity:opacity.get(at)!/100}:{}),
      ...(mask && geometry.has(at)?maskProperties(mask,at,width,height):{}),
    },
    ...(easing?{easing}:{}),
  }));
  return [...keys,{offset:1,properties:{opacity:(effect.keys?.at(-1)?.amount??effect.amount)/100,
    ...(mask?maskProperties(mask,1,width,height):{})}}];
}

export function effectStyle(effect:SceneEffect):Record<string,string>{
  const mask=effect.mask?maskStyle(effect.mask):{};
  switch(effect.kind){
    case "mono":return {...mask,backdropFilter:"grayscale(100%)"};
    case "contrast":return {...mask,backdropFilter:"contrast(185%)"};
    case "saturate":return {...mask,backdropFilter:"saturate(240%)"};
    case "blur":return {...mask,backdropFilter:"blur(12px)"};
    case "warm":return {...mask,backdropFilter:"sepia(100%) saturate(150%)"};
    case "invert":return {...mask,backdropFilter:"invert(100%)"};
    case "tint":return {...mask,background:effect.color??"#8f72ff"};
    case "vignette":return {...mask,background:"radial-gradient(ellipse at center,transparent 30%,#05040c 95%)"};
    case "scanlines":return {...mask,background:"repeating-linear-gradient(0deg,#040810 0 1px,transparent 1px 4px)"};
  }
}
