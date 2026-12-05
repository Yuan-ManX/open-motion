import { MotionComponentSchema, type MotionComponent } from "@openmotion/shared";
import { createId, now } from "../utils/id.js";

// A validated component stripped of server-managed fields, carrying its
// original id so layer parent references can be remapped on import.
export interface ImportedComponent {
  sourceId: string;
  name: string;
  templateId: string | null;
  sceneId: string | null;
  selector: string | null;
  durationMs: number;
  delayMs: number;
  iterationCount: number | "infinite";
  direction: MotionComponent["direction"];
  fillMode: MotionComponent["fillMode"];
  trigger: MotionComponent["trigger"];
  easing: MotionComponent["easing"];
  keyframes: MotionComponent["keyframes"];
  style: MotionComponent["style"];
  orderIndex: number;
  parentId: string | null;
}

export interface MarkdownImportResult {
  projectName: string | null;
  components: ImportedComponent[];
  warnings: string[];
}

// Stable heading that delimits the lossless source section in the document.
const LOSSLESS_HEADING = "## Component Source (lossless)";

/** Extract the project name from the document's top-level heading. */
function extractProjectName(md: string): string | null {
  const match = md.match(/^#\s+(.+)$/m);
  return match ? match[1].trim() : null;
}

/** Extract the first fenced ```json block that follows the lossless heading. */
function extractSourceBlock(md: string): string | null {
  const headingIndex = md.indexOf(LOSSLESS_HEADING);
  if (headingIndex === -1) return null;
  const rest = md.slice(headingIndex);
  const match = rest.match(/```json\s*\n([\s\S]*?)\n```/);
  return match ? match[1] : null;
}

/**
 * Parse a motion specification document (Markdown) back into importable
 * component drafts. Only the "Component Source (lossless)" JSON block is
 * consumed so the human-readable narrative never has to parse cleanly.
 */
export function parseMotionMarkdown(md: string): MarkdownImportResult {
  const warnings: string[] = [];
  const projectName = extractProjectName(md);
  const block = extractSourceBlock(md);
  const components: ImportedComponent[] = [];

  if (!block) {
    warnings.push("No 'Component Source (lossless)' block found; nothing to import.");
    return { projectName, components, warnings };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(block);
  } catch {
    warnings.push("Component source block is not valid JSON.");
    return { projectName, components, warnings };
  }

  // Accept either a bare array or an object with a "components" array.
  const arr: unknown = Array.isArray(parsed)
    ? parsed
    : parsed && typeof parsed === "object" && "components" in parsed
      ? (parsed as { components: unknown }).components
      : [];

  if (!Array.isArray(arr)) {
    warnings.push("Component source did not contain a component array.");
    return { projectName, components, warnings };
  }

  for (const raw of arr) {
    const result = MotionComponentSchema.safeParse(raw);
    if (!result.success) {
      warnings.push(`Skipped a component: ${result.error.issues[0]?.message ?? "invalid shape"}`);
      continue;
    }
    const c = result.data;
    components.push({
      sourceId: c.id,
      name: c.name,
      templateId: c.templateId,
      sceneId: c.sceneId,
      selector: c.selector,
      durationMs: c.durationMs,
      delayMs: c.delayMs,
      iterationCount: c.iterationCount,
      direction: c.direction,
      fillMode: c.fillMode,
      trigger: c.trigger,
      easing: c.easing,
      keyframes: c.keyframes,
      style: c.style,
      orderIndex: c.orderIndex,
      parentId: c.parentId,
    });
  }

  return { projectName, components, warnings };
}

export interface BuiltImport {
  components: MotionComponent[];
  warnings: string[];
  projectName: string | null;
}

/**
 * Build ready-to-persist components from a motion markdown document.
 * Assigns fresh ids, anchors orderIndex at startOrderIndex, and remaps layer
 * parent references that point within the imported batch. External parent
 * references are dropped to null to avoid dangling links into another project.
 * Callers persist the returned components via their own data layer.
 */
export function buildImportedComponents(
  projectId: string,
  markdown: string,
  startOrderIndex: number,
): BuiltImport {
  const parsed = parseMotionMarkdown(markdown);
  const sourceToNewId = new Map<string, string>();
  const ts = now();

  const components: MotionComponent[] = parsed.components.map((draft, index) => {
    const newId = createId("c_");
    sourceToNewId.set(draft.sourceId, newId);
    return {
      id: newId,
      projectId,
      sceneId: draft.sceneId ?? null,
      name: draft.name,
      selector: draft.selector ?? null,
      templateId: draft.templateId ?? null,
      durationMs: draft.durationMs,
      delayMs: draft.delayMs,
      iterationCount: draft.iterationCount,
      direction: draft.direction,
      fillMode: draft.fillMode,
      playState: "running",
      trigger: draft.trigger,
      easing: draft.easing,
      keyframes: draft.keyframes,
      style: draft.style,
      orderIndex: startOrderIndex + index,
      parentId: draft.parentId,
      createdAt: ts,
      updatedAt: ts,
    };
  });

  // Remap parent references within the imported batch; drop external ones.
  for (let i = 0; i < parsed.components.length; i++) {
    const parentSourceId = parsed.components[i].parentId;
    if (!parentSourceId) continue;
    components[i].parentId = sourceToNewId.get(parentSourceId) ?? null;
  }

  return {
    components,
    warnings: parsed.warnings,
    projectName: parsed.projectName,
  };
}
