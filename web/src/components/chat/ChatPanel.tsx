import { poseCommand } from "../../motion/pose.js";
import { AgentSelection } from "./AgentSelection.js";
import { curveCommand } from "../../motion/curves.js";
import { FramePrompt, previewFrameCommand } from "./FramePrompt.js";
import { beginEdit, selectMask, directScene, selectPose, stopRequest, useSceneEdit, type Source } from "../../store/sceneEdit.js";
import { getSelectedModel } from "./ModelSelector.js";
import { ScenePoster } from "./ScenePoster.js";
import { clips } from "../canvas/CanvasEmptyState.js";
import { useLinkedTrack, useSceneTarget, useInlineSource } from "../layout/SceneContext.js";
import { useT } from "../../i18n/locale.js";
import { useModelJobs } from "../../store/modelJobs.js";
import { addMotionScene, openSpatial } from "./videoSession.js";
import { openVideo, openVideoScene } from "./VideoStudio.js";
import { openDraft } from "./DraftStudio.js";
import { useUiStore } from "../../store/uiStore.js";
import { useState, useRef, useEffect, useMemo, useCallback, useLayoutEffect } from "react";
import { QUEUE_LIMIT, useChatStore, type GoalNode } from "../../store/chatStore.js";
import { ensureCanvasProject, useFrameCue, useProjectStore } from "../../store/projectStore.js";
import { requestedPreset } from "../timeline/timingLibrary.js";
import { effectNames, isTrackTimingPrompt, posterFromPrompt, type ChatPlanPreview, type MotionComponent } from "@openmotion/shared";
import { buildMotionDna, diffDna } from "../../motion/dna.js";
import * as api from "../../api/endpoints.js";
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

  const suggestions: string[] = [];
  suggestions.push(isBouncy ? "Make it smoother" : "Make it bouncy");
  if (isLong) suggestions.push("Speed it up");
  else if (isShort) suggestions.push("Slow it down");
  else suggestions.push("Slower");
  if (!isLooping) suggestions.push("Loop forever");
  suggestions.push(components.length > 1 ? "Apply bouncy to all" : "Duplicate layer");
  suggestions.push("Export HTML");
  return suggestions.slice(0, 6);
}

