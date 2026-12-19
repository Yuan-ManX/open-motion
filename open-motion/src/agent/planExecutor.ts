/**
 * Plan-then-Execute Mode — structured decomposition with reviewable steps.
 *
 * Produces a complete typed plan up front, surfaces it for user review, and
 * executes the steps sequentially with live progress and cancel support.
 * Opt-in: simple requests skip this path and go through the existing loop.
 */

import { listShaderEffects } from "../motion/shaders.js";
import { createHash } from "node:crypto";
import type { MotionSpec, ToolName } from "@openmotion/shared";
import { classifyIntent, resolveTemplateId, resolvePresetName } from "./intents.js";

export type ActionType =
  | "create_layer"
  | "apply_template"
  | "apply_preset"
  | "set_easing"
  | "set_timing"
  | "set_transform"
  | "set_color"
  | "set_style"
  | "choreograph"
  | "apply_effect"
  | "apply_recipe"
  | "capture_state"
  | "add_transition"
  | "export"
  | "analyze"
  | "synthesize";

export interface PlanAction {
  /** Unique id within the plan. */
  id: string;
  /** Action type from the vocabulary. */
  type: ActionType;
  /** Human-readable description for UI display. */
  description: string;
  /** Concrete tool calls this action resolves to. */
  toolCalls: Array<{ tool: ToolName; args: Record<string, unknown>; reason: string }>;
  /** Whether this action mutates the spec (vs. read-only analysis). */
  mutatesSpec: boolean;
  /** Estimated complexity 1-5 (drives UI affordances). */
  complexity: 1 | 2 | 3 | 4 | 5;
  /** Optional child actions (for hierarchical plans). */
  children?: PlanAction[];
}

export interface StructuredPlan {
  actions: PlanAction[];
  /** Short summary for the plan header. */
  summary: string;
  /** Total tool calls across all actions. */
  totalToolCalls: number;
  /** Whether any action mutates the spec. */
  mutatesSpec: boolean;
  /** Estimated total complexity (sum of action complexities). */
  totalComplexity: number;
}

let actionCounter = 0;
function nextActionId(): string {
  actionCounter = (actionCounter + 1) % Number.MAX_SAFE_INTEGER;
  return `a_${actionCounter.toString(36)}`;
}

/**
 * A plan action paired with the character offset where its trigger appears in
 * the user message. Offsets let the final action list follow the user's
 * phrasing order, so a "create X -> tune -> create Y -> tune" chain resolves
 * the __last__ placeholder against the correct just-created component at each
 * step instead of a fixed block order.
 */
interface ActionDraft {
  action: PlanAction;
  offset: number;
}

/** Tokens that signal a property request rather than a new component name. */
const NON_CONTENT_TOKENS = new Set([
  "delay", "duration", "easing", "timing", "color", "colour", "style",
  "preset", "template", "loop", "trigger", "opacity", "scale", "rotation",
  "position", "physics", "spring", "stagger", "cascade", "wave", "ripple",
]);

/** Pronouns and deictic tokens that are never a layer name. */
const PRONOUN_TOKENS = new Set([
  "it", "this", "that", "these", "those", "them", "one", "something",
  "everything", "nothing", "things", "all",
]);

/**
 * Heuristic guard for bare-noun create detection. Rejects phrases that are
 * clearly property values ("200ms", "50%"), pronouns ("make it bouncy"), or
 * property keywords ("add a delay") so they are not mistaken for a request to
 * create a new component.
 */
function isPlausibleLayerName(raw: string): boolean {
  const name = raw.trim();
  if (!name) return false;
  if (/\d/.test(name)) return false;
  const tokens = name.toLowerCase().split(/[\s-]+/).filter(Boolean);
  if (tokens.length === 0) return false;
  if (PRONOUN_TOKENS.has(tokens[0])) return false;
  if (NON_CONTENT_TOKENS.has(tokens[tokens.length - 1])) return false;
  return true;
}

export function resolveSelectedLayer(message: string, spec: MotionSpec | null, selectedId?: string) {
  const requested = removeShader.test(message.trim()) || adjustShader.test(message.trim()) || /\b(?:(?:selected|current|this) (?:layer|component|element))\b|选中(?:的)?(?:图层|组件)|当前(?:图层|组件)/i.test(message);
  const id = requested && spec?.components.some((component) => component.id === selectedId) ? selectedId : undefined;
  return { requested, id };
}

