import { DEEPSEEK_MODEL, sarvamJson, type ChatCompletion, type ChatMessage, type SarvamJsonOptions } from "./sarvam";

export type Effort = "none" | "low";

/** One DeepSeek call that must answer with JSON in the given shape. */
export function chatJson(
  messages: ChatMessage[],
  schemaName: string,
  schema: object,
  maxTokens: number,
  timeoutMs: number,
  effort: Effort,
  deadlineAt: number,
  /** Set to 0 when the caller has a better second try of its own. */
  retries = 1,
) {
  const options: SarvamJsonOptions = {
    json: {
      model: DEEPSEEK_MODEL,
      messages,
      response_format: {
        type: "json_schema",
        json_schema: { name: schemaName, schema },
      },
      max_tokens: maxTokens,
      // "none" turns thinking off. DeepSeek spends the whole token budget on
      // thinking and returns empty content when the effort is higher.
      reasoning_effort: effort,
    },
    timeoutMs,
    retries,
    deadlineAt,
  };
  return sarvamJson<ChatCompletion>("/v2/chat/completions", options);
}
