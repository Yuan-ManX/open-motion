import { useUiStore } from "../../store/uiStore.js";
import { useState, useRef, useEffect, useMemo, useCallback } from "react";
import { useChatStore, type GoalNode } from "../../store/chatStore.js";
import { useProjectStore } from "../../store/projectStore.js";
import type { ChatPlanPreview, MotionComponent } from "@openmotion/shared";
import { buildMotionDna, diffDna } from "../../motion/dna.js";
import * as api from "../../api/endpoints.js";
import { ModelSelector } from "./ModelSelector.js";
import { PromptLibrary } from "./PromptLibrary.js";
import { CHAT_EMPTY_STARTERS } from "./starters.js";
import { MotionPreview, type MotionPreviewData } from "../motion/MotionPreview.js";

/** Extract motion preview data from a tool result if it contains component data. */
function extractPreviewData(tool: string, result: unknown): MotionPreviewData | null {
  if (!result || typeof result !== "object") return null;
  const r = result as Record<string, unknown>;

  // Direct component field
  const comp = r.component as Record<string, unknown> | undefined;
  if (comp && (comp.keyframes || comp.durationMs || comp.easing)) {
    return {
      name: (comp.name as string) ?? tool,
      templateId: (comp.templateId as string) ?? undefined,
      durationMs: comp.durationMs as number | undefined,
      delayMs: comp.delayMs as number | undefined,
      easing: comp.easing as MotionPreviewData["easing"],
      keyframes: comp.keyframes as MotionPreviewData["keyframes"],
      iterationCount: comp.iterationCount as number | "infinite" | undefined,
      style: comp.style as Record<string, string | number> | undefined,
    };
  }

  // Components array (e.g., from apply_template)
  const components = r.components as Array<Record<string, unknown>> | undefined;
  if (components && components.length > 0) {
    const c = components[0];
    return {
      name: (c.name as string) ?? tool,
      templateId: (c.templateId as string) ?? undefined,
      durationMs: c.durationMs as number | undefined,
      delayMs: c.delayMs as number | undefined,
      easing: c.easing as MotionPreviewData["easing"],
      keyframes: c.keyframes as MotionPreviewData["keyframes"],
      iterationCount: c.iterationCount as number | "infinite" | undefined,
      style: c.style as Record<string, string | number> | undefined,
    };
  }

  // Contribution from collaboration (has componentDraft)
  const contributions = r.contributions as Array<Record<string, unknown>> | undefined;
  if (contributions && contributions.length > 0) {
    const draft = contributions[0].componentDraft as Record<string, unknown> | undefined;
    if (draft && (draft.keyframes || draft.durationMs)) {
      return {
        name: (draft.name as string) ?? "collaboration",
        durationMs: draft.durationMs as number | undefined,
        easing: draft.easing as MotionPreviewData["easing"],
        keyframes: draft.keyframes as MotionPreviewData["keyframes"],
      };
    }
  }

  return null;
}

/** Recursively count leaf goals by status for the progress badge. */
function countGoals(root: GoalNode): { total: number; done: number; active: number } {
  let total = 0;
  let done = 0;
  let active = 0;
  const walk = (g: GoalNode) => {
    if (g.children.length === 0) {
      total++;
      if (g.status === "completed" || g.status === "skipped") done++;
      else if (g.status === "in_progress") active++;
    } else {
      for (const c of g.children) walk(c);
    }
  };
  walk(root);
  return { total, done, active };
}

/** Render a goal node and its children as an indented tree. */
function GoalTreeNode({ goal, depth }: { goal: GoalNode; depth: number }) {
  const isLeaf = goal.children.length === 0;
  const icon =
    goal.status === "completed" ? "✓"
    : goal.status === "in_progress" ? "◉"
    : goal.status === "skipped" ? "–"
    : "○";
  const color =
    goal.status === "completed" ? "text-gray-600"
    : goal.status === "in_progress" ? "text-white"
    : goal.status === "skipped" ? "text-gray-700"
    : "text-gray-600";
  const labelColor =
    goal.status === "completed" ? "text-gray-600 line-through"
    : goal.status === "in_progress" ? "text-gray-100"
    : "text-gray-400";

  return (
    <div className={depth > 0 ? "ml-3 border-l border-edge pl-2" : ""}>
      <div className={`flex items-start gap-1.5 ${goal.status === "in_progress" ? "pulse-glow rounded px-1 -mx-1" : ""}`}>
        <span className={`${color} w-3 inline-block flex-shrink-0 ${goal.status === "in_progress" ? "animate-pulse" : ""} text-[10px] mt-0.5`}>
          {icon}
        </span>
        <div className="min-w-0 flex-1">
          {!isLeaf && depth > 0 && (
            <span className={`text-[10px] uppercase tracking-wide font-semibold ${labelColor}`}>
              {goal.label}
            </span>
          )}
          {isLeaf && (
            <span className={`text-[11px] ${labelColor} flex items-baseline gap-1`}>
              {goal.tool && (
                <span className={`font-mono text-[10px] ${goal.status === "completed" ? "text-gray-700" : "text-white"}`}>
                  {goal.tool}
                </span>
              )}
              <span>{goal.label}</span>
            </span>
          )}
          {!isLeaf && depth === 0 && (
            <span className={`text-xs font-semibold ${labelColor}`}>{goal.label}</span>
          )}
        </div>
      </div>
      {goal.children.map((c) => (
        <GoalTreeNode key={c.id} goal={c} depth={depth + 1} />
      ))}
    </div>
  );
}

/**
 * Generate context-aware suggestion chips based on the live project state.
 * When no project exists, suggestions are starter prompts that will
 * auto-create a project. When components exist, suggestions adapt to
 * the current easing, duration, and loop state.
 */
