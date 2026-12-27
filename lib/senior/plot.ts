import { langInfo, languageRule, type LangCode } from "@/lib/langs";
import { clamp, esc, fit, H, HEX, inside, MARGIN, n, overlap, pathSvg, placeLines, TALL_W, textSvg, type Box, type Line } from "@/lib/ink";
import type { Spot } from "@/lib/point";
import type { SceneColor } from "@/lib/scene";
import { wholeSentences } from "@/lib/scene";
import { MAX_CAPTION_CHARS } from "@/lib/svg";
import { safeCompile } from "./mathcheck";

export type GraphCurve = {
  expr: string;
  label: string;
  color?: SceneColor;
  /** What the teacher says while drawing it. */
  say: string;
};

export type GraphMark = {
  x: number;
  label: string;
  curve?: number;
};

export type GraphSpec = {
  curves: GraphCurve[];
  x: [number, number];
  y?: [number, number];
  xLabel: string;
  yLabel: string;
  mark?: GraphMark[];
  shade?: [number, number];
  title?: string;
  /** Said while the axes are drawn. */
  axesSay: string;
  /** Said at the end: what the graph shows. */
  readSay: string;
};

const string = { type: "string" } as const;
const pair = { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 } as const;

export const GRAPH_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["canPlot"],
  properties: {
    canPlot: { type: "boolean" },
    title: string,
    x: pair,
    y: pair,
    xLabel: string,
    yLabel: string,
    curves: {
      type: "array",
      maxItems: 3,
      items: { type: "object", additionalProperties: false, required: ["expr", "label", "say"], properties: { expr: string, label: string, say: string } },
    },
    mark: {
      type: "array",
      maxItems: 3,
      items: { type: "object", additionalProperties: false, required: ["x", "label", "curve"], properties: { x: { type: "number" }, label: string, curve: { type: "integer", minimum: 0, maximum: 2 } } },
    },
    shade: pair,
    axesSay: string,
    readSay: string,
  },
} as const;

export function graphPrompt(classLevel: number, lang: LangCode): string {
  return [
    `You are a Class ${classLevel} teacher in India. You choose what an exact graph on the whiteboard shows. Code calculates every point.`,
    `Language: ${langInfo(lang).name}. ${languageRule(lang)}`,
    "Return ONLY one JSON object that matches the schema.",
    "- canPlot: true only when the part is about exact functions of one variable with known numbers. If it is a sketch without a formula, set canPlot to false and leave everything else out.",
    "- curves: 1 to 3. expr: the function in x alone, in plain ASCII maths: + - * / ^ ( ) sqrt() sin() cos() tan() exp() ln() log10() abs() pi. Whatever the real variable is, write it as x in expr. label: at most 14 characters, such as y = x^2.",
    "- x: [from, to], the shortest range that shows every important point with a little room on both sides. y: only when the curve shoots up and needs a limit.",
    "- xLabel and yLabel: the quantity and its unit, at most 12 characters.",
    "- mark: up to 3 important points (where curves meet, the highest point, where a curve cuts the axis). x is the exact number, curve is the place of the curve in the list, starting at 0. label: such as (1, 1).",
    "- shade: [from, to], only when an area matters. With two curves it is the area between them, with one it is the area down to the axis.",
    "- title: 2 to 5 words.",
    "- axesSay, say and readSay: the exact words the teacher speaks at each moment: 1 or 2 short, kind sentences, 60 to 140 characters. axesSay, while the axes are drawn, tells what each axis shows and what we are looking for. say explains the shape of that curve and why it is so. readSay tells what the marked points and the shaded area mean.",
    "- Work out every number before you write it. A point that you mark must lie on its curve.",
  ].join("\n");
}

export type PlotOutput = {
  svg: string;
  steps: { step: number; caption: string; fix: boolean }[];
  spots: Spot[];
};

const PALETTE: readonly SceneColor[] = ["blue", "orange", "green", "purple", "grey"];
const SAMPLES = 240;