export function planRevision(message: string, spec: MotionSpec, plan: StructuredPlan): string {
  const actions = plan.actions.map(({ type, description, toolCalls }) => ({ type, description, toolCalls }));
  return createHash("sha256").update(JSON.stringify([message, spec, actions])).digest("hex");
}

function previewCommand(message: string): PlanAction["toolCalls"] | undefined {
  const text = message.trim();
  const milliseconds = (value: string, unit: string) =>
    Math.round(Number(value) * (/^(ms|毫秒)$/i.test(unit) ? 1 : 1000));
  const seek = text.match(/^(?:seek to|jump to|go to|跳转到|定位到)\s*(\d+(?:\.\d+)?)\s*(ms|s|seconds?|秒|毫秒)$/i);
  if (seek) {
    const timeMs = milliseconds(seek[1], seek[2]);
    return [{ tool: "editor_set_playhead", args: { timeMs }, reason: `Seek to ${timeMs} ms and pause` }];
  }
  const range = text.match(/^(?:loop(?: from)?|循环播放|循环)\s*(\d+(?:\.\d+)?)\s*(ms|s|seconds?|秒|毫秒)?\s*(?:to|到|至|[-–])\s*(\d+(?:\.\d+)?)\s*(ms|s|seconds?|秒|毫秒)$/i);
  if (range) {
    const startMs = milliseconds(range[1], range[2] || range[4]);
    const endMs = milliseconds(range[3], range[4]);
    return [
      { tool: "editor_set_loop_region", args: { startMs, endMs }, reason: `Loop ${startMs}–${endMs} ms` },
      { tool: "editor_play", args: {}, reason: "Start playback" },
    ];
  }
  if (/^(?:clear loop|stop looping|取消循环|清除循环区间)$/i.test(text)) {
    return [{ tool: "editor_clear_loop_region", args: {}, reason: "Clear loop region" }];
  }
}

const layerPosition = /^(?:move (?:the )?selected layer to|把选中(?:的)?图层移动到|选中图层移动到)\s*[(（]?\s*(-?\d{1,6}(?:\.\d+)?)\s*[,，]\s*(-?\d{1,6}(?:\.\d+)?)\s*[)）]?[。.]?$/i;
const layerSize = /^(?:resize (?:the )?selected layer to|把选中(?:的)?图层尺寸设为|选中图层尺寸设为)\s*([1-9]\d{0,4})\s*[x×*]\s*([1-9]\d{0,4})[。.]?$/i;

const removeShader = /^(?:remove|clear) (?:the )?(?:current )?shader(?: from (?:the )?selected layer)?[.!]?\s*$|^(?:移除|清除)(?:选中图层的|当前)?(?:着色器|shader)[。！]?$/i;
const adjustShader = /^(?:adjust|set|change) (?:the )?(?:current )?shader\s+(?:scale|intensity|distortion|swirl)\b|^(?:调整|设置)(?:当前)?(?:着色器|shader)\s*(?:强度|缩放|扭曲|旋转)/i;

/**
 * Compose a structured plan from a user message and the current spec.
 * Rule-based so it works in mock mode without an LLM round-trip.
 *
 * The plan is decomposed into typed actions, each mapping to concrete tool
 * calls. The orchestrator can surface this plan for review before executing.
 */
