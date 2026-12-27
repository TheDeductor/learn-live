import { clamp, esc, fit, H, HEX, MARGIN, n, overlap, pathSvg, placeLines, TALL_W, textSvg, type Box } from "@/lib/ink";
import type { Spot } from "@/lib/point";
import type { SceneColor } from "@/lib/scene";
import { safeCompile } from "./mathcheck";

export type GraphCurve = {
  expr: string;
  label: string;
  color?: SceneColor;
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
};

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
  return r.curves.every(
    (c) => !!c && typeof c === "object" && typeof (c as Record<string, unknown>).expr === "string" && typeof (c as Record<string, unknown>).label === "string",
  );
}

/**
 * Renders an exact mathematical plot SVG (for validateSvg compatibility: no <clipPath>,
 * all path segments geometrically clipped, ticks kept under MAX_SCENE_TEXTS, class="exact"
 * skips inkify() wobble). Returns null on any unsafe/invalid expression so callers can fall back.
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
  const step2: string[] = [];
  const step3: string[] = [];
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
        step2.push(`<path d="${d}" fill="${HEX.green}" fill-opacity="0.22" stroke="none"/>`);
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
      step2.push(pathSvg(segs.join(" "), color, 2.4));
    }
    if (spotBoxes.length) {
      spots.push({ id: `curve_${ci}`, label: curve.label, boxes: spotBoxes });
    }

    // Place curve label cleanly in a top-right / free corner slot
    const labelY = plot.y1 + 6 + ci * 16;
    const cLabel = placeLines(W, fit(curve.label, 96, 11, 1), plot.x2 - 2, labelY, "end");
    if (cLabel.every((l) => !taken.some((b) => overlap(l.box, b) > 2))) {
      cLabel.forEach((l) => {
        step3.push(textSvg(l, color));
        taken.push(l.box);
      });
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

  // Optional marked points on curves
  for (const mark of (spec.mark ?? []).slice(0, 4)) {
    const ci = clamp(mark.curve ?? 0, 0, compiled.length - 1);
    const y = compiled[ci]({ x: mark.x });
    if (!Number.isFinite(y) || mark.x < xMin || mark.x > xMax || y < yMin || y > yMax) continue;
    const px = toX(mark.x);
    const py = toY(y);
    step3.push(pathSvg(`M ${n(px)} ${n(py)} L ${n(px)} ${n(axisX)}`, HEX.grey, 1, ' stroke-dasharray="3 3"'));
    step3.push(`<circle cx="${n(px)}" cy="${n(py)}" r="3.6" fill="${HEX.purple}"/>`);
    const mLines = placeLines(W, fit(mark.label, 84, 11, 1), clamp(px + 6, plot.x1, plot.x2 - 42), clamp(py - 16, plot.y1, plot.y2 - 14), "start");
    if (mLines.every((l) => !taken.some((b) => overlap(l.box, b) > 2))) {
      mLines.forEach((l) => {
        step3.push(textSvg(l, HEX.purple));
        taken.push(l.box);
      });
    }
    spots.push({
      id: `mark_${Math.round(mark.x * 100)}`,
      label: mark.label,
      boxes: [[Math.round(px - 10), Math.round(py - 10), Math.round(px + 10), Math.round(py + 10)]],
    });
  }

  const curveNames = spec.curves.map((c) => c.label).join(" and ");
  const cap1 = asymptotes.length
    ? `First draw the axes from ${fmtTick(xMin)} to ${fmtTick(xMax)}, with dashed asymptote lines where the curve breaks.`
    : `First draw the exact axes with ticks from ${fmtTick(xMin)} to ${fmtTick(xMax)}.`;
  const cap2 = spec.shade
    ? `Plot ${curveNames} from exact calculated points, and shade the region between ${fmtTick(spec.shade[0])} and ${fmtTick(spec.shade[1])}.`
    : `Plot ${curveNames} directly from exact calculated points.`;
  const cap3 = spec.mark?.length
    ? `Notice the labelled key points and curve names on the graph.`
    : `Read the intercepts, shape, and sign of ${curveNames} straight off the plotted axes.`;

  const steps = [
    { step: 1, caption: cap1, fix: false },
    { step: 2, caption: cap2, fix: false },
    { step: 3, caption: cap3, fix: false },
  ];

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" fill="none" class="placed">` +
    `<g data-step="1" data-caption="${esc(cap1)}" class="exact">${step1.join("")}</g>` +
    `<g data-step="2" data-caption="${esc(cap2)}" class="exact">${step2.join("")}</g>` +
    `<g data-step="3" data-caption="${esc(cap3)}" class="exact">${step3.join("")}</g>` +
    `</svg>`;

  return { svg, steps, spots };
}
