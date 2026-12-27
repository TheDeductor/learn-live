/**
 * Records the ready lessons in lib/ready.ts: plan, drawing, questions and every voice clip.
 * They are saved in public/ready, so they play without waiting for the AI services.
 *
 *   npx tsx scripts/record-lessons.mts [server] [lesson id ...]
 *
 * Needs the app running (default http://localhost:3000) and ffmpeg. Look at each lesson before you commit it.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { paceForClass } from "../lib/bands";
import { linesToRecord, READY, type ReadyLesson, type ReadyNote } from "../lib/ready";
import type { LessonPlan, Opener } from "../lib/types";

const [server = "http://localhost:3000", ...only] = process.argv.slice(2);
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
    // The app allows about 20 calls a minute.
    await wait(res.status === 429 ? 30_000 : 2_000);
  }
}

async function record(note: ReadyNote) {
  const base = { classLevel: note.classLevel, lang: note.lang };
  const asked = { ...base, subject: note.subject, input: note.topic };
  const opener = await post<Opener>("/api/opener", asked);
  const made = await post<{ plan: LessonPlan }>("/api/lesson", { mode: "plan", ...asked });
  const plan = { ...made.plan, topic: opener.topic, ask_first: opener.ask_first };
  const drawn = await post<ReadyLesson["drawing"] & { ok: boolean }>("/api/lesson", {
    mode: "draw", ...base, plan, verdict: "unclear", studentAnswer: "?",
  });
  if (!drawn.ok || !drawn.spots) throw new Error("no drawing");
  const points = await post<{ questions: ReadyLesson["points"] }>("/api/point", {
    ...base, plan, parts: drawn.spots.tall.map(({ id, label }) => ({ id, label })), captions: drawn.steps.map((s) => s.caption),
  });
  const quiz = await post<{ questions: ReadyLesson["quiz"] }>("/api/quiz", { ...base, plan, asked: [] });
  const recap = await post<{ reply: string }>("/api/chat", {
    ...base,
    plan,
    messages: [{ role: "user", content: `The student answered the check question correctly: "${plan.check.question}". Give a two-line recap of the main idea in very simple words. Start with a kind word.` }],
  });

  const lesson: Omit<ReadyLesson, "clips"> = {
    topic: note.topic,
    ...base,
    picture: opener.picture,
    plan,
    drawing: { kind: "svg", svg: drawn.svg, wide: drawn.wide, steps: drawn.steps, spots: drawn.spots },
    points: points.questions,
    quiz: quiz.questions,
    recap: recap.reply,
  };

  const folder = path.join(OUT, note.id);
  fs.rmSync(folder, { recursive: true, force: true });
  fs.mkdirSync(folder, { recursive: true });
  const clips: Record<string, string> = {};
  const lines = linesToRecord(lesson);
  for (const [i, text] of lines.entries()) {
    const { audioBase64 } = await post<{ audioBase64: string }>("/api/speech/tts", { text, lang: note.lang, pace: paceForClass(note.classLevel) });
    const file = `${i + 1}.mp3`;
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", "pipe:0", "-ac", "1", "-b:a", "48k", path.join(folder, file)], {
      input: Buffer.from(audioBase64, "base64"),
    });
    clips[text] = `/ready/${note.id}/${file}`;
  }
  fs.writeFileSync(path.join(OUT, `${note.id}.json`), JSON.stringify({ ...lesson, clips }));
  console.log(`${note.id}: ${lesson.drawing.steps.length} steps, ${lesson.points.length} to show, ${lesson.quiz.length} quiz, ${lines.length} clips`);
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
