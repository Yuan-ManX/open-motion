import { isDeepStrictEqual } from "node:util";
import { getDb } from "../index.js";
import { MotionSpecSchema, type MotionSpec } from "@openmotion/shared";
import { getProjectSpec, updateProject } from "./projects.js";
import { createComponent, deleteComponent, patchComponent } from "./components.js";
import { createId, now } from "../../utils/id.js";

export interface VersionRow {
  id: string;
  projectId: string;
  label: string;
  specJson: string;
  componentCount: number;
  createdAt: string;
}

export interface VersionSummary {
  id: string;
  projectId: string;
  label: string;
  componentCount: number;
  createdAt: string;
}

function rowToSummary(r: Record<string, unknown>): VersionSummary {
  return {
    id: r.id as string,
    projectId: r.project_id as string,
    label: r.label as string,
    componentCount: r.component_count as number,
    createdAt: r.created_at as string,
  };
}

/** Capture the current project spec as a named version snapshot. */
export function saveVersion(projectId: string, label: string): VersionSummary | null {
  const spec = getProjectSpec(projectId);
  if (!spec) return null;
  const db = getDb();
  const id = createId("ver_");
  const ts = now();
  db.prepare(
    `INSERT INTO project_versions (id, project_id, label, spec_json, component_count, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  ).run(id, projectId, label, JSON.stringify(spec), spec.components.length, ts);
  return { id, projectId, label, componentCount: spec.components.length, createdAt: ts };
}

/** List all version snapshots for a project, newest first. */
export function listVersions(projectId: string): VersionSummary[] {
  const db = getDb();
  const rows = db.prepare(
    `SELECT id, project_id, label, component_count, created_at
     FROM project_versions WHERE project_id = ? ORDER BY created_at DESC`,
  ).all(projectId) as Record<string, unknown>[];
  return rows.map(rowToSummary);
}

/** Load the full spec from a version snapshot. */
export function getVersion(versionId: string, projectId: string): MotionSpec | null {
  const db = getDb();
  const row = db.prepare(
    `SELECT spec_json FROM project_versions WHERE id = ? AND project_id = ?`,
  ).get(versionId, projectId) as { spec_json: string } | undefined;
  if (!row) return null;
  try {
    return JSON.parse(row.spec_json) as MotionSpec;
  } catch {
    return null;
  }
}

/** Delete a version snapshot. */
export function deleteVersion(versionId: string, projectId: string): boolean {
  const db = getDb();
  const result = db.prepare(`DELETE FROM project_versions WHERE id = ? AND project_id = ?`).run(versionId, projectId);
  return result.changes > 0;
}

/** Count versions for a project (for budget enforcement). */
export function countVersions(projectId: string): number {
  const db = getDb();
  const row = db.prepare(
    `SELECT COUNT(*) as cnt FROM project_versions WHERE project_id = ?`,
  ).get(projectId) as { cnt: number };
  return row.cnt;
}

/** Prune oldest versions beyond a keep-limit (FIFO eviction). */
export function pruneVersions(projectId: string, keepLimit: number): number {
  const db = getDb();
  const count = countVersions(projectId);
  if (count <= keepLimit) return 0;
  const toRemove = count - keepLimit;
  db.prepare(
    `DELETE FROM project_versions WHERE id IN (
       SELECT id FROM project_versions WHERE project_id = ?
       ORDER BY created_at ASC LIMIT ?
     )`,
  ).run(projectId, toRemove);
  return toRemove;
}

// Local edits may have different write timestamps from their database rows.
function contents(spec: MotionSpec) {
  const { updatedAt, ...project } = spec.project;
  const components = spec.components.map(({ updatedAt, ...layer }) => layer);
  return { project, components };
}

export function restoreSnapshot(projectId: string, target: MotionSpec, expected?: MotionSpec): MotionSpec | null {
  const db = getDb();
  db.exec("SAVEPOINT restore_snapshot");
  try {
    const current = getProjectSpec(projectId);
    if (!current || target.project.id !== projectId ||
        target.components.some(layer => layer.projectId !== projectId) ||
        new Set(target.components.map(layer => layer.id)).size !== target.components.length ||
        (expected && !isDeepStrictEqual(contents(MotionSpecSchema.parse(current)), contents(expected)))) {
      db.exec("RELEASE restore_snapshot");
      return null;
    }
    const existing = new Map(current.components.map(layer => [layer.id, layer]));
    for (const layer of target.components) {
      const original = existing.get(layer.id);
      if (!original) createComponent(layer);
      else if (!isDeepStrictEqual(layer, original)) patchComponent(projectId, layer.id, layer);
      existing.delete(layer.id);
    }
    for (const id of existing.keys()) deleteComponent(projectId, id);
    const { name, description, scenes, tokens, globalTiming, status } = target.project;
    updateProject(projectId, { name, description, scenes, tokens, globalTiming, status });
    if (!expected) pruneVersions(projectId, 30);
    const result = getProjectSpec(projectId);
    db.exec("RELEASE restore_snapshot");
    return result;
  } catch (error) {
    db.exec("ROLLBACK TO restore_snapshot");
    db.exec("RELEASE restore_snapshot");
    throw error;
  }
}

export function restoreVersion(versionId: string, projectId: string): MotionSpec | null {
  const spec = getVersion(versionId, projectId);
  return spec ? restoreSnapshot(projectId, spec) : null;
}
