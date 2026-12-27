import {
  apiErrorResponse,
  badInput,
  CHAT_MODEL,
  firstMessageContent,
  SarvamError,
  sarvamJson,
  type ChatCompletion,
  type ChatMessage,
} from "@/lib/sarvam";
import { guardRequest } from "@/lib/guard";
import { inStyle, styleFrom } from "@/lib/mix";
import { normalizeClassLevel } from "@/lib/bands";
import { isLangCode, LANG_CODES, type LangCode } from "@/lib/langs";
import { normalizePlan } from "@/lib/plan";
import { chatSystemPrompt, firstSentences } from "@/lib/prompts";

export const maxDuration = 30;

export async function POST(req: Request) {
  const blocked = guardRequest(req, "chat", { checkOrigin: true });
  if (blocked) return blocked;

  try {
    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return badInput("Request body must be JSON.");
    }
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return badInput("Request body must be a JSON object.");
    }
    const b = body as Record<string, unknown>;

    const classLevel = normalizeClassLevel(b.classLevel);
    if (classLevel === null) return badInput("classLevel must be a whole number from 1 to 12.");
    if (!isLangCode(b.lang)) return badInput(`lang must be one of ${LANG_CODES.join(", ")}.`);
    const lang: LangCode = b.lang;

    if (!Array.isArray(b.messages) || b.messages.length < 1 || b.messages.length > 8) {
      return badInput("messages must have 1 to 8 items.");
    }

    const messages: ChatMessage[] = [];
    let totalChars = 0;
    for (let i = 0; i < b.messages.length; i++) {
      const item: unknown = b.messages[i];
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        return badInput(`messages[${i}] must be an object.`);
      }
      const m = item as Record<string, unknown>;
      if (m.role !== "user" && m.role !== "assistant") {
        return badInput(`messages[${i}].role must be user or assistant.`);
      }
      const content = typeof m.content === "string" ? m.content.trim() : "";
      if (content.length < 1 || content.length > 2000) {
        return badInput(`messages[${i}].content must be 1 to 2000 characters.`);
      }
      totalChars += content.length;
      messages.push({ role: m.role, content });
    }
    if (totalChars > 4000) {
      return badInput("messages are too long together (max 4000 characters).");
    }

    // Plan context is optional. A broken plan never blocks the chat.
    const { plan } = normalizePlan(b.plan);
    const system = inStyle(chatSystemPrompt(classLevel, lang, plan), lang, styleFrom(b.style, lang));

    const payload = await sarvamJson<ChatCompletion>("/v2/chat/completions", {
      json: {
        model: CHAT_MODEL,
        messages: [{ role: "system", content: system }, ...messages],
        max_tokens: 200,
        temperature: 0.2,
      },
      timeoutMs: 12_500,
      retries: 1,
      deadlineAt: Date.now() + 27_000,
    });

    const reply = firstSentences(firstMessageContent(payload), 3);
    if (!reply) {
      throw new SarvamError("UPSTREAM", "The teacher had no reply. Please try again.", { status: 502 });
    }
    return Response.json({ reply });
  } catch (err) {
    return apiErrorResponse(err);
  }
}
