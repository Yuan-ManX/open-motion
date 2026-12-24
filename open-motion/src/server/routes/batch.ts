import { Router } from "express";
import { z } from "zod";
import { validate, validated } from "../middleware/validate.js";
import { runAsync } from "../../utils/async.js";
import { listComponents } from "../../db/repositories/components.js";
import {
  applyBatch, applyDedupPlan, findDuplicateComponents, listUndoHistory, replayBatch,
} from "../services/batchOpsService.js";

const router = Router({ mergeParams: true });
const find = z.object({ nearThreshold: z.number().min(0).max(1).optional() });
const dedup = z.object({
  groups: z.array(z.object({
    keepId: z.string().min(1),
    candidateIds: z.array(z.string().min(1)).min(1),
    score: z.number().min(0).max(1),
    kind: z.enum(["exact", "near"]),
    note: z.string().optional(),
  })).min(1),
});
const batch = z.object({
  label: z.string().trim().min(1).max(160),
  patches: z.array(z.object({
    componentId: z.string().min(1),
    patch: z.record(z.string(), z.unknown()),
  })).optional(),
  deletes: z.array(z.string().min(1)).optional(),
  creates: z.array(z.record(z.string(), z.unknown())).optional(),
});

router.post("/dedup/find", validate(find), runAsync(async (req, res) => {
  const { id } = req.params;
  const groups = findDuplicateComponents(id, validated<z.infer<typeof find>>(req));
  const exactGroups = groups.filter(g => g.kind === "exact").length;
  res.json({
    groups,
    summary: {
      totalComponents: listComponents(id).length,
      groupsFound: groups.length,
      exactGroups,
      nearGroups: groups.length - exactGroups,
      candidatesTotal: groups.reduce((n, g) => n + g.candidateIds.length, 0),
    },
  });
}));

router.post("/dedup/apply", validate(dedup), runAsync(async (req, res) => {
  const { groups } = validated<z.infer<typeof dedup>>(req);
  res.json(applyDedupPlan(req.params.id, groups));
}));

router.post("/apply", validate(batch), runAsync(async (req, res) => {
  res.json(applyBatch(req.params.id, validated<z.infer<typeof batch>>(req)));
}));

router.get("/history", runAsync(async (req, res) => {
  res.json({ entries: listUndoHistory(req.params.id) });
}));

for (const action of ["undo", "redo"] as const) {
  router.post("/" + action, runAsync(async (req, res) => {
    const result = replayBatch(req.params.id, action);
    res.json(result ? { applied: true, ...result } : { applied: false, message: "nothing to " + action });
  }));
}

export default router;
