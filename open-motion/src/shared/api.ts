import { z } from "zod";
import { MotionComponentSchema, MotionProjectSchema } from "./motion/spec.js";
import { SkillSchema } from "./skill.js";

/* ----------------------------- Health ----------------------------- */
export const HealthResponseSchema = z.object({
  status: z.literal("ok"),
  version: z.string(),
  db: z.boolean(),
  provider: z.enum(["mock", "openai"]),
  toolCallSupported: z.boolean(),
  puppeteer: z.boolean(),
  ffmpeg: z.boolean(),
});
export type HealthResponse = z.infer<typeof HealthResponseSchema>;

/* ----------------------------- Templates ----------------------------- */
export const TemplateSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  description: z.string(),
  tags: z.array(z.string()).default([]),
  spec: z.unknown(),
  previewHtml: z.string().nullable().default(null),
  createdAt: z.string(),
});
export type Template = z.infer<typeof TemplateSchema>;

export const CreateProjectInputSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  templateId: z.string().optional(),
  artboard: z.object({
    width: z.number().int().min(64).max(4096),
    height: z.number().int().min(64).max(4096),
  }).optional(),
});

/* ----------------------------- Projects ----------------------------- */
export const ProjectResponseSchema = MotionProjectSchema.extend({
  spec: z.unknown(),
});
export type ProjectResponse = z.infer<typeof ProjectResponseSchema>;

/* ----------------------------- Chat / SSE ----------------------------- */
export const ChatRequestSchema = z.object({
  message: z.string().min(1),
  model: z.string().optional(),
  selectedComponentId: z.string().min(1).max(128).optional(),
  reviewedPlan: z.string().regex(/^[a-f0-9]{64}$/).optional(),
});

export interface ChatPlanPreview {
  revision: string;
  summary: string;
  steps: { description: string; tools: string[] }[];
}

export const PlanReceiptSchema = z.object({
  reviewed: z.boolean(),
  status: z.enum(["completed", "failed", "cancelled"]),
  specChanged: z.boolean(),
  steps: z.array(z.object({
    description: z.string(),
    status: z.enum(["completed", "failed", "cancelled", "skipped"]),
    results: z.array(z.string()),
  })),
});
export type PlanReceipt = z.infer<typeof PlanReceiptSchema>;

/** Typed SSE event frames for the chat stream. */
export const ChatEventSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("meta"), provider: z.string(), turnId: z.string().optional() }),
  z.object({ type: z.literal("token"), delta: z.string() }),
  z.object({ type: z.literal("thinking"), text: z.string(), analysis: z.string().default(""), constraints: z.array(z.string()).default([]), options: z.array(z.object({ approach: z.string(), tradeoffs: z.string() })).default([]), chosenApproach: z.string().default("") }),
  z.object({ type: z.literal("reasoning"), text: z.string() }),
  z.object({
    type: z.literal("plan"),
    steps: z.array(z.object({ tool: z.string(), description: z.string() })),
    summary: z.string(),
  }),
  z.object({
    type: z.literal("tool_call"),
    tool: z.string(),
    args: z.unknown(),
    callId: z.string(),
  }),
  z.object({
    type: z.literal("tool_result"),
    callId: z.string(),
    tool: z.string(),
    result: z.unknown(),
    summary: z.string(),
    // Whether the tool succeeded. Defaults to true for backward compat with
    // emitters that have not been updated; the orchestrator sets this
    // explicitly so the chat UI can flag failed tools visually.
    ok: z.boolean().default(true),
    // Whether the tool modified the project spec. The frontend uses this as
    // a fallback signal to refresh the spec when editorCommands may not
    // include refresh_canvas.
    specChanged: z.boolean().default(false),
  }),
  z.object({
    type: z.literal("spec_update"),
    components: z.array(MotionComponentSchema),
    project: MotionProjectSchema.optional(),
  }),
  z.object({
    type: z.literal("reflection"),
    text: z.string(),
    failedTools: z.array(z.string()).default([]),
    suggestion: z.string().optional(),
  }),
  z.object({
    type: z.literal("proactive_suggestion"),
    suggestions: z.array(z.object({
      title: z.string(),
      reason: z.string(),
      tool: z.string(),
      prompt: z.string(),
      kind: z.enum(["refine", "extend", "diversify", "interact", "sequence", "polish", "collaborate", "export", "inspect"]).default("refine"),
    })).default([]),
  }),
  z.object({
    type: z.literal("goal"),
    root: z.object({
      id: z.string(),
      label: z.string(),
      status: z.enum(["pending", "in_progress", "completed", "skipped"]),
      children: z.array(z.lazy(() => z.any())).default([]),
    }),
  }),
  z.object({
    type: z.literal("session_summary"),
    summary: z.object({
      headline: z.string(),
      intent: z.string(),
      actions: z.array(z.string()),
      outcomes: z.array(z.string()),
      metrics: z.object({
        toolCalls: z.number(),
        successes: z.number(),
        failures: z.number(),
        goalsTotal: z.number(),
        goalsCompleted: z.number(),
      }),
      nextSteps: z.array(z.string()),
    }),
  }),
  z.object({
    type: z.literal("done"),
    message: z.string(),
    tokensIn: z.number().default(0),
    tokensOut: z.number().default(0),
    // Agent self-assessed confidence in the turn's outcome on 0..1.
    // Derived from tool success ratio, success-reflection verdict, and
    // remaining iteration budget. Optional for backwards compatibility.
    confidence: z.number().min(0).max(1).optional(),
    planReceipt: PlanReceiptSchema.optional(),
  }),
  z.object({ type: z.literal("error"), message: z.string(), recoverable: z.boolean().default(true) }),
  z.object({
    type: z.literal("checkpoint"),
    checkpointId: z.string(),
    triggerTool: z.string(),
    componentCount: z.number(),
    label: z.string(),
  }),
  z.object({
    type: z.literal("hook_warning"),
    warnings: z.array(z.string()),
    tool: z.string(),
  }),
  z.object({
    type: z.literal("plan_progress"),
    actionId: z.string(),
    actionType: z.string(),
    description: z.string(),
    completed: z.number(),
    failed: z.number().optional(),
    total: z.number(),
  }),
  z.object({
    type: z.literal("plan_state"),
    planSummary: z.string(),
    currentActionIndex: z.number(),
    completed: z.number(),
    failed: z.number(),
    total: z.number(),
    cancelRequested: z.boolean(),
  }),
  z.object({
    type: z.literal("budget"),
    label: z.string(),
    consumed: z.number(),
    initial: z.number(),
    remaining: z.number(),
  }),
  z.object({
    type: z.literal("subagent_started"),
    goal: z.string(),
    toolCount: z.number(),
    maxIterations: z.number(),
  }),
  z.object({
    type: z.literal("subagent_completed"),
    goal: z.string(),
    allSucceeded: z.boolean(),
    specChanged: z.boolean(),
    durationMs: z.number(),
    iterationsUsed: z.number(),
    summary: z.string(),
  }),
  z.object({
    type: z.literal("editor_command"),
    command: z.string(),
    args: z.record(z.string(), z.unknown()).default({}),
  }),
  z.object({
    type: z.literal("parallel_tool_batch"),
    count: z.number(),
    tools: z.array(z.string()),
  }),
  z.object({
    type: z.literal("quality_report"),
    overall: z.number(),
    grade: z.string(),
    pass: z.boolean(),
    autofixCount: z.number(),
    dimensions: z.array(z.object({
      key: z.string(),
      score: z.number(),
      passed: z.boolean(),
      findingCount: z.number(),
    })),
    suggestedNext: z.array(z.string()),
  }),
]);
export type ChatEvent = z.infer<typeof ChatEventSchema>;

