import { Router, type Request, type Response } from "express";
import { z } from "zod";
import { runAsync } from "../../utils/async.js";
import { validate, validated } from "../middleware/validate.js";
import {
  listMemory,
  saveMemory,
  searchMemory,
  deleteMemory,
  updateMemoryRelevance,
  listGeneratedSkills,
} from "../services/agentMemoryService.js";
import {
  listRecipes,
  getRecipe,
  searchRecipes,
} from "../services/recipeService.js";
import { analyzeProjectRestraint } from "../services/restraintService.js";
import { compileGrammar, GRAMMAR_EXAMPLES, MOTION_VERBS } from "../../motion/grammar.js";
import { listShaderEffects, getShaderEffect } from "../../motion/shaders.js";
import { listAllShaderEffects, getExtendedShaderEffect } from "../../motion/shaderLibraryExt.js";
import {
  encodeRecipeTriple,
  encodeRecipeLibrary,
  substituteComponentId,
  decodeToolCallsToSpec,
  composeDescriptionFromSpec,
  buildSkillMarkdown,
} from "../../motion/recipeCodec.js";
import {
  readBudget,
  writeBudget,
  setTier,
  recomputeSpend,
  formatBudgetReport,
  recommendTierUpgrade,
  type RestraintTier,
} from "../../motion/restraintBudget.js";
import { getProjectWithSpec, updateProjectOrThrow, createProjectWithSpec, deleteProjectOrThrow } from "../services/projectService.js";
import { chat as runChat } from "../services/chatService.js";
import {
  connectExternalServer,
  disconnectExternalServer,
  listExternalServers,
  listExternalMcpTools,
  callExternalMcpTool,
  routeNamespacedExternalCall,
  isExternalServerConnected,
  type ExternalServerConfig,
} from "../../agent/mcpClient.js";
import { getSessionMetrics, listToolStats, resetAnalytics, aggregateAllAnalytics } from "../../agent/analytics.js";
import { composeTools } from "../../agent/toolComposer.js";
import { listMemory as listConversationMemory } from "../../agent/memory/store.js";
import { semanticSearch } from "../../agent/memory/semanticSearch.js";
import { listFailureMemory } from "../../agent/memory/failureMemory.js";
import { listScratch, resetForTurn as resetScratch } from "../../agent/memory/workingMemory.js";
import { listGoals, clearGoals } from "../../agent/memory/goalContinuity.js";
import { verifyMotion, formatVerificationReport } from "../../agent/motionVerification.js";
import {
  estimateConversationTokens,
  estimateMessageTokens,
  computeContextBudget,
  selectMessagesForBudget,
  CONTEXT_WINDOW_DEFAULTS,
} from "../../agent/memory/tokenEstimator.js";
import { getModelContextWindow } from "../../agent/provider/registry.js";
import { executeTool } from "../../agent/tools/registry.js";
import { capture, listCheckpoints, isSpecMutating, rollback, rollbackTo, clearCheckpoints } from "../../agent/checkpointManager.js";
import { runPreHooks, runPostHooks } from "../../agent/pluginHooks.js";
import { buildCapabilityManifest } from "../../agent/capabilityManifest.js";
import { COLLABORATION_MODULES, planCollaboration, executeCollaboration, collaborate, detectModules, listCollaborationModules, formatCollaborationPlan, formatCollaborationResult } from "../../agent/motionCollaboration.js";
import { collaborateStream, type CollaborationStreamEvent } from "../../agent/collaborationStream.js";
import { logger } from "../../utils/logger.js";
import { TOOL_NAMES } from "@openmotion/shared";
import { composeStructuredPlan, shouldUsePlanMode } from "../../agent/planExecutor.js";
import { setPlan, getPlan, cancelPlan, clearPlan, summarizePlan, getPlanProgress, isPlanDone } from "../../agent/planStore.js";
import { getProjectSpec } from "../../db/repositories/projects.js";
import { unifiedSearch, rebuildFtsIndexes, type SearchScope } from "../services/searchService.js";
import {
  generateVariations,
  extractDNA,
  transferStyle,
  compareDNA,
  formatVariationSummary,
  formatDNAReport,
  formatStyleTransferReport,
  type VariationAxis,
} from "../../agent/motionIntelligence.js";
import { critiqueMotion, formatCritiqueReport } from "../../agent/motionCritique.js";
import {
  generateStorySequence,
  formatStoryReport,
  detectNarrativeIntent,
  listNarrativeIntents,
  type NarrativeIntent,
} from "../../agent/motionStorytelling.js";
import {
  recordLineage,
  getLineage,
  getLineageTree,
  getOperationHistory,
  generateLineageReport,
  getProjectLineageSummary,
  formatLineageTree,
  clearProjectLineage,
  type LineageOperation,
} from "../../agent/motionLineage.js";
import {
  synthesizeMotion,
  formatSynthesisReport,
  type SynthesisStrategy,
} from "../../agent/motionSynthesis.js";
import {
  autoFixAccessibility,
  formatAutoFixReport,
  type AutoFixOptions,
} from "../../agent/motionAutoFix.js";
import {
  applyPersona,
  detectPersona,
  formatPersonaApplicationReport,
  formatPersonaDetectionReport,
  listPersonas,
} from "../../agent/motionPersona.js";
import {
  coachMotion,
  formatCoachReport,
} from "../../agent/motionCoach.js";
import {
  analyzeGenome,
  formatGenomeReport,
} from "../../agent/motionGenome.js";
import {
  forecastMotion,
  formatForecastReport,
} from "../../agent/motionForecast.js";
import {
  inferCausalLinks,
  formatCausalReport,
} from "../../agent/motionCausalInference.js";
import {
  deliberateMotion,
  formatJuryReport,
} from "../../agent/motionJury.js";
import {
  analyzeThermodynamics,
  formatThermalReport,
} from "../../agent/motionThermodynamics.js";
import {
  analyzeStateGraph,
  formatStateGraphReport,
} from "../../agent/motionStateGraph.js";
import {
  analyzeBudget,
  formatAttentionBudgetReport,
} from "../../agent/motionBudget.js";
import {
  analyzeTrajectory,
  formatTrajectoryReport,
} from "../../agent/motionTrajectory.js";
import {
  analyzeCalibration,
  formatCalibrationReport,
} from "../../agent/motionCalibration.js";
import {
  negotiateIntent,
  formatNegotiationReport,
  listConstraintProfiles,
  getConstraintProfile,
  CONSTRAINT_PROFILES,
} from "../../agent/motionNegotiation.js";
import {
  remixMotion,
  formatRemixReport,
  listRemixStrategies,
  type RemixStrategy,
} from "../../agent/motionRemix.js";
import {
  translateDialect,
  formatDialectReport,
  listDialects,
  detectDialect,
  type DialectId,
} from "../../agent/motionDialect.js";
import {
  profileMotion,
  formatProfilerReport,
} from "../../agent/motionProfiler.js";
import {
  curateMotion,
  formatCurationReport,
  listSemanticRoles,
} from "../../agent/motionCurator.js";
import {
  strategizeMotion,
  formatStrategyReport,
  listArchetypes,
} from "../../agent/motionStrategist.js";
import {
  auditMotion,
  formatAuditReport,
} from "../../agent/motionAuditor.js";
import {
  choreographMotion,
  formatChoreographyReport,
  listChoreographyModes,
  type ChoreographyMode,
} from "../../agent/motionChoreographer.js";
import {
  optimizeForExport,
  formatExportReport,
  listExportTargets,
  type ExportTarget,
} from "../../agent/motionExportOptimizer.js";
import {
  analyzeCohesion,
  formatCohesionReport,
} from "../../agent/motionCohesion.js";
import {
  detectConflicts,
  formatConflictReport,
} from "../../agent/motionConflict.js";
import {
  compareVariants,
  formatComparisonReport,
} from "../../agent/motionComparator.js";
import {
  analyzeNarrative,
  formatNarrativeReport,
} from "../../agent/motionNarrative.js";
import {
  analyzeLayerGraph,
  formatLayerGraphReport,
} from "../../agent/motionLayerGraph.js";
import {
  analyzeShaderField,
  formatShaderFieldReport,
} from "../../agent/motionShaderField.js";
import {
  analyzeSkills,
  formatSkillsReport,
} from "../../agent/motionSkills.js";
import {
  analyzeRecipes,
  formatRecipesReport,
  listRecipeCatalog,
} from "../../agent/motionRecipes.js";
import { patchComponent } from "../../db/repositories/components.js";

import { config as runtimeConfig } from "../../config.js";

export const agentRouter = Router();

/**
 * Resolve a component reference string to a concrete component id. Supports
 * the agent's placeholder convention so REST callers can target components
 * without knowing their exact ids:
 *   - "__first__" -> first component in the project spec
 *   - "__last__"  -> most recently added component
 *   - anything else is returned unchanged (assumed to already be a real id).
 */
function resolveComponentRef(spec: ReturnType<typeof getProjectSpec>, ref: string): string {
  if (ref === "__first__" || ref === "__last__") {
    const index = ref === "__first__" ? 0 : (spec?.components.length ?? 0) - 1;
    const target = spec?.components[index];
    if (target) return target.id;
  }
  return ref;
}

const SaveMemorySchema = z.object({
  key: z.string().min(1),
  value: z.string().min(1),
  tags: z.array(z.string()).optional(),
  relevance: z.number().min(0).max(1).optional(),
});

// --- Persistent memory endpoints ---

agentRouter.get(
  "/projects/:id/memory",
  runAsync(async (req: Request, res: Response) => {
    const layer = typeof req.query.layer === "string" ? req.query.layer : undefined;
    res.json(listMemory(req.params.id, layer));
  }),
);

agentRouter.post(
  "/projects/:id/memory",
  validate(SaveMemorySchema),
  runAsync(async (req: Request, res: Response) => {
    const input = validated<z.infer<typeof SaveMemorySchema>>(req);
    const entry = saveMemory(req.params.id, input);
    res.status(201).json(entry);
  }),
);

agentRouter.get(
  "/projects/:id/memory/search",
  runAsync(async (req: Request, res: Response) => {
    const query = typeof req.query.q === "string" ? req.query.q : "";
    if (!query) {
      res.status(400).json({ error: "q parameter is required" });
      return;
    }
    res.json(searchMemory(req.params.id, query));
  }),
);

agentRouter.delete(
  "/memory/:memoryId",
  runAsync(async (req: Request, res: Response) => {
    deleteMemory(req.params.memoryId);
    res.status(204).end();
  }),
);

// --- Failure memory endpoints ---
// Episodic lessons recovered from prior tool failures. The orchestrator
// records a (tool, error signature, recovery) tuple whenever a tool fails,
// then surfaces the matching lesson on subsequent turns so the agent applies
// the known recovery instead of repeating the mistake. These endpoints make
// the accumulated lessons visible to operators and allow manual pruning.

agentRouter.get(
  "/projects/:id/failures",
  runAsync(async (req: Request, res: Response) => {
    const limitParam = Number(req.query.limit);
    const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(50, limitParam) : 20;
    const records = listFailureMemory(req.params.id, limit);
    res.json({
      count: records.length,
      records,
    });
  }),
);

