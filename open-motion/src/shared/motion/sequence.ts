import { z } from "zod";
import type { DraftTrack, MotionDraft, Pose } from "./draft.js";

const time = z.number().int().min(0).max(75000);
export const SequencePlanSchema = z.strictObject({
  origin: z.enum(["first", "last", "center", "edges"]),
  curve: z.enum(["linear", "accelerate", "decelerate", "smooth"]),
  startMs: time,
  finishMs: time,
  spreadMs: time,
});
export type SequencePlan = z.infer<typeof SequencePlanSchema>;
export const SequenceBrief = z.strictObject({
  prompt: z.string().trim().min(1).max(1200),
  model: z.string().max(160).optional(),
  count: z.number().int().min(2).max(32),
  durationMs: time.min(200),
  minSpanMs: time.positive(),
  plan: SequencePlanSchema,
  startsOnly: z.boolean().optional(),
});
export type SequenceRequest = z.infer<typeof SequenceBrief>;
export interface SequenceResult { plan:SequencePlan; source:"local"|"model"; repaired:boolean }

export function isTrackTimingPrompt(prompt:string) {
  const text=prompt.normalize("NFKC").toLowerCase();
  return /stagger|cascade|align starts|center out|edges in|错峰|错开|依次|从中心向外|起点对齐|同时开始|順番に|時間差|中央から外|開始を揃|同時に開始|순차|시차|중앙에서 바깥|시작 정렬|동시에 시작|escalonar?|escalonad|en cascada|desde el centro|alinear inicios|al mismo tiempo/.test(text);
}

export function movingTrack(track:DraftTrack) {
  return track.frames.some(frame=>frame.slice(1).some((v,i)=>v!==track.frames[0][i+1]));
}

export function sequenceSteps(origin:SequencePlan["origin"],count:number) {
  return origin==="center" || origin==="edges" ? Math.floor((count-1)/2) : count-1;
}

// Preserve the draft format's minimum 0.25 percentage point gap even after retiming.
export function minimumSpan(draft:MotionDraft,indices:number[]) {
  let span=1;
  for(const index of indices) {
    const frames=draft.tracks[index].frames;
    const range=frames.at(-1)![0]-frames[0][0];
    for(let i=1;i<frames.length;i++) {
      const gap=frames[i][0]-frames[i-1][0];
      span=Math.max(span,Math.ceil(.0025*draft.durationMs*range/gap-1e-7));
    }
  }
  return span;
}

export function timingIssue(plan:SequencePlan,count:number,durationMs:number,minSpanMs:number) {
  if(count<2) return "Select at least two animated tracks.";
  if(sequenceSteps(plan.origin,count)<1) return "Center and edges need at least three tracks.";
  if(plan.finishMs>durationMs || plan.startMs>=plan.finishMs) return "Keep start and finish inside the shot.";
  const max=plan.finishMs-plan.startMs-minSpanMs;
  if(max<0) return "Widen the time range to keep keyframes apart.";
  if(plan.spreadMs>max) return "Reduce the spread to "+max+" ms or less to keep keyframes apart.";
  return "";
}

export function sequenceFraction(i:number,count:number,plan:Pick<SequencePlan,"origin"|"curve">) {
  const steps=sequenceSteps(plan.origin,count);
  if(steps<=0) return 0;
  const edge=Math.min(i,count-1-i);
  const rank=plan.origin==="first" ? i : plan.origin==="last" ? count-1-i
    : plan.origin==="center" ? steps-edge : edge;
  const t=rank/steps;
  if(plan.curve==="accelerate") return t*(2-t);
  if(plan.curve==="decelerate") return t*t;
  if(plan.curve==="smooth") return t*t*(3-2*t);
  return t;
}

// Only move time coordinates. Always start from the original take, never a live preview.
export function sequenceTracks(draft:MotionDraft,indices:number[],plan:SequencePlan):MotionDraft {
  SequencePlanSchema.parse(plan);
  if(new Set(indices).size!==indices.length || indices.some(i=>!Number.isInteger(i)||!draft.tracks[i]||!movingTrack(draft.tracks[i]))) {
    throw new Error("Select distinct animated tracks.");
  }
  const issue=timingIssue(plan,indices.length,draft.durationMs,minimumSpan(draft,indices));
  if(issue) throw new Error(issue);
  const span=plan.finishMs-plan.startMs-plan.spreadMs;
  const tracks=draft.tracks.slice();
  indices.forEach((index,i)=>{
    const track=draft.tracks[index];
    const start=plan.startMs+Math.round(plan.spreadMs*sequenceFraction(i,indices.length,plan));
    const first=track.frames[0][0],range=track.frames.at(-1)![0]-first;
    const frames=track.frames.map(([time,...pose]):Pose=>{
      const at=start+span*((time-first)/range);
      return [Math.min(100,at*100/draft.durationMs),...pose];
    });
    tracks[index]={...track,frames};
  });
  return {...draft,tracks};
}