export function composeStructuredPlan(userMessage: string, spec: MotionSpec, selectedComponentId?: string): StructuredPlan {
  const preview = previewCommand(userMessage);
  if (preview) {
    const summary = preview.map(call => call.reason).join(" · ");
    return {
      actions: [{ id: nextActionId(), type: "set_timing", description: summary,
        toolCalls: preview, mutatesSpec: false, complexity: 1 }],
      summary, totalToolCalls: preview.length, mutatesSpec: false, totalComplexity: 1,
    };
  }
  const shader = userMessage.match(/\bapply\s+(?:the\s+)?([\w -]+?)\s+shader\b/i);
  const otherActions = shader ? userMessage.replace(shader[0], " ".repeat(shader[0].length)) : userMessage;
  const text = userMessage.toLowerCase();
  const firstId = spec.components[0]?.id;
  const intent = classifyIntent(userMessage);
  const drafts: ActionDraft[] = [];

  // 1a. Apply effect to an existing component: "add/apply <effect> to <component>"
  //     e.g. "Add a slow fade-in to the first component" -> set_template(tpl-fade-in).
  //     Runs before the create/template block so apply-to-existing phrasing is not
  //     misrouted into add_layer with a greedy capture like "slow fade-in to the first".
  let applyEffectHandled = false;
  let applyToStart = -1;
  let applyToEnd = -1;
  const applyToM = userMessage.match(
    /\b(?:add|apply)\s+(?:a\s+|an\s+|the\s+)?([\w][\w\s-]*?)\s+to\s+(?:the\s+|a\s+|an\s+)?(?:first|second|third|last|selected|current)?\s*(?:component|layer|element)\b/i,
  );
  if (applyToM && !/\bshader\b/i.test(applyToM[1])) {
    applyToStart = applyToM.index ?? -1;
    applyToEnd = applyToStart + applyToM[0].length;
    const effectRaw = applyToM[1].trim();
    // Strip trailing generic nouns (animation/effect/motion/transition) so
    // "fade-in animation" resolves to the "fade-in" alias.
    const stripped = effectRaw.replace(/\s+(?:animation|effect|motion|transition)$/i, "").trim();
    // Try the full capture, then progressively strip leading words until a
    // known template alias resolves (handles "slow fade-in" -> "fade-in").
    const words = stripped.split(/\s+/);
    const candidates: string[] = [];
    for (let i = 0; i < words.length; i++) candidates.push(words.slice(i).join(" "));
    for (const candidate of candidates) {
      if (!candidate) continue;
      const resolved = resolveTemplateId(candidate);
      if (resolved) {
        drafts.push({
          offset: applyToStart,
          action: {
            id: nextActionId(),
            type: "apply_template",
            description: `Apply the ${resolved} template to the target component`,
            toolCalls: [{ tool: "set_template" as ToolName, args: { templateId: resolved, ...(selectedComponentId ? { componentId: selectedComponentId } : {}) }, reason: `apply ${resolved} template` }],
            mutatesSpec: true,
            complexity: 2,
          },
        });
        applyEffectHandled = true;
        break;
      }
    }
  }

  // 1b. Create components — scan for every create clause, including bare noun
  //     phrases ("create a hero title" -> add_layer), so a request on an empty
  //     project still yields executable tool calls. The executor resolves the
  //     __last__ placeholder against the freshly created component, so
  //     property actions emitted later can target it even when spec is empty
  //     at plan time. The apply-to-existing range is skipped to avoid
  //     double-counting "add a fade-in to the first component".
  let createCount = 0;
  if (!applyEffectHandled) {
    const createRe =
      /\b(create|make|build|generate|design|add)\s+(?:a\s+|an\s+|the\s+)?([\w][\w\s-]*?)(?=\s*(?:animation|effect|motion|transition|layer|element|component)\b|[,;]|\s+(?:and|then|with|using|to|apply|set|animate|make|add|create|build|generate|design)\b|\.\s|$)/gi;
    let cm: RegExpExecArray | null;
    while ((cm = createRe.exec(userMessage)) !== null) {
      // Guard against zero-width matches stalling the loop.
      if (cm.index === createRe.lastIndex) createRe.lastIndex++;
      const offset = cm.index;
      if (applyToStart !== -1 && offset >= applyToStart && offset < applyToEnd) continue;
      const raw = cm[2].trim();
      const name = raw.replace(/\s+(?:animation|effect|motion|transition|layer|element|component)$/i, "").trim();
      if (!isPlausibleLayerName(name)) continue;
      const resolved = resolveTemplateId(name);
      createCount++;
      drafts.push({
        offset,
        action: {
          id: nextActionId(),
          type: resolved ? "apply_template" : "create_layer",
          description: resolved
            ? `Create a ${name} animation from the ${resolved} template`
            : `Add a new layer called "${name}"`,
          toolCalls: resolved
            ? [{ tool: "set_template" as ToolName, args: { templateId: resolved }, reason: `apply ${resolved} template` }]
            : [{ tool: "add_layer" as ToolName, args: { name }, reason: `create ${name} layer` }],
          mutatesSpec: true,
          complexity: 2,
        },
      });
    }
  }

  // A component target exists at execution time when the spec already has a
  // component or this plan creates one. Property actions target __last__,
  // which the executor resolves against the most recently created component,
  // so create-then-tune chains work even on an initially empty project.
  const hasTarget = firstId !== undefined || createCount > 0;

  // NOTE: projectId is contextual — executeTool (registry.ts) injects it from
  // ctx.projectId before schema parsing. Tool args here only need componentId
  // (and tool-specific fields). firstId targets the first component.

  const position = userMessage.trim().match(layerPosition);
  const size = userMessage.trim().match(layerSize);
  const dimensions = position ?? size;
  const layer = spec.components.find(component => component.id === selectedComponentId);
  if (layer && dimensions) {
    const x = Number(dimensions[1]);
    const y = Number(dimensions[2]);
    const style = position
      ? { position: layer.style.position || "absolute", left: x, top: y }
      : { width: x, height: y };
    const description = position
      ? `Move ${layer.name} to (${x}, ${y})`
      : `Resize ${layer.name} to ${x} × ${y} px`;
    drafts.push({
      offset: 0,
      action: {
        id: nextActionId(),
        type: "set_style",
        description,
        toolCalls: [{ tool: "set_static_style", args: { componentId: layer.id, style }, reason: description }],
        mutatesSpec: true,
        complexity: 1,
      },
    });
  }

  // 2. Style preset (project-wide; no componentId needed, field is `styleId`)
  const styleM = userMessage.match(/\b(?:playful|energetic|calm|professional|dramatic|minimal|cinematic|glassy|retro|futuristic|organic|mechanical|luxury)\b/i);
  if (styleM && firstId) {
    drafts.push({
      offset: styleM.index ?? 0,
      action: {
        id: nextActionId(),
        type: "set_style",
        description: `Apply the ${styleM[0]} style preset`,
        toolCalls: [{ tool: "apply_style" as ToolName, args: { styleId: styleM[0].toLowerCase() }, reason: `${styleM[0]} style` }],
        mutatesSpec: true,
        complexity: 1,
      },
    });
  }

  // 3. Easing — map colloquial tokens to EasingPreset enum values and wrap in
  //    the discriminated-union shape { type: "preset", name }.
  const easingM = userMessage.match(/\b(bouncy|bounce|springy|smooth|soft|snappy|sharp|crisp|elastic|back|linear|ease-in-out|ease-in|ease-out)\b/i);
  if (easingM && hasTarget) {
    const EASING_PRESET_MAP: Record<string, string> = {
      bouncy: "bounce", bounce: "bounce", springy: "elastic",
      smooth: "smooth", soft: "soft", snappy: "snappy",
      sharp: "snappy", crisp: "snappy",
      elastic: "elastic", back: "back", linear: "linear",
      "ease-in-out": "ease-in-out", "ease-in": "ease-in", "ease-out": "ease-out",
    };
    const presetName = EASING_PRESET_MAP[easingM[1].toLowerCase()];
    if (presetName) {
      drafts.push({
        offset: easingM.index ?? 0,
        action: {
          id: nextActionId(),
          type: "set_easing",
          description: `Set easing to ${presetName}`,
          toolCalls: [{ tool: "set_easing" as ToolName, args: { componentId: selectedComponentId ?? "__last__", easing: { type: "preset", name: presetName } }, reason: `${presetName} easing` }],
          mutatesSpec: true,
          complexity: 1,
        },
      });
    }
  }

  // 4. Spring physics — supply sensible defaults so all required fields are met.
  if (/\bspring\b/i.test(text) && hasTarget) {
    drafts.push({
      offset: Math.max(0, userMessage.search(/\bspring\b/i)),
      action: {
        id: nextActionId(),
        type: "set_easing",
        description: "Apply spring physics",
        toolCalls: [{ tool: "set_spring" as ToolName, args: { componentId: selectedComponentId ?? "__last__", stiffness: 170, damping: 14, mass: 1 }, reason: "spring physics" }],
        mutatesSpec: true,
        complexity: 2,
      },
    });
  }

  // 5. Duration / timing
  const durM = userMessage.match(/(-?\d+(?:\.\d+)?)\s*(ms|seconds?|s)\b/i);
  if (durM && hasTarget) {
    const value = Number(durM[1]);
    const ms = Math.round(durM[2].toLowerCase() === "ms" ? value : value * 1000);
    drafts.push({
      offset: durM.index ?? 0,
      action: {
        id: nextActionId(),
        type: "set_timing",
        description: `Set duration to ${ms}ms`,
        toolCalls: [{ tool: "set_duration" as ToolName, args: { componentId: selectedComponentId ?? "__last__", durationMs: ms }, reason: `${ms}ms duration` }],
        mutatesSpec: true,
        complexity: 1,
      },
    });
  } else if (/\b(slower|faster|slow|fast|quick|speed)\b/i.test(text) && hasTarget) {
    // No explicit number given — pick a default that matches the intent.
    // 1800ms for "slow/slower", 400ms for "fast/faster/quick" (aligns with
    // the mock provider's existing slow/fast conventions).
    const defaultMs = /\b(slower|slow)\b/i.test(text) ? 1800 : 400;
    drafts.push({
      offset: Math.max(0, userMessage.search(/\b(slower|faster|slow|fast|quick|speed)\b/i)),
      action: {
        id: nextActionId(),
        type: "set_timing",
        description: `Adjust the animation duration to ${defaultMs}ms`,
        toolCalls: [{ tool: "set_duration" as ToolName, args: { componentId: selectedComponentId ?? "__last__", durationMs: defaultMs }, reason: `${defaultMs}ms duration` }],
        mutatesSpec: true,
        complexity: 1,
      },
    });
  }

  const removing = removeShader.test(userMessage.trim());
  const adjusting = adjustShader.test(userMessage.trim());
  if (removing || adjusting) {
    const parameters: Record<string, number> = {};
    const aliases = { intensity: "强度", scale: "缩放", distortion: "扭曲", swirl: "旋转" };
    for (const [key, alias] of Object.entries(aliases)) {
      const match = userMessage.match(new RegExp(`(?:${key}|${alias})\\s*(?:to|为|到|[:=：])?\\s*(-?\\d*\\.?\\d+)`, "i"));
      if (match) parameters[key] = Number(match[1]);
    }
    if (removing || Object.keys(parameters).length) {
      const description = removing ? "Remove shader and restore layer styles" : `Adjust shader · ${Object.entries(parameters).map(([k, v]) => k + " " + v).join(", ")}`;
      drafts.push({
        offset: 0,
        action: {
          id: nextActionId(), type: "apply_effect", description, complexity: 1, mutatesSpec: true,
          toolCalls: [{
            tool: "set_shader_effect",
            args: { componentId: selectedComponentId ?? "__last__", effectId: removing ? "none" : "current", parameters },
            reason: description,
          }],
        },
      });
    }
  }
  if (shader && hasTarget) {
    const name = shader[1].trim().toLowerCase();
    const effect = listShaderEffects().find((entry) =>
      entry.name.toLowerCase() === name || entry.id === name || entry.id === `shader-${name.replaceAll(" ", "-")}`,
    );
    if (effect) {
      const parameters: Record<string, number> = {};
      for (const key of Object.keys(effect.parameters)) {
        const match = userMessage.match(new RegExp(`\\b${key}\\s*(?:[:=]\\s*|\\s+)(-?(?:\\d+(?:\\.\\d+)?|\\.\\d+))`, "i"));
        if (match) parameters[key] = Number(match[1]);
      }
      drafts.push({
        offset: shader.index ?? 0,
        action: {
          id: nextActionId(),
          type: "apply_effect",
          description: `Apply ${effect.name} to the target layer`,
          toolCalls: [{
            tool: "set_shader_effect",
            args: { componentId: selectedComponentId ?? "__last__", effectId: effect.id, parameters },
            reason: "Apply the requested effect",
          }],
          mutatesSpec: true,
          complexity: 1,
        },
      });
    }
  }

  // 6. Color
  const hexM = userTextHex(userMessage);
  if (hexM && hasTarget) {
    drafts.push({
      offset: Math.max(0, userMessage.indexOf(hexM)),
      action: {
        id: nextActionId(),
        type: "set_color",
        description: `Set color to ${hexM}`,
        toolCalls: [{ tool: "set_color" as ToolName, args: { componentId: selectedComponentId ?? "__last__", color: hexM }, reason: `${hexM} color` }],
        mutatesSpec: true,
        complexity: 1,
      },
    });
  }

  // 7. Choreography (project-wide; no componentId). Eligible when the spec
  //    already has 2+ components or this plan creates enough to reach 2, so
  //    "create two shapes then apply a cascade" plans correctly on an empty
  //    project. Map captured tokens to the ApplyChoreographyInput pattern enum
  //    and skip unmatched tokens (converge/spiral/explosion/etc. are not valid
  //    enum values).
  const choreoM = otherActions.match(/\b(cascade|wave|ripple|canon|converge|spiral|explosion|assembly|breathing|domino|scatter)\b/i);
  if (choreoM && spec.components.length + createCount >= 2) {
    const CHOREO_MAP: Record<string, string> = {
      cascade: "cascade", wave: "wave", ripple: "ripple_out", canon: "canon",
    };
    const pattern = CHOREO_MAP[choreoM[1].toLowerCase()];
    if (pattern) {
      drafts.push({
        offset: choreoM.index ?? 0,
        action: {
          id: nextActionId(),
          type: "choreograph",
          description: `Apply ${pattern} choreography to ${spec.components.length + createCount} components`,
          toolCalls: [{ tool: "apply_choreography" as ToolName, args: { pattern }, reason: `${pattern} pattern` }],
          mutatesSpec: true,
          complexity: 3,
        },
      });
    }
  }

  // 8. Preset
  const presetM = otherActions.match(/\b(shake|wiggle|float|glow|heartbeat|typewriter)\b/i);
  if (presetM && hasTarget) {
    const name = resolvePresetName(presetM[1]);
    drafts.push({
      offset: presetM.index ?? 0,
      action: {
        id: nextActionId(),
        type: "apply_preset",
        description: `Apply the ${name ?? presetM[1]} preset`,
        toolCalls: [{ tool: "apply_preset" as ToolName, args: { componentId: selectedComponentId ?? "__last__", preset: name ?? presetM[1].toLowerCase() }, reason: `${presetM[1]} preset` }],
        mutatesSpec: true,
        complexity: 2,
      },
    });
  }

  // 9. Export
  const exportM = userMessage.match(/\bexport\s+(?:to\s+)?(html|css|react|lottie|video|code)\b/i);
  if (exportM) {
    drafts.push({
      offset: exportM.index ?? 0,
      action: {
        id: nextActionId(),
        type: "export",
        description: `Export to ${exportM[1].toUpperCase()}`,
        toolCalls: [{ tool: `export_${exportM[1]}` as ToolName, args: {}, reason: `${exportM[1]} export` }],
        mutatesSpec: false,
        complexity: 1,
      },
    });
  }

  // 10. Analysis
  if (/\b(analyze|analyse|check|inspect|evaluate)\b/i.test(text)) {
    const analysisType = userMessage.match(/\b(mood|emotion|principles|pacing|rhythm|narrative|accessibility|performance|restraint)\b/i)?.[1] ?? "motion";
    drafts.push({
      offset: Math.max(0, userMessage.search(/\b(analyze|analyse|check|inspect|evaluate)\b/i)),
      action: {
        id: nextActionId(),
        type: "analyze",
        description: `Analyze ${analysisType}`,
        toolCalls: [{ tool: `analyze_${analysisType}` as ToolName, args: {}, reason: `${analysisType} analysis` }],
        mutatesSpec: false,
        complexity: 1,
      },
    });
  }

  // Order actions by the user's phrasing so create -> tune -> create -> tune
  // chains resolve __last__ against the correct component at each step.
  drafts.sort((a, b) => a.offset - b.offset);
  const actions: PlanAction[] = drafts.map((d) => d.action);

  // Fallback: if no actions matched, emit a single "synthesize" action
  // so the plan is never empty.
  if (actions.length === 0) {
    actions.push({
      id: nextActionId(),
      type: "synthesize",
      description: `Process request: "${userMessage.slice(0, 80)}"`,
      toolCalls: [],
      mutatesSpec: false,
      complexity: 1,
    });
  }

  const totalToolCalls = actions.reduce((sum, a) => sum + a.toolCalls.length, 0);
  const totalComplexity = actions.reduce((sum, a) => sum + a.complexity, 0);
  const mutatesSpec = actions.some((a) => a.mutatesSpec);

  const summary = actions.length === 1
    ? actions[0].description
    : `${actions.length} steps: ${actions.map((a) => a.description).join(" → ")}`;

  return { actions, summary, totalToolCalls, mutatesSpec, totalComplexity };
}