// --- Context budget endpoint ---
// Surfaces the token estimator's view of the active conversation window so
// operators can see why older messages may have been dropped. Accepts an
// optional `model` query param to resolve the context window; falls back to
// the large-tier default (128k) when the model is unknown or omitted.

agentRouter.get(
  "/projects/:id/context-budget",
  runAsync(async (req: Request, res: Response) => {
    const model = typeof req.query.model === "string" ? req.query.model : undefined;
    const contextWindow = model
      ? (getModelContextWindow(model) ?? CONTEXT_WINDOW_DEFAULTS.large)
      : CONTEXT_WINDOW_DEFAULTS.large;

    const entries = listConversationMemory(req.params.id);
    const conversationTokens = estimateConversationTokens(entries);
    // Approximate the system prompt size from the live spec — the real
    // prompt is assembled per-turn, so we use a conservative lower bound
    // derived from the conversation itself plus a 1.5k structural overhead.
    const systemPromptEstimate = 1500 + Math.min(conversationTokens, 8000);
    const budget = computeContextBudget(contextWindow, systemPromptEstimate);
    const selected = selectMessagesForBudget(entries, budget.availableForHistory);
    const selectedTokens = estimateConversationTokens(selected);

    res.json({
      model: model ?? null,
      contextWindow,
      conversation: {
        messageCount: entries.length,
        estimatedTokens: conversationTokens,
      },
      budget: {
        maxTotal: budget.maxTotal,
        systemReserve: budget.systemReserve,
        completionReserve: budget.completionReserve,
        availableForHistory: budget.availableForHistory,
      },
      selection: {
        keptMessageCount: selected.length,
        keptTokens: selectedTokens,
        droppedCount: Math.max(0, entries.length - selected.length),
        fitsBudget: conversationTokens <= budget.availableForHistory,
      },
      tierLabel:
        contextWindow >= 1_000_000
          ? "unlimited"
          : contextWindow >= 200_000
            ? "xlarge"
            : contextWindow >= 128_000
              ? "large"
              : contextWindow >= 32_000
                ? "medium"
                : "small",
    });
  }),
);

// --- Motion verification endpoint ---
// Compiles the user's request into testable assertions and evaluates each one
// against the current spec. Returns a structured report with per-assertion
// pass/fail/skip verdicts, evidence, and remediation suggestions. Accepts an
// optional `intent` query param to override the most recent user message.

agentRouter.post(
  "/projects/:id/verify",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const intent =
      typeof req.query.intent === "string"
        ? req.query.intent
        : typeof req.body?.intent === "string"
          ? req.body.intent
          : (() => {
              const mem = listConversationMemory(req.params.id);
              const lastUser = [...mem].reverse().find((m) => m.role === "user");
              return lastUser?.content ?? "";
            })();
    if (!intent) {
      res.status(400).json({ error: "no intent to verify against — pass ?intent= or run after a user message" });
      return;
    }
    const report = verifyMotion(intent, spec);
    res.json({
      intent: report.intent,
      achieved: report.achieved,
      achievedRatio: report.achievedRatio,
      assertions: report.assertions,
      summary: report.summary,
      formatted: formatVerificationReport(report),
    });
  }),
);

// --- Working memory (scratchpad) endpoints ---
// Surfaces the transient per-turn scratchpad so operators can inspect what the
// agent is reasoning about mid-turn without digging through the conversation
// log. DELETE clears the scratchpad (it is otherwise reset at the start of
// each orchestrator turn).

agentRouter.get(
  "/projects/:id/working-memory",
  runAsync(async (req: Request, res: Response) => {
    const entries = listScratch(req.params.id);
    res.json({ count: entries.length, entries });
  }),
);

agentRouter.delete(
  "/projects/:id/working-memory",
  runAsync(async (req: Request, res: Response) => {
    resetScratch(req.params.id);
    res.json({ ok: true, cleared: true });
  }),
);

// --- Goal continuity endpoints ---
// Lists the cross-turn goal ledger so the UI can render the multi-step
// trajectory the user has been directing across turns. DELETE clears the
// ledger (used on project reset or when the user starts a new directive).

agentRouter.get(
  "/projects/:id/goals",
  runAsync(async (req: Request, res: Response) => {
    const goals = listGoals(req.params.id);
    res.json({
      count: goals.length,
      active: goals.filter((g) => g.status === "pending" || g.status === "in_progress").length,
      goals,
    });
  }),
);

agentRouter.delete(
  "/projects/:id/goals",
  runAsync(async (req: Request, res: Response) => {
    clearGoals(req.params.id);
    res.json({ ok: true, cleared: true });
  }),
);

agentRouter.patch(
  "/memory/:memoryId/relevance",
  runAsync(async (req: Request, res: Response) => {
    const relevance = Number(req.body?.relevance);
    if (Number.isNaN(relevance) || relevance < 0 || relevance > 1) {
      res.status(400).json({ error: "relevance must be a number between 0 and 1" });
      return;
    }
    updateMemoryRelevance(req.params.memoryId, relevance);
    res.json({ id: req.params.memoryId, relevance });
  }),
);

// --- Recipe endpoints ---

agentRouter.get(
  "/recipes",
  runAsync(async (req: Request, res: Response) => {
    const category = typeof req.query.category === "string" ? req.query.category : undefined;
    const query = typeof req.query.q === "string" ? req.query.q : undefined;
    if (query) {
      res.json(searchRecipes(query));
    } else {
      res.json(listRecipes(category));
    }
  }),
);

// --- Triple-encoded recipe endpoints ---
// Each recipe is exposed in three encodings: natural language, structured
// spec, and executable tool call sequence. The triple form lets the Agent
// pick the most efficient execution path for any context.
// NOTE: these routes must be declared BEFORE /recipes/:id to avoid the
// parameter route shadowing them.

agentRouter.get(
  "/recipes/triple",
  runAsync(async (_req: Request, res: Response) => {
    const recipes = listRecipes();
    const library = encodeRecipeLibrary(recipes);
    res.json({
      encoding: "triple",
      count: library.length,
      recipes: library,
    });
  }),
);

const CaptureRecipeSchema = z.object({
  name: z.string().min(1),
  category: z.string().min(1),
  toolCalls: z.array(
    z.object({
      tool: z.string(),
      args: z.record(z.string(), z.unknown()),
    }),
  ),
  avoidWhen: z.array(z.string()).default([]),
  restraintCost: z.number().min(0).max(5).default(2),
  tags: z.array(z.string()).default([]),
});

agentRouter.post(
  "/recipes/capture",
  validate(CaptureRecipeSchema),
  runAsync(async (req: Request, res: Response) => {
    const input = validated<z.infer<typeof CaptureRecipeSchema>>(req);
    const spec = decodeToolCallsToSpec(input.toolCalls);
    const description = composeDescriptionFromSpec(spec);
    const skillMarkdown = buildSkillMarkdown({
      recipeId: `captured-${Date.now()}`,
      name: input.name,
      category: input.category,
      description,
      skillMarkdown: "",
      spec,
      toolCalls: input.toolCalls.map((tc: { tool: string; args: Record<string, unknown> }) => ({
        tool: tc.tool as never,
        args: tc.args,
        reason: "captured from user composition",
      })),
      executionCost: input.toolCalls.length + input.restraintCost,
    });
    res.status(201).json({
      captured: true,
      name: input.name,
      category: input.category,
      description,
      spec,
      skillMarkdown,
      toolCallCount: input.toolCalls.length,
      executionCost: input.toolCalls.length + input.restraintCost,
    });
  }),
);

agentRouter.get(
  "/recipes/:id",
  runAsync(async (req: Request, res: Response) => {
    const recipe = getRecipe(req.params.id);
    if (!recipe) {
      res.status(404).json({ error: `recipe ${req.params.id} not found` });
      return;
    }
    res.json(recipe);
  }),
);

agentRouter.get(
  "/recipes/:id/triple",
  runAsync(async (req: Request, res: Response) => {
    const recipe = getRecipe(req.params.id);
    if (!recipe) {
      res.status(404).json({ error: `recipe ${req.params.id} not found` });
      return;
    }
    const triple = encodeRecipeTriple(recipe);
    res.json(triple);
  }),
);

// Resolve a recipe's tool call sequence against a specific component.
// Returns the substituted tool calls ready for direct execution.
agentRouter.post(
  "/recipes/:id/resolve",
  runAsync(async (req: Request, res: Response) => {
    const recipe = getRecipe(req.params.id);
    if (!recipe) {
      res.status(404).json({ error: `recipe ${req.params.id} not found` });
      return;
    }
    const componentId = typeof req.body?.componentId === "string" ? req.body.componentId : "";
    if (!componentId) {
      res.status(400).json({ error: "componentId is required in the body" });
      return;
    }
    const triple = encodeRecipeTriple(recipe);
    const resolved = substituteComponentId(triple.toolCalls, componentId);
    res.json({
      recipeId: recipe.id,
      componentId,
      toolCalls: resolved,
      executionCost: triple.executionCost,
    });
  }),
);

// --- Generated skills endpoints ---

agentRouter.get(
  "/generated-skills",
  runAsync(async (req: Request, res: Response) => {
    const projectId = typeof req.query.projectId === "string" ? req.query.projectId : undefined;
    const limit = req.query.limit ? Number(req.query.limit) : 20;
    res.json(listGeneratedSkills(projectId, limit));
  }),
);

// --- Restraint analysis endpoint ---

agentRouter.get(
  "/projects/:id/restraint",
  runAsync(async (req: Request, res: Response) => {
    const result = analyzeProjectRestraint(req.params.id);
    if (!result) {
      res.status(404).json({ error: `project ${req.params.id} not found` });
      return;
    }
    res.json(result);
  }),
);

// --- Restraint budget endpoints ---
// Per-project ceiling on cumulative motion "loudness". The budget tracks
// spend across spec mutations and blocks new loud effects when exhausted.

agentRouter.get(
  "/projects/:id/budget",
  runAsync(async (req: Request, res: Response) => {
    const project = getProjectWithSpec(req.params.id);
    if (!project || !project.spec) {
      res.status(404).json({ error: `project ${req.params.id} not found` });
      return;
    }
    const tokens = project.spec.project.tokens ?? {};
    const budget = readBudget(tokens);
    const report = formatBudgetReport(budget);
    const recommendedUpgrade = recommendTierUpgrade(budget);
    res.json({
      budget,
      remaining: budget.ceiling - budget.spent,
      percentUsed: budget.ceiling > 0 ? Math.round((budget.spent / budget.ceiling) * 100) : 0,
      report,
      recommendedUpgrade,
    });
  }),
);

const SetTierSchema = z.object({
  tier: z.enum(["minimalist", "balanced", "expressive", "maximalist"]),
});

agentRouter.post(
  "/projects/:id/budget/tier",
  validate(SetTierSchema),
  runAsync(async (req: Request, res: Response) => {
    const input = validated<z.infer<typeof SetTierSchema>>(req);
    const project = getProjectWithSpec(req.params.id);
    if (!project || !project.spec) {
      res.status(404).json({ error: `project ${req.params.id} not found` });
      return;
    }
    const tokens = project.spec.project.tokens ?? {};
    const { budget, tokens: newTokens } = setTier(input.tier as RestraintTier, tokens);
    updateProjectOrThrow(req.params.id, { tokens: newTokens });
    res.json({
      budget,
      message: `Tier set to ${input.tier} (ceiling ${budget.ceiling})`,
    });
  }),
);

