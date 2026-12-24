import { isDeepStrictEqual } from "node:util";
import { MotionComponentSchema, type MotionComponent } from "@openmotion/shared";
import { getDb } from "../../db/index.js";
import { batchDeleteComponents, createComponent, listComponents, patchComponent } from "../../db/repositories/components.js";
import { createId, now } from "../../utils/id.js";
import { HttpError } from "../middleware/error.js";
import { ensureProjectExists } from "./projectService.js";

interface ComponentSignature {
  frames: string;
  durationBucket: "micro" | "short" | "standard" | "long" | "epic";
  easingFamily: string;
  properties: Set<string>;
}

function bucketDuration(ms: number): ComponentSignature["durationBucket"] {
  if (ms < 200) return "micro";
  if (ms < 500) return "short";
  if (ms < 1000) return "standard";
  if (ms < 2000) return "long";
  return "epic";
}

function easingFamily(e: unknown): string {
  if (!e) return "ease-out";
  if (typeof e === "object" && "name" in (e as Record<string, unknown>)) {
    const name = String((e as Record<string, unknown>).name);
    if (name.includes("spring")) return "spring";
    if (name.includes("elastic")) return "elastic";
    if (name.includes("bounce")) return "bounce";
    return name;
  }
  return "custom";
}

function buildSignature(component: MotionComponent): ComponentSignature {
  const keys = new Set<string>();
  const frames = component.keyframes.map(frame => {
    const values = Object.entries(frame.properties).sort(([a], [b]) => a.localeCompare(b));
    for (const [key] of values) keys.add(key);
    return [frame.offset, values, frame.easing];
  });
  return {
    frames: JSON.stringify(frames),
    durationBucket: bucketDuration(Number(component.durationMs) || 0),
    easingFamily: easingFamily(component.easing),
    properties: keys,
  };
}

// Only group layers as exact when their artwork and playback also match.
function exactKey({ id, name, orderIndex, createdAt, updatedAt, ...layer }: MotionComponent): string {
  return JSON.stringify(layer, (_, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a.localeCompare(b)))
      : value);
}

/**
 * Simple Jaccard similarity over two signature keysets — used for
 * near-duplicate detection (similarity < 1 but still close).
 */
function signatureSimilarity(a: ComponentSignature, b: ComponentSignature): number {
  if (a.durationBucket !== b.durationBucket) return 0;
  const propA = a.properties;
  const propB = b.properties;
  let intersect = 0;
  for (const p of propA) if (propB.has(p)) intersect++;
  const union = propA.size + propB.size - intersect;
  const propSim = union === 0 ? 1 : intersect / union;
  const frameMatch = a.frames === b.frames ? 1 : 0;
  const easingMatch = a.easingFamily === b.easingFamily ? 1 : 0;
  return Math.round((frameMatch * 0.5 + easingMatch * 0.15 + propSim * 0.35) * 100) / 100;
}

// ---------------------------------------------------------------------------
// Public API — duplicate finding
// ---------------------------------------------------------------------------

export interface DuplicateGroup {
  /** The component the dedup engine considers the "canonical" one to keep (oldest by createdAt). */
  keepId: string;
  /** Components that match the canonical one exactly or near-exactly. */
  candidateIds: string[];
  /** Match score: 1 = exact, otherwise 0..1 for near-duplicates. */
  score: number;
  /** "exact" or "near" */
  kind: "exact" | "near";
  /** Human readable note: how many keyframes, shared easing etc. */
  note: string;
}

/**
 * Find duplicate components in a project. Threshold tunes near-duplicate
 * sensitivity (0.9 = require 90% similarity before suggesting a merge).
 */