/** Clean round tick spacing (1, 2, 5, 10 × 10^k) targeting at most `most` ticks. */
function tickStep(span: number, most: number): number {
  if (!(span > 0)) return 1;
  const rough = span / Math.max(2, most);
  const ten = 10 ** Math.floor(Math.log10(rough));
  return [1, 2, 5, 10].map((k) => k * ten).find((k) => k >= rough * 0.999) ?? ten * 10;
}

function fmtTick(v: number): string {
  const clean = Math.abs(v) < 1e-9 ? 0 : Math.round(v * 100) / 100;
  return String(clean).replace("-", "\u2212");
}

/** A real minus sign, as on the ticks. */
const minus = (text: string) => text.replace(/-(?=[\d(x])/g, "\u2212");

/** Liang–Barsky clipping of segment (x0,y0)->(x1,y1) strictly inside box `b`. */
function clipSegment(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  b: Box,
): [[number, number], [number, number]] | null {
  const dx = x1 - x0;
  const dy = y1 - y0;
  let t0 = 0;
  let t1 = 1;
  const edges: [number, number][] = [
    [-dx, x0 - b.x1],
    [dx, b.x2 - x0],
    [-dy, y0 - b.y1],
    [dy, b.y2 - y0],
  ];
  for (const [p, q] of edges) {
    if (p === 0) {
      if (q < 0) return null;
      continue;
    }
    const r = q / p;
    if (p < 0) {
      if (r > t1) return null;
      if (r > t0) t0 = r;
    } else {
      if (r < t0) return null;
      if (r < t1) t1 = r;
    }
  }
  return [
    [x0 + t0 * dx, y0 + t0 * dy],
    [x0 + t1 * dx, y0 + t1 * dy],
  ];
}

function quantile(sorted: number[], q: number): number {
  const idx = clamp(Math.floor((sorted.length - 1) * q), 0, sorted.length - 1);
  return sorted[idx];
}

function computeYRange(allY: number[], manual?: [number, number], includeZero = true): [number, number] | null {
  if (manual && manual[1] > manual[0] && Number.isFinite(manual[0]) && Number.isFinite(manual[1])) {
    return manual;
  }
  if (!allY.length) return null;
  const sorted = [...allY].sort((a, b) => a - b);
  let lo = sorted[0];
  let hi = sorted[sorted.length - 1];

  // Guard against poles like 1/x flattening the whole graph.
  const q05 = quantile(sorted, 0.05);
  const q95 = quantile(sorted, 0.95);
  const coreSpan = Math.max(q95 - q05, 1e-6);
  if (hi - lo > coreSpan * 4) {
    lo = q05;
    hi = q95;
  }

  if (includeZero) {
    if (lo > 0 && lo < (hi - lo) * 0.6) lo = 0;
    if (hi < 0 && -hi < (hi - lo) * 0.6) hi = 0;
  }

  if (Math.abs(hi - lo) < 1e-6) {
    lo -= 1;
    hi += 1;
  }
  const padY = (hi - lo) * 0.14;
  return [lo - padY, hi + padY];
}

export function isValidGraphSpec(raw: unknown): raw is GraphSpec {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const r = raw as Record<string, unknown>;
  if (!Array.isArray(r.curves) || r.curves.length < 1 || r.curves.length > 3) return false;
  if (!Array.isArray(r.x) || r.x.length !== 2 || typeof r.x[0] !== "number" || typeof r.x[1] !== "number") return false;
  if (!Number.isFinite(r.x[0]) || !Number.isFinite(r.x[1]) || r.x[1] <= r.x[0]) return false;
  if (typeof r.xLabel !== "string" || typeof r.yLabel !== "string") return false;
  const text = (v: unknown) => typeof v === "string" && v.trim().length > 0;
  if (!text(r.axesSay) || !text(r.readSay)) return false;
  const twoNumbers = (v: unknown) => v === undefined || (Array.isArray(v) && v.length === 2 && v.every((k) => typeof k === "number" && Number.isFinite(k)));
  if (!twoNumbers(r.shade) || !twoNumbers(r.y)) return false;
  const list = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => !!x && typeof x === "object") : []);
  if (list(r.mark).some((m) => typeof m.x !== "number" || !text(m.label))) return false;
  return list(r.curves).length === r.curves.length && list(r.curves).every((c) => text(c.expr) && text(c.label) && text(c.say));
}

