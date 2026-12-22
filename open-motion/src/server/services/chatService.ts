import { randomUUID } from "node:crypto";
import { composeStructuredPlan, planRevision, resolveSelectedLayer } from "../../agent/planExecutor.js";
import type { ChatEvent, ChatPlanPreview, PlanReceipt } from "@openmotion/shared";
import { HttpError } from "../middleware/error.js";
import { ensureProjectExists } from "./projectService.js";
import { getProjectSpec } from "../../db/repositories/projects.js";
import { listMessages, clearMessages, deleteHistory, type historySummary } from "../../db/repositories/messages.js";
import { clearMemory, clearConversationWindows } from "../../agent/memory/store.js";
import { orchestrate } from "../../agent/orchestrator.js";
import { getProvider, getProviderForModel } from "../../agent/provider/index.js";
import { runQualityPipeline } from "../../agent/qualityPipeline.js";

interface CollectedSummary {
  headline: string;
  intent: string;
  actions: string[];
  outcomes: string[];
  metrics: {
    toolCalls: number;
    successes: number;
    failures: number;
    goalsTotal: number;
    goalsCompleted: number;
  };
  nextSteps: string[];
}

export interface ChatResult {
  provider: string;
  message: string;
  toolCalls: { tool: string; args: unknown; callId: string }[];
  toolResults: { callId: string; tool: string; summary: string }[];
  tokensIn: number;
  tokensOut: number;
  spec: ReturnType<typeof getProjectSpec>;
  summary?: CollectedSummary;
  planReceipt?: PlanReceipt;
}

/** Resolve the provider, honouring a user-selected model when provided. */
export async function resolveProvider(model?: string) {
  if (model) {
    const specific = await getProviderForModel(model);
    if (specific) return specific;
  }
  return getProvider();
}

export function previewChatPlan(projectId: string, message: string, selectedComponentId?: string): ChatPlanPreview {
  ensureProjectExists(projectId);
  const spec = getProjectSpec(projectId);
  if (!spec) throw new HttpError(404, "Project not found");
  const selection = resolveSelectedLayer(message, spec, selectedComponentId);
  if (selection.requested && !selection.id) throw new HttpError(400, "Select a layer in this project and retry.");
  const plan = composeStructuredPlan(message, spec, selection.id);
  if (!plan.totalToolCalls) throw new HttpError(422, "This request needs an Agent conversation before it can become an executable plan.");
  return {
    revision: planRevision(message, spec, plan),
    summary: plan.summary,
    steps: plan.actions.map(({ description, toolCalls }) => ({ description, tools: toolCalls.map(({ tool }) => tool) })),
  };
}

export async function chat(
  projectId: string,
  message: string,
  onEvent?: (event: ChatEvent) => void,
  model?: string,
  signal?: AbortSignal,
  selectedComponentId?: string,
  reviewedPlan?: string,
): Promise<ChatResult> {
  const collected = {
    provider: "",
    text: "",
    toolCalls: [] as { tool: string; args: unknown; callId: string }[],
    toolResults: [] as { callId: string; tool: string; summary: string }[],
    tokensIn: 0,
    tokensOut: 0,
  };
  let finalMessage = "";
  let errored: string | null = null;
  let planReceipt: PlanReceipt | undefined;
  let sessionSummary: CollectedSummary | undefined;

  await chatStream(projectId, message, (providerName) => {
    collected.provider = providerName;
  }, (event) => {
    if (onEvent) onEvent(event);
    switch (event.type) {
      case "token":
        collected.text += event.delta;
        break;
      case "tool_call":
        collected.toolCalls.push({ tool: event.tool, args: event.args, callId: event.callId });
        break;
      case "tool_result":
        collected.toolResults.push({ callId: event.callId, tool: event.tool, summary: event.summary });
        break;
      case "session_summary":
        sessionSummary = event.summary;
        break;
      case "done":
        finalMessage = event.message;
        planReceipt = event.planReceipt;
        collected.tokensIn = event.tokensIn;
        collected.tokensOut = event.tokensOut;
        break;
      case "error":
        errored = event.message;
        break;
      default:
        break;
    }
  }, model, signal, selectedComponentId, reviewedPlan);

  if (errored) throw new HttpError(500, errored);

  return {
    provider: collected.provider,
    message: finalMessage || collected.text,
    toolCalls: collected.toolCalls,
    toolResults: collected.toolResults,
    tokensIn: collected.tokensIn,
    tokensOut: collected.tokensOut,
    spec: getProjectSpec(projectId),
    ...(planReceipt ? { planReceipt } : {}),
    ...(sessionSummary ? { summary: sessionSummary } : {}),
  };
}