function buildSuggestions(components: MotionComponent[], hasProject: boolean): string[] {
  if (!hasProject) {
    return [
      "Create a bounce animation",
      "Add a fade-in layer",
      "Make a loading spinner",
      "Build a celebration effect",
    ];
  }
  if (components.length === 0) {
    return [
      "Add a bounce layer",
      "Use fade template",
      "Create a pulse animation",
      "Add a shimmer effect",
    ];
  }

  const first = components[0];
  const easingName = first.easing?.type === "preset" ? first.easing.name : first.easing?.type ?? "linear";
  const isBouncy = /bounce|elastic|back|spring/.test(easingName);
  const isLooping = first.iterationCount === "infinite" || (typeof first.iterationCount === "number" && first.iterationCount > 1);
  const isLong = first.durationMs > 1500;
  const isShort = first.durationMs < 500;

  // Rotating cross-disciplinary analysis prompts — cycle through the 15
  // original lenses so users can discover them organically.
  const analysisPrompts = [
    "Analyze the physics of the motion",
    "Analyze the cinema of the motion",
    "Analyze the astronomy of the motion",
    "Analyze the chemistry of the motion",
    "Analyze the musicology of the motion",
    "Analyze the linguistics of the motion",
    "Analyze the mythology of the motion",
    "Analyze the architecture of the motion",
    "Analyze the weather of the motion",
    "Analyze the botany of the motion",
  ];
  const analysisPick = analysisPrompts[Math.floor(Date.now() / 60000) % analysisPrompts.length];

  const suggestions: string[] = [];
  suggestions.push(isBouncy ? "Make it smoother" : "Make it bouncy");
  if (isLong) suggestions.push("Speed it up");
  else if (isShort) suggestions.push("Slow it down");
  else suggestions.push("Slower");
  if (!isLooping) suggestions.push("Loop forever");
  suggestions.push(components.length > 1 ? "Apply bouncy to all" : "Duplicate layer");
  suggestions.push(analysisPick);
  suggestions.push("Export HTML");
  return suggestions.slice(0, 6);
}

