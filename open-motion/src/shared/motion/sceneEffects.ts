import { easingBezier } from "./easing.js";
import { EffectMaskSchema, maskProperties, maskStyle } from "./effectMask.js";
import { z } from "zod";
import { BlendModeSchema } from "./compositing.js";
import type { Keyframe } from "./spec.js";

export const lightKinds=["sweep","flare","grid","dots"] as const;
export const effectKinds=["mono","contrast","saturate","blur","tint","vignette","scanlines","warm","invert",...lightKinds] as const;
export const effectNames={
  mono:"Monochrome",contrast:"Contrast",saturate:"Saturation",blur:"Blur",tint:"Tint",
  vignette:"Vignette",scanlines:"Scanlines",warm:"Warmth",invert:"Invert",
  sweep:"Light beam",flare:"Light leak",grid:"Grid",dots:"Halftone",
};
export const effectCurves={linear:"Linear",smooth:"Smooth",in:"Ease in",out:"Ease out"};
const curve=z.enum(["linear","smooth","in","out"]);
const amount=z.number().min(0).max(100);
const channelKeys=z.array(z.strictObject({at:z.number().positive().max(1),amount})).min(1).max(12)
  .refine(keys=>keys.every((k,i)=>!i || k.at>keys[i-1].at),"Order keys by time");
