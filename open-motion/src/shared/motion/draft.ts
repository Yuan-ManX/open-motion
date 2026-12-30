import { z } from "zod";
import { createId } from "../ids.js";
import { EasingPresetSchema } from "./easing.js";
import { MotionComponentSchema, type MotionComponent } from "./spec.js";
import { BlendModeSchema } from "./compositing.js";

const coordinate = z.number().min(-1600).max(1600);
const size = z.number().positive().max(1920);
const hex = z.string().regex(/^#[0-9a-f]{6}$/i);
const label = z.string().trim().min(1).max(84);

// Times are percentages of the whole shot, not of the individual track.
const pose = z.tuple([
  z.number().min(0).max(100), coordinate, coordinate, z.number().min(0).max(8),
  z.number().min(-2160).max(2160), z.number().min(0).max(1),
]);
const track = z.strictObject({
  name: label,
  kind: z.enum(["text", "ring", "orb", "bar", "panel", "glow", "target"]),
  box: z.tuple([coordinate, coordinate, size, size]).optional(),
  color: hex.optional(),
  accent: hex.optional(),
  blend: BlendModeSchema.optional(),
  text: label.optional(),
  font: z.number().min(5).max(260).optional(),
  weight: z.number().int().min(100).max(900).optional(),
  ease: EasingPresetSchema.default("ease-in-out"),
  frames: z.array(pose).min(2).max(16),
}).superRefine((layer, ctx) => {
  if (layer.kind === "target" && layer.blend) {
    ctx.addIssue({code:"custom", message:"Only independent layers support blending."});
  }
  if (layer.kind !== "target" && (!layer.box || !layer.color)) {
    ctx.addIssue({code:"custom", message:"New layers need a box and color"});
  }
  if (layer.kind === "text" && !layer.text) ctx.addIssue({code:"custom", message:"Missing text"});
  if (layer.frames.some((f,i) => i && f[0] - layer.frames[i-1][0] < .25 - 1e-8)) {
    ctx.addIssue({code:"custom", message:"Frame times must increase by at least 0.25"});
  }
});

export const MotionDraftSchema = z.strictObject({
  title: label,
  durationMs: z.number().int().min(500).max(30000),
  tracks: z.array(track).min(1).max(32),
}).refine(draft => draft.tracks.some(t => t.frames.some(f => f.slice(1).some((v,i) => v !== t.frames[0][i+1]))),
  "Include at least one moving layer");

export type MotionDraft = z.infer<typeof MotionDraftSchema>;
export type DraftTrack = MotionDraft["tracks"][number];
export type Pose = DraftTrack["frames"][number];
export interface DraftResult {
  draft: MotionDraft;
  source: "model" | "local";
  repaired: boolean;
}

export function trackAppearance(t: DraftTrack, sx: number, sy: number): MotionComponent["style"] {
  const [x,y,w,h] = t.box!;
  const c = t.color!;
  const accent = t.accent ?? c;
  const unit = Math.min(sx, sy);
  const base = {
    ...(t.blend ? {mixBlendMode:t.blend} : {}),
    position: "absolute", left: x*sx, top: y*sy, width: w*sx, height: h*sy,
    boxSizing: "border-box", _content: " ",
  };
  switch (t.kind) {
    case "text":
      return { ...base, _content: t.text!, display:"flex", alignItems:"center", whiteSpace:"pre",
        fontFamily: "Arial, sans-serif", fontSize: (t.font ?? h*.8)*unit, color:c,
        lineHeight:"1", fontWeight:String(t.weight ?? 700), letterSpacing:(t.font ?? h) > 32 ? "-0.065em" : ".12em" };
    case "ring":
      return { ...base, borderRadius:"50%", border:`${Math.max(1,unit)}px solid ${c}`,
        borderLeftColor:accent, borderBottomColor:accent, boxShadow:`0 0 ${7*unit}px ${c}26, inset 0 0 ${4*unit}px ${accent}22` };
    case "orb":
      return { ...base, borderRadius:"50%", background:`radial-gradient(circle at 29% 21%,#fff 0%,${c} 26%,${accent} 69%,#07070e 100%)`,
        boxShadow:`inset -${w*unit*.08}px -${w*unit*.09}px ${w*unit*.19}px #0008,0 0 ${w*unit*.25}px ${c}40` };
    case "glow":
      return { ...base, background:`radial-gradient(ellipse closest-side,${c},${accent}55 46%,${accent}00)` };
    default:
      return { ...base, borderRadius:t.kind === "bar" ? "9999px" : "0",
        background:`linear-gradient(130deg,${c},${accent})` };
  }
}

// The preview and the server use this same compiler. No model-authored CSS,
// HTML, selectors, identifiers or URLs enter the renderer.
export function compileDraft(draft: MotionDraft, projectId: string, layers: MotionComponent[],
  targetIds: string[], width: number, height: number): MotionComponent[] {
  const sx = width / 640, sy = height / 360;
  const startOrder = layers.reduce((n, c) => Math.max(n, c.orderIndex + 1), 0);
  const time = (percent: number) => Math.round(percent * draft.durationMs / 100);
  const output = [...layers];
  // The timeline ends at the last layer. Preserve a deliberate hold at the end
  // of a shot without stretching the motion or changing the other tracks.
  const longest = draft.tracks.reduce((a,b) => a.frames.at(-1)![0] >= b.frames.at(-1)![0] ? a : b);
  for (const [i, t] of draft.tracks.entries()) {
    const start = time(t.frames[0][0]);
    const end = t.frames.at(-1)!;
    const hold = t === longest && time(end[0]) < draft.durationMs;
    const frames: Pose[] = hold ? [...t.frames, [100,end[1],end[2],end[3],end[4],end[5]]] : t.frames;
    const duration = (hold ? draft.durationMs : time(end[0])) - start;
    const timing = {
      durationMs: duration, delayMs: start, easing: { type:"preset", name:t.ease },
      direction:"normal", iterationCount:1, fillMode:"both", playState:"running", trigger:"onLoad",
      keyframes: frames.map(([at,x,y,scale,rotate,opacity]) => ({
        offset: (time(at)-start)/duration,
        properties: { translateX:x*sx, translateY:y*sy, scale, rotate, opacity },
      })),
    } as const;
    if (targetIds.length) {
      const index = layers.findIndex(layer => layer.id === targetIds[i]);
      if (index < 0 || t.kind !== "target") throw new Error("Invalid animation target");
      output[index] = { ...layers[index], ...timing };
    } else {
      if (t.kind === "target") throw new Error("Missing animation target");
      const now = new Date().toISOString();
      output.push(MotionComponentSchema.parse({ ...timing, id:createId("c_"), projectId,
        name:t.name, style:trackAppearance(t,sx,sy), orderIndex:startOrder+i, createdAt:now, updatedAt:now }));
    }
  }
  return output;
}
