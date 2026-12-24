import {
  SequencePlanSchema, isTrackTimingPrompt, sequenceSteps, timingIssue,
  type SequencePlan, type SequenceRequest, type SequenceResult,
} from "@openmotion/shared";
import type { LlmMessage, LlmProvider } from "./provider/types.js";

const patchSchema=SequencePlanSchema.partial().extend({
  stepMs:SequencePlanSchema.shape.spreadMs.optional(),
});
const instruction=`Plan the start times of a fixed selection of animation tracks. Return only a flat JSON patch.
Allowed fields: origin ("first", "last", "center", "edges"), curve ("linear", "accelerate", "decelerate", "smooth"),
startMs, finishMs and either spreadMs (total delay between first and last start) or stepMs (uniform gap between groups).
Use integer milliseconds. Preserve unspecified fields. Center and edges use symmetric pairs and require 3+ tracks.
startMs >= 0, finishMs <= durationMs, finishMs - startMs - spreadMs >= minSpanMs.
Accelerate means starts get closer together. Never return layers, text, code or other keys.`;

export class SequenceError extends Error {}

function resolve(input:SequenceRequest,value:unknown):SequencePlan {
  const {stepMs,...patch}=patchSchema.parse(value);
  if(stepMs===undefined && !Object.keys(patch).length) throw new SequenceError("Specify the direction, spread or timing.");
  if(input.startsOnly && patch.finishMs!==undefined && patch.finishMs!==input.plan.finishMs)
    throw new SequenceError("Only start times can change here.");
  // Preserve the interval between groups for direction-only changes.
  if (input.startsOnly && patch.origin && stepMs===undefined && patch.spreadMs===undefined) {
    const steps=sequenceSteps(input.plan.origin,input.count);
    if(steps>0) patch.spreadMs=Math.round(input.plan.spreadMs*sequenceSteps(patch.origin,input.count)/steps);
  }
  const plan={...input.plan,...patch};
  if(stepMs!==undefined) {
    if(patch.spreadMs!==undefined) throw new SequenceError("Use either a step or a total spread.");
    plan.spreadMs=stepMs*sequenceSteps(plan.origin,input.count);
    if(!patch.curve) plan.curve="linear";
  }
  const issue=timingIssue(plan,input.count,input.durationMs,input.minSpanMs);
  if(issue) throw new SequenceError(issue);
  return SequencePlanSchema.parse(plan);
}

function localPlan(input:SequenceRequest) {
  const text=input.prompt.normalize("NFKC").toLowerCase().replace(/(\d),(?=\d)/g,"$1.");
  const patch:Partial<SequencePlan> & {stepMs?:number}={};
  if(/cent(er|re) (?:out|to (?:the )?edges)|向外|中央から外|중앙에서 바깥|del centro (?:hacia|a) los bordes/.test(text)) patch.origin="center";
  else if(/edges?|outside in|从两侧|两端向|向内|两边向|両端|外側から|양끝|가장자리|bordes?|extremos?|hacia dentro/.test(text)) patch.origin="edges";
  else if(/cent(er|re)|middle|中心|中间|中央|真ん中|중앙|가운데|centro/.test(text)) patch.origin="center";
  else if(/last|reverse|backward|right to left|逆序|倒序|从后|从右|逆順|最後から|역순|끝에서|invers[oa]|al revés|últim[oa]/.test(text)) patch.origin="last";
  else if(/first|forward|left to right|正序|从前|从左|先頭|最初から|처음|primero|desde el inicio/.test(text)) patch.origin="first";
  if(/decelerat|slow down|减速|先快后慢|減速|감속|desaceler|más lento/.test(text)) patch.curve="decelerate";
  else if(/accelerat|speed up|加速|先慢后快|가속|aceler|más rápido/.test(text)) patch.curve="accelerate";
  else if(/smooth|ease.in.out|平滑|缓入缓出|スムーズ|부드럽게|suave/.test(text)) patch.curve="smooth";
  else if(/linear|evenly|线性|匀速|等间隔|等間隔|균등|uniforme|lineal/.test(text)) patch.curve="linear";
  if(/simultaneous|together|align starts|同时|同步开始|起点对齐|同時|開始を揃|동시|시작 정렬|al mismo tiempo|a la vez|simultáne|alinear inicios/.test(text)) patch.spreadMs=0;
  const times=[...text.matchAll(/(-?(?:\d+\.?\d*|\.\d+))\s*(毫秒|ミリ秒|밀리초|milisegundos?|ms|秒|초|segundos?|seconds?\b|s\b)/gu)];
  for(const [i,match] of times.entries()) {
    const ms=Math.round(Number(match[1])*(/^(?:ms|毫秒|ミリ秒|밀리초|milisegundos?)$/.test(match[2])?1:1000));
    if(ms<0 || ms>75000) throw new SequenceError("Use positive times within the shot.");
    const at=match.index!;
    const prefix=text.slice(i?times[i-1].index!+times[i-1][0].length:0,at);
    const suffix=text.slice(at+match[0].length);
    if(/(?:start|begin|from|起始|开始|起点|从|開始|시작|inicio|empezar)\s*(?:at|为|在|[:：])?\s*$/.test(prefix)||/^\s*(?:(?:后)?开始|から開始|に開始|에 시작|부터)/.test(suffix)) patch.startMs=ms;
    else if(/(?:to|end|finish|until|结束|终点|到|終了|종료|fin|hasta)\s*(?:at|为|在|[:：])?\s*$/.test(prefix)||/^\s*(?:结束|まで|に終了|에 종료|까지)/.test(suffix)) patch.finishMs=ms;
    else if(/spread|total|over|across|总共|跨度|总计|总延迟|合計|時間差|총|desfase/.test(prefix)||/^\s*(?:total|spread)/.test(suffix)) patch.spreadMs=ms;
    else patch.stepMs=ms;
  }
  if(input.startsOnly && !Object.keys(patch).length && isTrackTimingPrompt(text)) {
    // A bare stagger command reuses the current spacing, or restores it after alignment.
    if(input.plan.spreadMs) patch.spreadMs=input.plan.spreadMs;
    else patch.stepMs=80;
  }
  return resolve(input,patch);
}

export async function directSequence(provider:LlmProvider|null,input:SequenceRequest,signal:AbortSignal):Promise<SequenceResult> {
  signal.throwIfAborted();
  if(!provider) return {plan:localPlan(input),source:"local",repaired:false};
  // The model needs only timing constraints. Track content stays in the editor.
  const {prompt,count,durationMs,minSpanMs,plan}=input;
  const messages:LlmMessage[]=[
    {role:"system",content:input.startsOnly
      ? instruction+" Adjust only track starts. Durations are fixed. Omit finishMs. The time bound applies to starts."
      : instruction},
    {role:"user",content:JSON.stringify({prompt,count,durationMs,minSpanMs,plan})},
  ];
  for(let pass=0;pass<2;pass++) {
    const result=await provider.chat({messages,tools:[],signal});
    signal.throwIfAborted();
    const raw=result.text.trim().replace(/^```(?:json)?\s*|\s*```$/gi,"");
    try {
      if(raw.length>2048) throw new SequenceError("Return a shorter timing patch.");
      return {plan:resolve(input,JSON.parse(raw)),source:"model",repaired:pass>0};
    } catch(error) {
      const reason=error instanceof SequenceError ? error.message : "Return a valid JSON patch using only allowed fields.";
      messages.push({role:"assistant",content:raw.slice(0,1024)||"{}"},{role:"user",content:reason});
    }
  }
  throw new SequenceError("Could not plan this timing. Adjust the range or try a simpler instruction.");
}
