import type { Pt, SceneItem } from "./scene";
import { safeCompile } from "./senior/mathcheck";
import { computeYRange, fmtTick, tickStep } from "./senior/scale";

/** Where the axes cross, and the numbers along them, on the same 0 to 100 as the points. */
export type Axes = { cross: Pt; x: { at: number; name: string }[]; y: { at: number; name: string }[] };

const SAMPLES = 260;
const pair = (v: unknown): Pt | null =>
  Array.isArray(v) && v.length === 2 && v.every((k) => typeof k === "number" && Number.isFinite(k)) && v[1] > v[0] ? [v[0], v[1]] : null;

/** e^x climbs to 400 while ln x stays near 2. The tall curve leaves the picture, so that the others can be seen. */
function together(curves: number[][]): Pt | null {
  if (curves.length < 2) return null;
  const spans = curves.map((ys) => computeYRange(ys)).filter((r): r is Pt => r !== null);
  const sizes = spans.map(([lo, hi]) => hi - lo).sort((a, b) => a - b);
  const typical = sizes[Math.floor((sizes.length - 1) / 2)];
  const calm = spans.filter(([lo, hi]) => hi - lo <= typical * 6);
  if (calm.length === spans.length) return null;
  const [lo, hi] = [Math.min(...calm.map((r) => r[0])), Math.max(...calm.map((r) => r[1]))];
  const [least, most] = [Math.min(...spans.map((r) => r[0])), Math.max(...spans.map((r) => r[1]))];
  return [Math.max(least, lo - (hi - lo) * 0.6), Math.min(most, hi + (hi - lo) * 0.6)];
}

/**
 * Works out every curve that has a formula, and puts all points of the graph on 0 to 100.
 * Null when no curve has one: then the points are a sketch.
 */
export function plotScene(items: SceneItem[], raw: { id: string; expr: unknown }[], xRange: unknown): Axes | null {
  const range = pair(xRange);
  if (!range) return null;
  const [a, b] = range;
  const curves = new Map(
    raw.flatMap(({ id, expr }) => {
      const fn = typeof expr === "string" && expr.trim() ? safeCompile(expr.replace(/^\s*(?:y|f\(x\))\s*=/i, ""), ["x"]) : null;
      const item = items.find((it) => it.id === id);
      if (!fn || !item) return [];
      const values = Array.from({ length: SAMPLES + 1 }, (_, i): Pt => [a + ((b - a) * i) / SAMPLES, fn({ x: a + ((b - a) * i) / SAMPLES })]);
      return values.some(([, y]) => Number.isFinite(y)) ? [[item, values] as const] : [];
    }),
  );
  if (!curves.size) return null;

  // A point stands on the graph with its own number. A vertical line only has an x.
  const upright = (it: SceneItem) => it.points.length > 1 && it.points.every((p) => p[0] === it.points[0][0]);
  const marks = items.filter((it) => !curves.has(it) && !upright(it)).flatMap((it) => it.points.map((p) => p[1]));
  const seen = [...curves.values()].flatMap((v) => v.map(([, y]) => y).filter((y) => Number.isFinite(y) && Math.abs(y) < 1e6));
  const auto = together([...curves.values()].map((v) => v.map(([, y]) => y).filter((y) => Number.isFinite(y) && Math.abs(y) < 1e6))) ?? computeYRange(seen);
  if (!auto) return null;
  const pad = (auto[1] - auto[0]) * 0.08;
  // A mark far away from the curve is a slip, and must not flatten it.
  const near = marks.filter((y) => y > auto[0] - (auto[1] - auto[0]) && y < auto[1] + (auto[1] - auto[0]));
  const [low, high] = [Math.min(auto[0], ...near.map((y) => y - pad)), Math.max(auto[1], ...near.map((y) => y + pad))];

  const toX = (x: number) => ((x - a) / (b - a)) * 100;
  const toY = (y: number) => ((y - low) / (high - low)) * 100;
  for (const it of items) {
    const values = curves.get(it);
    if (!values) {
      it.points = upright(it)
        ? [[toX(it.points[0][0]), 0], [toX(it.points[0][0]), 100]]
        : it.points.map(([x, y]): Pt => [toX(x), toY(y)]);
      it.points = it.points.filter(([x, y]) => x >= -1 && x <= 101 && y >= -1 && y <= 101);
      continue;
    }
    const runs: Pt[][] = [[]];
    values.forEach(([x, y], i) => {
      const last = values[i - 1]?.[1];
      const ok = Number.isFinite(y) && y >= low && y <= high;
      const before = last !== undefined && Number.isFinite(last) && last >= low && last <= high;
      // Leaving or entering the picture: draw up to its edge. From one side to the other in one step is a gap.
      if (last !== undefined && ok !== before && Number.isFinite(y) && Number.isFinite(last)) {
        const edge = (ok ? last : y) > high ? high : low;
        const inside = ok ? y : last;
        const jump = Math.abs(y - last) > (high - low) * 0.9 && Math.abs(inside - edge) > (high - low) * 0.5;
        if (!jump) {
          const t = (edge - last) / (y - last);
          runs[runs.length - 1].push([toX(values[i - 1][0] + (x - values[i - 1][0]) * t), toY(edge)]);
        }
      }
      if (ok) runs[runs.length - 1].push([toX(x), toY(y)]);
      else if (runs[runs.length - 1].length) runs.push([]);
    });
    it.runs = runs.filter((r) => r.length > 1);
    it.points = it.runs.reduce<Pt[]>((best, r) => (r.length > best.length ? r : best), []);
  }

  const ticks = (from: number, to: number, place: (v: number) => number) => {
    const gap = tickStep(to - from, 5);
    const out: { at: number; name: string }[] = [];
    for (let k = Math.ceil(from / gap - 1e-9); k * gap <= to + 1e-9; k++) {
      const at = place(k * gap);
      if (k !== 0 && at > 3 && at < 97) out.push({ at, name: fmtTick(k * gap) });
    }
    return out;
  };
  return { cross: [Math.min(100, Math.max(0, toX(0))), Math.min(100, Math.max(0, toY(0)))], x: ticks(a, b, toX), y: ticks(low, high, toY) };
}
