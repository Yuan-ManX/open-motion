import type { LlmMessage } from "../provider/types.js";
import { listMemory, type MemoryEntry } from "./store.js";
import { estimateTokens, estimateMessageTokens, selectMessagesForBudget, truncateToolResult } from "./tokenEstimator.js";

/**
 * Flatten the in-memory transcript into LLM messages, prefixed by the system prompt.
 * When contextWindow is provided, applies token-aware selection to fit within budget.
 * Long tool results are truncated to prevent context overflow.
 */
export function buildMessages(projectId: string, systemPrompt: string, contextWindow?: number): LlmMessage[] {
  const systemMessage: LlmMessage = { role: "system", content: systemPrompt };
  const entries = listMemory(projectId);

  // Truncate excessively long tool results (max 2000 tokens per tool result)
  const processedEntries = entries.map((entry) => {
    if (entry.role === "tool" && entry.content) {
      const maxToolTokens = 2000;
      const tokens = estimateTokens(entry.content);
      if (tokens > maxToolTokens) {
        return { ...entry, content: truncateToolResult(entry.content, maxToolTokens) };
      }
    }
    return entry;
  });

  const conversationMessages = processedEntries.map(toLlmMessage);

  if (!contextWindow || conversationMessages.length === 0) {
    return [systemMessage, ...completeExchanges(conversationMessages)];
  }

  // Compute budget for conversation history
  const systemTokens = estimateMessageTokens(systemMessage);
  const budget = contextWindow - systemTokens - 4096; // Reserve 4096 for completion

  if (budget <= 0) {
    const request = conversationMessages.filter((m) => m.role === "user").slice(-1);
    return [systemMessage, ...request];
  }

  // Select messages that fit within the token budget
  const selected = selectMessagesForBudget(conversationMessages, budget);
  return [systemMessage, ...completeExchanges(selected)];
}

function toLlmMessage(entry: MemoryEntry): LlmMessage {
  return {
    role: entry.role,
    content: entry.content,
    toolCalls: entry.toolCalls,
    toolCallId: entry.toolCallId,
    toolName: entry.toolName,
  };
}

// A stopped turn or a history cutoff can leave partial tool batches.
// Only include calls with one matching contiguous result, in call order.
function completeExchanges(messages: LlmMessage[]): LlmMessage[] {
  const output: LlmMessage[] = [];
  for (let i = 0; i < messages.length; i++) {
    const message = messages[i];
    if (message.role === "tool") continue;
    if (message.role !== "assistant" || !message.toolCalls?.length) {
      output.push(message);
      continue;
    }
    const results = new Map<string, LlmMessage>();
    while (messages[i + 1]?.role === "tool") {
      const result = messages[++i];
      if (result.toolCallId) results.set(result.toolCallId, result);
    }
    const replies: LlmMessage[] = [];
    const calls = message.toolCalls.filter(({ callId }) => {
      const result = results.get(callId);
      if (!result) return false;
      replies.push(result);
      results.delete(callId);
      return true;
    });
    if (calls.length) output.push({ ...message, toolCalls: calls }, ...replies);
    else if (message.content) output.push({ ...message, toolCalls: undefined });
  }
  return output;
}
