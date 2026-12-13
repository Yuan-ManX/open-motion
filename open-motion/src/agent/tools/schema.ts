import { z, type ZodTypeAny } from "zod";
import { TOOL_INPUT_SCHEMAS, TOOL_DESCRIPTIONS, TOOL_NAMES, type ToolName } from "@openmotion/shared";
import type { LlmToolSpec } from "../provider/types.js";

export function zodToJsonSchema(schema: ZodTypeAny): Record<string, unknown> {
  const { $schema, ...input } = z.toJSONSchema(schema, { target: "draft-7", io: "input" });
  return input;
}

/** Build the full LLM tool surface from the shared zod registry. */
export function buildToolSpecs(): LlmToolSpec[] {
  return TOOL_NAMES.map((name) => ({
    name,
    description: TOOL_DESCRIPTIONS[name],
    inputSchema: zodToJsonSchema(TOOL_INPUT_SCHEMAS[name]),
  }));
}

/** Validate raw tool args against the shared schema. */
export function parseToolArgs(
  tool: ToolName,
  raw: unknown,
): { ok: true; value: unknown } | { ok: false; error: string } {
  const schema = TOOL_INPUT_SCHEMAS[tool];
  const result = schema.safeParse(raw);
  if (result.success) return { ok: true, value: result.data };
  const first = result.error.issues[0];
  return { ok: false, error: first ? `${first.path.join(".")}: ${first.message}` : "invalid args" };
}
