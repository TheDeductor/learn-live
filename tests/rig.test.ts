import { describe, expect, it } from "vitest";
import { readSpeech } from "@/lib/mouth";
import { advance, attrsFor, makeRig, poke, setMood, type Senses, type TeacherMood } from "@/lib/rig";

const calm: Senses = { look: null, point: null, mouth: null, quiet: 0 };
function seeded() {
  let s = 7;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}
const run = (rig: ReturnType<typeof makeRig>, seconds: number, senses = calm) => {
  for (let t = 0; t < seconds; t += 1 / 60) advance(rig, 1 / 60, senses);
};

describe("character rig", () => {
  it("stays steady in every mood, at any frame rate", () => {
    const rig = makeRig(seeded());
    for (const mood of ["idle", "talking", "thinking", "listening", "happy", "idle"] as TeacherMood[]) {
      setMood(rig, mood);
      for (let i = 0; i < 400; i++) {
        advance(rig, i % 9 ? 1 / 60 : 3, { ...calm, mouth: { open: i % 2, wide: 1 }, look: [1, -1], point: i % 60 < 30 ? -80 : null });
        if (i % 50 === 0) poke(rig);
        for (const value of Object.values(rig.now)) expect(Math.abs(value)).toBeLessThan(420);
      }
      expect(JSON.stringify(attrsFor(rig.now))).not.toMatch(/NaN|Infinity|undefined/);
    }
  });

  it("opens the mouth with the voice and closes it in silence", () => {
    const rig = makeRig(seeded());
    setMood(rig, "talking");
    run(rig, 0.4, { ...calm, mouth: { open: 1, wide: 0 } });
    expect(rig.now.open).toBeGreaterThan(0.7);
    run(rig, 0.4, { ...calm, mouth: { open: 0, wide: 0 } });
    expect(rig.now.open).toBeLessThan(0.1);
  });

  it("jumps three times for a right answer, then lands", () => {
    const rig = makeRig(seeded());
    setMood(rig, "happy");
    let landings = 0;
    let up = false;
    for (let i = 0; i < 300; i++) {
      advance(rig, 1 / 60, calm);
      if (rig.now.y < -5) up = true;
      else if (up && rig.now.y === 0) [up, landings] = [false, landings + 1];
    }
    expect(landings).toBe(3);
    expect(rig.now.y).toBe(0);
  });

  it("nods off when left alone and wakes up", () => {
    const rig = makeRig(seeded());
    run(rig, 3, { ...calm, quiet: 60 });
    expect(rig.now.lidL).toBeGreaterThan(0.9);
    run(rig, 1);
    expect(rig.now.lidL).toBeLessThan(0.5);
  });
});

describe("readSpeech", () => {
  const rate = 8000;
  const tone = (hz: number, volume: number) => Array.from({ length: rate / 2 }, (_, i) => Math.sin((i / rate) * hz * 2 * Math.PI) * volume);
  it("tells loud from silent, and hissy from round", () => {
    const shapes = readSpeech(Float32Array.from([...tone(200, 0.4), ...tone(200, 0), ...tone(3000, 0.4)]), rate);
    expect(shapes[10].open).toBeGreaterThan(0.9);
    expect(shapes[10].wide).toBe(0);
    expect(shapes[35].open).toBe(0);
    expect(shapes[60].wide).toBeGreaterThan(0.9);
  });
  it("keeps the mouth shut for an empty clip", () => {
    expect(readSpeech(new Float32Array(4000), rate).every((s) => s.open === 0)).toBe(true);
  });
});
