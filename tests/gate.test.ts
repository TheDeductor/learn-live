import { describe, expect, it } from "vitest";
import { isEcho, loudness, SpeechGate, toWav } from "@/lib/gate";
import { getWavDurationSeconds } from "@/lib/speech";

/** Feeds 20 ms blocks and returns when the gate opened and closed. */
function run(gate: SpeechGate, parts: [level: number, ms: number][], teacher = false) {
  const events: [string, number][] = [];
  let at = 0;
  for (const [level, ms] of parts)
    for (let t = 0; t < ms; t += 20) {
      at += 20;
      const e = gate.push(level, 20, teacher);
      if (e) events.push([e, at]);
    }
  return events;
}

describe("SpeechGate", () => {
  it("opens soon after talking starts and closes after a pause", () => {
    const events = run(new SpeechGate(), [[0.002, 1000], [0.08, 2000], [0.002, 2000]]);
    expect(events.map(([e]) => e)).toEqual(["start", "stop"]);
    expect(events[0][1]).toBeLessThan(1300);
    expect(events[1][1]).toBeGreaterThan(4000);
  });
  it("keeps one question together over short pauses", () => {
    expect(run(new SpeechGate(), [[0.002, 500], [0.08, 900], [0.002, 700], [0.08, 900], [0.002, 1500]])).toHaveLength(2);
  });
  it("ignores a knock, a steady fan and the teacher's own voice", () => {
    expect(run(new SpeechGate(), [[0.002, 500], [0.3, 100], [0.002, 2000]])).toEqual([]);
    expect(run(new SpeechGate(), [[0.010, 6000]])).toEqual([]);
    expect(run(new SpeechGate(), [[0.002, 500], [0.02, 3000]], true)).toEqual([]);
  });
  it("still hears the student over the teacher", () => {
    expect(run(new SpeechGate(), [[0.002, 1000], [0.08, 600]], true).map(([e]) => e)).toEqual(["start"]);
  });
  it("never records without end", () => {
    expect(run(new SpeechGate(), [[0.1, 26_000]]).map(([e]) => e).slice(0, 2)).toEqual(["start", "stop"]);
  });
});

it("writes a 16 kHz WAV of the right length", () => {
  const second = new Float32Array(48_000).map((_, i) => Math.sin(i / 20) * 0.5);
  expect(loudness(second)).toBeCloseTo(0.354, 2);
  const wav = new Uint8Array(toWav([second.slice(0, 20_000), second.slice(20_000)], 48_000));
  expect(getWavDurationSeconds(wav)).toBeCloseTo(1, 2);
  expect(new DataView(wav.buffer).getUint32(24, true)).toBe(16_000);
});

it("learns how loud the teacher is in the microphone and still hears a louder student", () => {
  const gate = new SpeechGate();
  expect(run(gate, [[0.002, 1000]])).toEqual([]);
  expect(run(gate, [[0.06, 4000]], true)).toEqual([]);
  expect(run(gate, [[0.14, 500]], true).map(([e]) => e)).toEqual(["start"]);
  gate.reset();
  gate.mistaken();
  gate.mistaken();
  expect(run(gate, [[0.06, 1000], [0.14, 2000]], true)).toEqual([]);
});

it("tells the teacher's own words from a question about them", () => {
  const said = "The switch must be closed so the path is complete. Then current can flow.";
  expect(isEcho("the switch must be closed so the path is", said)).toBe(true);
  expect(isEcho("Why must the switch be closed?", said)).toBe(false);
  expect(isEcho("anything", "")).toBe(false);
});
