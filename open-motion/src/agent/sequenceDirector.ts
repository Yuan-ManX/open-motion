import {
  SequencePlanSchema, sequenceSteps, timingIssue,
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
  const text=input.prompt.toLowerCase();
  const patch:Partial<SequencePlan> & {stepMs?:number}={};
  if(/cent(er|re) (?:out|to (?:the )?edges)|向外/.test(text)) patch.origin="center";
  else if(/edges?|outside in|从两侧|两端向|向内|两边向/.test(text)) patch.origin="edges";
  else if(/cent(er|re)|middle|中心|中间|向外/.test(text)) patch.origin="center";
  else if(/last|reverse|backward|right to left|逆序|倒序|从后|从右/.test(text)) patch.origin="last";
  else if(/first|forward|left to right|正序|从前|从左/.test(text)) patch.origin="first";
  if(/decelerat|slow down|减速|先快后慢/.test(text)) patch.curve="decelerate";
  else if(/accelerat|speed up|加速|先慢后快/.test(text)) patch.curve="accelerate";
  else if(/smooth|ease.in.out|平滑|缓入缓出/.test(text)) patch.curve="smooth";
  else if(/linear|evenly|线性|匀速|等间隔/.test(text)) patch.curve="linear";
  if(/simultaneous|together|同时|同步开始/.test(text)) patch.spreadMs=0;
  const times=[...text.matchAll(/(-?(?:\d+\.?\d*|\.\d+))\s*(毫秒|ms|秒|seconds?\b|s\b)/gu)];
  for(const [i,match] of times.entries()) {
    const ms=Math.round(Number(match[1])*(/^(?:ms|毫秒)$/.test(match[2])?1:1000));
    if(ms<0 || ms>75000) throw new SequenceError("Use positive times within the shot.");
    const at=match.index!;
    const prefix=text.slice(i?times[i-1].index!+times[i-1][0].length:0,at);
    const suffix=text.slice(at+match[0].length);
    if(/(?:start|begin|from|起始|开始|起点|从)\s*(?:at|为|在|[:：])?\s*$/.test(prefix)||/^\s*(?:后)?开始/.test(suffix)) patch.startMs=ms;
    else if(/(?:to|end|finish|until|结束|终点|到)\s*(?:at|为|在|[:：])?\s*$/.test(prefix)||/^\s*结束/.test(suffix)) patch.finishMs=ms;
    else if(/spread|total|over|across|总共|跨度|总计|总延迟/.test(prefix)||/^\s*(?:total|spread)/.test(suffix)) patch.spreadMs=ms;
    else patch.stepMs=ms;
  }
  return resolve(input,patch);
}

export async function directSequence(provider:LlmProvider|null,input:SequenceRequest,signal:AbortSignal):Promise<SequenceResult> {
  signal.throwIfAborted();
  if(!provider) return {plan:localPlan(input),source:"local",repaired:false};
  // The model needs only timing constraints. Track content stays in the editor.
  const {prompt,count,durationMs,minSpanMs,plan}=input;
  const messages:LlmMessage[]=[
    {role:"system",content:instruction},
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