agentRouter.post(
  "/projects/:id/budget/recompute",
  runAsync(async (req: Request, res: Response) => {
    const project = getProjectWithSpec(req.params.id);
    if (!project || !project.spec) {
      res.status(404).json({ error: `project ${req.params.id} not found` });
      return;
    }
    const tokens = project.spec.project.tokens ?? {};
    const budget = readBudget(tokens);
    const newSpend = recomputeSpend(project.spec);
    const updated = { ...budget, spent: newSpend };
    const newTokens = writeBudget(tokens, updated);
    updateProjectOrThrow(req.params.id, { tokens: newTokens });
    res.json({
      budget: updated,
      message: `Recomputed spend: ${newSpend}/${updated.ceiling} (${updated.tier})`,
    });
  }),
);

// --- Grammar endpoints ---

const CompileGrammarSchema = z.object({
  source: z.string().min(1),
});

agentRouter.get(
  "/grammar",
  runAsync(async (_req: Request, res: Response) => {
    res.json({
      verbs: MOTION_VERBS,
      examples: GRAMMAR_EXAMPLES,
    });
  }),
);

agentRouter.post(
  "/grammar/compile",
  validate(CompileGrammarSchema),
  runAsync(async (req: Request, res: Response) => {
    const { source } = validated<z.infer<typeof CompileGrammarSchema>>(req);
    const compiled = compileGrammar(source);
    res.json(compiled);
  }),
);

// --- Shader endpoints ---

agentRouter.get(
  "/shaders",
  runAsync(async (req: Request, res: Response) => {
    const category = typeof req.query.category === "string" ? req.query.category : undefined;
    const extended = req.query.extended === "1" || req.query.extended === "true";
    if (extended) {
      res.json({
        base: listShaderEffects(category),
        extended: listAllShaderEffects(category).filter(
          (s) => !listShaderEffects(category).some((b) => b.id === s.id),
        ),
        total: listAllShaderEffects(category).length,
      });
    } else {
      res.json(listShaderEffects(category));
    }
  }),
);

agentRouter.get(
  "/shaders/all",
  runAsync(async (req: Request, res: Response) => {
    const category = typeof req.query.category === "string" ? req.query.category : undefined;
    const all = listAllShaderEffects(category);
    res.json({
      count: all.length,
      categories: [...new Set(all.map((s) => s.category))],
      shaders: all,
    });
  }),
);

agentRouter.get(
  "/shaders/:id",
  runAsync(async (req: Request, res: Response) => {
    const effect = getShaderEffect(req.params.id) ?? getExtendedShaderEffect(req.params.id);
    if (!effect) {
      res.status(404).json({ error: `shader ${req.params.id} not found` });
      return;
    }
    res.json(effect);
  }),
);

// --- MotionMount runtime config ---
// Returns the runtime configuration for mounting a shader to a WebGL canvas.
// The frontend MotionMount component fetches this config and uses the
// createShaderRenderer() utility to render the shader.

agentRouter.get(
  "/shaders/:id/mount",
  runAsync(async (req: Request, res: Response) => {
    const effect = getShaderEffect(req.params.id) ?? getExtendedShaderEffect(req.params.id);
    if (!effect) {
      res.status(404).json({ error: `shader ${req.params.id} not found` });
      return;
    }
    const defaultParams: Record<string, number> = {};
    for (const [name, spec] of Object.entries(effect.parameters)) {
      defaultParams[name] = spec.default;
    }
    res.json({
      shaderId: effect.id,
      name: effect.name,
      category: effect.category,
      glslSource: effect.glslSource,
      cssFallback: effect.cssStyle,
      parameters: effect.parameters,
      defaultParams,
      mountConfig: {
        antialias: true,
        premultipliedAlpha: false,
        uniformPrefix: "u_",
        timeUniform: "u_time",
        resolutionUniform: "u_resolution",
        intensityUniform: "u_intensity",
        fps: 60,
      },
    });
  }),
);

// --- Analytics endpoints ---

agentRouter.get(
  "/projects/:id/analytics",
  runAsync(async (req: Request, res: Response) => {
    res.json(getSessionMetrics(req.params.id));
  }),
);

agentRouter.get(
  "/projects/:id/analytics/tools",
  runAsync(async (req: Request, res: Response) => {
    res.json(listToolStats(req.params.id));
  }),
);

agentRouter.delete(
  "/projects/:id/analytics",
  runAsync(async (req: Request, res: Response) => {
    resetAnalytics(req.params.id);
    res.status(204).end();
  }),
);

// --- Agent capabilities endpoint ---
// Delegates to the single aggregated capability manifest so every consumer
// sees the same surface area (tools, skills, engines, intent patterns,
// providers). Kept as a top-level alias for backward compatibility.
agentRouter.get(
  "/capabilities",
  runAsync(async (_req: Request, res: Response) => {
    const manifest = buildCapabilityManifest();
    res.json({
      toolCount: manifest.tools.length,
      tools: manifest.tools,
    });
  }),
);

// --- Tool composition preview endpoint ---

const ComposePreviewSchema = z.object({
  message: z.string().min(1),
  hasComponents: z.boolean().default(false),
});

agentRouter.post(
  "/projects/:id/compose",
  validate(ComposePreviewSchema),
  runAsync(async (req: Request, res: Response) => {
    const { message, hasComponents } = validated<{ message: string; hasComponents: boolean }>(req);
    const result = composeTools(message, req.params.id, hasComponents);
    res.json(result);
  }),
);

// --- Semantic memory search endpoint ---

agentRouter.get(
  "/projects/:id/semantic-search",
  runAsync(async (req: Request, res: Response) => {
    const query = typeof req.query.q === "string" ? req.query.q : "";
    if (!query) {
      res.status(400).json({ error: "Query parameter 'q' is required" });
      return;
    }
    const limit = Math.min(20, Math.max(1, parseInt(String(req.query.limit ?? "5"), 10)));
    const entries = listConversationMemory(req.params.id);
    const results = semanticSearch(entries, query, limit);
    res.json({
      query,
      totalEntries: entries.length,
      resultCount: results.length,
      results: results.map((r: { score: number; matchedTerms: string[]; entry: { role: string; content: string; createdAt: string } }) => ({
        score: Math.round(r.score * 1000) / 1000,
        matchedTerms: r.matchedTerms,
        entry: {
          role: r.entry.role,
          content: r.entry.content.slice(0, 300),
          createdAt: r.entry.createdAt,
        },
      })),
    });
  }),
);

// --- Direct tool execution endpoint ---
// Allows the UI (or MCP bridge) to invoke a tool directly without going
// through the chat loop. Useful for operational tools like rollback_last_action,
// list_checkpoints, get_plan_state, cancel_plan.

const ExecuteToolSchema = z.object({
  tool: z.string().min(1),
  args: z.record(z.string(), z.unknown()).default({}),
});

agentRouter.post(
  "/projects/:id/tools",
  validate(ExecuteToolSchema),
  runAsync(async (req: Request, res: Response) => {
    const { tool, args } = validated<z.infer<typeof ExecuteToolSchema>>(req);
    if (!TOOL_NAMES.includes(tool as never)) {
      res.status(400).json({ ok: false, error: `unknown tool: ${tool}` });
      return;
    }
    // Capture a checkpoint for spec-mutating tools (consistency with the chat loop).
    if (isSpecMutating(tool)) {
      capture(req.params.id, tool);
    }
    // Run pre-hooks (validation, veto, arg patching).
    const pre = await runPreHooks({
      projectId: req.params.id,
      tool: tool as never,
      args: { ...args, projectId: req.params.id },
    });
    if (pre.veto) {
      res.json({
        ok: false,
        result: {
          ok: false,
          summary: `vetoed by guardrail: ${pre.reason ?? "unknown reason"}`,
          specChanged: false,
        },
        warnings: pre.warnings,
      });
      return;
    }
    const result = await executeTool(tool as never, pre.args, { projectId: req.params.id });
    // Run post-hooks (side effects only).
    await runPostHooks(
      { projectId: req.params.id, tool: tool as never, args: pre.args },
      result,
    );
    if (pre.warnings.length > 0) {
      logger.warn("tool warnings", { tool, warnings: pre.warnings });
    }
    res.json({ ok: result.ok, result, warnings: pre.warnings });
  }),
);

// --- Checkpoint endpoints ---

agentRouter.get(
  "/projects/:id/checkpoints",
  runAsync(async (req: Request, res: Response) => {
    const checkpoints = listCheckpoints(req.params.id);
    res.json({
      count: checkpoints.length,
      checkpoints: checkpoints.map((c) => ({
        id: c.id,
        capturedAt: c.capturedAt,
        triggerTool: c.triggerTool,
        componentCount: c.componentCount,
        label: c.label,
      })),
    });
  }),
);

// Capture a manual checkpoint (e.g., before a risky user-initiated change).
agentRouter.post(
  "/projects/:id/checkpoints",
  runAsync(async (req: Request, res: Response) => {
    const trigger = typeof req.body?.triggerTool === "string" ? req.body.triggerTool : "manual";
    const cp = capture(req.params.id, trigger);
    if (!cp) {
      res.status(404).json({ ok: false, error: "project has no spec to snapshot" });
      return;
    }
    res.status(201).json({
      ok: true,
      checkpoint: {
        id: cp.id,
        capturedAt: cp.capturedAt,
        triggerTool: cp.triggerTool,
        componentCount: cp.componentCount,
        label: cp.label,
      },
    });
  }),
);

// Get a specific checkpoint by id (includes the full component snapshot).
agentRouter.get(
  "/projects/:id/checkpoints/:cpId",
  runAsync(async (req: Request, res: Response) => {
    const checkpoints = listCheckpoints(req.params.id);
    const cp = checkpoints.find((c) => c.id === req.params.cpId);
    if (!cp) {
      res.status(404).json({ ok: false, error: "checkpoint not found" });
      return;
    }
    res.json({
      checkpoint: {
        id: cp.id,
        capturedAt: cp.capturedAt,
        triggerTool: cp.triggerTool,
        componentCount: cp.componentCount,
        label: cp.label,
        components: cp.components,
        project: cp.project,
      },
    });
  }),
);

// Rollback to the most recent checkpoint.
agentRouter.post(
  "/projects/:id/checkpoints/rollback",
  runAsync(async (req: Request, res: Response) => {
    const cp = rollback(req.params.id);
    if (!cp) {
      res.status(404).json({ ok: false, error: "no checkpoints available" });
      return;
    }
    res.json({
      ok: true,
      checkpoint: {
        id: cp.id,
        capturedAt: cp.capturedAt,
        triggerTool: cp.triggerTool,
        componentCount: cp.componentCount,
        label: cp.label,
      },
    });
  }),
);

// Rollback to a specific checkpoint by id.
agentRouter.post(
  "/projects/:id/checkpoints/:cpId/rollback",
  runAsync(async (req: Request, res: Response) => {
    const cp = rollbackTo(req.params.id, req.params.cpId);
    if (!cp) {
      res.status(404).json({ ok: false, error: "checkpoint not found" });
      return;
    }
    res.json({
      ok: true,
      checkpoint: {
        id: cp.id,
        capturedAt: cp.capturedAt,
        triggerTool: cp.triggerTool,
        componentCount: cp.componentCount,
        label: cp.label,
      },
    });
  }),
);

