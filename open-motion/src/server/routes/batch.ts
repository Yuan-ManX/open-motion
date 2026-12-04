import { Router } from "express";
import { z } from "zod";
import { runAsync } from "../../utils/async.js";
import {
  findDuplicateComponents,
  applyDedupPlan,
  listUndoHistory,
  performUndo,
  performRedo,
  type DuplicateGroup,
} from "../services/batchOpsService.js";

/**
 * Batch operations router — mounted at /api/projects/:id/batch.
 * Wraps batchOpsService (duplicate detection, dedup-plan execution and
 * undo/redo history) behind HTTP endpoints for the UI.
 */
export const batchRouter = Router({ mergeParams: true });

const DedupPlanSchema = z.object({
  groups: z
    .array(
      z.object({
        keepId: z.string().min(1),
        candidateIds: z.array(z.string()).default([]),
        score: z.number().optional(),
        kind: z.enum(["exact", "near"]).optional(),
        note: z.string().optional(),
      }),
    )
    .min(1),
});

batchRouter.get(
  "/",
  runAsync(async (req, res) => {
    const raw = req.query.nearThreshold !== undefined ? Number(req.query.nearThreshold) : undefined;
    const options = Number.isFinite(raw) ? { nearThreshold: raw as number } : {};
    const groups = findDuplicateComponents(req.params.id, options);
    res.json({ groups, count: groups.length });
  }),
);

batchRouter.post(
  "/dedup",
  runAsync(async (req, res) => {
    const parsed = DedupPlanSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: `body must include groups[] with keepId + candidateIds: ${parsed.error.message}` });
      return;
    }
    const result = applyDedupPlan(req.params.id, parsed.data.groups as unknown as DuplicateGroup[]);
    res.json(result);
  }),
);

batchRouter.get(
  "/undo",
  runAsync(async (req, res) => {
    res.json({ entries: listUndoHistory(req.params.id) });
  }),
);

batchRouter.post(
  "/undo",
  runAsync(async (req, res) => {
    const result = performUndo(req.params.id);
    if (!result) {
      res.status(404).json({ error: "nothing to undo" });
      return;
    }
    res.json(result);
  }),
);

batchRouter.post(
  "/redo",
  runAsync(async (req, res) => {
    const result = performRedo(req.params.id);
    if (!result) {
      res.status(404).json({ error: "nothing to redo" });
      return;
    }
    res.json(result);
  }),
);