export function ChatPanel() {
  const projectId = useProjectStore((s) => s.projectId);
  const components = useProjectStore((s) => s.components);
  const selectedComponentId = useUiStore((s) => s.selectedComponentId);
  const selectedLayer = components.find(({ id }) => id === selectedComponentId);
  const loadProject = useProjectStore((s) => s.loadProject);
  const messages = useChatStore((s) => s.messages);
  const isStreaming = useChatStore((s) => s.isStreaming);
  const streamingTokens = useChatStore((s) => s.streamingTokens);
  const toolActivity = useChatStore((s) => s.toolActivity);
  const plan = useChatStore((s) => s.plan);
  const completedStepIndices = useChatStore((s) => s.completedStepIndices);
  const activeStepIndex = useChatStore((s) => s.activeStepIndex);
  const reasoningText = useChatStore((s) => s.reasoningText);
  const thinking = useChatStore((s) => s.thinking);
  const reflection = useChatStore((s) => s.reflection);
  const hookWarnings = useChatStore((s) => s.hookWarnings);
  const goal = useChatStore((s) => s.goal);
  const proactiveSuggestions = useChatStore((s) => s.proactiveSuggestions);
  const sessionSummary = useChatStore((s) => s.sessionSummary);
  const confidence = useChatStore((s) => s.confidence);
  const qualityReport = useChatStore((s) => s.qualityReport);
  const parallelBatches = useChatStore((s) => s.parallelBatches);
  const tokensIn = useChatStore((s) => s.tokensIn);
  const tokensOut = useChatStore((s) => s.tokensOut);
  const lastCheckpoint = useChatStore((s) => s.lastCheckpoint);
  const subagentActivity = useChatStore((s) => s.subagentActivity);
  const budgetRemaining = useChatStore((s) => s.budgetRemaining);
  const provider = useChatStore((s) => s.provider);
  const error = useChatStore((s) => s.error);
  const send = useChatStore((s) => s.send);
  const regenerate = useChatStore((s) => s.regenerate);
  const loadMessages = useChatStore((s) => s.loadMessages);
  const abort = useChatStore((s) => s.abort);
  const planProgress = useChatStore((s) => s.planProgress);

  // In structured-plan mode the backend emits authoritative completed/total
  // counts (plan_progress). Fall back to tool-name step matching for the
  // free-form ReAct path, which does not emit those events.
  const planDoneCount = planProgress
    ? planProgress.completed
    : completedStepIndices.length;
  const planTotalCount = planProgress
    ? planProgress.total
    : plan?.steps.length ?? 0;
  const planFailedCount = planProgress?.failed ?? 0;
  const planPct = planTotalCount > 0 ? (planDoneCount / planTotalCount) * 100 : 0;
  const isPlanStepDone = (i: number) =>
    planProgress ? i < planProgress.completed : completedStepIndices.includes(i);
  const isPlanStepActive = (i: number) =>
    planProgress ? i === planProgress.completed : activeStepIndex === i;

  const [input, setInput] = useState(() =>
    window.location.hash === "#demo=bounce" ? "Create a bounce in animation" : "",
  );
  const [reviewedTurnProject, setReviewedTurnProject] = useState<string | null>(null);
  const [reviewing, setReviewing] = useState(false);
  const [reviewError, setReviewError] = useState("");
  const [review, setReview] = useState<(ChatPlanPreview & {
    projectId: string;
    message: string;
    selectedComponentId?: string;
  }) | null>(null);
  const [expandedTools, setExpandedTools] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [dnaDiff, setDnaDiff] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [showPromptLibrary, setShowPromptLibrary] = useState(false);
  const dnaBeforeRef = useRef<string | null>(null);
  const wasStreamingRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const isNearBottomRef = useRef(true);
  const skipLoadRef = useRef(false);
  const lastUserTextRef = useRef<string | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  /** Auto-resize the textarea up to a max height, ChatGPT-style. */
  const autoResize = useCallback(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 140) + "px";
  }, []);

  /** Clear input and reset textarea height after sending. */
  const clearInput = useCallback(() => {
    setInput("");
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) el.style.height = "auto";
    });
  }, []);

  const suggestions = useMemo(() => buildSuggestions(components, !!projectId), [components, projectId]);

  const busy = isStreaming || creating || reviewing;

  /** Compute Motion DNA diff when streaming completes. */
  useEffect(() => {
    if (wasStreamingRef.current && !isStreaming) {
      const after = components.length > 0 ? buildMotionDna(components[0]) : "";
      const diff = dnaBeforeRef.current && after ? diffDna(dnaBeforeRef.current, after) : null;
      setDnaDiff(diff);
    }
    wasStreamingRef.current = isStreaming;
  }, [isStreaming, components]);

  const handleCopy = useCallback((id: string, text: string) => {
    navigator.clipboard.writeText(text).then(() => {
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    }).catch(() => {
      // Clipboard API may be unavailable in non-secure contexts.
    });
  }, []);

  const lastAssistantIndex = useMemo(() => {
    for (let i = messages.length - 1; i >= 0; i--) {
      if (messages[i].role === "assistant") return i;
    }
    return -1;
  }, [messages]);

  /** Load messages when project changes — skip for auto-created projects. */
  useEffect(() => {
    if (!projectId) return;
    if (skipLoadRef.current) {
      skipLoadRef.current = false;
      return;
    }
    loadMessages(projectId);
  }, [projectId, loadMessages]);

  /** Smart auto-scroll: only scroll to bottom if user is near bottom. */
  const handleScroll = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    isNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 100;
  }, []);

  useEffect(() => {
    if (isNearBottomRef.current) {
      scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
    }
  }, [messages, streamingTokens, toolActivity, plan, goal, sessionSummary, qualityReport]);

  /**
   * Send a message to the agent. If no project is loaded, auto-create one
   * first so the user can start chatting immediately — the "conversation as
   * cursor" principle means the agent should never require manual setup.
   */
  const submitText = useCallback(async (text: string) => {
    if (!text.trim() || isStreaming || creating) return;

    let pid = projectId;
    if (!pid) {
      setCreating(true);
      try {
        const p = await api.createProject({ name: "Untitled motion" });
        pid = p.id;
        skipLoadRef.current = true;
        await loadProject(p.id);
      } catch {
        setCreating(false);
        return;
      }
      setCreating(false);
    }
    if (!pid) return;
    lastUserTextRef.current = text.trim();
    dnaBeforeRef.current = components.length > 0 ? buildMotionDna(components[0]) : null;
    setDnaDiff(null);
    setReviewedTurnProject(null);
    send(pid, text.trim());
  }, [projectId, isStreaming, creating, components, loadProject, send]);

  const reviewDraft = async () => {
    const message = input.trim();
    if (!projectId || !message || busy) return;
    setReview(null);
    setReviewError("");
    setReviewing(true);
    const selectedId = selectedComponentId ?? undefined;
    try {
      const next = await api.previewChatPlan(projectId, message, selectedId);
      if (useProjectStore.getState().projectId === projectId) {
        setReview({ ...next, projectId, message, selectedComponentId: selectedId });
      }
    } catch (error) {
      if (useProjectStore.getState().projectId === projectId) {
        setReviewError(error instanceof Error ? error.message : "Could not build a plan.");
      }
    } finally {
      setReviewing(false);
    }
  };

  const runReviewedPlan = () => {
    if (!review || review.projectId !== projectId || busy) return;
    lastUserTextRef.current = review.message;
    setReviewedTurnProject(review.projectId);
    setReview(null);
    clearInput();
    send(review.projectId, review.message, review);
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!input.trim() || busy || review?.projectId === projectId) return;
    const text = input;
    clearInput();
    void submitText(text);
  };

  /** Enter to send, Shift+Enter for newline — standard chat textarea UX. */
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  /** Update input value and trigger auto-resize. */
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    setInput(e.target.value);
    setReview(null);
    setReviewError("");
    autoResize();
  };

  const handleSuggestion = (s: string) => {
    if (busy) return;
    void submitText(s);
  };

  const handleRetry = useCallback(() => {
    if (lastUserTextRef.current && projectId && !isStreaming) {
      if (reviewedTurnProject === projectId) {
        setInput(lastUserTextRef.current);
        textareaRef.current?.focus();
        return;
      }
      send(projectId, lastUserTextRef.current);
    }
  }, [projectId, isStreaming, reviewedTurnProject, send]);

  const toggleTool = (callId: string) => {
    setExpandedTools((prev) => {
      const next = new Set(prev);
      if (next.has(callId)) next.delete(callId);
      else next.add(callId);
      return next;
    });
  };

  /**
   * Auto-expand the currently running tool call so the user can follow
   * what the agent is doing without clicking. When a tool finishes we
   * leave it expanded if it was auto-opened (the user can collapse it).
   * Only the most recent running tool is auto-expanded to avoid noise
   * when several tools run in sequence.
   */
  useEffect(() => {
    if (!isStreaming) return;
    const running = toolActivity.filter((a) => !a.done);
    if (running.length === 0) return;
    const latestRunning = running[running.length - 1];
    if (!expandedTools.has(latestRunning.callId)) {
      setExpandedTools((prev) => new Set(prev).add(latestRunning.callId));
    }
  }, [toolActivity, isStreaming, expandedTools]);

  const placeholder = projectId
    ? (components.length > 0 ? "Describe a motion change…" : "Describe a motion to add…")
    : "Describe a motion to create…";

  return (
    <div className="flex flex-col h-full">
      {/* Messages */}
      <div ref={scrollRef} onScroll={handleScroll} className="flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {messages.length === 0 && !isStreaming && !creating && (
          <div className="py-8 px-1">
            <div className="text-center mb-5">
              <div className="w-10 h-10 mx-auto mb-3 rounded-full border border-edge flex items-center justify-center text-gray-600">
                {projectId ? (components.length > 0 ? "◈" : "+") : "◇"}
              </div>
              <p className="text-gray-300 text-sm font-medium">
                {projectId
                  ? components.length > 0
                    ? "Tell the agent what to change"
                    : "Describe a motion or pick a starter"
                  : "Describe a motion to begin"}
              </p>
              <p className="text-xs text-gray-600 mt-1">
                {projectId
                  ? components.length > 0
                    ? `${components[0].name} · ${components[0].durationMs}ms · ${components[0].easing?.type === "preset" ? components[0].easing.name : components[0].easing?.type ?? "—"} easing`
                    : "The agent will create your first layer"
                  : "The agent will set everything up for you"}
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {CHAT_EMPTY_STARTERS.map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => handleSuggestion(s.prompt)}
                  disabled={busy}
                  title={s.prompt}
                  className={`text-left p-3 rounded-lg border transition-all disabled:opacity-40 disabled:cursor-not-allowed hover:scale-[1.02] active:scale-[0.98] ${
                    s.showcase
                      ? "border-accent/40 bg-panel2 hover:border-accent hover:bg-panel2/80"
                      : "border-edge bg-panel2/40 hover:border-accent/60 hover:bg-panel2"
                  }`}
                >
                  <div className="flex items-center gap-1.5 mb-1">
                    <span className={`text-sm leading-none ${s.showcase ? "text-accent" : "text-gray-400"}`}>{s.icon}</span>
                    <span className={`text-[11px] font-semibold ${s.showcase ? "text-white" : "text-gray-300"}`}>{s.label}</span>
                    {s.showcase && (
                      <span className="ml-auto text-[8px] uppercase tracking-wider text-accent/80 border border-accent/30 rounded px-1 py-px">plan</span>
                    )}
                  </div>
                  <div className="text-[10px] text-gray-600 leading-snug">{s.hint}</div>
                </button>
              ))}
            </div>
          </div>
        )}

        {creating && (
          <div className="text-sm rounded-lg px-3 py-2 max-w-[90%] bg-panel2 text-gray-400 flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-white/60 animate-pulse" />
            <span className="w-1.5 h-1.5 rounded-full bg-white/60 animate-pulse" style={{ animationDelay: "0.15s" }} />
            <span className="w-1.5 h-1.5 rounded-full bg-white/60 animate-pulse" style={{ animationDelay: "0.3s" }} />
            <span className="ml-1">Creating project</span>
          </div>
        )}

        {messages.map((m, i) => {
          const isLastAssistant = i === lastAssistantIndex && m.role === "assistant";
          return (
            <div
              key={m.id}
              className={`fade-in-up text-sm rounded-lg px-3 py-2 max-w-[90%] group relative ${
                m.role === "user"
                  ? "bg-accent text-black ml-auto"
                  : "bg-panel2 text-gray-200"
              }`}
            >
              {m.content}
              {m.planReceipt && (
                <details className="mt-2 rounded-md border border-edge px-2.5 py-2 text-xs">
                  <summary className="cursor-pointer text-gray-300">
                    Plan {m.planReceipt.status} · {m.planReceipt.steps.filter((step) => step.status === "completed").length}/{m.planReceipt.steps.length} steps
                  </summary>
                  <ol className="mt-2 list-decimal space-y-2 pl-4">
                    {m.planReceipt.steps.map((step, index) => (
                      <li key={index}>
                        <span className="font-medium">{step.description}</span>
                        <span className="ml-2 text-gray-400">{step.status}</span>
                        {step.results.map((result, resultIndex) => (
                          <p key={resultIndex} className="mt-0.5 break-words text-gray-400">{result}</p>
                        ))}
                      </li>
                    ))}
                  </ol>
                </details>
              )}
              {m.role === "assistant" && m.content && (
                <div className="flex items-center gap-1 mt-1 opacity-0 group-hover:opacity-100 transition-opacity">
                  <button
                    onClick={() => handleCopy(m.id, m.content)}
                    className="text-[10px] text-gray-500 hover:text-accent px-1 py-0.5"
                    title="Copy to clipboard"
                    aria-label="Copy message"
                  >
                    {copiedId === m.id ? "✓ Copied" : "Copy"}
                  </button>
                  {isLastAssistant && !isStreaming && projectId && reviewedTurnProject !== projectId && !m.planReceipt?.reviewed && (
                    <button
                      onClick={() => {
                        dnaBeforeRef.current = components.length > 0 ? buildMotionDna(components[0]) : null;
                        setDnaDiff(null);
                        regenerate(projectId);
                      }}
                      className="text-[10px] text-gray-500 hover:text-accent px-1 py-0.5"
                      title="Regenerate response"
                      aria-label="Regenerate"
                    >
                      ↻ Regenerate
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Structured thinking trace */}
        {thinking && isStreaming && (
          <div className="fade-in-up text-xs bg-panel2/40 border border-edge rounded-lg px-3 py-2 max-w-[90%]">
            <div className="flex items-center gap-1.5 text-gray-500 mb-1">
              <span className="w-1 h-1 rounded-full bg-gray-500 animate-pulse" />
              <span className="text-[10px]">Thinking</span>
            </div>
            <p className="text-gray-400 line-clamp-2 mb-1">{thinking.analysis}</p>
            {thinking.constraints.length > 0 && (
              <div className="space-y-0.5 mb-1">
                {thinking.constraints.slice(0, 2).map((c, i) => (
                  <p key={i} className="text-[10px] text-gray-600 flex gap-1">
                    <span className="text-gray-700">!</span>
                    <span className="line-clamp-1">{c}</span>
                  </p>
                ))}
              </div>
            )}
            {thinking.options.length > 1 && (
              <p className="text-[10px] text-gray-600">
                <span className="text-gray-500">Chosen:</span> {thinking.chosenApproach}
              </p>
            )}
          </div>
        )}

        {/* Plan display */}
        {plan && isStreaming && (
          <div className="fade-in-up text-xs bg-panel2 border border-edge rounded-lg px-3 py-2.5 max-w-[90%]">
            <div className="flex items-center gap-1.5 text-white font-semibold mb-1.5">
              <span className="w-1 h-1 rounded-full bg-white animate-pulse" />
              <span>Plan</span>
              <span className="text-[10px] text-gray-600 ml-auto">
                {planDoneCount}/{planTotalCount}
                {planFailedCount > 0 ? ` · ${planFailedCount} failed` : ""}
              </span>
            </div>
            <p className="text-gray-400 mb-2">{plan.summary}</p>
            {/* Progress bar */}
            <div className="h-0.5 bg-edge rounded-full mb-2 overflow-hidden">
              <div
                className="h-full bg-white rounded-full transition-all duration-300"
                style={{ width: `${planPct}%` }}
              />
            </div>
            <ol className="space-y-1">
              {plan.steps.map((step, i) => {
                const isDone = isPlanStepDone(i);
                const isActive = isPlanStepActive(i);
                const icon = isDone ? "✓" : isActive ? "◉" : "○";
                const color = isDone ? "text-white" : isActive ? "text-white" : "text-gray-600";
                const textColor = isDone ? "text-gray-600 line-through" : isActive ? "text-gray-100" : "text-gray-500";
                return (
                  <li key={i} className={`flex gap-1.5 items-start ${textColor} ${isActive ? "pulse-glow rounded px-1 -mx-1" : ""}`}>
                    <span className={`${color} w-3 inline-block flex-shrink-0 ${isActive ? "animate-pulse" : ""}`}>{icon}</span>
                    <span className="min-w-0">
                      <span className={`font-mono ${isDone ? "text-gray-600" : "text-white"}`}>{step.tool}</span>
                      <span className={isDone ? "text-gray-600" : "text-gray-500"}> — {step.description}</span>
                    </span>
                  </li>
                );
              })}
            </ol>
          </div>
        )}

        {/* Goal tree — live intent decomposition with progress */}
        {goal && isStreaming && (() => {
          const { total, done } = countGoals(goal);
          return (
            <div className="fade-in-up text-xs bg-panel2/60 border border-edge rounded-lg px-3 py-2.5 max-w-[90%]">
              <div className="flex items-center gap-1.5 text-gray-300 mb-1.5">
                <span className="w-1 h-1 rounded-full bg-gray-400" />
                <span className="text-[10px] uppercase tracking-wide font-semibold">Goal</span>
                <span className="text-[10px] text-gray-600 ml-auto">
                  {done}/{total}
                </span>
              </div>
              <div className="h-0.5 bg-edge rounded-full mb-2 overflow-hidden">
                <div
                  className="h-full bg-gray-300 rounded-full transition-all duration-300"
                  style={{ width: `${total > 0 ? (done / total) * 100 : 0}%` }}
                />
              </div>
              <GoalTreeNode goal={goal} depth={0} />
            </div>
          );
        })()}

        {/* Reasoning trace */}
        {reasoningText && isStreaming && (
          <div className="text-xs bg-panel2/50 border border-edge rounded-lg px-3 py-2 max-w-[90%]">
            <div className="flex items-center gap-1.5 text-gray-500 mb-1">
              <span className="text-[10px]">Thinking</span>
            </div>
            <p className="text-gray-500 italic line-clamp-3">{reasoningText}</p>
          </div>
        )}

        {/* Self-reflection on failures */}
        {reflection && isStreaming && (
          <div className="text-xs bg-panel2 border border-edge rounded-lg px-3 py-2 max-w-[90%]">
            <div className="flex items-center gap-1.5 text-gray-400 mb-1">
              <span className="text-[10px]">Self-Reflection</span>
              {reflection.failedTools.length > 0 && (
                <span className="text-[9px] text-red-400 font-mono">{reflection.failedTools.join(", ")}</span>
              )}
            </div>
            <p className="text-gray-400 line-clamp-3">{reflection.text}</p>
            {reflection.suggestion && (
              <p className="text-gray-500 mt-1 text-[10px]">→ {reflection.suggestion}</p>
            )}
          </div>
        )}

        {/* Guardrail warnings surfaced by the agent's hooks */}
        {hookWarnings.length > 0 && isStreaming && (
          <div className="text-xs bg-panel2 border border-amber-700/40 rounded-lg px-3 py-2 max-w-[90%]">
            <div className="flex items-center gap-1.5 text-amber-400/90 mb-1">
              <span className="text-[10px] uppercase tracking-wide">Guardrail</span>
            </div>
            {hookWarnings.map((w, i) => (
              <div key={i} className="mb-1 last:mb-0">
                <span className="text-gray-500 font-mono text-[9px]">{w.tool}</span>
                {w.warnings.map((msg, j) => (
                  <p key={j} className="text-gray-400">{msg}</p>
                ))}
              </div>
            ))}
          </div>
        )}

        {/* Tool activity */}
        {toolActivity.map((a) => {
          const expanded = expandedTools.has(a.callId);
          const isAnalysis = a.tool === "analyze_motion" && a.done && a.ok && a.result;
          const analysisData = isAnalysis ? (a.result as { insights?: Array<{ severity: string; category: string; message: string }>; score?: number }) : null;
          const failed = a.done && !a.ok;
          const previewData = a.done && a.ok ? extractPreviewData(a.tool, a.result) : null;
          return (
            <div
              key={a.callId}
              className={`fade-in-up text-xs bg-panel2 border rounded-lg px-3 py-2 max-w-[90%] ${
                failed ? "border-red-900/70" : "border-edge"
              }`}
            >
              <button
                onClick={() => toggleTool(a.callId)}
                className="flex items-center gap-1.5 w-full text-left"
              >
                <span
                  className="text-gray-600 text-[10px] transition-transform"
                  style={{ transform: expanded ? "rotate(90deg)" : "rotate(0deg)" }}
                >
                  ▶
                </span>
                <span className={`font-mono ${failed ? "text-red-300" : "text-white"}`}>{a.tool}</span>
                {a.done ? (
                  <span className={`ml-1 text-[10px] ${failed ? "text-red-400" : "text-white"}`}>
                    {failed ? "✗" : "✓"}
                  </span>
                ) : (
                  <span className="text-gray-500 ml-1 text-[10px] animate-pulse">running</span>
                )}
              </button>
              {expanded && a.args != null && (
                <pre className="mt-1.5 text-[10px] text-gray-500 bg-black/30 rounded p-1.5 overflow-x-auto">
                  {JSON.stringify(a.args, null, 2)}
                </pre>
              )}
              {a.summary && (
                <p className={`mt-1 ${failed ? "text-red-300" : "text-gray-400"}`}>{a.summary}</p>
              )}
              {analysisData && analysisData.insights && (
                <div className="mt-2 space-y-1">
                  {analysisData.score != null && (
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] text-gray-600">Score</span>
                      <span className="text-xs font-mono text-white">{analysisData.score}/100</span>
                    </div>
                  )}
                  {analysisData.insights.map((ins, idx) => (
                    <div key={idx} className="flex gap-1.5 items-start">
                      <span className={`text-[10px] mt-0.5 ${
                        ins.severity === "critical" ? "text-red-400"
                        : ins.severity === "warning" ? "text-gray-300"
                        : "text-gray-600"
                      }`}>
                        {ins.severity === "critical" ? "●" : ins.severity === "warning" ? "○" : "·"}
                      </span>
                      <span className="text-gray-500 flex-1">{ins.message}</span>
                    </div>
                  ))}
                </div>
              )}
              {previewData && (
                <div className="mt-2 flex items-center gap-3 p-2 bg-black/20 rounded-lg">
                  <MotionPreview data={previewData} size={72} showLabel={true} />
                  <div className="flex-1 text-[10px] text-gray-500">
                    <div className="text-gray-400 font-medium">Live Preview</div>
                    <div className="mt-0.5">
                      {previewData.durationMs ?? 800}ms
                      {previewData.easing?.name ? ` · ${previewData.easing.name}` : ""}
                      {previewData.keyframes ? ` · ${previewData.keyframes.length} keyframes` : ""}
                    </div>
                  </div>
                </div>
              )}
            </div>
          );
        })}

        {/* Checkpoint capture indicator — shows when the orchestrator
            snapshots the spec before a mutating tool, so the user knows
            a rollback target exists. */}
        {lastCheckpoint && isStreaming && (
          <div className="fade-in-up text-[10px] text-gray-500 bg-panel2/40 border border-edge rounded-lg px-2.5 py-1.5 max-w-[90%] flex items-center gap-1.5">
            <span className="text-gray-400">◉</span>
            <span className="font-mono text-gray-400">{lastCheckpoint.triggerTool}</span>
            <span className="text-gray-600">·</span>
            <span>snapshot captured</span>
            <span className="text-gray-700 font-mono ml-auto">{lastCheckpoint.componentCount} comps</span>
          </div>
        )}

        {/* Subagent delegation — shows when the orchestrator delegates a
            sub-goal to a parallel subagent. Renders running and completed
            delegations so the user can follow the decomposition. */}
        {subagentActivity.length > 0 && isStreaming && (
          <div className="fade-in-up text-xs bg-panel2/40 border border-edge rounded-lg px-3 py-2 max-w-[90%] space-y-1">
            <div className="flex items-center gap-1.5 text-gray-500">
              <span className="text-[10px] uppercase tracking-wide font-semibold">Delegated</span>
            </div>
            {subagentActivity.map((sa, i) => (
              <div key={i} className="flex items-center gap-1.5 text-[11px]">
                <span className={sa.status === "running" ? "text-white animate-pulse" : sa.allSucceeded ? "text-gray-300" : "text-red-300"}>
                  {sa.status === "running" ? "◉" : sa.allSucceeded ? "✓" : "✗"}
                </span>
                <span className={sa.status === "running" ? "text-gray-200" : "text-gray-500"}>{sa.goal}</span>
                {sa.status === "done" && sa.durationMs != null && (
                  <span className="text-gray-700 font-mono ml-auto">{Math.round(sa.durationMs)}ms</span>
                )}
                {sa.status === "running" && (
                  <span className="text-gray-600 font-mono ml-auto">{sa.toolCount} tools</span>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Iteration budget — shows how much agency budget remains for
            the current turn. Rendered as a thin progress bar so the user
            can gauge how much more work the agent can do. */}
        {budgetRemaining && isStreaming && budgetRemaining.initial > 0 && (
          <div className="fade-in-up text-[10px] text-gray-500 max-w-[90%]">
            <div className="flex items-center gap-1.5 mb-0.5">
              <span className="uppercase tracking-wide font-semibold">{budgetRemaining.label}</span>
              <span className="font-mono text-gray-400">
                {budgetRemaining.consumed}/{budgetRemaining.initial}
              </span>
              <span className="text-gray-700">·</span>
              <span className="font-mono text-gray-600">{budgetRemaining.remaining} left</span>
            </div>
            <div className="h-0.5 bg-edge rounded-full overflow-hidden">
              <div
                className="h-full bg-gray-400 rounded-full transition-all duration-300"
                style={{ width: `${(budgetRemaining.consumed / budgetRemaining.initial) * 100}%` }}
              />
            </div>
          </div>
        )}

        {/* Streaming tokens */}
        {isStreaming && streamingTokens && (
          <div className="text-sm rounded-lg px-3 py-2 max-w-[90%] bg-panel2 text-gray-200">
            {streamingTokens}
            <span className="inline-block w-1.5 h-3.5 ml-0.5 bg-white/70 align-middle animate-pulse" />
          </div>
        )}

        {/* Thinking indicator */}
        {isStreaming && !streamingTokens && toolActivity.length === 0 && !plan && (
          <div className="text-sm rounded-lg px-3 py-2 max-w-[90%] bg-panel2 text-gray-400 flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-white/60 animate-pulse" />
            <span className="w-1.5 h-1.5 rounded-full bg-white/60 animate-pulse" style={{ animationDelay: "0.15s" }} />
            <span className="w-1.5 h-1.5 rounded-full bg-white/60 animate-pulse" style={{ animationDelay: "0.3s" }} />
            <span className="ml-1">thinking</span>
            {provider === "mock" && (
              <span className="ml-2 text-[10px] uppercase tracking-wider text-gray-500 border border-gray-700 rounded px-1 py-0.5">sim</span>
            )}
          </div>
        )}

        {/* Error with retry */}
        {error && (
          <div className="text-xs text-red-400 bg-red-950/40 border border-red-900 rounded-lg px-3 py-2 flex items-center justify-between gap-2">
            <span className="flex-1">{error}</span>
            {lastUserTextRef.current && projectId && !isStreaming && (
              <button
                onClick={handleRetry}
                className="text-red-300 hover:text-white underline flex-shrink-0"
              >
                Retry
              </button>
            )}
          </div>
        )}
      </div>

      {/* DNA diff badge */}
      {dnaDiff && (
        <div className="px-4 py-1.5 border-t border-edge bg-panel2/50">
          <span className="text-[10px] text-gray-500 mr-1">DNA change:</span>
          <span className="text-[10px] font-mono text-white">{dnaDiff}</span>
        </div>
      )}

      {/* Session summary — shown after the agent completes a tool-using turn */}
      {sessionSummary && !isStreaming && (
        <div className="px-4 py-2.5 border-t border-edge bg-panel2/30">
          <div className="flex items-center gap-1.5 mb-1.5">
            <span className="text-[10px] text-gray-500 uppercase tracking-wide">Session recap</span>
            <span className="text-[9px] text-gray-700 font-mono">
              {sessionSummary.metrics.successes}/{sessionSummary.metrics.toolCalls} ok
              {sessionSummary.metrics.goalsTotal > 0 && ` · ${sessionSummary.metrics.goalsCompleted}/${sessionSummary.metrics.goalsTotal} goals`}
            </span>
            {confidence !== null && (
              <span
                className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${
                  confidence >= 0.8
                    ? "border-white/60 text-white"
                    : confidence >= 0.5
                    ? "border-gray-500 text-gray-300"
                    : "border-gray-700 text-gray-500"
                }`}
                title={`Agent confidence: ${Math.round(confidence * 100)}%`}
              >
                {Math.round(confidence * 100)}% conf
              </span>
            )}
            {qualityReport && (
              <span
                className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${
                  qualityReport.pass
                    ? "border-emerald-500/50 text-emerald-300"
                    : "border-amber-500/50 text-amber-300"
                }`}
                title={`Quality: ${qualityReport.overall}/100 (${qualityReport.grade}) · ${qualityReport.autofixCount} findings · ${qualityReport.dimensions.map((d) => `${d.key}:${d.score}`).join(" ")}`}
              >
                {qualityReport.grade} {qualityReport.overall}
              </span>
            )}
            {(tokensIn > 0 || tokensOut > 0) && (
              <span
                className="text-[9px] font-mono px-1.5 py-0.5 rounded border border-gray-600 text-gray-300"
                title={`Token usage — input: ${tokensIn}, output: ${tokensOut}`}
              >
                ↑{tokensIn} ↓{tokensOut}
              </span>
            )}
            {parallelBatches.filter((b) => b.count > 1).length > 0 && (
              <span
                className="text-[9px] font-mono px-1.5 py-0.5 rounded border border-white/40 text-white"
                title={`Parallel tool batches: ${parallelBatches
                  .filter((b) => b.count > 1)
                  .map((b) => `${b.count}x (${b.tools.join(", ")})`)
                  .join(" · ")}`}
              >
                {Math.max(...parallelBatches.map((b) => b.count))}x parallel
              </span>
            )}
          </div>
          <p className="text-[11px] text-gray-200 font-medium mb-1">{sessionSummary.headline}</p>
          {sessionSummary.outcomes.length > 0 && (
            <ul className="text-[10px] text-gray-400 space-y-0.5 mb-1.5">
              {sessionSummary.outcomes.slice(0, 3).map((o, i) => (
                <li key={i} className="flex gap-1">
                  <span className="text-gray-600">·</span>
                  <span>{o}</span>
                </li>
              ))}
            </ul>
          )}
          {sessionSummary.nextSteps.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-1.5">
              {sessionSummary.nextSteps.slice(0, 3).map((step, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => handleSuggestion(step)}
                  className="text-[10px] px-2 py-0.5 rounded-full bg-panel2 border border-edge text-gray-400 hover:bg-panel1 hover:text-gray-200 transition-colors"
                >
                  {step}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Proactive next-step suggestions from the orchestrator.
          Shown both during streaming and after the turn completes —
          they are most useful right after the agent finishes, when the
          user is deciding what to do next. Cleared on the next send. */}
      {proactiveSuggestions.length > 0 && (
        <div className="px-4 py-2 border-t border-edge bg-panel2/40">
          <div className="flex items-center gap-1.5 mb-1.5">
            <span className="text-[10px] text-gray-500">Next steps</span>
            <span className="text-[9px] text-gray-700">click to send</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {proactiveSuggestions.map((s, i) => {
              const kindClass =
                s.kind === "interact" ? "border-white/40 text-white"
                : s.kind === "diversify" ? "border-gray-400 text-gray-200"
                : s.kind === "sequence" ? "border-gray-500 text-gray-300"
                : s.kind === "polish" ? "border-gray-600 text-gray-400"
                : s.kind === "extend" ? "border-gray-300 text-gray-200"
                : s.kind === "collaborate" ? "border-purple-400/60 text-purple-200"
                : s.kind === "export" ? "border-emerald-400/60 text-emerald-200"
                : s.kind === "inspect" ? "border-sky-400/60 text-sky-200"
                : "border-edge text-gray-400";
              const kindPrefix =
                s.kind === "collaborate" ? "◇ "
                : s.kind === "export" ? "↗ "
                : s.kind === "inspect" ? "◎ "
                : s.kind === "interact" ? "↻ "
                : s.kind === "diversify" ? "✦ "
                : s.kind === "sequence" ? "↠ "
                : s.kind === "polish" ? "✧ "
                : s.kind === "extend" ? "+ "
                : "";
              return (
                <button
                  key={`${s.tool}-${i}`}
                  type="button"
                  onClick={() => handleSuggestion(s.prompt)}
                  title={s.reason}
                  className={`text-[11px] px-2.5 py-1 rounded-full bg-panel2 border ${kindClass} hover:bg-panel1 hover:scale-[1.03] active:scale-[0.97] transition-all`}
                >
                  {kindPrefix}{s.title}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Input form — ChatGPT-style unified input container */}
      <form onSubmit={handleSubmit} className="p-3 border-t border-edge relative">
        {/* Prompt Library overlay */}
        {showPromptLibrary && (
          <PromptLibrary
            onPick={(p) => {
              setInput(p);
              textareaRef.current?.focus();
            }}
            onClose={() => setShowPromptLibrary(false)}
          />
        )}
        {/* Suggestion chips above the input — shown once a conversation exists,
            since the empty-state gallery covers first-run onboarding. */}
        {messages.length > 0 && (
          <div className="flex gap-1 mb-2 flex-wrap">
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => handleSuggestion(s)}
                disabled={busy}
                className="text-[11px] px-2 py-1 rounded-full bg-panel2 border border-edge text-gray-400 hover:text-accent hover:border-accent hover:scale-[1.03] active:scale-[0.97] disabled:opacity-30 disabled:cursor-not-allowed transition-all"
              >
                {s}
              </button>
            ))}
          </div>
        )}
        {reviewError && <p role="alert" className="px-2 pb-2 text-xs text-amber-300">{reviewError}</p>}
        {review && review.projectId === projectId && (
          <section aria-label="Agent plan review" className="mb-2 rounded-lg border border-edge bg-panel2 p-3 text-xs">
            <p className="mb-2 font-medium text-white">Review plan</p>
            {review.selectedComponentId && (
              <p className="mb-2 truncate text-gray-400">
                Selection at review: {components.find((layer) => layer.id === review.selectedComponentId)?.name ?? "Layer removed"}
              </p>
            )}
            <ol className="mb-3 list-decimal space-y-1 pl-4 text-gray-300">
              {review.steps.map((step, index) => <li key={index}>{step.description}</li>)}
            </ol>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReview(null)} className="px-2 py-1 text-gray-400">Dismiss</button>
              <button type="button" disabled={busy} onClick={runReviewedPlan} className="rounded bg-accent px-2 py-1 text-black">Run plan</button>
            </div>
          </section>
        )}
        {/* Unified input box — textarea + model selector + send button */}
        <div className="bg-panel2 border border-edge rounded-xl focus-within:border-accent focus-within:ring-1 focus-within:ring-accent/20 transition-all">
          {selectedLayer && (
            <div className="truncate px-3 pt-2 text-[11px] text-gray-400" title={selectedLayer.name}>
              {selectedLayer.name} · Refer to it as “the selected layer”
            </div>
          )}
          <textarea
            ref={textareaRef}
            value={input}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            disabled={busy}
            rows={1}
            className="w-full bg-transparent px-3 pt-2.5 pb-1 text-sm text-gray-100 placeholder-gray-600 focus:outline-none disabled:opacity-50 resize-none overflow-hidden"
            style={{ maxHeight: "140px" }}
          />
          {/* Bottom bar: prompt library toggle + model selector (left) + send button (right) */}
          <div className="flex items-center justify-between px-2 pb-2 gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowPromptLibrary(!showPromptLibrary)}
                className={`w-7 h-7 flex items-center justify-center rounded-lg border transition-all ${
                  showPromptLibrary
                    ? "border-accent bg-accent/10 text-accent"
                    : "border-edge text-gray-500 hover:text-gray-300 hover:bg-panel1"
                }`}
                title="Prompt library"
                aria-label="Toggle prompt library"
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 18h6" />
                  <path d="M10 22h4" />
                  <path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14" />
                </svg>
              </button>
              <ModelSelector />
              {projectId && (
                <button
                  type="button"
                  onClick={() => void reviewDraft()}
                  disabled={busy || !input.trim()}
                  className="rounded border border-edge px-2 py-1 text-xs text-gray-300 disabled:opacity-40"
                >
                  {reviewing ? "Planning…" : "Review"}
                </button>
              )}
            </div>
            {isStreaming ? (
              <button
                type="button"
                onClick={abort}
                className="px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-500 text-white text-xs font-medium transition-colors"
              >
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim() || busy || review?.projectId === projectId}
                className="px-4 py-1.5 rounded-lg bg-accent hover:bg-accent2 disabled:opacity-40 disabled:cursor-not-allowed text-black text-xs font-medium transition-colors"
              >
                {creating ? "…" : "Send"}
              </button>
            )}
          </div>
        </div>
      </form>
    </div>
  );
}
