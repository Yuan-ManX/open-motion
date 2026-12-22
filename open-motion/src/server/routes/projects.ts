import { projectSummaries } from "../../db/repositories/projects.js";
import { isChatActive } from "../services/chatService.js";
import { HttpError } from "../middleware/error.js";
import { Router } from "express";
import { z } from "zod";
import { CreateProjectInputSchema, SceneSchema } from "@openmotion/shared";
import { validate, validated } from "../middleware/validate.js";
import { runAsync } from "../../utils/async.js";
import {
  listProjectsWithSpec,
  getProjectWithSpec,
  createProjectWithSpec,
  updateProjectOrThrow,
  deleteProjectOrThrow,
  duplicateProjectWithSpec,
  getProjectStats,
} from "../services/projectService.js";
import { analyzeMotion, suggestNext } from "../../motion/analysis.js";

const UpdateProjectSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  totalDurationMs: z.number().optional(),
  scenes: z.array(SceneSchema).optional(),
  tokens: z.record(z.string(), z.union([z.string(), z.number()])).optional(),
});

export const projectsRouter = Router();

projectsRouter.get(
  "/projects",
  runAsync(async (req, res) => {
    res.json(req.query.view === "summary" ? projectSummaries() : listProjectsWithSpec());
  }),
);

projectsRouter.post(
  "/projects",
  validate(CreateProjectInputSchema),
  runAsync(async (req, res) => {
    const input = validated<z.infer<typeof CreateProjectInputSchema>>(req);
    res.status(201).json(createProjectWithSpec(input));
  }),
);

projectsRouter.get(
  "/projects/:id",
  runAsync(async (req, res) => {
    res.json(getProjectWithSpec(req.params.id));
  }),
);

projectsRouter.put(
  "/projects/:id",
  validate(UpdateProjectSchema),
  runAsync(async (req, res) => {
    if (isChatActive(req.params.id)) throw new HttpError(409,"Wait for the active Agent turn.");
    const patch = validated<z.infer<typeof UpdateProjectSchema>>(req);
    res.json(updateProjectOrThrow(req.params.id, patch));
  }),
);

projectsRouter.delete(
  "/projects/:id",
  runAsync(async (req, res) => {
    if (isChatActive(req.params.id)) throw new HttpError(409,"Wait for the active Agent turn.");
    deleteProjectOrThrow(req.params.id);
    res.status(204).end();
  }),
);

projectsRouter.post(
  "/projects/:id/duplicate",
  runAsync(async (req, res) => {
    if (isChatActive(req.params.id)) throw new HttpError(409,"Wait for the active Agent turn.");
    res.status(201).json(duplicateProjectWithSpec(req.params.id));
  }),
);

projectsRouter.get(
  "/projects/:id/stats",
  runAsync(async (req, res) => {
    res.json(getProjectStats(req.params.id));
  }),
);

projectsRouter.get(
  "/projects/:id/suggestions",
  runAsync(async (req, res) => {
    const project = getProjectWithSpec(req.params.id);
    const spec = project.spec ?? { project, components: [] };
    res.json({ suggestions: suggestNext(spec) });
  }),
);

projectsRouter.get(
  "/projects/:id/analysis",
  runAsync(async (req, res) => {
    const project = getProjectWithSpec(req.params.id);
    const spec = project.spec ?? { project, components: [] };
    const componentId = typeof req.query.componentId === "string" ? req.query.componentId : undefined;
    res.json(analyzeMotion(spec, componentId));
  }),
);