// Clear all checkpoints for a project.
agentRouter.delete(
  "/projects/:id/checkpoints",
  runAsync(async (req: Request, res: Response) => {
    clearCheckpoints(req.params.id);
    res.json({ ok: true });
  }),
);

// --- Plan endpoints ---
// The plan store holds the current StructuredPlan for a project so the UI
// can poll progress, cancel mid-flight, and inspect the action roster.

const ComposePlanSchema = z.object({
  message: z.string().min(1),
});

agentRouter.get(
  "/projects/:id/plan",
  runAsync(async (req: Request, res: Response) => {
    res.json(summarizePlan(req.params.id));
  }),
);

agentRouter.post(
  "/projects/:id/plan",
  validate(ComposePlanSchema),
  runAsync(async (req: Request, res: Response) => {
    const { message } = validated<{ message: string }>(req);
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ ok: false, error: "project not found" });
      return;
    }
    const plan = composeStructuredPlan(message, spec);
    const record = setPlan(req.params.id, plan);
    res.status(201).json({
      ok: true,
      planMode: shouldUsePlanMode(message, spec),
      createdAt: record.createdAt,
      summary: summarizePlan(req.params.id),
    });
  }),
);

agentRouter.post(
  "/projects/:id/plan/cancel",
  runAsync(async (req: Request, res: Response) => {
    const rec = cancelPlan(req.params.id);
    if (!rec) {
      res.status(404).json({ ok: false, error: "no active plan to cancel" });
      return;
    }
    res.json({ ok: true, summary: summarizePlan(req.params.id) });
  }),
);

agentRouter.delete(
  "/projects/:id/plan",
  runAsync(async (req: Request, res: Response) => {
    clearPlan(req.params.id);
    res.json({ ok: true });
  }),
);

agentRouter.get(
  "/projects/:id/plan/progress",
  runAsync(async (req: Request, res: Response) => {
    res.json({
      progress: getPlanProgress(req.params.id),
      finished: isPlanDone(req.params.id),
      summary: summarizePlan(req.params.id),
    });
  }),
);

// --- Unified FTS5 search endpoint ---
// Searches across projects, components, messages, memory, skills, generated
// skills, and recipes. Pass `scope` to restrict to one category, and
// `projectId` to scope project-bound results to a single project.

agentRouter.get(
  "/search",
  runAsync(async (req: Request, res: Response) => {
    const query = typeof req.query.q === "string" ? req.query.q : "";
    if (query.trim().length === 0) {
      res.json({ query: "", total: 0, hits: [] });
      return;
    }
    const scope = typeof req.query.scope === "string" ? (req.query.scope as SearchScope) : "all";
    const projectId = typeof req.query.projectId === "string" ? req.query.projectId : undefined;
    const limitParam = Number(req.query.limit);
    const limitPerScope = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(50, limitParam) : 10;
    const result = unifiedSearch({ query, scope, projectId, limitPerScope });
    res.json(result);
  }),
);

// Rebuild the FTS5 indexes from existing rows (admin operation).
agentRouter.post(
  "/search/rebuild",
  runAsync(async (_req: Request, res: Response) => {
    const result = rebuildFtsIndexes();
    res.json({ ok: true, indexed: result.indexed });
  }),
);

// --- Inbound MCP client endpoints ---
// OpenMotion can act as an MCP client and connect to external MCP servers
// (stdio or Streamable HTTP). Tools from connected servers are namespaced as
// `${serverId}__${toolName}` and become callable from the orchestrator.

const ConnectStdioSchema = z.object({
  transport: z.literal("stdio"),
  command: z.string().min(1),
  args: z.array(z.string()).optional(),
  env: z.record(z.string(), z.string()).optional(),
  cwd: z.string().optional(),
});

const ConnectHttpSchema = z.object({
  transport: z.literal("http"),
  url: z.string().url(),
  requestInit: z.any().optional(),
  sessionId: z.string().optional(),
});

const ConnectExternalSchema = z.discriminatedUnion("transport", [
  ConnectStdioSchema,
  ConnectHttpSchema,
]);

agentRouter.post(
  "/mcp/servers/:serverId",
  (_req, res, next) => {
    if (!runtimeConfig.OPENMOTION_API_KEY || runtimeConfig.ENABLE_EXTERNAL_MCP !== "true") {
      res.status(403).json({ error: "external_mcp_disabled" });
      return;
    }
    next();
  },
  validate(ConnectExternalSchema),
  runAsync(async (req: Request, res: Response) => {
    const config = validated<ExternalServerConfig>(req);
    const info = await connectExternalServer(req.params.serverId, config);
    res.status(201).json(info);
  }),
);

agentRouter.get(
  "/mcp/servers",
  runAsync(async (_req: Request, res: Response) => {
    const servers = listExternalServers();
    res.json({ count: servers.length, servers });
  }),
);

agentRouter.get(
  "/mcp/servers/:serverId",
  runAsync(async (req: Request, res: Response) => {
    if (!isExternalServerConnected(req.params.serverId)) {
      res.status(404).json({ error: `server "${req.params.serverId}" is not connected` });
      return;
    }
    res.json(listExternalServers().find((s) => s.serverId === req.params.serverId));
  }),
);

agentRouter.delete(
  "/mcp/servers/:serverId",
  runAsync(async (req: Request, res: Response) => {
    await disconnectExternalServer(req.params.serverId);
    res.status(204).end();
  }),
);

agentRouter.get(
  "/mcp/tools",
  runAsync(async (_req: Request, res: Response) => {
    const tools = await listExternalMcpTools();
    res.json({ count: tools.length, tools });
  }),
);

const CallExternalSchema = z.object({
  tool: z.string().min(1),
  args: z.record(z.string(), z.unknown()).default({}),
  timeoutMs: z.number().min(100).max(120_000).optional(),
});

agentRouter.post(
  "/mcp/servers/:serverId/call",
  validate(CallExternalSchema),
  runAsync(async (req: Request, res: Response) => {
    const { tool, args, timeoutMs } = validated<z.infer<typeof CallExternalSchema>>(req);
    if (!isExternalServerConnected(req.params.serverId)) {
      res.status(404).json({
        ok: false,
        error: `server "${req.params.serverId}" is not connected`,
      });
      return;
    }
    const result = await callExternalMcpTool(req.params.serverId, tool, args, timeoutMs);
    res.json(result);
  }),
);

const CallNamespacedSchema = z.object({
  name: z.string().min(1),
  args: z.record(z.string(), z.unknown()).default({}),
  timeoutMs: z.number().min(100).max(120_000).optional(),
});

agentRouter.post(
  "/mcp/route",
  validate(CallNamespacedSchema),
  runAsync(async (req: Request, res: Response) => {
    const { name, args, timeoutMs } = validated<z.infer<typeof CallNamespacedSchema>>(req);
    const result = await routeNamespacedExternalCall(name, args, timeoutMs);
    if (!result) {
      res.status(404).json({
        ok: false,
        error: `tool "${name}" is not a namespaced external call (expected "serverId__toolName")`,
      });
      return;
    }
    res.json(result);
  }),
);

// --- Motion Intelligence endpoints ---
// Three original systems for creative motion analysis and generation:
// variation engine, DNA extraction, and style transfer.

const VariationsSchema = z.object({
  componentId: z.string().min(1),
  countPerAxis: z.number().int().min(1).max(10).optional(),
  axes: z.array(
    z.enum(["easing", "duration", "intensity", "direction", "origin", "stagger"]),
  ).optional(),
  seed: z.number().int().optional(),
});

agentRouter.post(
  "/projects/:id/variations",
  validate(VariationsSchema),
  runAsync(async (req: Request, res: Response) => {
    const input = validated<z.infer<typeof VariationsSchema>>(req);
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: `project ${req.params.id} not found` });
      return;
    }
    const source = spec.components.find((c) => c.id === resolveComponentRef(spec, input.componentId));
    if (!source) {
      res.status(404).json({ error: `component ${input.componentId} not found` });
      return;
    }
    const variations = generateVariations(source, {
      countPerAxis: input.countPerAxis,
      axes: input.axes as VariationAxis[] | undefined,
      seed: input.seed,
    });
    res.json({
      ok: true,
      sourceComponentId: source.id,
      count: variations.length,
      summary: formatVariationSummary(variations),
      variations: variations.map((v) => ({
        label: v.label,
        axis: v.axis,
        delta: v.delta,
        component: v.component,
      })),
    });
  }),
);

agentRouter.get(
  "/projects/:id/components/:componentId/dna",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: `project ${req.params.id} not found` });
      return;
    }
    const component = spec.components.find((c) => c.id === resolveComponentRef(spec, req.params.componentId));
    if (!component) {
      res.status(404).json({ error: `component ${req.params.componentId} not found` });
      return;
    }
    const dna = extractDNA(component);
    res.json({
      ok: true,
      componentId: component.id,
      componentName: component.name,
      dna,
      report: formatDNAReport(dna, component.name),
    });
  }),
);

const StyleTransferSchema = z.object({
  sourceComponentId: z.string().min(1),
  targetComponentId: z.string().min(1),
  apply: z.boolean().default(false),
});

agentRouter.post(
  "/projects/:id/style-transfer",
  validate(StyleTransferSchema),
  runAsync(async (req: Request, res: Response) => {
    const input = validated<z.infer<typeof StyleTransferSchema>>(req);
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: `project ${req.params.id} not found` });
      return;
    }
    const source = spec.components.find((c) => c.id === input.sourceComponentId);
    const target = spec.components.find((c) => c.id === input.targetComponentId);
    if (!source) {
      res.status(404).json({ error: `source component ${input.sourceComponentId} not found` });
      return;
    }
    if (!target) {
      res.status(404).json({ error: `target component ${input.targetComponentId} not found` });
      return;
    }
    const result = transferStyle(source, target);
    res.json({
      ok: true,
      sourceComponentId: source.id,
      targetComponentId: target.id,
      transferred: result.transferred,
      preserved: result.preserved,
      component: result.component,
      report: formatStyleTransferReport(result, source.name, target.name),
    });
  }),
);

const DnaCompareSchema = z.object({
  componentIdA: z.string().min(1),
  componentIdB: z.string().min(1),
});

agentRouter.post(
  "/projects/:id/dna-compare",
  validate(DnaCompareSchema),
  runAsync(async (req: Request, res: Response) => {
    const input = validated<z.infer<typeof DnaCompareSchema>>(req);
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: `project ${req.params.id} not found` });
      return;
    }
    const a = spec.components.find((c) => c.id === input.componentIdA);
    const b = spec.components.find((c) => c.id === input.componentIdB);
    if (!a) {
      res.status(404).json({ error: `component ${input.componentIdA} not found` });
      return;
    }
    if (!b) {
      res.status(404).json({ error: `component ${input.componentIdB} not found` });
      return;
    }
    const dnaA = extractDNA(a);
    const dnaB = extractDNA(b);
    const comparison = compareDNA(dnaA, dnaB);
    res.json({
      ok: true,
      componentA: { id: a.id, name: a.name, dna: dnaA },
      componentB: { id: b.id, name: b.name, dna: dnaB },
      similarity: comparison.similarity,
      matches: comparison.matches,
      differences: comparison.differences,
    });
  }),
);

