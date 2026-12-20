import { PlanReceiptSchema, type Message } from "@openmotion/shared";
import type { LlmToolCall } from "../../agent/provider/types.js";
import { createId, now } from "../../utils/id.js";
import { getDb, parseJson } from "../index.js";

interface MessageRow {
  id: string;
  project_id: string;
  role: string;
  content: string;
  tool_calls_json: string | null;
  plan_receipt_json: string | null;
  tool_call_id: string | null;
  tool_name: string | null;
  tokens_in: number;
  tokens_out: number;
  created_at: string;
}

function rowToMessage(r: MessageRow): Message {
  let toolCalls: LlmToolCall[] | undefined;
  if (r.tool_calls_json) {
    try {
      toolCalls = JSON.parse(r.tool_calls_json) as LlmToolCall[];
    } catch {
      toolCalls = undefined;
    }
  }
  const receipt = PlanReceiptSchema.safeParse(parseJson(r.plan_receipt_json, null));
  return {
    id: r.id,
    projectId: r.project_id,
    role: r.role as Message["role"],
    content: r.content,
    toolName: r.tool_name,
    toolCalls,
    ...(receipt.success ? { planReceipt: receipt.data } : {}),
    toolCallId: r.tool_call_id,
    createdAt: r.created_at,
  };
}

export function listMessages(projectId: string): Message[] {
  const db = getDb();
  const rows = db
    .prepare("SELECT * FROM messages WHERE project_id = ? ORDER BY created_at ASC")
    .all(projectId) as unknown as MessageRow[];
  return rows.map(rowToMessage);
}

export interface AddMessageOpts {
  role: Message["role"];
  content: string;
  toolName?: string | null;
  toolCallsJson?: string | null;
  planReceipt?: Message["planReceipt"];
  toolCallId?: string | null;
  tokensIn?: number;
  tokensOut?: number;
}

export function addMessage(projectId: string, opts: AddMessageOpts): Message {
  const db = getDb();
  const id = createId("m_");
  const ts = now();
  db.prepare(
    `INSERT INTO messages (id, project_id, role, content, tool_calls_json, plan_receipt_json, tool_call_id, tool_name, tokens_in, tokens_out, created_at)
     VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
  ).run(
    id,
    projectId,
    opts.role,
    opts.content,
    opts.toolCallsJson ?? null,
    opts.planReceipt ? JSON.stringify(opts.planReceipt) : null,
    opts.toolCallId ?? null,
    opts.toolName ?? null,
    opts.tokensIn ?? 0,
    opts.tokensOut ?? 0,
    ts,
  );
  return { id, projectId, role: opts.role, content: opts.content, toolName: opts.toolName ?? null, planReceipt: opts.planReceipt, createdAt: ts };
}

export function clearMessages(projectId: string): void {
  const db = getDb();
  db.prepare("DELETE FROM messages WHERE project_id = ?").run(projectId);
}

export function historySummary() {
  return getDb().prepare(`
    SELECT COUNT(*) AS messages, COUNT(DISTINCT project_id) AS projects,
           (SELECT id FROM messages ORDER BY rowid DESC LIMIT 1) AS latest
    FROM messages
  `).get() as {messages:number; projects:number; latest:string|null};
}

// Compare and delete under a single write lock. A later conversation must
// never be silently included in a confirmation made against an older list.
export function deleteHistory(expected: ReturnType<typeof historySummary>) {
  const db=getDb();
  db.exec("BEGIN IMMEDIATE");
  try {
    const current=historySummary();
    if(current.messages!==expected.messages || current.projects!==expected.projects || current.latest!==expected.latest) {
      db.exec("ROLLBACK");
      return false;
    }
    db.prepare("DELETE FROM messages").run();
    db.exec("COMMIT");
    return true;
  } catch(error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
