import { isDeepStrictEqual } from "node:util";
import { getDb } from "../../db/index.js";
import type { MotionComponent, IterationCount } from "@openmotion/shared";
import { createId, now } from "../../utils/id.js";
import { HttpError } from "../middleware/error.js";
import { ensureProjectExists } from "./projectService.js";
import {
  listComponents,
  getComponent,
  patchComponent,
  createComponent,
  deleteComponent,
  batchDeleteComponents,
  type ComponentPatch,
} from "../../db/repositories/components.js";
import { instantiateTemplate } from "../../motion/templates/index.js";
import { buildImportedComponents } from "../../motion/importMarkdown.js";

export interface CreateComponentInput {
  name?: string;
  templateId?: string;
  sceneId?: string;
  selector?: string;
  durationMs?: number;
  delayMs?: number;
  iterationCount?: IterationCount;
  direction?: MotionComponent["direction"];
  fillMode?: MotionComponent["fillMode"];
  trigger?: MotionComponent["trigger"];
  playState?: MotionComponent["playState"];
  easing?: MotionComponent["easing"];
  keyframes?: MotionComponent["keyframes"];
  style?: MotionComponent["style"];
  orderIndex?: number;
  parentId?: string | null;
}

export function listProjectComponents(projectId: string): MotionComponent[] {
  ensureProjectExists(projectId);
  return listComponents(projectId);
}

export function createProjectComponent(
  projectId: string,
  input: CreateComponentInput,
): MotionComponent {
  ensureProjectExists(projectId);
  const id = createId("c_");
  const ts = now();
  const tpl = input.templateId ? instantiateTemplate(input.templateId, projectId)[0] : null;
  const existing = listComponents(projectId);
  const maxOrder = existing.reduce((max, c) => Math.max(max, c.orderIndex), -1);
  const component: MotionComponent = {
    id,
    projectId,
    sceneId: input.sceneId ?? null,
    name: input.name ?? "Layer",
    selector: input.selector ?? null,
    templateId: input.templateId ?? tpl?.templateId ?? null,
    durationMs: tpl?.durationMs ?? input.durationMs ?? 800,
    delayMs: tpl?.delayMs ?? input.delayMs ?? 0,
    iterationCount: tpl?.iterationCount ?? input.iterationCount ?? 1,
    direction: tpl?.direction ?? input.direction ?? "normal",
    fillMode: tpl?.fillMode ?? input.fillMode ?? "forwards",
    playState: input.playState ?? "running",
    trigger: input.trigger ?? "onLoad",
    easing: tpl?.easing ?? input.easing ?? { type: "preset", name: "ease-out" },
    keyframes: tpl?.keyframes ?? input.keyframes ?? [],
    style: tpl?.style ?? input.style ?? {},
    orderIndex: input.orderIndex ?? maxOrder + 1,
    parentId: input.parentId ?? null,
    createdAt: ts,
    updatedAt: ts,
  };
  createComponent(component);
  return component;
}

export function createProjectLayers(projectId: string, layers: CreateComponentInput[]) {
  const db = getDb();
  db.exec("SAVEPOINT paste_layers");
  try {
    const created = layers.map(layer => createProjectComponent(projectId, layer));
    db.exec("RELEASE paste_layers");
    return created;
  } catch (error) {
    db.exec("ROLLBACK TO paste_layers");
    db.exec("RELEASE paste_layers");
    throw error;
  }
}

export function getProjectComponent(projectId: string, componentId: string): MotionComponent {
  ensureProjectExists(projectId);
  const c = getComponent(projectId, componentId);
  if (!c) throw new HttpError(404, "component not found");
  return c;
}

export function patchProjectComponent(
  projectId: string,
  componentId: string,
  patch: ComponentPatch,
): MotionComponent {
  ensureProjectExists(projectId);
  const updated = patchComponent(projectId, componentId, patch);
  if (!updated) throw new HttpError(404, "component not found");
  return updated;
}

export function deleteProjectComponent(projectId: string, componentId: string): void {
  ensureProjectExists(projectId);
  const ok = deleteComponent(projectId, componentId);
  if (!ok) throw new HttpError(404, "component not found");
}

/** Remove multiple components in one operation. Returns the count actually deleted. */
export function batchDeleteProjectComponents(projectId: string, componentIds: string[]): number {
  ensureProjectExists(projectId);
  return batchDeleteComponents(projectId, componentIds);
}

/** Apply a patch to multiple components in one operation. */
export function batchUpdateComponents(
  projectId: string,
  updates: { componentId: string; patch: ComponentPatch; expectedStyle?: MotionComponent["style"] }[],
): MotionComponent[] {
  ensureProjectExists(projectId);
  const db = getDb();
  db.exec("SAVEPOINT batch_edit");
  try {
    const results = updates.map(({ componentId, patch, expectedStyle }) => {
      const current = getComponent(projectId, componentId);
      if (!current) throw new HttpError(404, `component ${componentId} not found`);
      if (expectedStyle && !isDeepStrictEqual(expectedStyle, current.style)) {
        throw new HttpError(409, "Layer changed during editing. Reload the project to continue.");
      }
      return patchComponent(projectId, componentId, patch)!;
    });
    db.exec("RELEASE batch_edit");
    return results;
  } catch (error) {
    db.exec("ROLLBACK TO batch_edit");
    db.exec("RELEASE batch_edit");
    throw error;
  }
}

/** Clone a component with a fresh id and incremented order index. */
export function duplicateProjectComponent(
  projectId: string,
  componentId: string,
): MotionComponent {
  ensureProjectExists(projectId);
  const source = getComponent(projectId, componentId);
  if (!source) throw new HttpError(404, "component not found");
  const existing = listComponents(projectId);
  const maxOrder = existing.reduce((max, c) => Math.max(max, c.orderIndex), -1);
  const ts = now();
  const clone: MotionComponent = {
    ...source,
    id: createId("c_"),
    name: `${source.name} Copy`,
    orderIndex: maxOrder + 1,
    createdAt: ts,
    updatedAt: ts,
  };
  createComponent(clone);
  return clone;
}

/** Set order indices for all components by position in the ordered id list. */
export function reorderProjectComponents(
  projectId: string,
  orderedIds: string[],
): MotionComponent[] {
  ensureProjectExists(projectId);
  const results: MotionComponent[] = [];
  orderedIds.forEach((id, index) => {
    const updated = patchComponent(projectId, id, { orderIndex: index });
    if (!updated) throw new HttpError(404, `component ${id} not found`);
    results.push(updated);
  });
  return results;
}

/**
 * Import components from a motion specification document (Markdown).
 * Round-trip restore: parses the lossless component source block, recreates
 * every component with fresh ids, and remaps layer parent references within
 * the imported batch. External parent references are dropped to avoid
 * dangling links into another project.
 */
export function importComponentsFromMarkdown(
  projectId: string,
  markdown: string,
): { imported: number; warnings: string[]; projectName: string | null } {
  ensureProjectExists(projectId);
  const existing = listComponents(projectId);
  const startOrder = existing.reduce((max, c) => Math.max(max, c.orderIndex), -1) + 1;
  const built = buildImportedComponents(projectId, markdown, startOrder);
  for (const component of built.components) {
    createComponent(component);
  }
  return {
    imported: built.components.length,
    warnings: built.warnings,
    projectName: built.projectName,
  };
}