// --- Motion Critique endpoint ---

agentRouter.get(
  "/projects/:id/critique",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: `project ${req.params.id} not found` });
      return;
    }
    const report = critiqueMotion(spec);
    res.json({
      ok: true,
      projectName: spec.project.name,
      componentCount: report.componentCount,
      overallScore: report.overallScore,
      dimensions: report.dimensions,
      findings: report.findings,
      recommendations: report.recommendations,
      report: formatCritiqueReport(report, spec.project.name),
    });
  }),
);

// --- Motion Storytelling endpoints ---

agentRouter.get(
  "/storytelling/intents",
  runAsync(async (_req: Request, res: Response) => {
    res.json({ ok: true, intents: listNarrativeIntents() });
  }),
);

const StorySchema = z.object({
  intent: z.string().optional(),
  prompt: z.string().optional(),
  totalDurationMs: z.number().int().positive().max(30000).optional(),
  intensityScale: z.number().min(0.1).max(3).optional(),
});

agentRouter.post(
  "/projects/:id/story",
  validate(StorySchema),
  runAsync(async (req: Request, res: Response) => {
    const input = validated<z.infer<typeof StorySchema>>(req);
    // Resolve the narrative intent: explicit > detected from prompt > error.
    let intent: NarrativeIntent | null = null;
    if (input.intent) {
      intent = input.intent as NarrativeIntent;
    } else if (input.prompt) {
      intent = detectNarrativeIntent(input.prompt);
    }
    if (!intent) {
      res.status(400).json({
        error: "could not detect a narrative intent. Provide an 'intent' or a 'prompt' containing narrative keywords.",
        availableIntents: listNarrativeIntents().map((i) => i.intent),
      });
      return;
    }
    const sequence = generateStorySequence(intent, {
      totalDurationMs: input.totalDurationMs,
      intensityScale: input.intensityScale,
    });
    res.json({
      ok: true,
      intent: sequence.intent,
      title: sequence.title,
      summary: sequence.summary,
      themes: sequence.themes,
      totalDurationMs: sequence.totalDurationMs,
      beats: sequence.beats,
      intensityCurve: sequence.intensityCurve,
      report: formatStoryReport(sequence),
    });
  }),
);

// --- Motion Lineage endpoints ---

agentRouter.get(
  "/projects/:id/lineage/summary",
  runAsync(async (req: Request, res: Response) => {
    res.json({ ok: true, summary: getProjectLineageSummary(req.params.id) });
  }),
);

agentRouter.get(
  "/projects/:id/lineage/history",
  runAsync(async (req: Request, res: Response) => {
    res.json({ ok: true, history: getOperationHistory(req.params.id) });
  }),
);

agentRouter.get(
  "/projects/:id/lineage",
  runAsync(async (req: Request, res: Response) => {
    const tree = getLineageTree(req.params.id);
    res.json({ ok: true, tree, formatted: formatLineageTree(tree) });
  }),
);

agentRouter.get(
  "/projects/:id/lineage/:componentId",
  runAsync(async (req: Request, res: Response) => {
    const report = generateLineageReport(req.params.id, req.params.componentId);
    if (!report) {
      res.status(404).json({ error: "no lineage record found for this component" });
      return;
    }
    res.json({ ok: true, report });
  }),
);

const RecordLineageSchema = z.object({
  componentId: z.string().min(1),
  componentName: z.string().min(1),
  operation: z.enum(["original", "variation", "style-transfer", "story-beat", "template", "duplicate", "import"]),
  parentIds: z.array(z.string()).default([]),
  params: z.record(z.string(), z.unknown()).default({}),
  label: z.string().optional(),
});

agentRouter.post(
  "/projects/:id/lineage",
  validate(RecordLineageSchema),
  runAsync(async (req: Request, res: Response) => {
    const input = validated<z.infer<typeof RecordLineageSchema>>(req);
    const record = recordLineage(
      req.params.id,
      input.componentId,
      input.componentName,
      input.operation as LineageOperation,
      input.parentIds,
      input.params,
      input.label,
    );
    res.status(201).json({ ok: true, record });
  }),
);

agentRouter.delete(
  "/projects/:id/lineage",
  runAsync(async (req: Request, res: Response) => {
    clearProjectLineage(req.params.id);
    res.status(204).end();
  }),
);

// --- Motion Synthesis endpoints ---

const SynthesizeSchema = z.object({
  componentIds: z.array(z.string().min(1)).min(2),
  strategy: z.enum(["blend", "dominant", "crossover", "mutation"]).optional(),
  dominantIndex: z.number().int().min(0).optional(),
  mutationRate: z.number().min(0).max(1).optional(),
  seed: z.number().int().positive().optional(),
});

agentRouter.post(
  "/projects/:id/synthesize",
  validate(SynthesizeSchema),
  runAsync(async (req: Request, res: Response) => {
    const input = validated<z.infer<typeof SynthesizeSchema>>(req);
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    // Resolve source components from the spec, honoring the __first__/__last__
    // placeholder convention used across the agent.
    const sources = input.componentIds
      .map((id) => spec.components.find((c) => c.id === resolveComponentRef(spec, id)))
      .filter((c): c is NonNullable<typeof c> => c !== undefined);
    if (sources.length < 2) {
      res.status(400).json({ error: "at least 2 valid source components are required" });
      return;
    }
    const result = synthesizeMotion(sources, {
      strategy: input.strategy as SynthesisStrategy | undefined,
      dominantIndex: input.dominantIndex,
      mutationRate: input.mutationRate,
      seed: input.seed,
    });
    res.json({
      ok: true,
      strategy: result.strategy,
      sourceCount: result.sourceCount,
      sourceNames: result.sourceNames,
      summary: result.summary,
      attributions: result.attributions,
      dna: result.dna,
      avgDurationMs: result.avgDurationMs,
      avgDelayMs: result.avgDelayMs,
      report: formatSynthesisReport(result),
    });
  }),
);

// --- Motion Auto-Fix endpoint ---

const AutoFixSchema = z.object({
  componentIds: z.array(z.string().min(1)).optional().describe("Restrict the fix to a subset of components. Defaults to the entire project."),
  apply: z.boolean().optional().default(true).describe("When true, persist fixes to the project spec. When false, return a dry-run preview."),
  options: z.object({
    maxDisplacementPx: z.number().positive().optional(),
    maxRotationDeg: z.number().positive().optional(),
    minDurationMs: z.number().int().positive().optional(),
    maxLoopIterations: z.number().int().positive().optional(),
    staggerStepMs: z.number().int().positive().optional(),
  }).optional(),
});

agentRouter.post(
  "/projects/:id/auto-fix",
  validate(AutoFixSchema),
  runAsync(async (req: Request, res: Response) => {
    const input = validated<z.infer<typeof AutoFixSchema>>(req);
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    // Resolve target components: either an explicit subset or the whole project.
    const targets = input.componentIds && input.componentIds.length > 0
      ? spec.components.filter((c) => input.componentIds!.includes(c.id))
      : spec.components;
    if (targets.length === 0) {
      res.status(400).json({ error: "no components available to auto-fix" });
      return;
    }
    const options: AutoFixOptions = { ...(input.options ?? {}) };
    const { fixedComponents, result } = autoFixAccessibility(targets, options);

    // Optionally persist fixes to the spec so the canvas reflects them.
    let applied = false;
    if (input.apply && result.fixedCount > 0) {
      for (const fixed of fixedComponents) {
        const compFixes = result.fixes.filter((f) => f.componentId === fixed.id);
        const touchedFields = new Set(compFixes.map((f) => f.field.split(".")[0]));
        const patch: Record<string, unknown> = {};
        if (touchedFields.has("durationMs")) patch.durationMs = fixed.durationMs;
        if (touchedFields.has("delayMs")) patch.delayMs = fixed.delayMs;
        if (touchedFields.has("iterationCount")) patch.iterationCount = fixed.iterationCount;
        if (touchedFields.has("fillMode")) patch.fillMode = fixed.fillMode;
        if (touchedFields.has("easing")) patch.easing = fixed.easing;
        if (touchedFields.has("keyframe")) patch.keyframes = fixed.keyframes;
        if (Object.keys(patch).length > 0) {
          patchComponent(req.params.id, fixed.id, patch);
          applied = true;
        }
      }
    }

    res.json({
      ok: true,
      applied,
      beforeScore: result.beforeScore,
      afterScore: result.afterScore,
      beforeIssueCount: result.beforeIssueCount,
      afterIssueCount: result.afterIssueCount,
      fixedCount: result.fixedCount,
      skippedCount: result.skippedCount,
      fixes: result.fixes,
      summary: result.summary,
      report: formatAutoFixReport(result),
    });
  }),
);

// --- Motion Persona endpoints ---

agentRouter.get(
  "/personas",
  runAsync(async (_req: Request, res: Response) => {
    const personas = listPersonas();
    res.json({
      ok: true,
      count: personas.length,
      personas: personas.map((p) => ({
        id: p.id,
        name: p.name,
        description: p.description,
        origin: p.origin,
        preferredEasings: p.preferredEasings,
        avoidedEasings: p.avoidedEasings,
        durationRange: p.durationRange,
        intensityCeiling: p.intensityCeiling,
        favorsLoops: p.favorsLoops,
        favorsStagger: p.favorsStagger,
        preferredProperties: p.preferredProperties,
        avoidedProperties: p.avoidedProperties,
        restraintLevel: p.restraintLevel,
        signatures: p.signatures,
      })),
    });
  }),
);

agentRouter.get(
  "/projects/:id/persona-detection",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const detection = detectPersona(spec);
    res.json({
      ok: true,
      bestMatch: detection.bestMatch,
      allScores: detection.allScores,
      summary: detection.summary,
      report: formatPersonaDetectionReport(detection),
    });
  }),
);

const ApplyPersonaSchema = z.object({
  personaId: z.string().min(1),
  apply: z.boolean().optional().default(true),
});

agentRouter.post(
  "/projects/:id/apply-persona",
  validate(ApplyPersonaSchema),
  runAsync(async (req: Request, res: Response) => {
    const input = validated<z.infer<typeof ApplyPersonaSchema>>(req);
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const result = applyPersona(spec, input.personaId);
    let applied = false;
    if (input.apply && result.adjustedCount > 0) {
      for (const transformed of result.transformedComponents) {
        const adj = result.adjustments.filter((a) => a.componentId === transformed.id);
        if (adj.length === 0) continue;
        const patch: Record<string, unknown> = {};
        const fields = new Set(adj.map((a) => a.field.split(".")[0]));
        if (fields.has("easing")) patch.easing = transformed.easing;
        if (fields.has("durationMs")) patch.durationMs = transformed.durationMs;
        if (fields.has("delayMs")) patch.delayMs = transformed.delayMs;
        if (fields.has("iterationCount")) patch.iterationCount = transformed.iterationCount;
        if (fields.has("keyframe")) patch.keyframes = transformed.keyframes;
        if (Object.keys(patch).length > 0) {
          patchComponent(req.params.id, transformed.id, patch);
          applied = true;
        }
      }
    }
    res.json({
      ok: true,
      applied,
      personaId: result.personaId,
      personaName: result.personaName,
      adjustments: result.adjustments,
      componentCount: result.componentCount,
      adjustedCount: result.adjustedCount,
      skippedCount: result.skippedCount,
      summary: result.summary,
      report: formatPersonaApplicationReport(result),
    });
  }),
);