export function findDuplicateComponents(
  projectId: string,
  opts: { nearThreshold?: number } = {},
): DuplicateGroup[] {
  ensureProjectExists(projectId);
  const threshold = opts.nearThreshold ?? 0.9;
  const components = listComponents(projectId);

  // Map signature -> list of component ids sharing it (exact duplicates)
  const exact = new Map<string, MotionComponent[]>();
  for (const c of components) {
    const key = exactKey(c);
    const bucket = exact.get(key) ?? [];
    bucket.push(c);
    exact.set(key, bucket);
  }

  const groups: DuplicateGroup[] = [];
  const processed = new Set<string>();

  // Exact matches first
  for (const bucket of exact.values()) {
    if (bucket.length < 2) continue;
    const sorted = [...bucket].sort((a, b) => (a.createdAt ?? "").localeCompare(String(b.createdAt ?? "")));
    const keep = sorted[0];
    const rest = sorted.slice(1);
    groups.push({
      keepId: keep.id,
      candidateIds: rest.map((c) => c.id),
      score: 1,
      kind: "exact",
      note: `${sorted.length} components share identical keyframes, easing, duration, iteration.`,
    });
    for (const c of sorted) processed.add(c.id);
  }

  // Near matches second — pairwise over remaining ungrouped
  const remaining = components.filter((c) => !processed.has(c.id));
  const signatures = remaining.map(buildSignature);
  for (let i = 0; i < remaining.length; i++) {
    if (processed.has(remaining[i].id)) continue;
    const aSig = signatures[i];
    const matches: { comp: MotionComponent; score: number }[] = [];
    for (let j = i + 1; j < remaining.length; j++) {
      if (processed.has(remaining[j].id)) continue;
      const bSig = signatures[j];
      const sim = signatureSimilarity(aSig, bSig);
      if (sim >= threshold) {
        matches.push({ comp: remaining[j], score: sim });
      }
    }
    if (matches.length > 0) {
      const sorted = [{ comp: remaining[i], score: 1 }, ...matches].sort((a, b) =>
        String(a.comp.createdAt ?? "").localeCompare(String(b.comp.createdAt ?? "")),
      );
      const keep = sorted[0];
      const rest = sorted.slice(1);
      const avg = rest.reduce((s, m) => s + m.score, 0) / rest.length;
      groups.push({
        keepId: keep.comp.id,
        candidateIds: rest.map((r) => r.comp.id),
        score: Math.round(avg * 100) / 100,
        kind: "near",
        note: `${sorted.length} components share ${Math.round(avg * 100)}% of properties and easing.`,
      });
      for (const r of sorted) processed.add(r.comp.id);
    }
  }
  return groups;
}

type Snapshot = Map<string, MotionComponent | null>;
interface HistoryEntry {
  id: string;
  label: string;
  createdAt: number;
  before: Snapshot;
  after: Snapshot;
}
const history = new Map<string, { undo: HistoryEntry[]; redo: HistoryEntry[] }>();

function projectLayers(projectId: string) {
  ensureProjectExists(projectId);
  return new Map(listComponents(projectId).map(c => [c.id, c]));
}

// Apply all changes together. A failed write must leave both stacks untouched.
function writeLayers(projectId: string, current: Map<string, MotionComponent>, target: Snapshot) {
  const db = getDb();
  db.exec("SAVEPOINT edit_layers");
  try {
    const deletes: string[] = [];
    for (const [id, layer] of target) {
      if (!layer) deletes.push(id);
      else if (current.has(id)) patchComponent(projectId, id, layer);
      else createComponent(layer);
    }
    batchDeleteComponents(projectId, deletes);
    db.exec("RELEASE edit_layers");
  } catch (error) {
    db.exec("ROLLBACK TO edit_layers");
    db.exec("RELEASE edit_layers");
    if (error instanceof Error && "errcode" in error && error.errcode === 1555) {
      throw new HttpError(409, "layer already exists");
    }
    throw error;
  }
}