// The opaque turn ID fences late stop requests from a newer turn in the same project.
const activeChatProjects = new Map<string, { turnId: string; controller: AbortController }>();

export function isChatActive(projectId: string): boolean {
  return activeChatProjects.has(projectId);
}

export function interruptChat(projectId: string, turnId: string): void {
  const active = activeChatProjects.get(projectId);
  if (!active || active.turnId !== turnId) throw new HttpError(409, "This turn is no longer active.");
  active.controller.abort();
}

export async function chatStream(
  projectId: string,
  message: string,
  onMeta: (providerName: string, turnId: string) => void,
  onEvent: (event: ChatEvent) => void,
  model?: string,
  signal?: AbortSignal,
  selectedComponentId?: string,
  reviewedPlan?: string,
): Promise<void> {
  ensureProjectExists(projectId);
  if (activeChatProjects.has(projectId)) throw new HttpError(409, "An Agent turn is already running for this project.");
  const turnId = randomUUID();
  const controller = new AbortController();
  const turnSignal = signal ? AbortSignal.any([signal, controller.signal]) : controller.signal;
  activeChatProjects.set(projectId, { turnId, controller });
  try {
    const provider = await resolveProvider(model);
    if (signal?.aborted) return;
    onMeta(provider.name, turnId);

    let hadSpecChange = false;
    let needsSnapshot = false;
    let terminalEvent: Extract<ChatEvent, { type: "done" | "error" }> | undefined;
    const wrappedEvent: (event: ChatEvent) => void = (event) => {
      if (event.type === "done" || event.type === "error") {
        terminalEvent = event;
        return;
      }
      if (event.type === "tool_result" && event.specChanged) {
        hadSpecChange = true;
        needsSnapshot = true;
      }
      if (event.type === "spec_update") needsSnapshot = false;
      onEvent(event);
    };

    await orchestrate({ projectId, userMessage: message, provider, model, signal: turnSignal, selectedComponentId, reviewedPlan, onEvent: wrappedEvent });

    // After orchestration completes, if the spec was mutated, run the quality
    // pipeline and emit a report so the frontend can render the grade.
    if (signal?.aborted) return;
    if (needsSnapshot) {
      const snapshot = getProjectSpec(projectId);
      if (snapshot) onEvent({ type: "spec_update", project: snapshot.project, components: snapshot.components });
    }
    if (controller.signal.aborted && !terminalEvent) {
      terminalEvent = { type: "done", message: "Turn stopped.", tokensIn: 0, tokensOut: 0 };
    }
    if (!turnSignal.aborted && hadSpecChange && terminalEvent?.type === "done") {
      const spec = getProjectSpec(projectId);
      if (spec && spec.components.length > 0) {
        try {
          const report = runQualityPipeline(spec.components);
          onEvent({
            type: "quality_report",
            overall: report.overall,
            grade: report.grade,
            pass: report.pass,
            autofixCount: report.autofixCount,
            dimensions: report.dimensions.map((d) => ({
              key: d.key,
              score: d.score,
              passed: d.passed,
              findingCount: d.findings.length,
            })),
            suggestedNext: report.suggestedNext,
          });
        } catch {
          // Quality pipeline failure should never break the chat stream.
        }
      }
    }
    onEvent(terminalEvent ?? { type: "error", message: "Agent ended without a result", recoverable: true });
  } finally {
    activeChatProjects.delete(projectId);
  }
}

export function listProjectMessages(projectId: string) {
  ensureProjectExists(projectId);
  return listMessages(projectId);
}

export function clearProjectMessages(projectId: string): void {
  ensureProjectExists(projectId);
  if (activeChatProjects.has(projectId)) throw new HttpError(409, "Stop the active turn first.");
  clearMessages(projectId);
  clearMemory(projectId);
}

export function clearHistory(expected:ReturnType<typeof historySummary>): void {
  if(activeChatProjects.size) throw new HttpError(409,"Stop active Agent turns before clearing history.");
  if(!deleteHistory(expected)) throw new HttpError(409,"History changed. Review it again before clearing.");
  clearConversationWindows();
}