export function ChatPanel({ visible }: { visible: boolean }) {
  const tr = useT();
  const projectId = useProjectStore((s) => s.projectId);
  const modelJob=useModelJobs(s=>projectId?s.items[projectId]?.[0]:undefined);
  const sceneTarget=useSceneTarget();
  const linked=useLinkedTrack();
  const source=useInlineSource();
  const inline=useSceneEdit(s=>s.edit);
  const [direction, setDirection]=useState("");
  const shot=inline?.script.scenes[inline.index];
  const effectTarget=inline?.maskIndex!==undefined && shot?.effects?.[inline.maskIndex];
  const poseTarget=inline?.selection && shot?.kind==="motion" ? shot.tracks[inline.selection.track] : undefined;
  const directions=useRef(new Map<string,string>());
  const activeScope=inline?.maskIndex!==undefined ? inline.index+"-fx-"+inline.maskIndex : inline?.selection ? [inline.index,inline.selection.track,poseTarget?.name,
    inline.wholeLayer?"layer":inline.selection.pose].join("-") : "scene-"+(inline?.index??0);
  useLayoutEffect(()=>{
    if(!inline)directions.current.clear();
    setDirection(directions.current.get(activeScope)??"");
  },[activeScope,!!inline]);
  function updateDirection(text:string,scope=activeScope) {
    directions.current.set(scope,text);
    setDirection(text);
  }
  function startDirection(target: Source, text=""){
    if(!beginEdit(target))return;
    updateDirection(text,"scene-"+target.index);
    requestAnimationFrame(()=>document.querySelector<HTMLTextAreaElement>(".scene-composer textarea")?.focus({preventScroll:true}));
  }
  const previewName=useUiStore(s => s.studyPreview);
  const example=clips.find(clip=>clip.title===previewName);
  const sceneCount=sceneTarget?.scenes.length??0;
  const components = useProjectStore((s) => s.components);
  const selectedComponentId = useUiStore((s) => s.selectedComponentId);
  const unlockedCount = useUiStore(s=>[...s.selectedIds].filter(id=>!s.lockedIds.has(id)).length);
  const hasCue=useFrameCue(s=>!!s.cue);
  const selectedLayer = components.find(({ id }) => id === selectedComponentId);
  const loading = useProjectStore(s => s.loading || s.historyBusy);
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
  const interrupt = useChatStore(s => s.interrupt);
  const interrupting = useChatStore(s => s.interrupting);
  const turnId = useChatStore(s => s.turnId);
  const pending = useChatStore(s => s.pending);
  const paused = useChatStore(s => s.paused);
  const enqueue = useChatStore(s => s.enqueue);
  const removePending = useChatStore(s => s.removePending);
  const runNext = useChatStore(s => s.runNext);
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
    if (!el?.clientWidth) return;
    el.style.height = "auto";
    if (!el.value) return;
    el.style.minHeight = "0";
    el.style.height = Math.min(el.scrollHeight, 140) + "px";
    el.style.removeProperty("min-height");
  }, []);

  /** Clear input and reset textarea height after sending. */
  const clearInput = useCallback(() => {
    setInput("");
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (el) el.style.height = "auto";
    });
  }, []);

  useLayoutEffect(() => {
    if (visible) autoResize();
  }, [input, visible, autoResize]);
  const suggestions = useMemo(() => {
    if (!selectedLayer) return buildSuggestions(components, !!projectId).map(prompt => ({ label: prompt, prompt }));
    const ms = selectedLayer.durationMs;
    const duration = Math.max(100, Math.round(ms * (ms > 800 ? .75 : 1.25)));
    const bounce = selectedLayer.easing.type === "preset" && selectedLayer.easing.name === "bounce";
    const easing = bounce ? "Smooth" : "Bounce";
    return [
      { label: `${duration}ms`, prompt: `Set the selected layer duration to ${duration}ms` },
      { label: easing, prompt: `Apply ${easing.toLowerCase()} easing to the selected layer` },
      { label: "Neon glow", prompt: "Apply neon glow shader to the selected layer" },
    ];
  }, [components, projectId, selectedLayer]);

  const busy = isStreaming || creating || reviewing || loading;
  const starting = !messages.length && !isStreaming && !creating;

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
    setReview(null);
    setReviewError("");
    setReviewedTurnProject(null);
    setDnaDiff(null);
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
        skipLoadRef.current = true;
        pid = await ensureCanvasProject();
      } catch {
        skipLoadRef.current = false;
        setInput(text);
        useProjectStore.setState({historyError:tr("Could not create project.")});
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
  }, [projectId, isStreaming, creating, components, tr, send]);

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

  const queueFull = pending.length >= QUEUE_LIMIT;
  const dispatchPending = (mode: "steer" | "follow") => {
    if (namedPreset || !enqueue(input, mode)) return;
    clearInput();
    textareaRef.current?.focus();
  };

  useEffect(() => {
    const latest = messages.at(-1);
    if (latest?.role === "user") lastUserTextRef.current = latest.content;
    if (!messages.length) lastUserTextRef.current = null;
  }, [messages]);

  const namedPreset=requestedPreset(input);
  const trackSelection=unlockedCount>=2 && unlockedCount<=32;
  const trackRequest=trackSelection && isTrackTimingPrompt(input);
  function previewTimingRequest() {
    if (trackSelection && !busy) useUiStore.setState({isPlaying:false, trackTimingPrompt:input.trim()});
  }
  const compareMotion=projectId && components.length>0 &&
    /reduced?[ -]motion|减少动态效果|减弱动态效果|静帧对比|静帧预览|動きを減らす|視差効果を減らす|동작 줄이기|모션 줄이기|reducir (?:el )?movimiento|movimiento reducido/i.test(input);
  const sceneRequest=input.match(/(?:\b(?:scene|escena)\s*#?\s*|(?:シーン|장면|分镜)\s*)([1-8])(?!\d)|第\s*([1-8])\s*(?:个)?(?:分镜|镜头|幕|场景)/i);
  const sceneNumber=Number(sceneRequest?.[1] || sceneRequest?.[2]);
  const targetScene=sceneNumber<=sceneCount ? sceneNumber : null;
  const spatialRequest=/\b3d\b|三维|立体分镜|3d动画|3d模型/i.test(input);
  const appendMotion=sceneTarget && sceneCount<8 && /^(?:\+\s*motion|add motion|新增动效|添加动效|モーションを追加|모션 추가|añadir movimiento)\s*[:：]\s*(.+)$/iu.exec(input.trim());
  const videoRequest=targetScene || spatialRequest || /v[ií]deo|動画|映像|영상|동영상|影片|视频|分镜|短片|mp4|(?:^|\n)(?:code|chart|代码|图表)[:：]/i.test(input);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if (hasCue || !input.trim() || busy || review?.projectId === projectId) return;
    if (selectedLayer && !isStreaming && previewFrameCommand(selectedLayer,input))return;
    if (namedPreset) return previewTimingRequest();
    if(appendMotion && sceneTarget)return addMotionScene(sceneTarget.index,appendMotion[1],clearInput);
    const text = input;
    clearInput();
    void submitText(text);
  };

  /** Enter to send, Shift+Enter for newline — standard chat textarea UX. */
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (isStreaming) dispatchPending(e.altKey ? "follow" : "steer");
      else handleSubmit();
    }
  };

  /** Update input value and trigger auto-resize. */
  const handleInputChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {

    setInput(e.target.value);
    setReview(null);
    setReviewError("");
  };

  const handleSuggestion = (s: string) => {
    if (busy) return;
    void submitText(s);
  };

  const handleRetry = useCallback(() => {
    if (lastUserTextRef.current && projectId && !isStreaming) {
      // Failed queued messages may refer to a selection that has since changed.
      setInput(lastUserTextRef.current);
      textareaRef.current?.focus();
    }
  }, [projectId, isStreaming]);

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
    <div className="agent-chat flex flex-col h-full" data-starting={starting}>
      {/* Messages */}
      <div ref={scrollRef} onScroll={handleScroll} className="agent-thread flex-1 overflow-y-auto px-4 py-3 space-y-3">
        {source && !isStreaming && !review && <div className="agent-focus">
          <div className="agent-scene-card">
            <ScenePoster script={source.script} scene={source.script.scenes[source.index]} index={source.index}/>
            <div><small>{tr("Active scene")}　{String(source.index+1).padStart(2,"0")} / {source.script.scenes.length}</small>
              <strong>{source.script.scenes[source.index].title}</strong>
              <small>{source.script.scenes[source.index].frames}f　{source.script.fps} fps</small></div>
          </div>
          {!inline && <div className="scene-shortcuts">
            <button type="button" disabled={busy} className="direct-scene" onClick={()=>startDirection(source,input)}>
              {tr("Direct this scene")}
              <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden><path d="M3 8h10m-5-5 5 5-5 5"/></svg>
            </button>
            {example && !projectId && !busy && (
              <button className="agent-remix" title={tr("Remix {name}",{name:tr(example.title)})} type="button" onClick={()=>{
                const scene = example.scenes[0];
                if (scene.kind==="spatial") openSpatial(input,clearInput);
                if (scene.kind==="motion") openDraft({prompt:input, sample:{title:scene.title,
                  durationMs:Math.round(scene.frames*1000/example.fps),tracks:scene.tracks}, onApplied:clearInput});
              }}>
                <svg width="15" height="15" viewBox="0 0 18 18" stroke="currentColor" fill="none" strokeWidth="1.5" aria-hidden><path d="M2 5h2c4 0 5 8 9 8h3m-3-3 3 3-3 3M2 13h2c1.5 0 2.5-1 3.5-2.5m3-3C11.5 6 12 5 14 5h2m-3-3 3 3-3 3"/></svg>
                {tr("Remix")}
              </button>
            )}
          </div>}
        </div>}
        {inline && <AgentSelection/>}
        {starting && !components.length && !inline && (
          <div className="agent-start">
            <h3>{tr("Starter prompts")}</h3>
            {CHAT_EMPTY_STARTERS.map((s, i) => (
              <div key={s.label} className="agent-study">
                <button type="button" onClick={() => handleSuggestion(s.prompt)} disabled={busy} title={tr(s.hint)}>
                  <span className={`study-art study-${i}`} aria-hidden="true"><i /><i /><i /></span>
                  <span><strong>{tr(s.label)}</strong><small>{tr(s.hint).replace("Plan: ", "")}</small></span>
                </button>
                <button type="button" title={tr("Edit prompt")} aria-label={tr("Edit prompt")+" · "+tr(s.label)}
                  onClick={() => { useUiStore.setState({studyPreview:null}); setInput(s.prompt); setReview(null); setReviewError(""); textareaRef.current?.focus(); }}>
                  <svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round"><path d="M4 12 12 4M4 4h8v8" /></svg>
                </button>
              </div>
            ))}
          </div>
        )}

        {starting && selectedLayer && !inline && (
          <div className="agent-selection">
            <div><span>{tr("Layers")}</span><strong>{selectedLayer.name}</strong><small>{selectedLayer.durationMs}ms</small></div>
            <div>
              <button disabled={busy || !unlockedCount} onClick={()=>openDraft()}>{tr("Animate")}</button>
              <button onClick={()=>useUiStore.getState().setRightPanelTab("inspector")}>{tr("Inspect")}</button>
              <button onClick={()=>useUiStore.getState().setRightPanelTab("effects")}>{tr("Effects")}</button>
            </div>
          </div>
        )}
        {creating && (
          <div className="text-sm rounded-lg px-3 py-2 max-w-[90%] bg-panel2 text-gray-400 flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-white/60 animate-pulse" />
            <span className="w-1.5 h-1.5 rounded-full bg-white/60 animate-pulse" style={{ animationDelay: "0.15s" }} />
            <span className="w-1.5 h-1.5 rounded-full bg-white/60 animate-pulse" style={{ animationDelay: "0.3s" }} />
            <span className="ml-1">{tr("Creating project")}</span>
          </div>
        )}

        {messages.map((m, i) => {
          if (m.role === "tool" || m.role === "system" || (!m.content && !m.planReceipt)) return null;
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
              <div className="whitespace-pre-wrap break-words">{m.content}</div>
              {m.planReceipt && (
                <details className="mt-2 rounded-md border border-edge px-2.5 py-2 text-xs">
                  <summary className="cursor-pointer text-gray-300">
                    {tr("Plan")} {m.planReceipt.status} · {m.planReceipt.steps.filter((step) => step.status === "completed").length}/{m.planReceipt.steps.length} {tr("steps")}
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
                    title={tr("Copy to clipboard")}
                    aria-label={tr("Copy message")}
                  >
                    {copiedId === m.id ? tr("✓ Copied") : tr("Copy")}
                  </button>
                  {isLastAssistant && !isStreaming && projectId && reviewedTurnProject !== projectId && !m.planReceipt?.reviewed && (
                    <button
                      onClick={() => {
                        dnaBeforeRef.current = components.length > 0 ? buildMotionDna(components[0]) : null;
                        setDnaDiff(null);
                        regenerate(projectId);
                      }}
                      className="text-[10px] text-gray-500 hover:text-accent px-1 py-0.5"
                      title={tr("Regenerate response")}
                      aria-label={tr("Regenerate")}
                    >
                      {tr("↻ Regenerate")}
                    </button>
                  )}
                </div>
              )}
            </div>
          );
        })}

        {/* Plan display */}
        {plan && isStreaming && (
          <div className="agent-plan text-xs bg-panel2 border border-edge rounded-lg px-3 py-2.5">
            <div className="flex items-center gap-1.5 text-white font-semibold mb-1.5">
              <span className="w-1 h-1 rounded-full bg-white animate-pulse" />
              <span>{tr("Plan")}</span>
              <span className="text-[10px] text-gray-600 ml-auto">
                {planDoneCount}/{planTotalCount}
                {planFailedCount > 0 ? ` · ${planFailedCount} failed` : ""}
              </span>
            </div>
            {plan.steps.length > 1 && <p className="text-gray-400 mb-2">{plan.summary}</p>}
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
                    <span className="min-w-0" title={step.tool}>{step.description}</span>
                  </li>
                );
              })}
            </ol>
          </div>
        )}

        {isStreaming && (thinking || goal || reasoningText || budgetRemaining) && (
          <details className="agent-details">
            <summary>{tr("Run details")}</summary>
            {/* Structured thinking trace */}
            {thinking && isStreaming && (
              <div className="fade-in-up text-xs bg-panel2/40 border border-edge rounded-lg px-3 py-2 max-w-[90%]">
                <div className="flex items-center gap-1.5 text-gray-500 mb-1">
                  <span className="w-1 h-1 rounded-full bg-gray-500 animate-pulse" />
                  <span className="text-[10px]">{tr("Thinking")}</span>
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
            {/* Goal tree — live intent decomposition with progress */}
            {goal && isStreaming && (() => {
              const { total, done } = countGoals(goal);
              return (
                <div className="fade-in-up text-xs bg-panel2/60 border border-edge rounded-lg px-3 py-2.5 max-w-[90%]">
                  <div className="flex items-center gap-1.5 text-gray-300 mb-1.5">
                    <span className="w-1 h-1 rounded-full bg-gray-400" />
                    <span className="text-[10px] uppercase tracking-wide font-semibold">{tr("Goal")}</span>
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
                  <span className="text-[10px]">{tr("Thinking")}</span>
                </div>
                <p className="text-gray-500 italic line-clamp-3">{reasoningText}</p>
              </div>
            )}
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
          </details>
        )}

        {/* Self-reflection on failures */}
        {reflection && isStreaming && (
          <div className="text-xs bg-panel2 border border-edge rounded-lg px-3 py-2 max-w-[90%]">
            <div className="flex items-center gap-1.5 text-gray-400 mb-1">
              <span className="text-[10px]">{tr("Self-Reflection")}</span>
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
              <span className="text-[10px] uppercase tracking-wide">{tr("Guardrail")}</span>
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
                  <span className="text-gray-500 ml-1 text-[10px] animate-pulse">{tr("running")}</span>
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
                      <span className="text-[10px] text-gray-600">{tr("Score")}</span>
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
                    <div className="text-gray-400 font-medium">{tr("Live Preview")}</div>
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
                  <span className="text-gray-600 font-mono ml-auto">{sa.toolCount} {tr("tools")}</span>
                )}
              </div>
            ))}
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
            {lastUserTextRef.current && projectId && !isStreaming && !pending.length && (
              <button
                onClick={handleRetry}
                className="text-red-300 hover:text-white underline flex-shrink-0"
              >
                {tr("Edit & retry")}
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
        <details className="agent-recap">
          <summary>{tr("Session recap ·")} {sessionSummary.metrics.successes}/{sessionSummary.metrics.toolCalls} {tr("tools")}
            {qualityReport && ` · Quality ${qualityReport.grade}`}
          </summary>
          <div className="flex flex-wrap items-center gap-1.5 my-1.5">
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
        </details>
      )}

      {/* Proactive next-step suggestions from the orchestrator.
          Shown both during streaming and after the turn completes —
          they are most useful right after the agent finishes, when the
          user is deciding what to do next. Cleared on the next send. */}
      {proactiveSuggestions.length > 0 && (
        <div className="px-4 py-2 border-t border-edge bg-panel2/40">
          <div className="flex items-center gap-1.5 mb-1.5">
            <span className="text-[10px] text-gray-500">{tr("Next steps")}</span>
            <span className="text-[9px] text-gray-700">{tr("click to send")}</span>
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

      {inline ? <form className="scene-composer" onSubmit={e=>{
        e.preventDefault();
        void directScene(direction,getSelectedModel(),tr).then(ok=>{if(ok){if(direction===input)clearInput();updateDirection("");}});
      }}>
        <div className="scene-feed">
          {inline.prompts.map((text,i)=><button key={i} type="button" disabled={!!inline.pending}
            title={tr("Edit prompt")} onClick={()=>updateDirection(text)}>{text}</button>)}
        </div>
        <div className="scope-suggestions">
          {(effectTarget?[tr("Strength")+" 65%","X 60%, Y 40%",tr("Width")+" 72%"]:poseTarget?inline.wholeLayer?["#80edda","Bounce","Reverse"]:["X 24, Y -18","Scale 1.1, opacity 90%",tr("Overshoot")]:inline.script.scenes[inline.index].kind==="spatial"?["Gold coil, orbit 180°","FX: Aurora"]:
            ['"Nova" #74abff',"FX: Sweep 80%","FX: Aurora"]).map(prompt=>
            <button key={prompt} type="button" disabled={!!inline.pending} onClick={()=>updateDirection(prompt)}>{prompt}</button>)}
        </div>
        <div className="agent-compose">
          <div className="agent-target">
            {effectTarget && inline.maskIndex!==undefined ? <button type="button" className="truncate"
              title={tr("Clear selection")} onClick={()=>selectMask(inline.maskIndex!)}>ƒx　{tr(effectNames[effectTarget.kind])} ×</button> :
            poseTarget && inline.selection ? <button type="button" className="truncate" title={tr("Clear selection")}
              onClick={()=>selectPose()}>{poseTarget.name} · {inline.wholeLayer?tr("Layer"):tr("Keyframe")+" "+(inline.selection.pose+1)} ×</button> :
              <span className="truncate">{tr("Scene")} {inline.index+1} · {inline.script.scenes[inline.index].title}</span>}
            <small>{tr("Live Preview")}</small></div>
          <textarea aria-label={tr("Direct this scene")} placeholder={tr(effectTarget?"Try Strength 65% or X 60%, Y 40%.":poseTarget?inline.wholeLayer?"Describe a motion change…":"X 24, Y -18, scale 1.1, opacity 90%":"Describe a change to this scene…")}
            disabled={!!inline.pending||inline.saving} maxLength={2400} value={direction} onChange={e=>updateDirection(e.target.value)}
            onKeyDown={e=>{
              if(e.key==="Enter" && !e.shiftKey && !e.nativeEvent.isComposing && e.keyCode!==229){
                e.preventDefault();e.currentTarget.form?.requestSubmit();
              }
            }}/>
          <div><small>{tr("Scene")} · {inline.index+1}</small>
            {inline.pending ? <button type="button" onClick={stopRequest}>{tr("Stop")}</button>:
            <button type="submit" disabled={inline.saving || !direction.trim()}>{tr("Preview ↵")}</button>}
          </div>
        </div>
      </form> : <>
      <form onSubmit={handleSubmit} className="p-3 border-t border-edge relative">
        {/* Prompt Library overlay */}
        {showPromptLibrary && (
          <PromptLibrary
            onPick={(p) => {
              useUiStore.setState({studyPreview:null});
              setInput(p);
              textareaRef.current?.focus();
            }}
            onClose={() => setShowPromptLibrary(false)}
          />
        )}
        {/* Pending requests stay accessible during a turn. */}
        {(isStreaming || pending.length > 0) && (
          <section className="run-tray" aria-label={tr("Agent queue")}>
            <div role="status">
              {isStreaming && <i className="run-beacon" />}
              <strong className="truncate">{interrupting ? tr("Stopping…") : !isStreaming ? tr("Queue paused") :
                toolActivity.find(a => !a.done)?.tool.replaceAll("_", " ") ?? (streamingTokens ? tr("Composing") : tr("Working"))}</strong>
              {isStreaming && planTotalCount > 0 && <span>{planDoneCount}/{planTotalCount}</span>}
              {queueFull && <span>{tr("Queue full")}</span>}
              {!isStreaming && <button type="button" onClick={runNext} disabled={busy || !!review}>{tr("Resume")}</button>}
            </div>
            {isStreaming && planTotalCount > 0 && <progress value={planDoneCount} max={planTotalCount} aria-label={tr("Steps completed")} />}
            <ol>
              {pending.map((item, i) => (
                <li key={item.id}>
                  <span>{item.mode === "steer" ? "↳" : i + 1}</span>
                  <span className="truncate" title={item.text}>{item.text}</span>
                  {item.layerName && <small title={item.layerName} className="truncate">{item.layerName}</small>}
                  <button type="button" onClick={() => removePending(item.id)} aria-label={`Remove queued request ${i + 1}`}>×</button>
                </li>
              ))}
            </ol>
          </section>
        )}
        {!isStreaming && !pending.length && !review && !input && (sceneTarget && !selectedLayer ? (
          <div className="agent-scene-actions">
            <button type="button" disabled={busy} onClick={()=>source ? startDirection(source) : openVideoScene(sceneTarget.index)}>
              {tr("Edit scene {n}",{n:sceneTarget.index+1})} · {sceneTarget.scenes[sceneTarget.index].name}
            </button>
            {sceneTarget.canInsert && <button type="button" disabled={busy}
              title={tr("Insert after scene {n}",{n:sceneTarget.index+1})}
              onClick={()=>addMotionScene(sceneTarget.index)}>+ {tr("Motion")}</button>}
          </div>
        ) : (messages.length > 0 || components.length > 0) && (
          <div className="agent-chips">
            {linked && <button type="button" className="linked-track" disabled={busy} onClick={linked}>
              {tr("Edit in scene")} ↗</button>}
            {suggestions.map(({ label, prompt }) => (
              <button
                key={prompt}
                type="button"
                title={prompt}
                onClick={() => handleSuggestion(prompt)}
                disabled={busy}
                className="text-[11px] px-2 py-1 rounded-full bg-panel2 border border-edge text-gray-400 hover:text-accent hover:border-accent hover:scale-[1.03] active:scale-[0.97] disabled:opacity-30 disabled:cursor-not-allowed transition-all"
              >
                {tr(label)}
              </button>
            ))}
          </div>
        ))}
        {reviewError && <p role="alert" className="px-2 pb-2 text-xs text-amber-300">{reviewError}</p>}
        {review && review.projectId === projectId && (
          <section aria-label={tr("Agent plan review")} className="mb-2 rounded-lg border border-edge bg-panel2 p-3 text-xs">
            <p className="mb-2 font-medium text-white">{tr("Review plan")}</p>
            {review.selectedComponentId && (
              <p className="mb-2 truncate text-gray-400">
                {tr("Selection at review:")} {components.find((layer) => layer.id === review.selectedComponentId)?.name ?? tr("Layer removed")}
              </p>
            )}
            <ol className="mb-3 list-decimal space-y-1 pl-4 text-gray-300">
              {review.steps.map((step, index) => <li key={index}>{step.description}</li>)}
            </ol>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setReview(null)} className="px-2 py-1 text-gray-400">{tr("Dismiss")}</button>
              <button type="button" disabled={busy} onClick={runReviewedPlan} className="rounded bg-accent px-2 py-1 text-black">{tr("Run plan")}</button>
            </div>
          </section>
        )}
        {modelJob && <button className="agent-draft" disabled={busy} onClick={()=>openSpatial()}>
          <span>{tr("3D stage ·")} {modelJob.provider} · {modelJob.status}</span><span>↗</span>
        </button>}
        {/* Project prompt and selection context */}
        <div className="agent-compose bg-panel2 border border-edge rounded-xl focus-within:border-accent focus-within:ring-1 focus-within:ring-accent/20 transition-all">
          {source && !isStreaming && input.trim() && !review && !selectedLayer &&
            <button type="button" disabled={busy} className="agent-draft" onClick={()=>startDirection(source,input)}>
              <span>{tr("Direct this scene")} · {source.script.scenes[source.index].title}</span><span>↗</span>
            </button>}
          {!isStreaming && input.trim() && !review && !(selectedLayer && (poseCommand(input)||curveCommand(input))) && (namedPreset ?
            <button type="button" className="agent-draft" disabled={busy || !trackSelection} onClick={previewTimingRequest}>
              <span>{trackSelection ? tr("Edit track timing")+" · "+unlockedCount : tr("Select 2–32 unlocked tracks.")}</span>
              {trackSelection && <span>↗</span>}
            </button> : compareMotion ?
            <button type="button" disabled={busy} className="agent-draft" onClick={()=>{
              const project=useProjectStore.getState().project;
              if(project) useUiStore.getState().setPreviewOpen(true,posterFromPrompt(input,components,project,targetScene));
            }}>
              <span>{tr("Compare reduced motion")}</span><span>↗</span>
            </button> : trackRequest && !targetScene ?
            <button type="button" disabled={busy} className="agent-draft" onClick={previewTimingRequest}>
              <span>{tr("Edit track timing")} · {unlockedCount}</span><span>↗</span>
            </button> : appendMotion && sceneTarget ?
            <button type="button" className="agent-draft" disabled={busy}
              onClick={()=>addMotionScene(sceneTarget.index,appendMotion[1],clearInput)}>
              <span>{tr("Insert after scene {n}",{n:sceneTarget.index+1})}</span><span>↗</span>
            </button> : videoRequest ?
            <button type="button" disabled={busy} className="agent-draft" onClick={()=>{
              if(targetScene) openVideoScene(targetScene-1,input.replace(sceneRequest![0],"").replace(/^\s*[:：,，]\s*/,"").trim(),clearInput);
              else if(spatialRequest) openSpatial(input,clearInput);
              else openVideo(input,undefined,clearInput);
            }}>
              <span>{targetScene?tr("Edit scene {n}",{n:targetScene}):spatialRequest?tr("Preview on 3D stage"):tr("Preview composition")}</span><span>↗</span>
            </button> : sceneTarget ?
            <button type="button" disabled={busy} className="agent-draft"
              onClick={()=>source ? startDirection(source,input) : openVideoScene(sceneTarget.index,input,clearInput)}>
              <span>{tr("Edit scene {n}",{n:sceneTarget.index+1})} · {sceneTarget.scenes[sceneTarget.index].name}</span><span>↗</span>
            </button> : <button type="button" disabled={busy}
            className="agent-draft" onClick={()=>openDraft({prompt:input,onApplied:clearInput})}>
            <span>{tr("✦ Preview as motion draft")}</span><span>↗</span>
          </button>)}
          {selectedLayer && !isStreaming && !review && visible &&
            <FramePrompt layer={selectedLayer} text={input} busy={busy} clear={clearInput}/>}
          {selectedLayer && (
            <div className="agent-target" title={tr("Refer to this as the selected layer")}>
              <span className="truncate">{selectedLayer.name}</span>
              {!input && !isStreaming && unlockedCount===1 && <button type="button" className="frame-insert"
                onClick={()=>{setInput("Scale 106%, Rotate -4°");textareaRef.current?.focus();}}>◇ {tr("Keyframe")}</button>}
              <small>{selectedLayer.durationMs}ms</small>
            </div>
          )}
          <textarea
            id="motion-prompt"
            ref={textareaRef}
            autoFocus={!projectId && window.innerWidth >= 1024}
            value={input}
            onChange={handleInputChange}
            onKeyDown={handleKeyDown}
            aria-label={tr("Motion prompt")}
            placeholder={isStreaming ? tr("Change direction or queue a follow-up…") : tr(placeholder)}
            disabled={creating || reviewing}
            rows={1}
            className="w-full bg-transparent px-3 pt-2.5 pb-1 text-sm text-gray-100 placeholder-gray-600 focus:outline-none disabled:opacity-50 resize-none overflow-y-auto"
            style={{ maxHeight: "140px" }}
          />
          {/* Prompt library, review and send controls */}
          <div className="flex items-center justify-between px-2 pb-2 gap-2">
            {isStreaming ? (
              <div className="run-actions">
                <button type="button" title={tr("Stop after the current tool and run next (Enter)")} disabled={!!namedPreset || !turnId || !input.trim() || interrupting || queueFull || paused} onClick={() => dispatchPending("steer")}>{tr("Steer ↵")}</button>
                <button type="button" title={tr("Run after pending work (Alt + Enter)")} disabled={!!namedPreset || !turnId || !input.trim() || interrupting || queueFull || paused} onClick={() => dispatchPending("follow")}>{tr("+ Queue")}</button>
              </div>
            ) : (
            <div className="prompt-controls flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowPromptLibrary(!showPromptLibrary)}
                className={`w-7 h-7 flex items-center justify-center rounded-lg border transition-all ${
                  showPromptLibrary
                    ? "border-accent bg-accent/10 text-accent"
                    : "border-edge text-gray-500 hover:text-gray-300 hover:bg-panel1"
                }`}
                title={tr("Prompt library")}
                aria-label={tr("Toggle prompt library")}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M9 18h6" />
                  <path d="M10 22h4" />
                  <path d="M15.09 14c.18-.98.65-1.74 1.41-2.5A4.65 4.65 0 0 0 18 8 6 6 0 0 0 6 8c0 1 .23 2.23 1.5 3.5A4.61 4.61 0 0 1 8.91 14" />
                </svg>
              </button>
              {projectId && !namedPreset && !hasCue && (
                <button
                  type="button"
                  onClick={() => void reviewDraft()}
                  disabled={busy || !input.trim()}
                  className="rounded border border-edge px-2 py-1 text-xs text-gray-300 disabled:opacity-40"
                >
                  {reviewing ? tr("Planning…") : tr("Review")}
                </button>
              )}
            </div>
            )}
            {isStreaming ? (
              <button
                type="button"
                disabled={interrupting || !turnId}
                onClick={() => void interrupt(true)}
                title={tr("Stop this turn and pause the queue")}
                className="run-stop"
              >
                {tr("Stop")}
              </button>
            ) : (
              <button
                type="submit"
                disabled={hasCue || !input.trim() || busy || !!namedPreset && !trackSelection || review?.projectId === projectId}
                className="px-4 py-1.5 rounded-lg bg-accent hover:bg-accent2 disabled:opacity-40 disabled:cursor-not-allowed text-black text-xs font-medium transition-colors"
              >
                {creating ? "…" : namedPreset ? tr("Preview ↵") : tr("Send")}
              </button>
            )}
          </div>
        </div>
      </form>
      </>}
    </div>
  );
}
