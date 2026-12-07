import { parseMotionMarkdown } from "./importMarkdown.js";

/**
 * Motion Spec Diff — component-level change detection between two motion
 * specifications. Like a version-control diff, but for motion: it reports
 * which components were added, removed, or modified (with field-level
 * changes) when comparing the current project against a reference spec.
 *
 * The reference can come from another live project or from a pasted Motion
 * spec document (Markdown) parsed via parseMotionMarkdown — so a designer
 * can export a spec, iterate, and see exactly what changed.
 */

// A normalized component shape sufficient for comparison. Both the canonical
// MotionComponent and the ImportedComponent from a parsed Markdown spec
// satisfy this structurally.
interface DiffableComponent {
  name: string;
  selector: string | null;
  durationMs: number;
  delayMs: number;
  iterationCount: number | "infinite";
  direction: string;
  fillMode: string;
  trigger: string;
  easing: unknown;
  keyframes: unknown;
  playState?: string;
  orderIndex: number;
  parentId: string | null;
}

export interface DiffFieldChange {
  field: string;
  from: unknown;
  to: unknown;
}

export interface DiffComponentEntry {
  name: string;
  selector: string | null;
  changes: DiffFieldChange[];
}

export interface MotionSpecDiff {
  added: DiffComponentEntry[];
  removed: DiffComponentEntry[];
  modified: DiffComponentEntry[];
  unchangedCount: number;
  summary: string;
}

/** Stable match key: component name plus its selector target. */
function matchKey(c: DiffableComponent): string {
  return `${c.name}::${c.selector ?? ""}`;
}

/** Lightweight stable stringification for comparing nested fields. */
function stable(value: unknown): string {
  if (value === undefined || value === null) return "";
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

/** Fields compared for a matched component, in display order. */
const COMPARED_FIELDS: Array<{ key: string; label: string; get: (c: DiffableComponent) => unknown }> = [
  { key: "durationMs", label: "duration", get: (c) => c.durationMs },
  { key: "delayMs", label: "delay", get: (c) => c.delayMs },
  { key: "iterationCount", label: "iterationCount", get: (c) => c.iterationCount },
  { key: "direction", label: "direction", get: (c) => c.direction },
  { key: "fillMode", label: "fillMode", get: (c) => c.fillMode },
  { key: "trigger", label: "trigger", get: (c) => c.trigger },
  { key: "playState", label: "playState", get: (c) => c.playState ?? "running" },
  { key: "easing", label: "easing", get: (c) => c.easing },
  { key: "orderIndex", label: "order", get: (c) => c.orderIndex },
  {
    key: "keyframes",
    label: "keyframes",
    get: (c) => {
      const kf = c.keyframes as Array<Record<string, unknown>> | undefined;
      return Array.isArray(kf) ? kf.length : 0;
    },
  },
  { key: "parentId", label: "parent", get: (c) => (c.parentId ? "set" : "none") },
];

/**
 * Compare the current component set against a reference set. Components are
 * matched by name + selector; matched pairs are compared field by field.
 */
export function diffComponents(
  current: DiffableComponent[],
  reference: DiffableComponent[],
): MotionSpecDiff {
  const refByKey = new Map<string, DiffableComponent>();
  for (const r of reference) refByKey.set(matchKey(r), r);

  const added: DiffComponentEntry[] = [];
  const modified: DiffComponentEntry[] = [];
  let unchangedCount = 0;

  for (const cur of current) {
    const ref = refByKey.get(matchKey(cur));
    if (!ref) {
      added.push({ name: cur.name, selector: cur.selector, changes: [] });
      continue;
    }
    refByKey.delete(matchKey(cur)); // consume so leftovers are "removed"
    const changes: DiffFieldChange[] = [];
    for (const field of COMPARED_FIELDS) {
      const from = field.get(ref);
      const to = field.get(cur);
      if (stable(from) !== stable(to)) {
        changes.push({ field: field.label, from, to });
      }
    }
    if (changes.length === 0) unchangedCount++;
    else modified.push({ name: cur.name, selector: cur.selector, changes });
  }

  const removed: DiffComponentEntry[] = [...refByKey.values()].map((r) => ({
    name: r.name,
    selector: r.selector,
    changes: [],
  }));

  const summary =
    `${added.length} added, ${removed.length} removed, ` +
    `${modified.length} modified, ${unchangedCount} unchanged`;

  return { added, removed, modified, unchangedCount, summary };
}

/** Result of diffing the current project against a Markdown spec document. */
export interface MarkdownDiffResult {
  diff: MotionSpecDiff;
  warnings: string[];
  referenceProjectName: string | null;
}

/**
 * Diff the current project's components against a reference parsed from a
 * Motion spec Markdown document. Reuses parseMotionMarkdown so the same
 * lossless block that powers import also powers comparison.
 */
export function diffAgainstMarkdown(
  current: DiffableComponent[],
  markdown: string,
): MarkdownDiffResult {
  const parsed = parseMotionMarkdown(markdown);
  const diff = diffComponents(current, parsed.components);
  return {
    diff,
    warnings: parsed.warnings,
    referenceProjectName: parsed.projectName,
  };
}
