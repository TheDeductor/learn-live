import { readLessonBody } from "@/lib/body";
import { guardRequest } from "@/lib/guard";
import type { Photo } from "@/lib/pinned";
import { findPhoto } from "@/lib/photoSearch";
import { badInput } from "@/lib/sarvam";
import { isSubject } from "@/lib/subjects";

export const maxDuration = 30;

/** The same doubt is asked by a whole class, so an answer is kept for the next student. */
const kept = new Map<string, Photo | null>();

/** Looks for a real photo while the student is answering. `photo` is null when a drawing is the better choice. */
export async function POST(req: Request) {
  const blocked = guardRequest(req, "photo", { checkOrigin: true });
  if (blocked) return blocked;
  const read = await readLessonBody(req);
  if (read instanceof Response) return read;
  const { b, classLevel, lang } = read;
  const line = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
  const wanted = { topic: line(b.topic, 200), subject: isSubject(b.subject) ? b.subject : undefined, start_from: line(b.start_from, 400) };
  if (wanted.topic.length < 2) return badInput("topic is missing.");

  const key = JSON.stringify([classLevel, lang, wanted]).toLowerCase();
  let photo = kept.get(key);
  if (photo === undefined) {
    try {
      photo = await findPhoto(wanted, classLevel, lang, Date.now() + 22_000);
      if (kept.size > 300) kept.delete(kept.keys().next().value!);
      kept.set(key, photo);
    } catch (err) {
      // An extra. The lesson has its drawing without it.
      console.warn(`[photo] ${err instanceof Error ? err.message : err}`);
      photo = null;
    }
  }
  return Response.json({ photo });
}
