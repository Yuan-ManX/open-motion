import {
  easingBezier, easingToCss, PRESET_BEZIER, SegmentCurveSchema,
  type DraftTrack, type Easing, type MotionComponent, type Pose, type SegmentCurve,
} from "@openmotion/shared";

const cssCurves:Record<string,SegmentCurve>={
  linear:[0,0,1,1], ease:[.25,.1,.25,1], "ease-in":[.42,0,1,1],
  "ease-out":[0,0,.58,1], "ease-in-out":[.42,0,.58,1],
};
export const presets = [
  {name:"Linear", value:cssCurves.linear, command:/^(linear|线性|リニア|선형|lineal)$/i},
  {name:"Ease in", value:cssCurves["ease-in"], command:/^(ease[ -]?in|缓入|イーズイン|가속|acelerar)$/i},
  {name:"Ease out", value:cssCurves["ease-out"], command:/^(ease[ -]?out|缓出|イーズアウト|감속|desacelerar)$/i},
  {name:"Easy Ease", value:cssCurves["ease-in-out"], command:/^(easy ease|ease[ -]?in[ -]?out|缓入缓出|イーズインアウト|가속 후 감속|suavizar)$/i},
  {name:"Snappy", value:PRESET_BEZIER.snappy, command:/^(snappy|利落|キビキビ|빠르게|ágil)$/i},
  {name:"Overshoot", value:PRESET_BEZIER.back, command:/^(overshoot|back|过冲|オーバーシュート|오버슈트|sobrepasar)$/i},
];

export function curveCommand(text:string) {
  const body=text.trim().replace(/^(curve|easing|曲线|缓动|カーブ|곡선|curva)\s*[:：]?\s*/i,"");
  const preset=presets.find(p=>p.command.test(body));
  if (preset) return preset.value;
  const match=/^cubic-bezier\(([^()]+)\)$/i.exec(body);
  if (!match) return;
  const parts=match[1].split(/[,，]/);
  if (parts.some(p=>!/^[-+]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(p.trim()))) return;
  return SegmentCurveSchema.safeParse(parts.map(Number)).data;
}

export function easingCurve(easing:Easing):SegmentCurve {
  if (easing.type==="bezier") return [...easing.p1,...easing.p2];
  if (easing.type==="preset") return PRESET_BEZIER[easing.name]??cssCurves[easing.name];
  return easingToCss(easing).includes("1.56") ? PRESET_BEZIER.back : [.22,1,.36,1];
}

export function trackCurve(track:DraftTrack,i:number) {
  return track.curves?.[i]??easingCurve({type:"preset",name:track.ease});
}

// Unaffected intervals retain their own easing across insertions and removals.
export function remapCurves(track:DraftTrack,frames:Pose[]) {
  if (!track.curves) return;
  return frames.slice(0,-1).map(([at])=>{
    const i=track.frames.filter(f=>f[0]<=at).length-1;
    return track.curves?.[i]??null;
  });
}

export function curveSlots(track:DraftTrack,index:number,curve:SegmentCurve|null) {
  const curves=track.frames.slice(1).map((_,i)=>i===index ? curve : track.curves?.[i]??null);
  return curves.some(Boolean) ? curves : undefined;
}

export function segmentIndex(layer:MotionComponent,at:number) {
  const keys=layer.keyframes;
  return Math.max(0,Math.min(keys.length-2,keys.filter(k=>k.offset<=at+.00001).length-1));
}

export function layerCurveKeys(layer:MotionComponent,index:number,curve:SegmentCurve|null) {
  return layer.keyframes.map((key,i)=>{
    if(i!==index)return key;
    const {easing,...rest}=key;
    return curve ? {...rest,easing:easingBezier([curve[0],curve[1]],[curve[2],curve[3]])} : rest;
  });
}