export const MessageSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  role: z.enum(["user", "assistant", "system", "tool"]),
  content: z.string().default(""),
  toolName: z.string().nullable().default(null),
  toolCalls: z.array(z.any()).optional(),
  toolCallId: z.string().nullable().optional(),
  planReceipt: PlanReceiptSchema.optional(),
  createdAt: z.string(),
});
export type Message = z.infer<typeof MessageSchema>;

/* ----------------------------- Export ----------------------------- */
export const ExportHtmlResponseSchema = z.object({
  html: z.string(),
  url: z.string(),
});
// The Agent and the export dialog use the same canvas size and sampling rate.
export function videoExportDefaults(tokens?: z.infer<typeof MotionProjectSchema>["tokens"]) {
  const even = (value:unknown, fallback:number) => {
    const n = Number(value);
    return Number.isFinite(n) && n>0 ? Math.min(4096,Math.max(64,Math.round(n/2)*2)) : fallback;
  };
  const fps = Number(tokens?.videoFps);
  return {
    width: even(tokens?.artboardWidth,640),
    height: even(tokens?.artboardHeight,360),
    fps: Number.isInteger(fps) && fps>0 && fps<=60 ? fps : 30,
  };
}

export const ExportVideoInputSchema = z.object({
  format: z.enum(["mp4", "gif", "webm"]).default("mp4"),
  fps: z.number().int().positive().max(60).default(30),
  width: z.number().int().positive().max(4096).default(640),
  height: z.number().int().positive().max(4096).default(360),
}).refine(v=>v.format!=="mp4" || (v.width%2===0 && v.height%2===0), "MP4 requires even dimensions");
export const ExportJobResponseSchema = z.object({
  jobId: z.string(),
  status: z.enum(["pending", "running", "done", "failed"]),
});
export const ExportJobStatusSchema = z.object({
  id: z.string(),
  projectId: z.string(),
  format: z.string(),
  status: z.enum(["pending", "running", "done", "failed"]),
  filePath: z.string().nullable(),
  error: z.string().nullable(),
  createdAt: z.string(),
  completedAt: z.string().nullable(),
});
export type ExportJobStatus = z.infer<typeof ExportJobStatusSchema>;

/* ----------------------------- Skills ----------------------------- */
export const CreateSkillInputSchema = z.object({
  projectId: z.string(),
  componentId: z.string().optional(),
  name: z.string(),
  description: z.string(),
  tags: z.array(z.string()).default([]),
});
export type CreateSkillInput = z.infer<typeof CreateSkillInputSchema>;
export const SkillSummarySchema = SkillSchema.pick({
  id: true,
  name: true,
  description: true,
  version: true,
  tags: true,
}).extend({ outputType: z.string().default("html") });
export type SkillSummary = z.infer<typeof SkillSummarySchema>;
