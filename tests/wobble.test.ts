import { describe, expect, it } from "vitest";
import { shapePath } from "@/components/ink";
import { pressure, scribbleIn, wobble } from "@/lib/wobble";

const numbers = (d: string) => (d.match(/-?\d+\.?\d*/g) ?? []).map(Number);

describe("wobble", () => {
  it("bends a straight line a little and never far", () => {
    const d = wobble("M 20 100 L 220 100");
    const ys = numbers(d).filter((_, i) => i % 2 === 1);
    const most = Math.max(...ys.map((y) => Math.abs(y - 100)));
    expect(most).toBeGreaterThan(0.5);
    expect(most).toBeLessThan(4);
  });

  it("draws the same path the same way every time", () => {
    expect(wobble("M 0 0 L 90 40 L 10 80 Z")).toBe(wobble("M 0 0 L 90 40 L 10 80 Z"));
  });

  it("keeps every stroke, closed shapes closed, and arrow heads in place", () => {
    const d = wobble("M 0 0 L 60 0 L 60 60 Z M 100 100 L 106 104 L 100 108");
    expect(d.match(/M/g)).toHaveLength(2);
    expect(d.match(/Z/g)).toHaveLength(1);
    expect(d).toContain("L 106 104");
  });

  it("follows arcs: a circle stays round", () => {
    const circle = shapePath("circle", (n) => ({ cx: "100", cy: "100", r: "50" })[n] ?? null)!;
    const n = numbers(wobble(circle));
    for (let i = 0; i < n.length; i += 2) expect(Math.abs(Math.hypot(n[i] - 100, n[i + 1] - 100) - 50)).toBeLessThan(6);
  });

  it("thickens a line in places, but not at its ends", () => {
    const ys = numbers(pressure("M 0 50 L 200 50", 3)).filter((_, i) => i % 2 === 1);
    expect(ys[0]).toBe(50);
    expect(Math.max(...ys)).toBeGreaterThan(51);
    expect(Math.max(...ys)).toBeLessThan(53);
  });

  it("colours inside the shape", () => {
    const n = numbers(scribbleIn("M 10 10 L 90 10 L 90 60 L 10 60 Z", 4, 130));
    expect(n.length).toBeGreaterThan(20);
    for (let i = 0; i < n.length; i += 2) {
      expect(n[i]).toBeGreaterThan(9);
      expect(n[i]).toBeLessThan(91);
      expect(n[i + 1]).toBeGreaterThan(9);
      expect(n[i + 1]).toBeLessThan(61);
    }
    expect(scribbleIn("M 0 0 L 4 0 L 4 4 Z", 4, 130)).toBe("");
  });

  it("leaves path data it cannot read alone", () => {
    expect(wobble("m 1 2 l 30 40")).toBe("m 1 2 l 30 40");
    expect(wobble("")).toBe("");
  });
});
