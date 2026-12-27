import { normalizeClassLevel } from "./bands";
import { isLangCode, LANG_CODES, type LangCode } from "./langs";
import { badInput } from "./sarvam";

export type LessonBody = { b: Record<string, unknown>; classLevel: number; lang: LangCode };

/** Reads the parts every lesson request has. Returns a ready 400 reply when one is wrong. */
export async function readLessonBody(req: Request): Promise<LessonBody | Response> {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return badInput("Request body must be JSON.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) return badInput("Request body must be a JSON object.");
  const b = body as Record<string, unknown>;
  const classLevel = normalizeClassLevel(b.classLevel);
  if (classLevel === null) return badInput("classLevel must be a whole number from 1 to 12.");
  if (!isLangCode(b.lang)) return badInput(`lang must be one of ${LANG_CODES.join(", ")}.`);
  return { b, classLevel, lang: b.lang };
}