function commit(projectId: string, label: string, current: Map<string, MotionComponent>, after: Snapshot) {
  if (!after.size) throw new HttpError(400, "no operations provided in batch");
  const before: Snapshot = new Map();
  for (const id of after.keys()) before.set(id, current.get(id) ?? null);
  writeLayers(projectId, current, after);
  const undo = history.get(projectId)?.undo ?? [];
  undo.push({ id: createId("undo_"), label, createdAt: Date.now(), before, after });
  if (undo.length > 100) undo.shift();
  history.set(projectId, { undo, redo: [] });
}

export function applyDedupPlan(projectId: string, groups: Pick<DuplicateGroup, "keepId" | "candidateIds" | "kind">[]) {
  const current = projectLayers(projectId);
  const kept = new Set(groups.map(g => g.keepId));
  const deletes: Snapshot = new Map();
  for (const group of groups) {
    const original = current.get(group.keepId);
    if (!original) throw new HttpError(409, "missing original layer");
    const key = exactKey(original);
    for (const id of group.candidateIds) {
      const candidate = current.get(id);
      if (!candidate || kept.has(id) || (group.kind === "exact" && exactKey(candidate) !== key)) {
        throw new HttpError(409, "duplicate selection changed");
      }
      deletes.set(id, null);
    }
  }
  commit(projectId, `Deduplicate ${deletes.size} component${deletes.size === 1 ? "" : "s"}`, current, deletes);
  return { removedCount: deletes.size, keptIds: [...kept] };
}

export function applyBatch(projectId: string, input: {
  label: string;
  patches?: { componentId: string; patch: Record<string, unknown> }[];
  creates?: Record<string, unknown>[];
  deletes?: string[];
}) {
  const current = projectLayers(projectId);
  const next: Snapshot = new Map();
  for (const { componentId: id, patch } of input.patches ?? []) {
    const layer = next.get(id) ?? current.get(id);
    if (!layer) throw new HttpError(409, "missing layer");
    next.set(id, MotionComponentSchema.parse({
      ...layer, ...patch, id, projectId, templateId: layer.templateId,
      createdAt: layer.createdAt, updatedAt: layer.updatedAt,
    }));
  }
  const createdIds: string[] = [];
  for (const raw of input.creates ?? []) {
    const ts = now();
    const layer = MotionComponentSchema.parse({
      name: "Layer", ...raw, id: raw.id ?? createId("c_"), projectId, createdAt: ts, updatedAt: ts,
    });
    if (current.has(layer.id) || next.has(layer.id)) throw new HttpError(409, "layer already exists");
    createdIds.push(layer.id);
    next.set(layer.id, layer);
  }
  for (const id of input.deletes ?? []) {
    if (!current.has(id)) throw new HttpError(409, "missing layer");
    next.set(id, null);
  }
  commit(projectId, input.label, current, next);
  return { ok: true, touched: [...next.keys()], createdIds };
}

export function listUndoHistory(projectId: string) {
  ensureProjectExists(projectId);
  return (history.get(projectId)?.undo ?? []).slice(-20).reverse()
    .map(({ id, label, createdAt }) => ({ id, label, createdAt }));
}

export function replayBatch(projectId: string, action: "undo" | "redo") {
  const current = projectLayers(projectId);
  const stacks = history.get(projectId);
  const entry = stacks?.[action].at(-1);
  if (!stacks || !entry) return null;
  const undo = action === "undo";
  for (const [id, expected] of undo ? entry.after : entry.before) {
    const layer = current.get(id);
    // The repository refreshes updatedAt whenever a patch is written.
    if (layer ? !isDeepStrictEqual(layer, expected && { ...expected, updatedAt: layer.updatedAt }) : expected) {
      throw new HttpError(409, "layer changed since the batch edit");
    }
  }
  writeLayers(projectId, current, undo ? entry.before : entry.after);
  stacks[action].pop();
  stacks[undo ? "redo" : "undo"].push(entry);
  return { entryId: entry.id, label: entry.label, touchedIds: [...entry.before.keys()] };
}