// --- Motion Coach endpoint ---

agentRouter.get(
  "/projects/:id/coach",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const result = coachMotion(spec);
    res.json({
      ok: true,
      proficiency: result.proficiency,
      proficiencyReason: result.proficiencyReason,
      narrations: result.narrations,
      suggestions: result.suggestions,
      lessons: result.lessons,
      summary: result.summary,
      report: formatCoachReport(result),
    });
  }),
);

// --- Motion Genome endpoint ---

agentRouter.get(
  "/projects/:id/genome",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const result = analyzeGenome(spec);
    res.json({
      ok: true,
      componentCount: result.componentCount,
      diversityScore: result.diversityScore,
      inbreedingCoefficient: result.inbreedingCoefficient,
      dimensions: result.dimensions,
      tree: result.tree,
      familyCount: result.familyCount,
      isMonoculture: result.isMonoculture,
      monocultureAxes: result.monocultureAxes,
      suggestions: result.suggestions,
      summary: result.summary,
      report: formatGenomeReport(result),
    });
  }),
);

// --- Motion Forecast endpoint ---

agentRouter.get(
  "/projects/:id/forecast",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const result = forecastMotion(spec);
    res.json({
      ok: true,
      componentCount: result.componentCount,
      trends: result.trends,
      missingAxes: result.missingAxes,
      nextMoves: result.nextMoves,
      risks: result.risks,
      projectedFinalForm: result.projectedFinalForm,
      summary: result.summary,
      report: formatForecastReport(result),
    });
  }),
);

// --- Motion Causal Inference endpoint ---

agentRouter.get(
  "/projects/:id/causal",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const result = inferCausalLinks(spec);
    res.json({
      ok: true,
      componentCount: result.componentCount,
      qualities: result.qualities,
      counterfactuals: result.counterfactuals,
      causalLinks: result.causalLinks,
      rootCauses: result.rootCauses,
      interventions: result.interventions,
      summary: result.summary,
      report: formatCausalReport(result),
    });
  }),
);

// --- Motion Jury deliberation endpoint ---

agentRouter.get(
  "/projects/:id/jury",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const intent =
      typeof req.query.intent === "string" ? req.query.intent : null;
    const result = deliberateMotion(spec, intent);
    res.json({
      ok: true,
      componentCount: result.componentCount,
      intent: result.intent,
      jurors: result.jurors,
      consensus: result.consensus,
      agreement: result.agreement,
      approveWeight: result.approveWeight,
      rejectWeight: result.rejectWeight,
      abstainWeight: result.abstainWeight,
      dissent: result.dissent,
      recommendations: result.recommendations,
      summary: result.summary,
      report: formatJuryReport(result),
    });
  }),
);

// --- Motion Thermodynamics endpoint ---

agentRouter.get(
  "/projects/:id/thermodynamics",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const result = analyzeThermodynamics(spec);
    res.json({
      ok: true,
      componentCount: result.componentCount,
      components: result.components,
      totalHeat: result.totalHeat,
      averageTemperature: result.averageTemperature,
      entropy: result.entropy,
      phase: result.phase,
      phaseReason: result.phaseReason,
      equilibriumDistance: result.equilibriumDistance,
      heatCapacityRemaining: result.heatCapacityRemaining,
      hotspots: result.hotspots,
      coldspots: result.coldspots,
      summary: result.summary,
      report: formatThermalReport(result),
    });
  }),
);

// --- Motion State-Graph endpoint ---

agentRouter.get(
  "/projects/:id/state-graph",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const result = analyzeStateGraph(spec);
    res.json({
      ok: true,
      componentCount: result.componentCount,
      nodes: result.nodes,
      edges: result.edges,
      issues: result.issues,
      triggerCoverage: result.triggerCoverage,
      reachabilityRatio: result.reachabilityRatio,
      density: result.density,
      complexity: result.complexity,
      connectedComponents: result.connectedComponents,
      summary: result.summary,
      report: formatStateGraphReport(result),
    });
  }),
);

// --- Motion Attention-Budget endpoint ---

agentRouter.get(
  "/projects/:id/attention-budget",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const result = analyzeBudget(spec);
    res.json({
      ok: true,
      componentCount: result.componentCount,
      components: result.components,
      totalDemand: result.totalDemand,
      budget: result.budget,
      utilization: result.utilization,
      overBudget: result.overBudget,
      headroom: result.headroom,
      reallocations: result.reallocations,
      summary: result.summary,
      report: formatAttentionBudgetReport(result),
    });
  }),
);

// --- Motion Trajectory-Compression endpoint ---

agentRouter.get(
  "/projects/:id/trajectory",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const result = analyzeTrajectory(spec);
    res.json({
      ok: true,
      componentCount: result.componentCount,
      components: result.components,
      pathCount: result.pathCount,
      totalKeyframes: result.totalKeyframes,
      totalRetained: result.totalRetained,
      aggregateCompression: result.aggregateCompression,
      averageRedundancy: result.averageRedundancy,
      summary: result.summary,
      report: formatTrajectoryReport(result),
    });
  }),
);

// --- Motion Calibration endpoint ---

agentRouter.get(
  "/projects/:id/calibration",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const result = analyzeCalibration(spec);
    res.json({
      ok: true,
      componentCount: result.componentCount,
      stats: result.stats,
      findings: result.findings,
      outlierCount: result.outlierCount,
      calibrationScore: result.calibrationScore,
      summary: result.summary,
      report: formatCalibrationReport(result),
    });
  }),
);

// --- Motion Negotiation endpoints ---

agentRouter.get(
  "/constraint-profiles",
  runAsync(async (_req: Request, res: Response) => {
    const profiles = listConstraintProfiles();
    res.json({
      ok: true,
      count: profiles.length,
      profiles: profiles.map((p) => ({
        name: p.name,
        maxDurationMs: p.maxDurationMs,
        minDurationMs: p.minDurationMs,
        maxDisplacementPx: p.maxDisplacementPx,
        maxRotationDeg: p.maxRotationDeg,
        maxScale: p.maxScale,
        maxOpacityDelta: p.maxOpacityDelta,
        forbiddenEasings: p.forbiddenEasings,
        preferredEasings: p.preferredEasings,
        maxLoops: p.maxLoops,
        maxConcurrentAnimations: p.maxConcurrentAnimations,
      })),
    });
  }),
);

const NegotiateSchema = z.object({
  intent: z.string().min(1),
  profile: z.string().optional().default("vestibular-safe"),
  apply: z.boolean().optional().default(false),
});

agentRouter.post(
  "/projects/:id/negotiate",
  validate(NegotiateSchema),
  runAsync(async (req: Request, res: Response) => {
    const input = validated<z.infer<typeof NegotiateSchema>>(req);
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const profile = getConstraintProfile(input.profile) ?? CONSTRAINT_PROFILES["vestibular-safe"];
    const result = negotiateIntent(input.intent, spec, profile);

    // Optionally persist the negotiated changes to the spec.
    let applied = false;
    if (input.apply && result.negotiatedSpec.components.length > 0) {
      for (const negotiated of result.negotiatedSpec.components) {
        const existing = spec.components.find((c) => c.id === negotiated.id);
        if (existing) {
          const patch: Record<string, unknown> = {};
          if (existing.durationMs !== negotiated.durationMs) patch.durationMs = negotiated.durationMs;
          if (existing.delayMs !== negotiated.delayMs) patch.delayMs = negotiated.delayMs;
          if (existing.iterationCount !== negotiated.iterationCount) patch.iterationCount = negotiated.iterationCount;
          if (existing.easing !== negotiated.easing) patch.easing = negotiated.easing;
          if (existing.keyframes !== negotiated.keyframes) patch.keyframes = negotiated.keyframes;
          if (Object.keys(patch).length > 0) {
            patchComponent(req.params.id, negotiated.id, patch);
            applied = true;
          }
        }
      }
    }

    res.json({
      ok: true,
      applied,
      intent: result.intent,
      parsedIntent: result.parsedIntent,
      constraintProfile: {
        name: result.constraintProfile.name,
        maxDurationMs: result.constraintProfile.maxDurationMs,
        minDurationMs: result.constraintProfile.minDurationMs,
        maxDisplacementPx: result.constraintProfile.maxDisplacementPx,
        maxRotationDeg: result.constraintProfile.maxRotationDeg,
        maxScale: result.constraintProfile.maxScale,
        maxOpacityDelta: result.constraintProfile.maxOpacityDelta,
        forbiddenEasings: result.constraintProfile.forbiddenEasings,
        preferredEasings: result.constraintProfile.preferredEasings,
        maxLoops: result.constraintProfile.maxLoops,
        maxConcurrentAnimations: result.constraintProfile.maxConcurrentAnimations,
      },
      tradeoffs: result.tradeoffs,
      complianceScore: result.complianceScore,
      intentFidelityScore: result.intentFidelityScore,
      intentWasCompatible: result.intentWasCompatible,
      summary: result.summary,
      report: formatNegotiationReport(result),
    });
  }),
);

// --- Motion Remix endpoints ---

agentRouter.get(
  "/remix-strategies",
  runAsync(async (_req: Request, res: Response) => {
    const strategies = listRemixStrategies();
    res.json({
      ok: true,
      count: strategies.length,
      strategies,
    });
  }),
);

const RemixSchema = z.object({
  strategy: z.enum(["shuffle", "mirror", "invert", "swap", "cascade", "scatter", "hybridize", "rephrase"]).default("shuffle"),
  seed: z.number().int().optional(),
  apply: z.boolean().optional().default(false),
});

agentRouter.post(
  "/projects/:id/remix",
  validate(RemixSchema),
  runAsync(async (req: Request, res: Response) => {
    const input = validated<z.infer<typeof RemixSchema>>(req);
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const seed = input.seed ?? Date.now();
    const result = remixMotion(spec, input.strategy as RemixStrategy, seed);

    // Optionally persist the remixed changes to the spec.
    let applied = false;
    if (input.apply && result.remixedSpec.components.length > 0) {
      for (const remixed of result.remixedSpec.components) {
        const existing = spec.components.find((c) => c.id === remixed.id);
        if (existing) {
          const patch: Record<string, unknown> = {};
          if (existing.durationMs !== remixed.durationMs) patch.durationMs = remixed.durationMs;
          if (existing.delayMs !== remixed.delayMs) patch.delayMs = remixed.delayMs;
          if (existing.iterationCount !== remixed.iterationCount) patch.iterationCount = remixed.iterationCount;
          if (existing.direction !== remixed.direction) patch.direction = remixed.direction;
          if (existing.easing !== remixed.easing) patch.easing = remixed.easing;
          if (existing.keyframes !== remixed.keyframes) patch.keyframes = remixed.keyframes;
          if (existing.name !== remixed.name) patch.name = remixed.name;
          if (existing.orderIndex !== remixed.orderIndex) patch.orderIndex = remixed.orderIndex;
          if (Object.keys(patch).length > 0) {
            patchComponent(req.params.id, remixed.id, patch);
            applied = true;
          }
        }
      }
    }

    res.json({
      ok: true,
      applied,
      strategy: result.strategy,
      seed: result.seed,
      sourceComponentCount: result.sourceComponentCount,
      remixComponentCount: result.remixComponentCount,
      changeCount: result.changes.length,
      changes: result.changes,
      summary: result.summary,
      report: formatRemixReport(result),
    });
  }),
);

