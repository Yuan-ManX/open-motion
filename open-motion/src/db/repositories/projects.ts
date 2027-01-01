import type { MotionProject, MotionSpec } from "@openmotion/shared";
import { createId, now } from "../../utils/id.js";
import { getDb } from "../index.js";
import { rowToProject, rowToComponent, assembleSpec } from "../mappers.js";
import { instantiateTemplate } from "../../motion/templates/index.js";
import { createComponent } from "./components.js";
import { seedDefaultTokens } from "./tokens.js";

export function listProjects(): MotionProject[] {
  const db = getDb();
  const rows = db.prepare("SELECT * FROM projects ORDER BY created_at DESC").all() as never[];
  return rows.map(rowToProject);
}

export function getProject(id: string): MotionProject | null {
  const db = getDb();
  const row = db.prepare("SELECT * FROM projects WHERE id = ?").get(id) as never;
  return row ? rowToProject(row) : null;
}

export interface CreateProjectOpts {
  name?: string;
  templateId?: string;
  artboard?: { width: number; height: number };
}

export function createProject(opts: CreateProjectOpts = {}): MotionProject {
  const db = getDb();
  const id = createId("p_");
  const ts = now();
  const tpl = opts.templateId ? instantiateTemplate(opts.templateId, id) : [];
  const name = opts.name ?? "Untitled motion";
  const sourceTemplateId = opts.templateId ?? null;
  const tokens = opts.artboard
    ? { artboardWidth: opts.artboard.width, artboardHeight: opts.artboard.height }
    : {};
  db.prepare(
    `INSERT INTO projects (id, name, description, scenes_json, tokens_json, global_timing_json, status, source_template_id, created_at, updated_at)
     VALUES (?, ?, '', '[]', ?, '{}', 'draft', ?, ?, ?)`,
  ).run(id, name, JSON.stringify(tokens), sourceTemplateId, ts, ts);
  for (const c of tpl) createComponent(c);
  seedDefaultTokens(id);
  return getProject(id)!;
}

export function updateProject(
  id: string,
  patch: Partial<Pick<MotionProject, "name" | "description" | "scenes" | "tokens" | "globalTiming" | "status">>,
): MotionProject | null {
  const current = getProject(id);
  if (!current) return null;
  const next: MotionProject = { ...current, ...patch, updatedAt: now() };
  const db = getDb();
  db.prepare(
    `UPDATE projects SET name=?, description=?, scenes_json=?, tokens_json=?, global_timing_json=?, status=?, updated_at=? WHERE id=?`,
  ).run(
    next.name,
    next.description,
    JSON.stringify(next.scenes),
    JSON.stringify(next.tokens),
    JSON.stringify(next.globalTiming),
    next.status,
    next.updatedAt,
    id,
  );
  return next;
}

export function deleteProject(id: string): boolean {
  const db = getDb();
  const info = db.prepare("DELETE FROM projects WHERE id = ?").run(id);
  return info.changes > 0;
}

// The browser only needs metadata when browsing the library.
export function projectSummaries() {
  return getDb().prepare(`
    SELECT p.id, p.name, MAX(p.updated_at, COALESCE(MAX(c.updated_at),p.updated_at)) AS updatedAt,
           (SELECT COUNT(*) FROM messages WHERE project_id=p.id) AS messageCount,
           (SELECT MAX(created_at) FROM messages WHERE project_id=p.id) AS lastMessageAt,
           COUNT(c.id) AS layerCount, json_array_length(p.scenes_json) AS sceneCount,
           CASE WHEN json_type(p.tokens_json,'$.videoSource')='text'
                THEN json_extract(p.tokens_json,'$.videoFps') END AS videoFps,
           json_extract(p.global_timing_json,'$.totalDurationMs') AS durationMs
    FROM projects p LEFT JOIN motion_components c ON c.project_id = p.id
    GROUP BY p.id ORDER BY updatedAt DESC, p.rowid DESC
  `).all();
}

export function duplicateProject(id: string): MotionProject | null {
  const src = getProjectSpec(id);
  if (!src) return null;
  const db = getDb();
  db.exec("SAVEPOINT duplicate_project");
  try {
    const names = new Set(db.prepare("SELECT name FROM projects").all().map(row=>row.name));
    const base = src.project.name.slice(0,108) + " copy";
    let name = base;
    for(let number=2; names.has(name); number++) name=base+" "+number;
    const copy = createProject({ name });
    const { description, scenes, tokens, globalTiming } = src.project;
    const sceneIds = new Map(scenes.map(s => [s.id,createId("s_")]));
    const ids = new Map(src.components.map(c => [c.id,createId("c_")]));
    if(typeof tokens.clips==="string") {
      try {
        const clips=JSON.parse(tokens.clips);
        if(Array.isArray(clips)) tokens.clips=JSON.stringify(clips.map(c=>
          c && sceneIds.has(c.id) ? {...c,id:sceneIds.get(c.id)} : c));
      } catch { /* Preserve legacy clip metadata verbatim. */ }
    }
    const result = updateProject(copy.id, {
      description, tokens, globalTiming, scenes:scenes.map(s => ({...s,id:sceneIds.get(s.id)!})),
    });
    db.prepare("DELETE FROM motion_tokens WHERE project_id=?").run(copy.id);
    const insert = db.prepare(`INSERT INTO motion_tokens
      (id,project_id,name,category,value,description,created_at)
      SELECT ?,?,name,category,value,description,? FROM motion_tokens WHERE id=?`);
    for (const row of db.prepare("SELECT id FROM motion_tokens WHERE project_id=?").all(id)) {
      insert.run(createId("t_"),copy.id,copy.createdAt,row.id);
    }
    for (const layer of src.components) {
      const parent = layer.parentId;
      if (parent && !ids.has(parent)) ids.set(parent,createId("grp-"));
      createComponent({
        ...layer, id:ids.get(layer.id)!, projectId:copy.id, parentId:parent ? ids.get(parent)! : null,
        sceneId:layer.sceneId ? sceneIds.get(layer.sceneId) ?? null : null,
        createdAt:copy.createdAt, updatedAt:copy.createdAt,
      });
    }
    db.exec("RELEASE duplicate_project");
    return result;
  } catch (error) {
    db.exec("ROLLBACK TO duplicate_project");
    db.exec("RELEASE duplicate_project");
    throw error;
  }
}

export function getProjectSpec(id: string): MotionSpec | null {
  const project = getProject(id);
  if (!project) return null;
  const db = getDb();
  const rows = db.prepare("SELECT * FROM motion_components WHERE project_id = ? ORDER BY order_index").all(id) as never[];
  const components = rows.map((r) => rowToComponent(r as never));
  return assembleSpec(project, components);
}
