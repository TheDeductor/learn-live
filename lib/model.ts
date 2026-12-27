import { DEEPSEEK_MODEL, sarvamJson, type ChatCompletion, type ChatMessage, type SarvamJsonOptions } from "./sarvam";

export type Effort = "none" | "low";

/**
 * Most answers come in a few seconds, but now and then one hangs. After `afterMs` the same is asked again,
 * and the first answer counts. An answer that fails early fails at once: chatJson has its own second try.
 */
export async function hedged<T>(ask: () => Promise<T>, afterMs: number): Promise<T> {
  const first = ask();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const slow = new Promise<"slow">((done) => {
    timer = setTimeout(() => done("slow"), afterMs);
  });
  const early = await Promise.race([first.then((value) => ({ value })), slow]).finally(() => clearTimeout(timer));
  if (early !== "slow") return early.value;
  return Promise.any([first, ask()]).catch((err: unknown) => {
    throw err instanceof AggregateError ? err.errors[0] : err;
  });
}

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
