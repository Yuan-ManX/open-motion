/**
 * Batch operations and dedup endpoints:
 *   POST  /projects/:projectId/batch/dedup/find       — find duplicate components
 *   POST  /projects/:projectId/batch/dedup/apply      — execute a dedup plan
 *   GET   /projects/:projectId/batch/history          — list undo history
 *   POST  /projects/:projectId/batch/undo             — apply latest undo
 *   POST  /projects/:projectId/batch/redo             — apply latest redo
 */

import { Router } from "express";
import { z } from "zod";
import { validate, validated } from "../middleware/validate.js";
import { runAsync } from "../../utils/async.js";
import {
  findDuplicateComponents,
  applyDedupPlan,
  listUndoHistory,
  performUndo,
  performRedo,
  pushUndoEntry,
  captureBeforePatches,
} from "../services/batchOpsService.js";
import { HttpError } from "../middleware/error.js";
import { ensureProjectExists } from "../services/projectService.js";
import {
  listComponents,
  batchDeleteComponents,
  createComponent,
  patchComponent,
} from "../../db/repositories/components.js";
import { createId, now } from "../../utils/id.js";
import type { MotionComponent } from "@openmotion/shared";

const router = Router({ mergeParams: true });

// ---------------------------------------------------------------------------
// Dedup
// ---------------------------------------------------------------------------

const DedupFindSchema = z.object({
  nearThreshold: z.number().min(0).max(1).optional(),
});

router.post(
  "/dedup/find",
  validate(DedupFindSchema),
  runAsync(async (req, res) => {
    const { projectId } = req.params;
    ensureProjectExists(projectId);
    const body = req.body as z.infer<typeof DedupFindSchema>;
    const groups = findDuplicateComponents(projectId, { nearThreshold: body.nearThreshold });
    res.json({
      groups,
      summary: {
        totalComponents: listComponents(projectId).length,
        groupsFound: groups.length,
        exactGroups: groups.filter((g) => g.kind === "exact").length,
        nearGroups: groups.filter((g) => g.kind === "near").length,
        candidatesTotal: groups.reduce((n, g) => n + g.candidateIds.length, 0),
      },
    });
  }),
);

const DedupGroupSchema = z.object({
  keepId: z.string(),
  candidateIds: z.array(z.string()).min(1),
  score: z.number().min(0).max(1),
  kind: z.enum(["exact", "near"]),
  note: z.string().optional(),
});

const DedupApplySchema = z.object({
  groups: z.array(DedupGroupSchema).min(1),
});

router.post(
  "/dedup/apply",
  validate(DedupApplySchema),
  runAsync(async (req, res) => {
    const { projectId } = req.params;
    ensureProjectExists(projectId);
    const body = req.body as z.infer<typeof DedupApplySchema>;
    // Capture undo: snapshot deleted components so we can restore them.
    const toDelete = new Set<string>();
    for (const g of body.groups) for (const id of g.candidateIds) toDelete.add(id);
    const existing = new Map(listComponents(projectId).map((c) => [c.id, c]));
    const reverse = Array.from(toDelete).map((id) => {
      const snap = existing.get(id);
      return {
        componentId: id,
        patch: {},
        ...(snap ? { wasDeleted: snap } : {}),
      };
    });
    pushUndoEntry(projectId, { label: `Deduplicate ${toDelete.size} component${toDelete.size === 1 ? "" : "s"}`, reversePatches: reverse as never });
    // Coerce groups to the DuplicateGroup shape (note is required in the
    // service layer even though the API schema allows it to be omitted).
    const groups = body.groups.map((g) => ({ ...g, note: g.note ?? "Merge group" }));
    const result = applyDedupPlan(projectId, groups);
    res.json(result);
  }),
);

// ---------------------------------------------------------------------------
// Undo / Redo
// ---------------------------------------------------------------------------

router.get(
  "/history",
  runAsync(async (req, res) => {
    const { projectId } = req.params;
    ensureProjectExists(projectId);
    res.json({ entries: listUndoHistory(projectId) });
  }),
);