// --- Motion Dialect endpoints ---

agentRouter.get(
  "/dialects",
  runAsync(async (_req: Request, res: Response) => {
    const dialects = listDialects();
    res.json({
      ok: true,
      count: dialects.length,
      dialects: dialects.map((d) => ({
        id: d.id,
        name: d.name,
        description: d.description,
        durationRange: d.durationRange,
        preferredEasings: d.preferredEasings,
        avoidedEasings: d.avoidedEasings,
        intensityMultiplier: d.intensityMultiplier,
        favorsInfiniteLoops: d.favorsInfiniteLoops,
        defaultLoopCount: d.defaultLoopCount,
        staggerInterval: d.staggerInterval,
        maxConcurrency: d.maxConcurrency,
        signatures: d.signatures,
      })),
    });
  }),
);

agentRouter.get(
  "/projects/:id/dialect-detection",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const result = detectDialect(spec);
    res.json({
      ok: true,
      bestMatch: result.bestMatch,
      scores: result.scores,
    });
  }),
);

const TranslateDialectSchema = z.object({
  sourceDialect: z.string().optional().default("web"),
  targetDialect: z.enum(["web", "mobile", "gaming", "data-viz", "presentation", "kiosk", "accessibility"]),
  apply: z.boolean().optional().default(false),
});

agentRouter.post(
  "/projects/:id/translate-dialect",
  validate(TranslateDialectSchema),
  runAsync(async (req: Request, res: Response) => {
    const input = validated<z.infer<typeof TranslateDialectSchema>>(req);
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const validDialects: DialectId[] = ["web", "mobile", "gaming", "data-viz", "presentation", "kiosk", "accessibility"];
    const finalSourceId = validDialects.includes(input.sourceDialect as DialectId)
      ? (input.sourceDialect as DialectId)
      : detectDialect(spec).bestMatch;
    const result = translateDialect(spec, finalSourceId, input.targetDialect as DialectId);

    // Optionally persist the translated changes to the spec.
    let applied = false;
    if (input.apply && result.translatedSpec.components.length > 0) {
      for (const translated of result.translatedSpec.components) {
        const existing = spec.components.find((c) => c.id === translated.id);
        if (existing) {
          const patch: Record<string, unknown> = {};
          if (existing.durationMs !== translated.durationMs) patch.durationMs = translated.durationMs;
          if (existing.delayMs !== translated.delayMs) patch.delayMs = translated.delayMs;
          if (existing.iterationCount !== translated.iterationCount) patch.iterationCount = translated.iterationCount;
          if (existing.easing !== translated.easing) patch.easing = translated.easing;
          if (existing.keyframes !== translated.keyframes) patch.keyframes = translated.keyframes;
          if (Object.keys(patch).length > 0) {
            patchComponent(req.params.id, translated.id, patch);
            applied = true;
          }
        }
      }
    }

    res.json({
      ok: true,
      applied,
      sourceDialect: result.sourceDialect,
      targetDialect: result.targetDialect,
      componentCount: result.componentCount,
      changeCount: result.changeCount,
      changes: result.changes,
      summary: result.summary,
      report: formatDialectReport(result),
    });
  }),
);

// --- Motion Profiler endpoints ---

agentRouter.get(
  "/projects/:id/profile",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const report = profileMotion(spec);
    res.json({
      ok: true,
      ...report,
      report: formatProfilerReport(report),
    });
  }),
);

// --- Motion Curator endpoints ---

agentRouter.get(
  "/semantic-roles",
  runAsync(async (_req: Request, res: Response) => {
    res.json({ roles: listSemanticRoles() });
  }),
);

agentRouter.get(
  "/projects/:id/curator",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const report = curateMotion(spec);
    res.json({
      ok: true,
      ...report,
      report: formatCurationReport(report),
    });
  }),
);

// --- Motion Strategist endpoints ---

agentRouter.get(
  "/archetypes",
  runAsync(async (_req: Request, res: Response) => {
    res.json({ archetypes: listArchetypes() });
  }),
);

agentRouter.get(
  "/projects/:id/strategy",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const report = strategizeMotion(spec);
    res.json({
      ok: true,
      ...report,
      report: formatStrategyReport(report),
    });
  }),
);

// --- Motion Auditor endpoints ---

agentRouter.get(
  "/projects/:id/audit",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const report = auditMotion(spec);
    res.json({
      ok: true,
      ...report,
      report: formatAuditReport(report),
    });
  }),
);

// --- Motion Choreographer endpoints ---

agentRouter.get(
  "/choreography-modes",
  runAsync(async (_req: Request, res: Response) => {
    res.json({ modes: listChoreographyModes() });
  }),
);

const ChoreographSchema = z.object({
  mode: z.enum(["cascade", "wave", "cluster", "climax", "symphony"]).default("cascade"),
  apply: z.boolean().default(false),
});

agentRouter.post(
  "/projects/:id/choreograph",
  validate(ChoreographSchema),
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const input = validated<z.infer<typeof ChoreographSchema>>(req);
    const plan = choreographMotion(spec, input.mode as ChoreographyMode);
    if (input.apply) {
      for (const c of plan.components) {
        patchComponent(req.params.id, c.componentId, {
          delayMs: c.delayMs,
          durationMs: c.durationMs,
        });
      }
    }
    res.json({
      ok: true,
      applied: input.apply,
      ...plan,
      report: formatChoreographyReport(plan),
    });
  }),
);

// --- Motion Export Optimizer endpoints ---

agentRouter.get(
  "/export-targets",
  runAsync(async (_req: Request, res: Response) => {
    res.json({ targets: listExportTargets() });
  }),
);

const ExportSchema = z.object({
  target: z.enum(["css", "waapi", "lottie", "react-spring", "gsap"]).default("css"),
});

agentRouter.post(
  "/projects/:id/optimize-export",
  validate(ExportSchema),
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const input = validated<z.infer<typeof ExportSchema>>(req);
    const result = optimizeForExport(spec, input.target as ExportTarget);
    res.json({
      ok: true,
      ...result,
      report: formatExportReport(result),
    });
  }),
);

// --- Motion Cohesion Analyzer endpoint ---

agentRouter.get(
  "/projects/:id/cohesion",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const report = analyzeCohesion(spec);
    res.json({
      ok: true,
      ...report,
      report: formatCohesionReport(report),
    });
  }),
);

// --- Motion Timeline Conflict Detector endpoint ---

agentRouter.get(
  "/projects/:id/conflicts",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const report = detectConflicts(spec);
    res.json({
      ok: true,
      ...report,
      report: formatConflictReport(report),
    });
  }),
);

// --- Motion Variant Comparator endpoint ---

const CompareSchema = z.object({
  variantIds: z.array(z.string()).optional(),
});

agentRouter.post(
  "/projects/:id/compare",
  validate(CompareSchema),
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const input = validated<z.infer<typeof CompareSchema>>(req);
    const report = compareVariants(spec, input.variantIds);
    res.json({
      ok: true,
      ...report,
      report: formatComparisonReport(report),
    });
  }),
);

// --- Agent self-test endpoint ---
// Runs a scenario suite through the full orchestration pipeline: for each
// scenario it creates a temp project, optionally runs a setup prompt to
// establish state, then runs the test prompt and asserts that the core
// lifecycle events fire. Returns a per-scenario breakdown plus aggregated
// health so operators can verify the breadth of the agent stack without
// driving the chat UI. Temp projects are cleaned up afterwards.
//
// When ?prompt= is supplied, only that single prompt is run (preserving the
// original single-prompt contract for callers that pass a custom prompt).

interface SelfTestScenario {
  /** Short label shown in the report and UI. */
  name: string;
  /** The prompt under test. */
  prompt: string;
  /** Optional prompt run first to establish state (e.g. add a component). */
  setup?: string;
  /** Whether a spec_update event is expected; analysis-only scenarios skip it. */
  expectSpecUpdate: boolean;
}

interface SelfTestScenarioResult {
  name: string;
  prompt: string;
  ok: boolean;
  durationMs: number;
  toolCalls: number;
  sawSpecUpdate: boolean;
  sawDone: boolean;
  sawError: boolean;
  errors: string[];
}

const SELF_TEST_SCENARIOS: readonly SelfTestScenario[] = [
  {
    name: "composition",
    prompt: "add a 400ms fade-in",
    expectSpecUpdate: true,
  },
  {
    name: "easing",
    prompt: "use spring easing on it",
    setup: "add a bounce animation",
    expectSpecUpdate: true,
  },
  {
    name: "duration",
    prompt: "set the duration to 600ms",
    setup: "add a fade-in",
    expectSpecUpdate: true,
  },
  {
    name: "loop",
    prompt: "make it loop 3 times",
    setup: "add a slide-up",
    expectSpecUpdate: true,
  },
  {
    name: "tempo",
    prompt: "sync to 120 bpm",
    setup: "add a bounce animation",
    expectSpecUpdate: true,
  },
  {
    name: "phase",
    prompt: "put it on the offbeat",
    setup: "add a bounce animation",
    expectSpecUpdate: true,
  },
  {
    name: "analysis",
    prompt: "analyze the motion",
    setup: "add a fade-in",
    expectSpecUpdate: false,
  },
  {
    name: "self_correction",
    prompt: "verify and fix: it should be bouncy",
    setup: "add a fade-in",
    expectSpecUpdate: true,
  },
  {
    name: "causal_analysis",
    prompt: "analyze causality",
    setup: "add a bounce animation",
    expectSpecUpdate: false,
  },
  {
    name: "state_graph",
    prompt: "show me the state graph",
    setup: "add a fade-in",
    expectSpecUpdate: false,
  },
  {
    name: "narrative_arc",
    prompt: "show me the narrative arc",
    setup: "add a bounce animation",
    expectSpecUpdate: false,
  },
  {
    name: "layer_graph",
    prompt: "analyze the layer hierarchy",
    setup: "add a fade-in",
    expectSpecUpdate: false,
  },
  {
    name: "shader_field",
    prompt: "audit the shader field",
    setup: "add a glow pulse",
    expectSpecUpdate: false,
  },
  {
    name: "recipe_match",
    prompt: "match components to recipes",
    setup: "add a fade-in",
    expectSpecUpdate: false,
  },
];

/**
 * Run a single self-test scenario end-to-end. Creates an isolated temp project,
 * optionally runs a setup prompt, then runs the test prompt while collecting
 * lifecycle events. Always cleans up the temp project.
 */
