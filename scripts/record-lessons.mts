/**
 * Records the ready lessons in lib/ready.ts: plan, drawing, questions and every voice clip.
 * They are saved in public/ready, so they play without waiting for the AI services.
 *
 *   npx tsx scripts/record-lessons.mts [server] [lesson id ...]
 *
 * A lesson that is already recorded keeps its plan and drawings, and only gets what is missing. Add --new to start it again,
 * or --redraw to keep its plan, quiz and recap and make every drawing again.
 * Needs the app running (default http://localhost:3000) and ffmpeg. Look at each lesson before you commit it.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { paceForClass } from "../lib/bands";
import { linesToRecord, READY, type ReadyLesson, type ReadyNote } from "../lib/ready";
import type { Photo } from "../lib/pinned";
import type { LessonPlan, Opener } from "../lib/types";

const args = process.argv.slice(2);
const fresh = args.includes("--new");
const redraw = args.includes("--redraw");
const [server = "http://localhost:3000", ...only] = args.filter((a) => !a.startsWith("--"));
const OUT = path.join(import.meta.dirname, "../public/ready");
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

async function post<T>(url: string, body: unknown): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    const res = await fetch(server + url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: server },
      body: JSON.stringify(body),
    });
    if (res.ok) return (await res.json()) as T;
    if (attempt === 4) throw new Error(`${url}: ${res.status} ${await res.text()}`);
    // The app allows about 60 calls a minute.
    await wait(res.status === 429 ? 30_000 : 2_000);
  }
}

type Base = { classLevel: number; lang: ReadyNote["lang"] };
type Draft = Omit<ReadyLesson, "clips">;

/** "Show me" questions. The second, blind answer can drop them all, so an empty list is tried again. */
async function askFor(base: Base, plan: LessonPlan, drawing: ReadyLesson["drawing"]) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const { questions } = await post<{ questions: ReadyLesson["points"] }>("/api/point", {
      ...base, plan, parts: drawing.spots!.tall.map(({ id, label }) => ({ id, label })), captions: drawing.steps.map((s) => s.caption),
    });
    if (questions.length) return questions;
  }
  return [];
}

/** Only a photo from the ready library: a recorded lesson must not depend on another site. */
async function photoFor(base: Base, { topic, subject, start_from }: LessonPlan): Promise<Photo | undefined> {
  if (["maths", "english", "computer", "economics"].includes(subject ?? "")) return undefined;
  const { photo } = await post<{ photo: Photo | null }>("/api/photo", { ...base, topic, subject, start_from });
  return photo?.src.startsWith("/photos/") ? photo : undefined;
}

async function draw(base: Base, plan: LessonPlan, mistake: { id: string; desc: string } | null) {
  const drawn = await post<ReadyLesson["drawing"] & { ok: boolean }>("/api/lesson", {
    mode: "draw", ...base, plan, verdict: mistake ? "misconception" : "unclear", misconceptionId: mistake?.id ?? null, studentAnswer: mistake?.desc ?? "?", photo: await photoFor(base, plan),
  });
  if (!drawn.ok || !drawn.spots) throw new Error("no drawing");
  const drawing: ReadyLesson["drawing"] = { kind: "svg", svg: drawn.svg, wide: drawn.wide, steps: drawn.steps, spots: drawn.spots, photo: drawn.photo };
  return { drawing, points: await askFor(base, plan, drawing) };
}

const say = (base: Base, plan: LessonPlan, content: string) =>
  post<{ reply: string }>("/api/chat", { ...base, plan, messages: [{ role: "user", content }] }).then((r) => r.reply);

async function makeLesson(note: ReadyNote, base: Base): Promise<Draft> {
  const asked = { ...base, subject: note.subject, input: note.topic };
  const opener = await post<Opener>("/api/opener", asked);
  const made = await post<{ plan: LessonPlan }>("/api/lesson", { mode: "plan", ...asked });
  const { topic, ask_first, start_from, start_answer, subject = made.plan.subject } = opener;
  const plan = { ...made.plan, topic, ask_first, start_from, start_answer, subject };
  const first = await draw(base, plan, null);
  const quiz = await post<{ questions: ReadyLesson["quiz"] }>("/api/quiz", { ...base, plan, asked: [] });
  const recap = await say(base, plan, `The student answered the check question correctly: "${plan.check.question}". Give a two-line recap of the main idea in very simple words. Start with a kind word.`);
  return { topic: note.topic, ...base, picture: opener.picture, plan, ...first, quiz: quiz.questions, recap, rightIdea: "", fixes: {} };
}

async function record(note: ReadyNote) {
  const base = { classLevel: note.classLevel, lang: note.lang };
  const file = path.join(OUT, `${note.id}.json`);
  const old = !fresh && fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as ReadyLesson) : null;
  const lesson: Draft = old ?? (await makeLesson(note, base));
  const { plan } = lesson;
  if (redraw && old) Object.assign(lesson, await draw(base, plan, null), { fixes: {} });
  lesson.fixes ??= {};
  if (!lesson.points.length) lesson.points = await askFor(base, plan, lesson.drawing);
  lesson.rightIdea ||= await say(
    base,
    plan,
    `Before the lesson you asked: "${plan.ask_first}". Write the short answer of a student who already understands this topic well: one plain sentence, in the student's own simple words, with the main idea. Only that sentence.`,
  );
  for (const mistake of plan.common_misconceptions.slice(0, 3)) lesson.fixes[mistake.id] ??= await draw(base, plan, mistake);

  const folder = path.join(OUT, note.id);
  fs.mkdirSync(folder, { recursive: true });
  // Numbers are never used twice: phones keep these files for good (public/sw.js).
  let last = Math.max(0, ...fs.readdirSync(folder).map((f) => parseInt(f, 10) || 0));
  const clips: Record<string, string> = {};
  const lines = linesToRecord(lesson);
  for (const text of lines) {
    if (old?.clips[text]) {
      clips[text] = old.clips[text];
      continue;
    }
    const { audioBase64 } = await post<{ audioBase64: string }>("/api/speech/tts", { text, lang: note.lang, pace: paceForClass(note.classLevel) });
    const clip = `${++last}.mp3`;
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", "pipe:0", "-ac", "1", "-b:a", "48k", path.join(folder, clip)], {
      input: Buffer.from(audioBase64, "base64"),
    });
    clips[text] = `/ready/${note.id}/${clip}`;
  }
  const kept = new Set(Object.values(clips).map((c) => path.basename(c)));
  for (const f of fs.readdirSync(folder)) if (!kept.has(f)) fs.rmSync(path.join(folder, f));
  fs.writeFileSync(file, JSON.stringify({ ...lesson, clips }));
  console.log(`${note.id}: ${lesson.drawing.steps.length} steps, ${Object.keys(lesson.fixes).length} fixes, ${lesson.points.length} to show, ${lesson.quiz.length} quiz, ${lines.length} clips`);
}

for (const note of READY) {
  if (only.length && !only.includes(note.id)) continue;
  try {
    await record(note);
  } catch (err) {
    console.error(`${note.id} failed:`, err instanceof Error ? err.message : err);
    process.exitCode = 1;
  }
}