export const SceneEffectSchema=z.strictObject({
  kind:z.enum(effectKinds),
  amount,
  curve:curve.optional(),
  mask:EffectMaskSchema.optional(),
  enabled:z.boolean().optional(),
  color:z.string().regex(/^#[0-9a-f]{6}$/i).optional(),
  keys:channelKeys.optional(),
  blend:BlendModeSchema.optional(),
  size:z.number().min(1).max(100).optional(),
  angle:z.number().min(-45).max(45).optional(),
  position:amount.optional(),
  positionKeys:channelKeys.optional(),
}).superRefine((fx,ctx)=>{
  const optical=lightKinds.some(k=>k===fx.kind);
  if(!optical && [fx.size,fx.position,fx.positionKeys].some(v=>v!==undefined))
    ctx.addIssue({code:"custom",message:"Choose a light or texture for position and size."});
  if(fx.angle!==undefined && fx.kind!=="sweep")
    ctx.addIssue({code:"custom",message:"Angle requires a light beam."});
  if(fx.blend && !optical && fx.kind!=="tint" && fx.kind!=="scanlines" && fx.kind!=="vignette")
    ctx.addIssue({code:"custom",message:"Only overlays support blending."});
});
export const EffectStackSchema=z.array(SceneEffectSchema).max(6);
export type SceneEffect=z.infer<typeof SceneEffectSchema>;
export const opticalLooks=["Solar","Aurora","Blueprint","Newsprint","Crosslight","Eclipse"] as const;
export const looks=["Noir","Dusk","Signal loss","Dream","Spotlight","Prism"] as const;
export type SceneLook=typeof looks[number] | typeof opticalLooks[number];
export const isOptical=(kind:SceneEffect["kind"])=>lightKinds.some(k=>kind===k);
export function newEffect(kind:SceneEffect["kind"]):SceneEffect {
  switch(kind){
    case "sweep":return {kind,amount:78,color:"#ffd4a3",size:32,angle:19,blend:"screen",position:0,positionKeys:[{at:1,amount:100}],curve:"smooth"};
    case "flare":return {kind,amount:80,color:"#ff642f",size:62,blend:"screen",position:25,positionKeys:[{at:1,amount:76}],curve:"smooth"};
    case "grid":return {kind,amount:35,color:"#89dfff",size:44,blend:"screen"};
    case "dots":return {kind,amount:54,color:"#140c22",size:18,blend:"multiply"};
    default:return {kind,amount:kind==="tint"?20:50};
  }
}
export function sceneLook(name:SceneLook):SceneEffect[]{
  switch(name){
    case "Solar":return [{kind:"warm",amount:22},newEffect("flare"),newEffect("sweep")];
    case "Aurora":return [{...newEffect("flare"),color:"#4c34ff",position:70,positionKeys:[{at:1,amount:24}]},
      {...newEffect("sweep"),color:"#28ffcb",size:86,angle:-30,amount:55}];
    case "Blueprint":return [{kind:"mono",amount:100},{kind:"tint",color:"#1758de",amount:78,blend:"screen"},
      {...newEffect("grid"),size:32,position:0,positionKeys:[{at:1,amount:100}]},{kind:"vignette",amount:66}];
    case "Newsprint":return [{kind:"mono",amount:100},{kind:"contrast",amount:80},
      {kind:"tint",color:"#ffa34c",amount:72,blend:"multiply"},{...newEffect("dots"),amount:82}];
    case "Crosslight":return [newEffect("sweep"),{...newEffect("sweep"),color:"#9bdfff",angle:-19,
      position:100,positionKeys:[{at:1,amount:0}]}];
    case "Eclipse":return [{...newEffect("flare"),color:"#d888ff",size:84,blend:"difference",position:15,
      positionKeys:[{at:.5,amount:70},{at:1,amount:15}]},{kind:"vignette",amount:65}];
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
export function effectAmount(effect:Pick<SceneEffect,"amount"|"keys"|"curve">,at:number){
  let left={at:0,amount:effect.amount};
  for(const next of effect.keys??[]){
    if(at<=next.at)return left.amount+(next.amount-left.amount)*curveProgress(effect.curve,(at-left.at)/(next.at-left.at));
    left=next;
  }
  return left.amount;
}

// The 300% texture travels two canvas widths, entering and leaving beyond the edges.
export function lightCenterX(position:number){
  return position*2-50;
}

// Keep motion in the background plane. A mask clips the moving light in canvas space.
function texturePosition(effect:SceneEffect,value:number){
  if(effect.kind==="sweep" || effect.kind==="flare")return (150-lightCenterX(value))/2+"% 50%";
  const tile=textureSize(effect);
  return tile*value/100+"px 0px";
}
function textureSize(effect:SceneEffect){
  return Math.round(4+(effect.size??30)*(effect.kind==="grid"?.94:.38));
}

export function effectFrames(effect:SceneEffect,frames:number,width:number,height:number):Keyframe[]{
  const {mask,curve}=effect;
  const easing=curve && curve!=="linear"
    ? easingBezier([1/3,curve==="out"?2/3:0],[2/3,curve==="in"?1/3:1])
    : undefined;
  // Separate CSS property tracks prevent an opacity key from restarting the mask's easing.
  const opacity=new Map([[0,effect.amount],...(effect.keys??[]).map(k=>[k.at,k.amount] as const)]);
  const geometry=new Set([0,...(mask?.keys??[]).map(k=>k.at)]);
  const position=new Map<number,number>();
  if(isOptical(effect.kind)){
    position.set(0,effect.position??50);
    for(const key of effect.positionKeys??[])position.set(key.at,key.amount);
  }
  const times=[...new Set([...opacity.keys(),...geometry,...position.keys()])].sort((a,b)=>a-b);
  const keys:Keyframe[]=times.map(at=>({
    offset:at*(frames-1)/frames,
    properties:{
      ...(opacity.has(at)?{opacity:opacity.get(at)!/100}:{}),
      ...(position.has(at)?{backgroundPosition:texturePosition(effect,position.get(at)!)}:{}),
      ...(mask && geometry.has(at)?maskProperties(mask,at,width,height):{}),
    },
    ...(easing?{easing}:{}),
  }));
  return [...keys,{offset:1,properties:{opacity:(effect.keys?.at(-1)?.amount??effect.amount)/100,
    ...(position.size?{backgroundPosition:texturePosition(effect,effect.positionKeys?.at(-1)?.amount??effect.position??50)}:{}),
    ...(mask?maskProperties(mask,1,width,height):{})}}];
}

export function effectStyle(effect:SceneEffect):Record<string,string>{
  const mask=effect.mask?maskStyle(effect.mask):{};
  if(effect.blend)mask.mixBlendMode=effect.blend;
  const color=effect.color??"#ffffff";
  const size=effect.size??30;
  const tile=textureSize(effect);
  switch(effect.kind){
    case "sweep":{
      const spread=1+size*.16;
      return {...mask,backgroundImage:`linear-gradient(${90+(effect.angle??0)}deg,transparent ${50-spread}%,${color}55 ${50-spread*.28}%,${color} 50%,${color}55 ${50+spread*.28}%,transparent ${50+spread}%)`,
        backgroundSize:"300% 100%",backgroundRepeat:"no-repeat"};
    }
    case "flare":return {...mask,backgroundImage:`radial-gradient(ellipse ${2+size*.25}% ${12+size*1.4}% at 50% 40%,${color},${color}88 30%,${color}00 100%)`,
      backgroundSize:"300% 100%",backgroundRepeat:"no-repeat"};
    case "dots":return {...mask,backgroundImage:`radial-gradient(circle,${color} 0 22%,transparent 29%)`,backgroundSize:tile+"px "+tile+"px"};
    case "grid":return {...mask,backgroundImage:`linear-gradient(90deg,${color} 1px,transparent 1px),linear-gradient(${color} 1px,transparent 1px)`,backgroundSize:tile+"px "+tile+"px"};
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