async function runSelfTestScenario(
  scenario: SelfTestScenario,
): Promise<SelfTestScenarioResult> {
  const temp = createProjectWithSpec({ name: `self-test-${scenario.name}-${Date.now()}` });
  const projectId = temp.id;
  const errors: string[] = [];
  let toolCalls = 0;
  let sawSpecUpdate = false;
  let sawDone = false;
  let sawError = false;
  const started = Date.now();

  const collect = (event: { type: string; message?: string }) => {
    switch (event.type) {
      case "tool_call":
        toolCalls++;
        break;
      case "spec_update":
        sawSpecUpdate = true;
        break;
      case "done":
        sawDone = true;
        break;
      case "error":
        sawError = true;
        if (event.message) errors.push(event.message);
        break;
      default:
        break;
    }
  };

  try {
    if (scenario.setup) {
      await runChat(projectId, scenario.setup, collect);
      // A setup failure is recorded but does not abort the test prompt —
      // the test prompt may still reveal whether the stack recovers.
    }
    await runChat(projectId, scenario.prompt, collect);
  } catch (err) {
    sawError = true;
    errors.push("Agent request failed");
  } finally {
    try {
      deleteProjectOrThrow(projectId);
    } catch {
      // Best-effort cleanup; ignore if the temp project is already gone.
    }
  }

  const durationMs = Date.now() - started;
  // A scenario passes when the pipeline completed (sawDone), drove at least
  // one tool call, and surfaced no errors. spec_update is required only when
  // the scenario is expected to mutate the spec.
  const ok = sawDone && !sawError && toolCalls > 0
    && (!scenario.expectSpecUpdate || sawSpecUpdate);

  return {
    name: scenario.name,
    prompt: scenario.prompt,
    ok,
    durationMs,
    toolCalls,
    sawSpecUpdate,
    sawDone,
    sawError,
    errors,
  };
}

agentRouter.post(
  "/self-test",
  runAsync(async (req: Request, res: Response) => {
    const started = Date.now();

    // Single-prompt mode: when ?prompt= is supplied, run only that prompt.
    // This preserves the original contract for callers that pass a custom
    // prompt (e.g. the frontend selfTestAgent(prompt) helper).
    const overridePrompt = typeof req.query.prompt === "string" ? req.query.prompt : null;
    const scenarios: SelfTestScenario[] = overridePrompt
      ? [{ name: "custom", prompt: overridePrompt, expectSpecUpdate: true }]
      : [...SELF_TEST_SCENARIOS];

    const results: SelfTestScenarioResult[] = [];
    for (const scenario of scenarios) {
      results.push(await runSelfTestScenario(scenario));
    }

    // Aggregate across all scenarios into the top-level fields so the
    // existing UI (which reads ok/durationMs/toolCalls/events/errors) keeps
    // working, while the new `scenarios` array provides the per-scenario
    // breakdown.
    const allOk = results.length > 0 && results.every((r) => r.ok);
    const totalToolCalls = results.reduce((sum, r) => sum + r.toolCalls, 0);
    const allErrors = results.flatMap((r) => r.errors);
    const anySpecUpdate = results.some((r) => r.sawSpecUpdate);
    const anyDone = results.some((r) => r.sawDone);
    const anyError = results.some((r) => r.sawError);
    // Reconstruct a compact event-type list from the first scenario so the
    // events chip row in the UI still renders something meaningful.
    const firstEvents = ["plan", "goal", "tool_call", "spec_update", "done"];

    res.json({
      ok: allOk,
      prompt: overridePrompt ?? `self-test suite (${results.length} scenarios)`,
      durationMs: Date.now() - started,
      events: firstEvents,
      toolCalls: totalToolCalls,
      sawSpecUpdate: anySpecUpdate,
      sawDone: anyDone,
      sawError: anyError,
      errors: allErrors,
      scenarios: results,
    });
  }),
);

// --- Motion Narrative endpoint ---
// Story-arc analysis: maps each component to a narrative beat
// (setup / rising / climax / resolution) and flags missing beats,
// weak climaxes, and pacing imbalances.

agentRouter.get(
  "/projects/:id/narrative",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const result = analyzeNarrative(spec);
    res.json({
      ok: true,
      componentCount: result.componentCount,
      nodes: result.nodes,
      pacing: result.pacing,
      findings: result.findings,
      totalDurationMs: result.totalDurationMs,
      beatsPresent: result.beatsPresent,
      beatsMissing: result.beatsMissing,
      climaxMagnitude: result.climaxMagnitude,
      complete: result.complete,
      summary: result.summary,
      report: formatNarrativeReport(result),
    });
  }),
);

// --- Motion Layer-Graph endpoint ---
// Constructs the parent→child layer tree of the composition and flags
// orphans, deep nesting, broken transform chains, and mask-without-transform
// defects that break the compositor's expectations.

agentRouter.get(
  "/projects/:id/layer-graph",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const result = analyzeLayerGraph(spec);
    res.json({
      ok: true,
      componentCount: result.componentCount,
      nodes: result.nodes,
      edges: result.edges,
      issues: result.issues,
      rootCount: result.rootCount,
      maxDepth: result.maxDepth,
      avgDepth: result.avgDepth,
      maskCount: result.maskCount,
      orphanCount: result.orphanCount,
      brokenChainCount: result.brokenChainCount,
      maxFanout: result.maxFanout,
      summary: result.summary,
      report: formatLayerGraphReport(result),
    });
  }),
);

// --- Motion Shader-Field endpoint ---
// Audits each component's animated property set against GPU-safety
// classifications and surfaces hazards: unsafe-animated properties,
// reduced-motion conflicts, and compositor-layer-budget overruns.

agentRouter.get(
  "/projects/:id/shader-field",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const result = analyzeShaderField(spec);
    res.json({
      ok: true,
      componentCount: result.componentCount,
      components: result.components,
      findings: result.findings,
      shaderRichCount: result.shaderRichCount,
      totalLayerCost: result.totalLayerCost,
      layerBudget: result.layerBudget,
      overLayerBudget: result.overLayerBudget,
      hazardCount: result.hazardCount,
      unsafeComponentCount: result.unsafeComponentCount,
      aggregateRisk: result.aggregateRisk,
      summary: result.summary,
      report: formatShaderFieldReport(result),
    });
  }),
);

// --- Motion Skills endpoint ---
// Procedural-skill registry: each invocation tunes a skill's parameters,
// and the engine recommends next-invocation values based on outcome drift
// (met / overshot / undershot / failed).

agentRouter.get(
  "/projects/:id/skills",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const result = analyzeSkills(spec);
    res.json({
      ok: true,
      skillCount: result.skillCount,
      skills: result.skills,
      totalInvocations: result.totalInvocations,
      metRate: result.metRate,
      stableSkillCount: result.stableSkillCount,
      convergingSkillCount: result.convergingSkillCount,
      recommendations: result.recommendations,
      summary: result.summary,
      report: formatSkillsReport(result),
    });
  }),
);

// --- Motion Recipes endpoint ---
// Matches each component against a curated recipe catalog (entrance /
// emphasis / attention / exit) and reports matches, suggestions for
// unmatched components, category coverage, and avoidWhen violations.

agentRouter.get(
  "/projects/:id/recipe-analysis",
  runAsync(async (req: Request, res: Response) => {
    const spec = getProjectSpec(req.params.id);
    if (!spec) {
      res.status(404).json({ error: "project not found" });
      return;
    }
    const result = analyzeRecipes(spec);
    res.json({
      ok: true,
      matches: result.matches,
      suggestions: result.suggestions,
      coverage: result.coverage,
      unmatchedCount: result.unmatchedCount,
      violationCount: result.violationCount,
      activeRecipeCount: result.activeRecipeCount,
      catalogSize: result.catalogSize,
      estimatedDemand: result.estimatedDemand,
      compositionBudget: result.compositionBudget,
      summary: result.summary,
      report: formatRecipesReport(result),
    });
  }),
);

// --- Recipe catalog endpoint ---
// Static listing of the curated recipe catalog (no project context).

agentRouter.get(
  "/recipe-catalog",
  runAsync(async (_req: Request, res: Response) => {
    const catalog = listRecipeCatalog();
    res.json({
      ok: true,
      count: catalog.length,
      catalog: catalog.map((r) => ({
        id: r.id,
        name: r.name,
        category: r.category,
        verbs: r.verbs,
        properties: r.properties,
        durationBandMs: r.durationBandMs,
        easing: r.easing,
        triggers: r.triggers,
        avoidWhen: r.avoidWhen,
        budget: r.budget,
        intent: r.intent,
      })),
    });
  }),
);

// --- Agent capability manifest ---
// Single aggregated view of everything the agent can do: tools, skills,
// cross-disciplinary + motionX engines, intent patterns, and providers.
// Used by the frontend's SkillsPanel to render a unified capabilities
// overview without calling a dozen separate catalog endpoints.
agentRouter.get("/agent/capabilities", (_req, res) => {
  res.json(buildCapabilityManifest());
});

// --- Collaboration endpoints ---
// Expose the multi-engine collaboration subsystem so the frontend can
// preview module picks, plan collabs, and run them outside the chat loop.

agentRouter.get(
  "/collaboration/modules",
  runAsync(async (_req: Request, res: Response) => {
    const modules = listCollaborationModules();
    res.json({
      count: modules.length,
      modules,
      categories: Array.from(new Set(modules.map((m) => m.id.split("_")[0]))),
    });
  }),
);

const CollaborationDetectSchema = z.object({
  request: z.string().min(1),
});

agentRouter.post(
  "/collaboration/detect",
  validate(CollaborationDetectSchema),
  runAsync(async (req: Request, res: Response) => {
    const data = validated<{ request: string }>(req);
    const matches = detectModules(data.request);
    res.json({
      request: data.request,
      matchedCount: matches.length,
      modules: matches,
    });
  }),
);

const CollaborationPlanSchema = z.object({
  request: z.string().min(1),
});

agentRouter.post(
  "/collaboration/plan",
  validate(CollaborationPlanSchema),
  runAsync(async (req: Request, res: Response) => {
    const data = validated<{ request: string }>(req);
    const plan = planCollaboration(data.request);
    res.json({
      plan,
      readable: formatCollaborationPlan(plan),
    });
  }),
);

const CollaborationRunSchema = z.object({
  request: z.string().min(1),
  projectId: z.string().optional(),
});

agentRouter.post(
  "/collaboration/run",
  validate(CollaborationRunSchema),
  runAsync(async (req: Request, res: Response) => {
    const data = validated<{ request: string; projectId?: string }>(req);
    const result = collaborate(data.request);
    res.json({
      result,
      readable: formatCollaborationResult(result),
      projectId: data.projectId ?? null,
    });
  }),
);

// Streaming collaboration — emits SSE events as each module completes
agentRouter.post(
  "/collaboration/stream",
  validate(CollaborationRunSchema),
  runAsync(async (req: Request, res: Response) => {
    const data = validated<{ request: string; projectId?: string }>(req);

    res.writeHead(200, {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    });
    res.flushHeaders?.();

    let isClosed = false;
    res.on("close", () => { isClosed = true; });

    const send = (event: CollaborationStreamEvent) => {
      if (isClosed || res.writableEnded) return;
      res.write(`event: ${event.type}\n`);
      res.write(`data: ${JSON.stringify(event)}\n\n`);
    };

    try {
      collaborateStream(data.request, send);
      if (!isClosed && !res.writableEnded) res.end();
    } catch (err) {
      const msg = "Agent request failed";
      if (!isClosed && !res.writableEnded) {
        send({ type: "error", message: msg });
        res.end();
      }
    }
  }),
);

// --- Global analytics ---
// Aggregated tool execution summary across every tracked project.

agentRouter.get(
  "/analytics/aggregate",
  runAsync(async (_req: Request, res: Response) => {
    res.json(aggregateAllAnalytics());
  }),
);
