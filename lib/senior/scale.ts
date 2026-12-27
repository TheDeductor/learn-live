/** The numbers along the axes of a graph. */
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** Clean round tick spacing (1, 2, 5, 10 × 10^k) targeting at most `most` ticks. */
export function tickStep(span: number, most: number): number {
  if (!(span > 0)) return 1;
  const rough = span / Math.max(2, most);
  const ten = 10 ** Math.floor(Math.log10(rough));
  return [1, 2, 5, 10].map((k) => k * ten).find((k) => k >= rough * 0.999) ?? ten * 10;
}

export function fmtTick(v: number): string {
  const clean = Math.abs(v) < 1e-9 ? 0 : Math.round(v * 100) / 100;
  return String(clean).replace("-", "\u2212");
}

function quantile(sorted: number[], q: number): number {
  const idx = clamp(Math.floor((sorted.length - 1) * q), 0, sorted.length - 1);
  return sorted[idx];
}

export function computeYRange(allY: number[], manual?: [number, number], includeZero = true): [number, number] | null {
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