/**
 * Renders an exact mathematical plot SVG (for validateSvg compatibility: no <clipPath>,
 * all path segments geometrically clipped, ticks kept under MAX_SCENE_TEXTS, class="exact"
 * skips inkify() wobble). The axes come first, then each curve in a step of its own, then the points and the area. Returns null on any unsafe/invalid expression so callers can fall back.
 */
export function renderGraphSpec(spec: GraphSpec, W = TALL_W): PlotOutput | null {
  if (!isValidGraphSpec(spec)) return null;

  const [xMin, xMax] = spec.x;
  const fns = spec.curves.map((c) => safeCompile(c.expr, ["x"]));
  if (fns.some((fn) => fn === null)) return null;
  const compiled = fns as ((vars: Record<string, number>) => number)[];

  // Sample evenly across [xMin, xMax] plus exact mark/shade boundaries.
  const xsSet = new Set<number>();
  for (let i = 0; i <= SAMPLES; i++) {
    xsSet.add(xMin + ((xMax - xMin) * i) / SAMPLES);
  }
  for (const m of spec.mark ?? []) {
    if (Number.isFinite(m.x) && m.x >= xMin && m.x <= xMax) xsSet.add(m.x);
  }
  if (spec.shade) {
    const [sa, sb] = spec.shade;
    if (sa >= xMin && sa <= xMax) xsSet.add(sa);
    if (sb >= xMin && sb <= xMax) xsSet.add(sb);
  }
  const xs = [...xsSet].sort((a, b) => a - b);

  const series = compiled.map((fn) => xs.map((x) => fn({ x })));
  const allFiniteY = series.flatMap((ys) => ys.filter((y) => Number.isFinite(y) && Math.abs(y) < 1e6));
  const yRange = computeYRange(allFiniteY, spec.y, spec.curves.length === 1 && Boolean(spec.shade));
  if (!yRange) return null;
  const [yMin, yMax] = yRange;
  const ySpan = yMax - yMin;

  const titleTop = spec.title ? 34 : MARGIN;
  const plot: Box = { x1: 42, y1: titleTop + 14, x2: W - 26, y2: H - 30 };
  const toX = (x: number) => plot.x1 + ((x - xMin) / (xMax - xMin)) * (plot.x2 - plot.x1);
  const toY = (y: number) => plot.y2 - ((y - yMin) / ySpan) * (plot.y2 - plot.y1);

  const axisX = yMin <= 0 && yMax >= 0 ? toY(0) : plot.y2;
  const axisY = xMin <= 0 && xMax >= 0 ? toX(0) : plot.x1;

  const step1: string[] = [];
  const drawn: string[][] = spec.curves.map(() => []);
  const last: string[] = [];
  const taken: Box[] = [];
  const spots: Spot[] = [];

  if (spec.title) {
    const tLines = placeLines(W, fit(spec.title, W - 36, 16, 1), W / 2, 6, "middle");
    tLines.forEach((l) => {
      step1.push(textSvg(l, HEX.blue));
      taken.push(l.box);
    });
  }

  // Axes (exact straight lines inside class="exact" group)
  step1.push(pathSvg(`M ${n(plot.x1)} ${n(axisX)} L ${n(plot.x2)} ${n(axisX)}`, HEX.blue, 1.8));
  step1.push(pathSvg(`M ${n(axisY)} ${n(plot.y2)} L ${n(axisY)} ${n(plot.y1)}`, HEX.blue, 1.8));

  // Axis end labels
  const xLab = placeLines(W, fit(spec.xLabel, 64, 12, 1), plot.x2 - 2, clamp(axisX - 18, plot.y1, plot.y2 - 14), "end");
  xLab.forEach((l) => {
    step1.push(textSvg(l, HEX.grey));
    taken.push(l.box);
  });
  const yLab = placeLines(W, fit(spec.yLabel, 64, 12, 1), clamp(axisY + 6, plot.x1, plot.x2 - 36), plot.y1 - 2, "start");
  yLab.forEach((l) => {
    step1.push(textSvg(l, HEX.grey));
    taken.push(l.box);
  });

  // Round ticks (strict budget: max 5 per axis so step 1 stays well under MAX_SCENE_TEXTS = 30)
  const xTick = tickStep(xMax - xMin, 5);
  const yTick = tickStep(ySpan, 5);
  const tickYPos = clamp(axisX + 2, plot.y1, H - 16);
  for (let k = Math.ceil(xMin / xTick - 1e-9); k * xTick <= xMax + 1e-9; k++) {
    const v = Math.round(k * xTick * 1e6) / 1e6;
    if (Math.abs(v) < 1e-9 && xMin < 0 && xMax > 0) continue;
    const px = toX(v);
    if (px < plot.x1 + 4 || px > plot.x2 - 4) continue;
    step1.push(pathSvg(`M ${n(px)} ${n(axisX - 3)} L ${n(px)} ${n(axisX + 3)}`, HEX.blue, 1.2));
    const lines = placeLines(W, { lines: [fmtTick(v)], size: 10 }, px, tickYPos, "middle");
    if (lines.every((l) => !taken.some((b) => overlap(l.box, b) > 1))) {
      lines.forEach((l) => {
        step1.push(textSvg(l, HEX.grey));
        taken.push(l.box);
      });
    }
  }
  const tickXAnchor = axisY > plot.x1 + 26 ? axisY - 5 : plot.x1 - 4;
  for (let k = Math.ceil(yMin / yTick - 1e-9); k * yTick <= yMax + 1e-9; k++) {
    const v = Math.round(k * yTick * 1e6) / 1e6;
    if (Math.abs(v) < 1e-9 && yMin < 0 && yMax > 0) continue;
    const py = toY(v);
    if (py < plot.y1 + 6 || py > plot.y2 - 6) continue;
    step1.push(pathSvg(`M ${n(axisY - 3)} ${n(py)} L ${n(axisY + 3)} ${n(py)}`, HEX.blue, 1.2));
    const lines = placeLines(W, { lines: [fmtTick(v)], size: 10 }, tickXAnchor, py - 8, "end");
    if (lines.every((l) => !taken.some((b) => overlap(l.box, b) > 1))) {
      lines.forEach((l) => {
        step1.push(textSvg(l, HEX.grey));
        taken.push(l.box);
      });
    }
  }

  // Optional shading (single curve to y=0, or area between curve 0 and curve 1)
  if (spec.shade) {
    const lo = clamp(Math.min(spec.shade[0], spec.shade[1]), xMin, xMax);
    const hi = clamp(Math.max(spec.shade[0], spec.shade[1]), xMin, xMax);
    if (hi > lo) {
      const steps = 48;
      const topPts: [number, number][] = [];
      const botPts: [number, number][] = [];
      const baseLine = clamp(0, yMin, yMax);
      for (let i = 0; i <= steps; i++) {
        const x = lo + ((hi - lo) * i) / steps;
        const y0 = compiled[0]({ x });
        if (!Number.isFinite(y0)) continue;
        const cy0 = clamp(y0, yMin, yMax);
        topPts.push([toX(x), toY(cy0)]);
        if (compiled.length >= 2) {
          const y1 = compiled[1]({ x });
          const cy1 = Number.isFinite(y1) ? clamp(y1, yMin, yMax) : baseLine;
          botPts.push([toX(x), toY(cy1)]);
        } else {
          botPts.push([toX(x), toY(baseLine)]);
        }
      }
      if (topPts.length >= 2 && botPts.length >= 2) {
        const poly = [...topPts, ...botPts.reverse()];
        const d = poly.map(([px, py], i) => `${i ? "L" : "M"} ${n(px)} ${n(py)}`).join(" ") + " Z";
        last.push(`<path d="${d}" fill="${HEX.green}" fill-opacity="0.22" stroke="none"/>`);
      }
    }
  }

  // Plot curves with geometric clipping and asymptote sign-flip breaking
  const asymptotes: number[] = [];
  let drewAnySegment = false;

  compiled.forEach((fn, ci) => {
    const curve = spec.curves[ci];
    const color = HEX[curve.color ?? PALETTE[ci % PALETTE.length]];
    const ys = series[ci];
    const segs: string[] = [];
    const spotBoxes: [number, number, number, number][] = [];
    let penDown = false;
    let lastEnd: [number, number] | null = null;

    for (let i = 0; i < xs.length - 1; i++) {
      const [x0, y0] = [xs[i], ys[i]];
      const [x1, y1] = [xs[i + 1], ys[i + 1]];

      if (!Number.isFinite(y0) || !Number.isFinite(y1)) {
        // Exact sample landed on a vertical pole (e.g. x=0 for 1/x): detect sign flip across neighbours.
        if (!Number.isFinite(y0) && i > 0 && i < xs.length - 1) {
          const prevY = ys[i - 1];
          const nextY = ys[i + 1];
          if (
            Number.isFinite(prevY) &&
            Number.isFinite(nextY) &&
            prevY * nextY < 0 &&
            Math.abs(nextY - prevY) > ySpan * 0.6 &&
            !asymptotes.some((a) => Math.abs(a - x0) < (xMax - xMin) * 0.03)
          ) {
            asymptotes.push(x0);
          }
        }
        penDown = false;
        continue;
      }

      // Detect vertical asymptote / pole jump between samples (e.g. 1/x at x=0, tan(x) at pi/2)
      const opposite = y0 * y1 < 0;
      const bigJump = Math.abs(y1 - y0) > ySpan * 0.75;
      if (opposite && bigJump) {
        const midX = (x0 + x1) / 2;
        const midY = fn({ x: midX });
        if (!Number.isFinite(midY) || Math.abs(midY) > Math.max(Math.abs(y0), Math.abs(y1)) * 0.85) {
          penDown = false;
          if (!asymptotes.some((a) => Math.abs(a - midX) < (xMax - xMin) * 0.03)) {
            asymptotes.push(midX);
          }
          continue;
        }
      }

      const clipped = clipSegment(toX(x0), toY(y0), toX(x1), toY(y1), plot);
      if (!clipped) {
        penDown = false;
        continue;
      }
      drewAnySegment = true;
      const [s, e] = clipped;
      if (!penDown || !lastEnd || Math.hypot(s[0] - lastEnd[0], s[1] - lastEnd[1]) > 1.2) {
        segs.push(`M ${n(s[0])} ${n(s[1])} L ${n(e[0])} ${n(e[1])}`);
      } else {
        segs.push(`L ${n(e[0])} ${n(e[1])}`);
      }
      penDown = true;
      lastEnd = e;
      if (i % 16 === 0 && spotBoxes.length < 16) {
        spotBoxes.push([Math.round(e[0] - 8), Math.round(e[1] - 8), Math.round(e[0] + 8), Math.round(e[1] + 8)]);
      }
    }

    if (segs.length) {
      drawn[ci].push(pathSvg(segs.join(" "), color, 2.4));
    }
    if (spotBoxes.length) {
      spots.push({ id: `curve_${ci}`, label: curve.label, boxes: spotBoxes });
    }

  });

  if (!drewAnySegment) return null;

  // Draw dashed vertical asymptotes detected from poles
  for (const ax of asymptotes.slice(0, 3)) {
    const px = toX(ax);
    if (px > plot.x1 + 2 && px < plot.x2 - 2) {
      step1.push(pathSvg(`M ${n(px)} ${n(plot.y1)} L ${n(px)} ${n(plot.y2)}`, HEX.grey, 1.2, ' stroke-dasharray="4 4"'));
    }
  }

  // Every curve, as board points, so that no label is written across one.
  const track = series.flatMap((ys) => ys.flatMap((y, i): [number, number][] => (Number.isFinite(y) && y >= yMin && y <= yMax ? [[toX(xs[i]), toY(y)]] : [])));
  /** The clearest of several places beside a point. Null when all of them are taken. */
  const beside = (label: { lines: string[]; size: number }, spotsNear: [number, number][]): Line[] | null => {
    let best: { cost: number; lines: Line[] } | null = null;
    spotsNear.forEach(([px, py], order) => {
      for (const [dx, dy, align] of [[8, -20, "start"], [-8, -20, "end"], [8, 5, "start"], [-8, 5, "end"], [0, -24, "middle"], [0, 9, "middle"]] as const) {
        const lines = placeLines(W, label, px + dx, py + dy, align);
        const { box } = lines[0];
        if (box.x1 < plot.x1 - 2 || box.x2 > W - 6 || box.y1 < plot.y1 - 4 || box.y2 > plot.y2 + 2) continue;
        if (taken.some((t) => overlap(box, t) > 1)) continue;
        const onAxis = (box.y1 < axisX && box.y2 > axisX ? 8 : 0) + (box.x1 < axisY && box.x2 > axisY ? 8 : 0);
        const cost = track.filter((p) => inside(p, box)).length * 3 + onAxis + order;
        if (!best || cost < best.cost) best = { cost, lines };
      }
    });
    return (best as { lines: Line[] } | null)?.lines ?? null;
  };

  const marks = (spec.mark ?? []).slice(0, 4).flatMap((mark) => {
    const ci = clamp(Math.round(mark.curve ?? 0), 0, compiled.length - 1);
    const y = compiled[ci]({ x: mark.x });
    return Number.isFinite(y) && mark.x >= xMin && mark.x <= xMax && y >= yMin && y <= yMax ? [{ ...mark, px: toX(mark.x), py: toY(y) }] : [];
  });
  marks.forEach(({ px, py }) => taken.push({ x1: px - 5, x2: px + 5, y1: py - 5, y2: py + 5 }));

  for (const { x, label, px, py } of marks) {
    if (Math.abs(py - axisX) > 3) last.push(pathSvg(`M ${n(px)} ${n(py)} L ${n(px)} ${n(axisX)}`, HEX.grey, 1, ' stroke-dasharray="3 3"'));
    last.push(`<circle cx="${n(px)}" cy="${n(py)}" r="3.6" fill="${HEX.purple}"/>`);
    const lines = beside(fit(minus(label), 110, 12, 1), [[px, py]]);
    lines?.forEach((l) => {
      last.push(textSvg(l, HEX.purple));
      taken.push(l.box);
    });
    spots.push({ id: `mark_${Math.round(x * 100)}`.replace("-", "m"), label, boxes: [[Math.round(px - 10), Math.round(py - 10), Math.round(px + 10), Math.round(py + 10)]] });
  }

  // A drawing has at least three steps, so a lone curve gets its name in the last one.
  const named = spec.curves.length === 1 && !last.length ? [last] : drawn;
  spec.curves.forEach((curve, ci) => {
    const own = series[ci].flatMap((y, i): [number, number][] => (Number.isFinite(y) && y >= yMin && y <= yMax ? [[toX(xs[i]), toY(y)]] : []));
    // From the right end inwards, where there is usually the most room.
    const along = [0.97, 0.88, 0.78, 0.68, 0.55, 0.4, 0.25, 0.12, 0.03].flatMap((f) => own[Math.round((own.length - 1) * f)] ? [own[Math.round((own.length - 1) * f)]] : []);
    beside(fit(minus(curve.label), 110, 13, 1), along)?.forEach((l) => {
      named[ci].push(textSvg(l, HEX[curve.color ?? PALETTE[ci % PALETTE.length]]));
      taken.push(l.box);
    });
  });

  // With nothing to mark or shade, the last words belong to the last curve.
  const says = spec.curves.map((c) => c.say);
  if (!last.length) says[says.length - 1] = `${says[says.length - 1]} ${spec.readSay}`;
  const groups = [step1, ...drawn, ...(last.length ? [last] : [])];
  const captions = [spec.axesSay, ...says, ...(last.length ? [spec.readSay] : [])].map((c) => wholeSentences(c.replace(/\s+/g, " ").trim(), MAX_CAPTION_CHARS));

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" fill="none" class="placed">` +
    groups.map((g, i) => `<g data-step="${i + 1}" data-caption="${esc(captions[i])}" class="exact">${g.join("")}</g>`).join("") +
    `</svg>`;

  return { svg, steps: captions.map((caption, i) => ({ step: i + 1, caption, fix: false })), spots };
}
