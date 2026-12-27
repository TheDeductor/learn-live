import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { examplesFor } from "@/lib/examples";
import { strayEnglish } from "@/lib/langs";
import { MAX_SCENE_TEXTS, WIDE_W } from "@/lib/layout";
import { normalizePlan } from "@/lib/plan";
import { linesToRecord, READY, type ReadyLesson } from "@/lib/ready";
import { validateSvg } from "@/lib/svg";

const PUBLIC = path.join(import.meta.dirname, "../public");
const load = (id: string) => JSON.parse(fs.readFileSync(path.join(PUBLIC, `ready/${id}.json`), "utf8")) as ReadyLesson;

describe.each(READY)("ready lesson $id", (note) => {
  const l = load(note.id);

  it("is the lesson its note promises, and is offered as an idea too", () => {
    expect([l.topic, l.lang, l.classLevel]).toEqual([note.topic, note.lang, note.classLevel]);
    expect(examplesFor(note.classLevel, null).map((e) => e.text[note.lang])).toContain(note.topic);
    expect(normalizePlan(l.plan).errors).toEqual([]);
  });

  it("has a clip on disk for every line the teacher says", () => {
    for (const line of linesToRecord(l)) {
      expect(l.clips[line], line).toBeTruthy();
      expect(fs.statSync(path.join(PUBLIC, l.clips[line])).size).toBeGreaterThan(1000);
    }
  });

  it("has a safe drawing, and every question points at a part of it", () => {
    const rules = { fixExpected: false, maxTexts: MAX_SCENE_TEXTS };
    expect(validateSvg(l.drawing.svg, rules).ok).toBe(true);
    expect(validateSvg(l.drawing.wide, { ...rules, width: WIDE_W }).ok).toBe(true);
    expect(l.points.length).toBeGreaterThan(0);
    for (const p of l.points) for (const board of [l.drawing.spots!.tall, l.drawing.spots!.wide]) expect(board.map((s) => s.id)).toContain(p.answer);
  });

  it("asks different questions, in its own language", () => {
    const asked = [l.plan.check, ...l.quiz].map((q) => q.question);
    expect(new Set(asked).size).toBe(asked.length);
    expect(strayEnglish([...linesToRecord(l), ...l.quiz.flatMap((q) => q.options)], l.lang)).toEqual([]);
  });
});