router.post(
  "/undo",
  runAsync(async (req, res) => {
    const { projectId } = req.params;
    ensureProjectExists(projectId);
    const result = performUndo(projectId);
    if (!result) {
      res.json({ applied: false, message: "nothing to undo" });
      return;
    }
    res.json({ applied: true, ...result });
  }),
);

router.post(
  "/redo",
  runAsync(async (req, res) => {
    const { projectId } = req.params;
    ensureProjectExists(projectId);
    const result = performRedo(projectId);
    if (!result) {
      res.json({ applied: false, message: "nothing to redo" });
      return;
    }
    res.json({ applied: true, ...result });
  }),
);

// ---------------------------------------------------------------------------
// Wrap a user-provided set of patches with server-side undo history so the
// UI can push composite "commands" (split, distribute) into the same stack.
// ---------------------------------------------------------------------------

const BatchPatchedRequestSchema = z.object({
  label: z.string().min(1).max(160),
  // Each component is patched with the provided patch; callers use this for
  // "split" results (delete original, create two new ones) or multi-moves.
  patches: z.array(
    z.object({
      componentId: z.string(),
      patch: z.record(z.string(), z.unknown()),
    }),
  ).optional(),
  deletes: z.array(z.string()).optional(),
  creates: z.array(z.record(z.string(), z.unknown())).optional(),
});

router.post(
  "/apply",
  validate(BatchPatchedRequestSchema),
  runAsync(async (req, res) => {
    const { projectId } = req.params;
    ensureProjectExists(projectId);
    const body = req.body as z.infer<typeof BatchPatchedRequestSchema>;
    const existing = new Map(listComponents(projectId).map((c) => [c.id, c]));
    const reverse: Parameters<typeof pushUndoEntry>[1]["reversePatches"] = [];

    // 1. Patches — capture before state
    if (body.patches) {
      const before = captureBeforePatches(projectId, body.patches.map((p) => p.componentId));
      for (const b of before) reverse.push(b);
      for (const p of body.patches) {
        try {
          patchComponent(projectId, p.componentId, p.patch as never);
        } catch { /* skip invalid entries */ }
      }
    }
    // 2. Creates — mark "wasCreated" for the reverse so undo deletes them
    const createdIds: string[] = [];
    if (body.creates) {
      for (const raw of body.creates) {
        const id = (raw.id as string) || createId("c_");
        const ts = now();
        const component: MotionComponent = {
          id,
          projectId,
          sceneId: (raw.sceneId as string | null) ?? null,
          name: (raw.name as string) ?? "Layer",
          selector: (raw.selector as string | null) ?? null,
          templateId: (raw.templateId as string | null) ?? null,
          durationMs: Number(raw.durationMs) || 800,
          delayMs: Number(raw.delayMs) || 0,
          iterationCount: (raw.iterationCount as never) ?? 1,
          direction: (raw.direction as MotionComponent["direction"]) ?? "normal",
          fillMode: (raw.fillMode as MotionComponent["fillMode"]) ?? "forwards",
          playState: "running",
          trigger: (raw.trigger as MotionComponent["trigger"]) ?? "onLoad",
          easing: (raw.easing as MotionComponent["easing"]) ?? { type: "preset", name: "ease-out" },
          keyframes: (raw.keyframes as MotionComponent["keyframes"]) ?? [],
          style: (raw.style as MotionComponent["style"]) ?? {},
          orderIndex: Number(raw.orderIndex) ?? 0,
          parentId: (raw.parentId as string | null) ?? null,
          createdAt: ts,
          updatedAt: ts,
        };
        createComponent(component);
        createdIds.push(id);
        reverse.push({ componentId: id, patch: {}, wasCreated: true });
      }
    }
    // 3. Deletes — snapshot for reverse re-create
    if (body.deletes && body.deletes.length > 0) {
      for (const id of body.deletes) {
        const snap = existing.get(id);
        if (!snap) continue;
        reverse.push({ componentId: id, patch: {}, wasDeleted: snap });
      }
      batchDeleteComponents(projectId, body.deletes);
    }

    if (reverse.length === 0) {
      throw new HttpError(400, "no operations provided in batch");
    }

    pushUndoEntry(projectId, { label: body.label, reversePatches: reverse as never });
    res.json({ ok: true, touched: reverse.map((r) => r.componentId), createdIds });
  }),
);

export default router;