function userTextHex(text: string): string | null {
  const m = text.match(/#([0-9a-f]{3}|[0-9a-f]{6})\b/i);
  return m ? `#${m[1]}` : null;
}

/**
 * Determine whether a request is complex enough to warrant the
 * Plan-then-Execute path (vs. the simpler ReAct loop).
 *
 * Heuristics:
 *   - Multiple action keywords (e.g., "create + style + easing")
 *   - Explicit "plan" / "step by step" / "first...then..." language
 *   - Choreography requests (always multi-step)
 *   - Requests with 3+ distinct intent keywords
 */
export function shouldUsePlanMode(userMessage: string, spec: MotionSpec): boolean {
  const text = userMessage.toLowerCase();

  if (/\bapply\s+(?:the\s+)?[\w -]+?\s+shader\b/i.test(userMessage)) return true;

  if (removeShader.test(text.trim()) || adjustShader.test(text.trim())) return true;

  if (layerPosition.test(text.trim()) || layerSize.test(text.trim())) return true;

  if (previewCommand(userMessage)) return true;

  // Selection shortcuts are deterministic even when no model is configured.
  if (/^set the selected layer duration to [1-9]\d*ms$/i.test(text.trim()) ||
      /^apply (?:bounce|elastic|linear|smooth|ease-in-out) easing to the selected layer$/i.test(text.trim())) return true;

  // Explicit plan language
  if (/\b(plan|step\s+by\s+step|first\s+.*\s+then|pipeline|workflow)\b/i.test(text)) return true;

  // Count action keywords
  const actionKeywords = [
    /\b(create|make|build|generate|design|add)\b/i,
    /\b(apply|use)\b/i,
    /\b(set|change|adjust)\b/i,
    /\b(animate|animation|motion)\b/i,
    /\b(style|easing|duration|color|preset|template)\b/i,
    /\b(export|analyze|synthesize)\b/i,
  ];
  let matchCount = 0;
  for (const re of actionKeywords) {
    if (re.test(text)) matchCount++;
  }
  if (matchCount >= 3) return true;

  // Choreography always benefits from a plan
  if (/\b(cascade|wave|ripple|canon|converge|spiral|explosion|assembly|breathing|domino|scatter)\b/i.test(text)) {
    return spec.components.length >= 2;
  }

  return false;
}

/**
 * Execution state for a running plan. The orchestrator updates this as
 * each action completes; the UI reads it to render live progress.
 */
export interface PlanExecutionState {
  plan: StructuredPlan;
  /** Index of the currently-executing action. */
  currentActionIndex: number;
  /** IDs of completed actions. */
  completedActionIds: Set<string>;
  /** IDs of failed actions. */
  failedActionIds: Set<string>;
  /** Whether the user has requested cancellation. */
  cancelRequested: boolean;
  /** Wall-clock start time. */
  startedAt: number;
  /** Wall-clock end time (set when plan completes or cancels). */
  endedAt: number | null;
}

export function initPlanExecution(plan: StructuredPlan): PlanExecutionState {
  return {
    plan,
    currentActionIndex: -1,
    completedActionIds: new Set(),
    failedActionIds: new Set(),
    cancelRequested: false,
    startedAt: Date.now(),
    endedAt: null,
  };
}

/** Mark an action as completed. */
export function completeAction(state: PlanExecutionState, actionId: string): void {
  state.completedActionIds.add(actionId);
}

/** Mark an action as failed. */
export function failAction(state: PlanExecutionState, actionId: string): void {
  state.failedActionIds.add(actionId);
}

/** Request cancellation — the executor checks this between actions. */
export function requestCancel(state: PlanExecutionState): void {
  state.cancelRequested = true;
}

/** Percentage complete (0-1). */
export function planProgress(state: PlanExecutionState): number {
  if (state.plan.actions.length === 0) return 0;
  return state.completedActionIds.size / state.plan.actions.length;
}

/** Whether the plan is finished (all actions completed/failed or cancelled). */
export function isPlanFinished(state: PlanExecutionState): boolean {
  if (state.cancelRequested) return true;
  const total = state.plan.actions.length;
  const done = state.completedActionIds.size + state.failedActionIds.size;
  return done >= total;
}
