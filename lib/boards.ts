import {
  arrowHead, clamp, estimateTextWidth, fit, H, HEX, inside, join, leftTextSvg, lineHeight, n, overlap, pad, pathSvg, quad, sketchSvg, textSvg,
  type Align, type Box, type Line, type Placed,
} from "./ink";
import type { LayoutKind, Pt, Scene, SceneItem } from "./scene";

/**
 * Boards that are not boxes and arrows: a real place, shapes, a number line, lines of
 * working, a timeline, a family tree, things to count and a table. Each one gets the
 * things to draw and the free area, and decides every position itself.
 */

export type BoardTools = {
  scene: Scene;
  items: SceneItem[];
  W: number;
  wide: boolean;
  area: Box;
  put: (step: number, svg: string) => void;
  taken: Box[];
  placed: Map<string, Placed>;
  /** Points along a drawn line, so that a ring around any part of it counts. */
  curves: Map<string, Pt[]>;
  setLines: (fitted: { lines: string[]; size: number }, x: number, top: number, align: Align) => Line[];
  drawItem: (item: SceneItem, cell: Box, textSize: number, tight?: boolean, rowLines?: number) => void;
  drawSketch: (item: SceneItem, x: number, y: number, size: number) => void;
};

const middle = (b: Box): Pt => [(b.x1 + b.x2) / 2, (b.y1 + b.y2) / 2];
const tall = (f: { lines: string[]; size: number }) => f.lines.length * lineHeight(f.size);

/** Puts things in a row near where they were asked for, and pushes them apart until none touch. */
function spread(wanted: number[], width: number, lo: number, hi: number): number[] {
  const at = wanted.map((x) => clamp(x, lo + width / 2, hi - width / 2));
  for (let i = 1; i < at.length; i++) at[i] = Math.max(at[i], at[i - 1] + width);
  let limit = hi - width / 2;
  for (let i = at.length - 1; i >= 0; i--) {
    at[i] = Math.min(at[i], limit);
    limit = at[i] - width;
  }
  return at;
}

/** A real place: things in the sky, on the ground and under it, where they really are. */
function place({ scene, items, wide, area, put, taken, placed, setLines, drawItem, drawSketch }: BoardTools) {
  const rows = (["sky", "ground", "below"] as const).map((level) => items.filter((it) => it.level === level).sort((a, b) => a.x - b.x));
  const [sky, ground, below] = rows;
  const height = area.y2 - area.y1;
  const share = [sky.length ? 1 : 0.12, ground.length ? 1.05 : 0.12, below.length ? 0.9 : 0.12];
  const total = share.reduce((a, b) => a + b, 0);
  const skyEnd = area.y1 + (height * share[0]) / total;
  const groundEnd = skyEnd + (height * share[1]) / total;
  const width = area.x2 - area.x1;
  const cellWidth = (count: number) => Math.min(wide ? 132 : 104, width / Math.max(count, 1));
  const centres = (row: SceneItem[]) => spread(row.map((it) => area.x1 + (it.x / 100) * width), cellWidth(row.length), area.x1, area.x2);

  const words = ground.map((it) => fit(it.label, cellWidth(ground.length) - 8, 16, 2));
  const wordsHeight = Math.max(0, ...words.map(tall));
  // Things stand on the ground line, with their names under it.
  const floor = ground.length ? groundEnd - wordsHeight - 8 : groundEnd;
  const [x1, x2] = [area.x1 - 6, area.x2 + 6];
  const bottom = below.length ? area.y2 + 4 : groundEnd;
  if (scene.backdrop === "water" && (below.length || ground.length)) {
    const waves = Array.from({ length: 6 }, (_, i) => {
      const a = x1 + ((x2 - x1) * i) / 6;
      const b = x1 + ((x2 - x1) * (i + 1)) / 6;
      return `Q ${n((a + b) / 2)} ${n(floor + (i % 2 ? 6 : -6))} ${n(b)} ${n(floor)}`;
    }).join(" ");
    put(1, `<rect x="${n(x1)}" y="${n(floor)}" width="${n(x2 - x1)}" height="${n(Math.max(8, bottom - floor))}" fill="#2f6db5" fill-opacity="0.12"/>`);
    put(1, pathSvg(`M ${n(x1)} ${n(floor)} ${waves}`, "#2f6db5", 2.6));
  } else if (scene.backdrop !== "space") {
    if (below.length) {
      put(1, `<rect x="${n(x1)}" y="${n(floor)}" width="${n(x2 - x1)}" height="${n(bottom - floor)}" fill="${HEX.orange}" fill-opacity="0.09"/>`);
    }
    if (ground.length || below.length) put(1, pathSvg(`M ${n(x1)} ${n(floor)} L ${n(x2)} ${n(floor)}`, scene.backdrop === "room" ? HEX.grey : HEX.green, 2.6));
  }

  const skyAt = centres(sky);
  sky.forEach((it, i) => {
    const w = cellWidth(sky.length) / 2 - 4;
    drawItem(it, { x1: skyAt[i] - w, y1: area.y1, x2: skyAt[i] + w, y2: skyEnd - 6 }, 16);
  });
  const groundAt = centres(ground);
  ground.forEach((it, i) => {
    const size = it.sketch.length ? clamp(Math.min(cellWidth(ground.length) - 8, floor - skyEnd), 0, 116) : 0;
    // The picture touches the ground, whatever empty edge it has on its own canvas.
    if (size) drawSketch(it, groundAt[i] - size / 2, floor - size * 0.95, size);
    const label = setLines(words[i], groundAt[i], size ? floor + 4 : floor - tall(words[i]) - 6, "middle");
    label.forEach((l) => put(it.step, textSvg(l, HEX.blue)));
    const box = join([...label.map((l) => l.box), ...(size ? [{ x1: groundAt[i] - size / 2, y1: floor - size, x2: groundAt[i] + size / 2, y2: floor }] : [])]);
    taken.push(box);
    placed.set(it.id, { center: middle(box), box, label });
  });
  const belowAt = centres(below);
  below.forEach((it, i) => {
    const w = cellWidth(below.length) / 2 - 4;
    drawItem(it, { x1: belowAt[i] - w, y1: groundEnd + 4, x2: belowAt[i] + w, y2: area.y2 }, 16);
  });
}

/** Points along a line of points, close enough to test what it crosses. */
const along = (pts: Pt[], closed: boolean): Pt[] =>
  (closed ? [...pts, pts[0]] : pts).flatMap((p, i, all) => {
    const q = all[i + 1];
    return q ? Array.from({ length: 14 }, (_, k): Pt => [p[0] + ((q[0] - p[0]) * k) / 14, p[1] + ((q[1] - p[1]) * k) / 14]) : [p];
  });

/** Shapes, angles, rays and forces, all drawn to one scale. */
function geometry({ items, W, wide, area, put, taken, placed, curves, setLines, drawSketch }: BoardTools) {
  const around = (it: SceneItem): Pt[] => {
    if (it.shape !== "circle") return it.points;
    const [[cx, cy], [ex, ey]] = it.points;
    const r = Math.hypot(ex - cx, ey - cy);
    return [[cx - r, cy - r], [cx + r, cy + r]];
  };
  const all = items.flatMap(around);
  const [xs, ys] = [all.map((p) => p[0]), all.map((p) => p[1])];
  const [left, right, low, high] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  // One scale both ways, so a right angle stays a right angle. The edges keep room for words.
  const free = { x1: area.x1 + (wide ? 70 : 38), x2: area.x2 - (wide ? 70 : 38), y1: area.y1 + 22, y2: area.y2 - 22 };
  const scale = Math.min((free.x2 - free.x1) / Math.max(right - left, 1), (free.y2 - free.y1) / Math.max(high - low, 1), 4);
  const [mx, my] = middle(free);
  const at = ([x, y]: Pt): Pt => [mx + (x - (left + right) / 2) * scale, my - (y - (low + high) / 2) * scale];
  const line = (pts: Pt[]) => pts.map((p, i) => `${i ? "L" : "M"} ${n(p[0])} ${n(p[1])}`).join(" ");

  const edges = (it: SceneItem) => {
    const pts = around(it);
    return { x1: Math.min(...pts.map((p) => p[0])), x2: Math.max(...pts.map((p) => p[0])), y1: Math.min(...pts.map((p) => p[1])), y2: Math.max(...pts.map((p) => p[1])) };
  };
  /** Whether other filled shapes lie inside this one, as the four parts of (a + b)² do. */
  const holds = (it: SceneItem) => {
    const whole = edges(it);
    const parts = items.filter((o) => {
      if (o === it || o.shape !== "polygon") return false;
      const part = edges(o);
      const fits = part.x1 >= whole.x1 - 0.5 && part.x2 <= whole.x2 + 0.5 && part.y1 >= whole.y1 - 0.5 && part.y2 <= whole.y2 + 0.5;
      return fits && (part.x2 - part.x1) * (part.y2 - part.y1) < (whole.x2 - whole.x1) * (whole.y2 - whole.y1) * 0.9;
    });
    return parts.length > 1;
  };

  /** An angle of 60 degrees with 70° beside it is worse than one without a number. */
  const misnamed = (it: SceneItem) => {
    const said = it.shape === "angle" ? /^(\d+(?:\.\d+)?)\s*°$/.exec(it.label.trim()) : null;
    if (!said) return false;
    const [a, v, b] = it.points;
    const turn = Math.abs(Math.atan2(a[1] - v[1], a[0] - v[0]) - Math.atan2(b[1] - v[1], b[0] - v[0])) * (180 / Math.PI);
    return Math.abs(Math.min(turn, 360 - turn) - Number(said[1])) > 8;
  };

  const dots: Pt[] = [];
  const spots = new Map<string, { anchor: Pt; near: Pt[]; gap: number }>();
  for (const it of items) {
    const pts = it.points.map(at);
    const color = HEX[it.color];
    const add = (track: Pt[], anchor: Pt, near: Pt[], gap = 4) => {
      dots.push(...track);
      curves.set(it.id, track.filter((_, i) => i % 3 === 0));
      spots.set(it.id, { anchor, near, gap });
    };
    if (it.shape === "polygon") {
      put(it.step, pathSvg(`${line(pts)} Z`, color, 2.6, ` fill="${color}" fill-opacity="0.12"`));
      const c: Pt = [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length];
      // The name of a whole stands outside it: inside, it would name one of its parts.
      const [first, last] = [Math.min(...pts.map((p) => p[1])), Math.max(...pts.map((p) => p[1]))];
      add(along(pts, true), c, holds(it) ? [[c[0], first], [c[0], last]] : [c]);
    } else if (it.shape === "line" || it.shape === "arrow") {
      const end = pts[pts.length - 1];
      put(it.step, pathSvg(line(pts) + (it.shape === "arrow" ? arrowHead(end, pts[pts.length - 2], 9) : ""), color, it.shape === "arrow" ? 3.2 : 2.6));
      const track = along(pts, false);
      const m = track[Math.floor(track.length / 2)];
      add(track, m, [m, track[Math.floor(track.length * 0.75)], end, track[Math.floor(track.length / 4)]]);
    } else if (it.shape === "circle") {
      const r = Math.hypot(pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]);
      const [cx, cy] = pts[0];
      put(it.step, `<circle cx="${n(cx)}" cy="${n(cy)}" r="${n(r)}" stroke="${color}" stroke-width="2.6" fill="${color}" fill-opacity="0.1"/>`);
      const ring = Array.from({ length: 48 }, (_, i): Pt => [cx + r * Math.cos((i / 24) * Math.PI), cy + r * Math.sin((i / 24) * Math.PI)]);
      add(ring, pts[0], [[cx, cy - r], [cx, cy], [cx, cy + r]]);
    } else if (it.shape === "angle") {
      const [a, v, b] = pts;
      const unit = (p: Pt): Pt => {
        const d = Math.hypot(p[0] - v[0], p[1] - v[1]) || 1;
        return [(p[0] - v[0]) / d, (p[1] - v[1]) / d];
      };
      const [ua, ub] = [unit(a), unit(b)];
      const reach = Math.min(20, Math.hypot(a[0] - v[0], a[1] - v[1]) * 0.45, Math.hypot(b[0] - v[0], b[1] - v[1]) * 0.45);
      const right90 = Math.abs(ua[0] * ub[0] + ua[1] * ub[1]) < 0.03;
      const r = right90 ? reach * 0.65 : reach;
      const [s, e]: Pt[] = [[v[0] + ua[0] * r, v[1] + ua[1] * r], [v[0] + ub[0] * r, v[1] + ub[1] * r]];
      const corner: Pt = [v[0] + (ua[0] + ub[0]) * r, v[1] + (ua[1] + ub[1]) * r];
      const sweep = ua[0] * ub[1] - ua[1] * ub[0] > 0 ? 1 : 0;
      put(
        it.step,
        pathSvg(
          right90 ? line([s, corner, e]) : `M ${n(s[0])} ${n(s[1])} A ${n(r)} ${n(r)} 0 0 ${sweep} ${n(e[0])} ${n(e[1])}`,
          color,
          2,
        ),
      );
      const half = Math.hypot(ua[0] + ub[0], ua[1] + ub[1]) || 1;
      const out = (d: number): Pt => [v[0] + ((ua[0] + ub[0]) / half) * d, v[1] + ((ua[1] + ub[1]) / half) * d];
      add([s, out(r), e], out(r + 12), [out(r + 14), out(r + 24), out(-14), out(r + 36)], 1);
    } else if (it.sketch.length) {
      const size = clamp(Math.min(free.x2 - free.x1, free.y2 - free.y1) * 0.34, 40, 72);
      const [x, y]: Pt = [clamp(pts[0][0], size / 2 + 4, W - size / 2 - 4), clamp(pts[0][1], area.y1 + size / 2, area.y2 - size / 2)];
      drawSketch(it, x - size / 2, y - size / 2, size);
      const box = { x1: x - size / 2, y1: y - size / 2, x2: x + size / 2, y2: y + size / 2 };
      taken.push(pad(box, -size * 0.12));
      add([[x, y]], [x, y], [[x, box.y2], [x, box.y1], [box.x2, y], [box.x1, y]], 2);
    } else {
      put(it.step, `<circle cx="${n(pts[0][0])}" cy="${n(pts[0][1])}" r="3.6" fill="${color}"/>`);
      add([pts[0]], pts[0], [pts[0]], 6);
    }
  }

  // Words last: each tries the places beside its shape and keeps the one that touches least.
  for (const it of items) {
    const spot = spots.get(it.id)!;
    if (misnamed(it)) {
      placed.set(it.id, { center: spot.anchor, box: { x1: spot.anchor[0] - 8, y1: spot.anchor[1] - 8, x2: spot.anchor[0] + 8, y2: spot.anchor[1] + 8 }, label: [] });
      continue;
    }
    const label = fit(it.label, wide ? 120 : 92, 16, 2);
    const small = fit(it.label, wide ? 120 : 92, 12.5, 2);
    // A narrow shape can still hold its name on three short lines.
    const across = it.shape === "polygon" ? (edges(it).x2 - edges(it).x1) * scale - 8 : 92;
    const narrow = fit(it.label, clamp(across, 30, 92), 12, 3);
    const h = tall(label);
    const inner = (it.shape === "polygon" && !holds(it)) || it.shape === "circle";
    const corners = holds(it) ? it.points.map(at) : [];
    const whole = corners.length ? join(corners.map(([x, y]) => ({ x1: x, y1: y, x2: x, y2: y }))) : null;
    const options = spot.near.flatMap(([x, y]): Line[][] => [
      // Above or below a whole there is room for one line only.
      ...(whole ? [fit(it.label, 220, 14, 1)].flatMap((l) => [setLines(l, x, y - tall(l) - 4, "middle"), setLines(l, x, y + 4, "middle")]) : []),
      ...(inner || it.shape === "angle" ? [setLines(label, x, y - h / 2, "middle")] : []),
      // Smaller words inside the shape are better than words across its edge.
      ...(inner ? [small, narrow].map((l) => setLines(l, x, y - tall(l) / 2, "middle")) : []),
      setLines(label, x, y - h - spot.gap, "middle"),
      setLines(label, x, y + spot.gap, "middle"),
      setLines(label, x + spot.gap + 4, y - h / 2, "start"),
      setLines(label, x - spot.gap - 4, y - h / 2, "end"),
      setLines(label, x + spot.gap + 2, y - h - 2, "start"),
      setLines(label, x - spot.gap - 2, y - h - 2, "end"),
      setLines(label, x + spot.gap + 2, y + 3, "start"),
      setLines(label, x - spot.gap - 2, y + 3, "end"),
    ]);
    /** Every word already written. A line that points must not run through one. */
    const written = [...placed.values()].flatMap((p) => p.label.map((l) => l.box));
    const touches = (lines: Line[], order: number) => {
      const box = pad(join(lines.map((l) => l.box)), 2);
      return (
        taken.reduce((sum, t) => sum + overlap(box, t), 0) * 2 +
        (whole ? overlap(box, whole) * 2 : 0) +
        dots.filter((p) => inside(p, box)).length * 45 +
        (Math.max(0, area.y1 - 6 - box.y1) + Math.max(0, box.y2 - area.y2 - 6)) * 90 +
        order * 0.5
      );
    };
    let best = options.reduce((a, b, i) => (touches(b, i) < touches(a, options.indexOf(a)) ? b : a));
    let worst = touches(best, 0);
    let lead: [Pt, Pt] | null = null;
    // No clear place beside the shape: the name moves to the edge of the board, with a thin line to what it names.
    if (worst > 40) {
      const short = fit(it.label, wide ? 98 : 68, 15, 2);
      for (const [x, align] of [[6, "start"], [W - 6, "end"]] as const) {
        for (let y = area.y1; y + tall(short) <= area.y2 + 4; y += 9) {
          const lines = setLines(short, x, y, align);
          const box = join(lines.map((l) => l.box));
          const from: Pt = [align === "start" ? box.x2 + 4 : box.x1 - 4, (box.y1 + box.y2) / 2];
          for (const to of spot.near) {
            const way = Array.from({ length: 24 }, (_, i): Pt => [from[0] + ((to[0] - from[0]) * i) / 23, from[1] + ((to[1] - from[1]) * i) / 23]);
            const cost =
              34 + touches(lines, 0) + Math.hypot(to[0] - from[0], to[1] - from[1]) * 0.12 + way.filter((p) => written.some((w) => inside(p, pad(w, 2)))).length * 40;
            if (cost < worst) [best, worst, lead] = [lines, cost, [from, to]];
          }
        }
      }
    }
    // The name of a large shape is left out when there is no clear place for it: its sides are named already.
    // Two names on top of each other cannot be read, so the later one is left to the caption.
    const words = [...placed.values()].flatMap((p) => p.label.map((l) => l.box));
    const clash = best.some((l) => words.some((w) => overlap(l.box, w) > 6));
    if (clash || (inner && items.length > 3 && worst > 160)) {
      placed.set(it.id, { center: spot.anchor, box: join(around(it).map(at).map(([x, y]) => ({ x1: x, y1: y, x2: x, y2: y }))), label: [] });
      continue;
    }
    if (lead) {
      const [from, to] = lead;
      put(it.step, pathSvg(`M ${n(from[0])} ${n(from[1])} L ${n(to[0])} ${n(to[1])}`, HEX.grey, 1.4));
      put(it.step, `<circle cx="${n(to[0])}" cy="${n(to[1])}" r="2.2" fill="${HEX[it.color]}"/>`);
      dots.push(...Array.from({ length: 24 }, (_, i): Pt => [from[0] + ((to[0] - from[0]) * i) / 23, from[1] + ((to[1] - from[1]) * i) / 23]));
    }
    best.forEach((l) => put(it.step, textSvg(l, HEX[it.color] === HEX.grey ? HEX.grey : HEX.blue)));
    const box = join(best.map((l) => l.box));
    taken.push(box);
    placed.set(it.id, { center: spot.anchor, box, label: best });
  }
}

/** A round step that gives a number line about ten marks. */
function tickOf(span: number, most: number): number {
  const rough = span / most;
  const ten = 10 ** Math.floor(Math.log10(rough));
  return [1, 2, 5, 10].map((k) => k * ten).find((k) => k >= rough * 0.999) ?? ten * 10;
}

function numberline({ scene, items, W, wide, area, put, taken, placed, setLines, drawSketch }: BoardTools) {
  const [lo, hi] = scene.range;
  const [x1, x2] = [area.x1 + 16, area.x2 - 16];
  const jumps = scene.links.length > 0;
  const y = area.y1 + (area.y2 - area.y1) * (jumps ? 0.55 : 0.48);
  const at = (v: number) => x1 + ((v - lo) / (hi - lo)) * (x2 - x1);
  put(1, pathSvg(`M ${n(x1 - 12)} ${n(y)} L ${n(x2 + 12)} ${n(y)}${arrowHead([x2 + 12, y], [x1, y], 7)}${arrowHead([x1 - 12, y], [x2, y], 7)}`, HEX.blue, 2.6));
  // Long numbers need more room, so there are fewer of them.
  const widest = Math.max(estimateTextWidth(String(lo), 14), estimateTextWidth(String(hi), 14)) + 9;
  const tick = tickOf(hi - lo, clamp(Math.floor((x2 - x1) / widest) - 1, 2, wide ? 12 : 10));
  const asNumber = (label: string) => (/^[-−+]?\d+(\.\d+)?$/.test(label) ? Number(label.replace("−", "-")) : NaN);
  const marks = new Map<number, Line[]>();
  for (let k = Math.ceil(lo / tick - 1e-9); k * tick <= hi + 1e-9; k++) {
    const v = Math.round(k * tick * 1e6) / 1e6;
    put(1, pathSvg(`M ${n(at(v))} ${n(y - 6)} L ${n(at(v))} ${n(y + 6)}`, HEX.blue, 2));
    const number = setLines({ lines: [String(v).replace("-", "\u2212")], size: 14 }, at(v), y + 8, "middle");
    number.forEach((l) => put(1, textSvg(l, v === 0 ? HEX.blue : HEX.grey)));
    marks.set(v, number);
  }
  taken.push({ x1: 4, y1: y - 6, x2: W - 4, y2: y + 26 });
  // The words stand in rows, so two that are close together never touch.
  const ends: number[][] = [[], []];
  const order = [...items].sort((a, b) => a.value! - b.value!);
  for (const it of order) {
    const x = at(it.value!);
    put(it.step, `<circle cx="${n(x)}" cy="${n(y)}" r="6" fill="${HEX[it.color]}"/>`);
    const written = marks.get(it.value!);
    if (written && asNumber(it.label) === it.value) {
      placed.set(it.id, { center: [x, y], box: { x1: x - 11, y1: y - 9, x2: x + 11, y2: y + 26 }, label: written });
      continue;
    }
    const crowded = items.length > 3;
    const label = crowded ? fit(it.label, wide ? 130 : 110, 14, 1) : fit(it.label, wide ? 110 : 88, 16, 2);
    const size = it.sketch.length && !jumps && !crowded ? 44 : 0;
    const side = jumps ? 1 : 0;
    const wide0 = Math.max(size, ...setLines(label, x, 0, "middle").map((l) => l.box.x2 - l.box.x1));
    const start = clamp(x - wide0 / 2, 4, W - 4 - wide0);
    let row = ends[side].findIndex((end) => end + 6 <= start);
    if (row < 0) row = ends[side].length;
    ends[side][row] = start + wide0;
    const step = (crowded ? 21 : 40) + size;
    const top = side ? Math.min(y + 32 + row * step, area.y2 - tall(label)) : Math.max(area.y1, y - 22 - size - tall(label) - row * step);
    const lines = setLines(label, x, top + size, "middle");
    if (lines.some((l) => taken.some((t) => overlap(l.box, t) > 6))) {
      placed.set(it.id, { center: [x, y], box: { x1: x - 9, y1: y - 9, x2: x + 9, y2: y + 9 }, label: [] });
      continue;
    }
    if (size) drawSketch(it, clamp(x - size / 2, 4, W - 4 - size), top, size);
    lines.forEach((l) => put(it.step, textSvg(l, HEX.blue)));
    const box = join([...lines.map((l) => l.box), { x1: x - 8, y1: y - 8, x2: x + 8, y2: y + 8 }]);
    taken.push(join(lines.map((l) => l.box)));
    placed.set(it.id, { center: [x, y], box, label: lines });
  }
  // Every jump first, then the words, so a word never lands on another jump.
  const arcs = scene.links.map((link) => {
    const [a, b] = [placed.get(link.from)!.center[0], placed.get(link.to)!.center[0]];
    const lift = clamp(Math.abs(b - a) * 0.45, 26, y - area.y1 - 26);
    const [s, e]: Pt[] = [[a + Math.sign(b - a) * 3, y - 9], [b - Math.sign(b - a) * 3, y - 9]];
    const peak: Pt = [(a + b) / 2, Math.max(6, y - 9 - lift * 2)];
    put(link.step, pathSvg(`M ${n(s[0])} ${n(s[1])} Q ${n(peak[0])} ${n(peak[1])} ${n(e[0])} ${n(e[1])}${arrowHead(e, peak, 8)}`, HEX[link.color], 2.6));
    return { link, x: (a + b) / 2, top: (peak[1] + y - 9) / 2, track: Array.from({ length: 40 }, (_, i) => quad(s, peak, e, i / 39)) };
  });
  const tracks = arcs.flatMap((arc) => arc.track);
  for (const { link, x, top } of arcs) {
    if (!link.label) continue;
    const label = fit(link.label.replace(/-(?=\d)/g, "\u2212"), 90, 16, 1);
    const options = [[0, -tall(label) - 3], [0, 5], [-22, -tall(label) - 1], [22, -tall(label) - 1], [-34, 2], [34, 2]].map(([dx, dy]) =>
      setLines(label, x + dx, Math.max(area.y1 - 6, top + dy), "middle"),
    );
    const cost = (lines: Line[]) => {
      const box = pad(join(lines.map((l) => l.box)), 1);
      return taken.reduce((sum, t) => sum + overlap(box, t), 0) + tracks.filter((p) => inside(p, box)).length * 40;
    };
    const lines = options.reduce((p, q) => (cost(q) < cost(p) ? q : p));
    if (taken.some((t) => overlap(join(lines.map((l) => l.box)), t) > 8)) continue;
    lines.forEach((l) => put(link.step, textSvg(l, HEX[link.color])));
    taken.push(...lines.map((l) => l.box));
  }
}

/** Lines of working, or example sentences, one under another. */
function lines({ items, wide, area, put, taken, placed, setLines, drawSketch }: BoardTools) {
  const slot = Math.min((area.y2 - area.y1) / items.length, 62);
  const top = area.y1 + (area.y2 - area.y1 - slot * items.length) / 2;
  const pictures = items.some((it) => it.sketch.length);
  const size = Math.min(slot - 6, 48);
  const left = area.x1 + (wide ? 20 : 4) + (pictures ? size + 8 : 0);
  const room = area.x2 - left - 2;
  const fits = items.map((it) => fit(it.label, room, wide ? 23 : 21, it.note ? 1 : 2));
  // One size for the whole working, so it reads as one piece of writing.
  // On a wide board the reasons stand beside short lines, which leaves more height for the writing.
  const under = items.some((it) => it.note) ? (slot - 4) / 1.28 - 12 : 23;
  const reasons = items.map((it) => Math.min(room * 0.45, estimateTextWidth(it.note, 14) + 2));
  const beside = Math.min(23, (slot - 4) / 1.28, ...items.map((it, i) => ((room - reasons[i] - 20) / Math.max(1, estimateTextWidth(it.label, 20))) * 20));
  const aside = wide && !pictures && items.some((it) => it.note) && beside >= Math.max(14, under);
  const tight = aside ? beside : under;
  const even = Math.floor(clamp(Math.min(tight, ...fits.map((f) => f.size)), 13, 23));
  const written = items.map((it, i) => ({ label: fit(it.label, room, even, 2), note: it.note ? fit(it.note, aside ? reasons[i] : room, aside ? 14 : slot < 44 ? 12 : 13, 1) : null }));
  // Lines start under one another, and the whole block stands in the middle of the board.
  const across = (f: { lines: string[]; size: number } | null) => (f ? Math.max(...f.lines.map((line) => estimateTextWidth(line, f.size))) : 0);
  const [longest, reason] = [Math.max(...written.map((w) => across(w.label))), Math.max(...written.map((w) => across(w.note)))];
  // The reasons share one edge. Beside a very long line, the reason starts where that line ends.
  const edge = Math.min(longest, room - reason - 20);
  const starts = written.map((w) => Math.max(edge, across(w.label)) + 20);
  const block = aside ? Math.max(...written.map((w, i) => starts[i] + across(w.note))) : Math.max(longest, reason);
  const x = Math.max(left, (area.x1 + area.x2 - block) / 2 + (pictures ? size / 2 : 0));
  items.forEach((it, i) => {
    const { label, note } = written[i];
    const height = tall(label) + (note && !aside ? tall(note) : 0);
    const y = top + slot * i + (slot - height) / 2;
    const text = setLines(label, x, y, "start");
    const small = note ? setLines(note, aside ? x + starts[i] : x, aside ? y + label.size - note.size : y + tall(label), "start") : [];
    if (it.sketch.length) drawSketch(it, x - size - 8, top + slot * i + (slot - size) / 2, size);
    text.forEach((l) => put(it.step, leftTextSvg(l, it.color === "green" ? HEX.green : it.color === "purple" ? HEX.purple : HEX.blue)));
    small.forEach((l) => put(it.step, leftTextSvg(l, HEX.grey)));
    const box = join([...text, ...small].map((l) => l.box));
    taken.push(box);
    placed.set(it.id, { center: middle(box), box, label: text });
  });
}

function timeline({ items, area, put, taken, setLines, drawItem }: BoardTools) {
  const y = (area.y1 + area.y2) / 2;
  const [x1, x2] = [area.x1, area.x2];
  put(1, pathSvg(`M ${n(x1)} ${n(y)} L ${n(x2)} ${n(y)}${arrowHead([x2, y], [x1, y], 8)}`, HEX.blue, 3));
  const slot = (x2 - x1 - 12) / items.length;
  // Things take turns above and below the line, so each has twice the room.
  const half = Math.min(slot - 4, 66);
  items.forEach((it, i) => {
    const x = clamp(x1 + slot * (i + 0.5), x1 + half, x2 - half);
    const dot = x1 + slot * (i + 0.5);
    const up = i % 2 === 0;
    put(it.step, pathSvg(`M ${n(dot)} ${n(up ? y - 14 : y + 14)} L ${n(dot)} ${n(y)}`, HEX[it.color], 2));
    put(it.step, `<circle cx="${n(dot)}" cy="${n(y)}" r="5" fill="${HEX[it.color]}"/>`);
    const date = fit(it.note, half * 2, 15, 1);
    const when = setLines(date, x, up ? y - 16 - tall(date) : y + 16, "middle");
    when.forEach((l) => put(it.step, textSvg(l, HEX[it.color] === HEX.grey ? HEX.blue : HEX[it.color])));
    taken.push(...when.map((l) => l.box));
    const edge = 18 + tall(date);
    drawItem({ ...it, note: "" }, { x1: x - half, y1: up ? area.y1 : y + edge, x2: x + half, y2: up ? y - edge : area.y2 }, 15);
  });
}

/** Kinds and parts: the whole on the left, branching to the right, so long names have room. */
function tree({ items, area, put, taken, placed, setLines, drawSketch }: BoardTools) {
  const children = (id: string) => items.filter((it) => it.parent === id);
  const depth = (it: SceneItem): number => {
    const above = items.find((o) => o.id === it.parent);
    return above ? depth(above) + 1 : 0;
  };
  const cols = Math.min(4, Math.max(...items.map(depth)) + 1);
  const leaves: SceneItem[] = [];
  const walk = (it: SceneItem) => {
    const next = children(it.id);
    if (next.length) next.forEach(walk);
    else leaves.push(it);
  };
  walk(items[0]);
  const slot = (area.y2 - area.y1) / leaves.length;
  const rows = new Map(leaves.map((it, i) => [it.id, area.y1 + slot * (i + 0.5)]));
  const rowOf = (it: SceneItem): number => {
    const next = children(it.id);
    return rows.get(it.id) ?? (rowOf(next[0]) + rowOf(next[next.length - 1])) / 2;
  };
  const cw = (area.x2 - area.x1) / cols;
  for (const it of items) {
    const col = Math.min(cols - 1, depth(it));
    const x = area.x1 + cw * col;
    const y = rowOf(it);
    const alone = children(it.id).length > 0;
    const size = it.sketch.length ? clamp(Math.min((alone ? 58 : slot) - 6, cw * 0.4), 0, 58) : 0;
    const beside = size > 0 && !alone;
    const label = fit(it.label, cw - 20 - (beside ? size + 4 : 0), 16, 2);
    const height = tall(label) + (alone && size ? size + 2 : 0);
    const textTop = y - height / 2 + (alone && size ? size + 2 : 0);
    const text = setLines(label, x + (beside ? size + 4 : 0), beside ? y - tall(label) / 2 : textTop, "start");
    if (size) drawSketch(it, x, beside ? y - size / 2 : y - height / 2, size);
    text.forEach((l) => put(it.step, leftTextSvg(l, HEX.blue)));
    const boxes = [...text.map((l) => l.box), ...(size ? [{ x1: x, y1: beside ? y - size / 2 : y - height / 2, x2: x + size, y2: beside ? y + size / 2 : textTop }] : [])];
    const box = join(boxes);
    taken.push(box);
    placed.set(it.id, { center: middle(box), box, label: text });
  }
  for (const it of items) {
    const above = placed.get(it.parent);
    const own = placed.get(it.id)!;
    if (!above) continue;
    const parent = items.find((o) => o.id === it.parent)!;
    const [ax, ay, bx, by] = [above.box.x2 + 4, rowOf(parent), own.box.x1 - 5, rowOf(it)];
    const turn = Math.max(ax + 2, bx - 14);
    put(it.step, pathSvg(`M ${n(ax)} ${n(ay)} C ${n(turn)} ${n(ay)} ${n(ax + 4)} ${n(by)} ${n(bx)} ${n(by)}`, HEX[it.color], 2.2));
  }
}

/** Things to count, in equal rows. Many of them become a grid of squares. */
function groups({ items, area, put, taken, placed, setLines }: BoardTools) {
  const cw = (area.x2 - area.x1) / items.length;
  items.forEach((it, i) => {
    const cell = { x1: area.x1 + cw * i + 6, x2: area.x1 + cw * (i + 1) - 6 };
    const cx = (cell.x1 + cell.x2) / 2;
    const label = fit(it.label, cw - 12, 18, 2);
    const note = it.note ? fit(it.note, cw - 12, 13, 2) : null;
    const across = clamp(it.across || Math.ceil(Math.sqrt(it.count)), 1, Math.min(20, it.count));
    const down = Math.ceil(it.count / across);
    const room = area.y2 - area.y1 - tall(label) - (note ? tall(note) : 0) - 12;
    const unit = Math.min((cell.x2 - cell.x1) / across, room / down, 46);
    const [w, h] = [unit * across, unit * down];
    const top = area.y1 + (room - h) / 2;
    const left = cx - w / 2;
    const color = HEX[it.color];
    const spot = (k: number): Pt => [left + (k % across) * unit, top + Math.floor(k / across) * unit];
    const strokes = it.sketch.length * it.count;
    if (it.filled || it.count > 30) {
      const square = (k: number, inset: number) => {
        const [x, y] = spot(k);
        return `M ${n(x + inset)} ${n(y + inset)} h ${n(unit - 2 * inset)} v ${n(unit - 2 * inset)} h ${n(2 * inset - unit)} Z`;
      };
      const each = Array.from({ length: it.count }, (_, k) => k);
      if (it.filled) put(it.step, `<path d="${each.slice(0, it.filled).map((k) => square(k, 0)).join(" ")}" fill="${color}" fill-opacity="0.4"/>`);
      const lines = [
        ...Array.from({ length: across + 1 }, (_, k) => `M ${n(left + k * unit)} ${n(top)} V ${n(top + h)}`),
        ...Array.from({ length: down + 1 }, (_, k) => `M ${n(left)} ${n(top + k * unit)} H ${n(left + w)}`),
      ];
      // A last row that is not full is drawn square by square instead.
      put(it.step, pathSvg(it.count % across ? each.map((k) => square(k, 0)).join(" ") : lines.join(" "), color, it.count > 40 ? 1.2 : 2));
    } else {
      for (let k = 0; k < it.count; k++) {
        const [x, y] = spot(k);
        if (it.sketch.length && strokes <= 130) for (const svg of sketchSvg(it.sketch, x + unit * 0.06, y + unit * 0.06, unit * 0.88)) put(it.step, svg);
        else put(it.step, `<circle cx="${n(x + unit / 2)}" cy="${n(y + unit / 2)}" r="${n(unit * 0.34)}" stroke="${color}" stroke-width="2" fill="${color}" fill-opacity="0.25"/>`);
      }
    }
    const text = setLines(label, cx, top + h + 6, "middle");
    const small = note ? setLines(note, cx, top + h + 6 + tall(label), "middle") : [];
    text.forEach((l) => put(it.step, textSvg(l, HEX.blue)));
    small.forEach((l) => put(it.step, textSvg(l, HEX.grey)));
    const box = join([{ x1: left, y1: top, x2: left + w, y2: top + h }, ...text.map((l) => l.box)]);
    taken.push(box);
    placed.set(it.id, { center: middle(box), box, label: text });
  });
}

/** Rows and columns. The first row holds the headings. */
function table({ items, area, put, taken, placed, setLines }: BoardTools) {
  const cols = items[0].cells.length;
  // Room for the longest word of a column, and for about half of its longest text.
  const longest = Array.from({ length: cols }, (_, c) =>
    Math.max(30, ...items.flatMap((it) => [estimateTextWidth(it.cells[c], 14) * 0.55, ...it.cells[c].split(/\s+/).map((w) => estimateTextWidth(w, 14) + 6)])),
  );
  const total = longest.reduce((a, b) => a + b, 0);
  const width = area.x2 - area.x1;
  const lefts = longest.map((_, c) => area.x1 + (longest.slice(0, c).reduce((a, b) => a + b, 0) / total) * width);
  const rights = [...lefts.slice(1), area.x2];
  const row = Math.min((area.y2 - area.y1) / items.length, 52);
  const top = area.y1 + (area.y2 - area.y1 - row * items.length) / 2;
  const size = Math.min(17, ...items.flatMap((it) => it.cells.map((c, i) => fit(c, rights[i] - lefts[i] - 10, 17, row > 38 ? 2 : 1).size)));
  items.forEach((it, r) => {
    const y = top + row * r;
    const text = it.cells.flatMap((cell, c) => {
      if (!cell) return [];
      const fitted = fit(cell, rights[c] - lefts[c] - 10, size, row > 38 ? 2 : 1);
      return setLines(fitted, (lefts[c] + rights[c]) / 2, y + (row - tall(fitted)) / 2, "middle");
    });
    text.forEach((l) => put(it.step, textSvg(l, r ? (it.color === "green" ? HEX.green : HEX.blue) : HEX.purple)));
    if (r) put(it.step, pathSvg(`M ${n(area.x1)} ${n(y)} L ${n(area.x2)} ${n(y)}`, r === 1 ? HEX.blue : "#9aa3ab", r === 1 ? 2.6 : 1.4));
    const box = { x1: area.x1, y1: y + 3, x2: area.x2, y2: Math.min(H, y + row - 3) };
    taken.push(box);
    placed.set(it.id, { center: middle(box), box, label: text.length ? [text[0]] : [] });
  });
  for (let c = 1; c < cols; c++) put(1, pathSvg(`M ${n(lefts[c])} ${n(top + 4)} L ${n(lefts[c])} ${n(top + row * items.length - 4)}`, "#9aa3ab", 1.4));
}

/** The part of the photo that is shown: all of it, or a little less at the top or bottom so that it fills the board. */
function cropped(real: number, room: number, heights: number[]) {
  const seen = Math.max(66, (real / room) * 100);
  if (seen < 100) {
    for (const [side, start] of [["Mid", (100 - seen) / 2], ["Max", 100 - seen], ["Min", 0]] as const) {
      // No part being taught is cut off.
      if (heights.every((h) => h > start + 5 && h < start + seen - 5)) return { shape: (real * 100) / seen, start, seen, side };
    }
  }
  return { shape: real, start: 0, seen: 100, side: "Mid" as const };
}

/** A photo hung on the board, as large as it can be. The words are on strips of paper stuck to it, each with an arrow to its part. */
export function pinnedPhoto({ scene, items, W, area, put, taken, placed, setLines }: BoardTools) {
  const [main, ...parts] = items;
  const space: Box = { x1: area.x1 + 6, y1: area.y1 + 8, x2: area.x2 - 6, y2: area.y2 - 8 };
  const [roomW, roomH] = [space.x2 - space.x1, space.y2 - space.y1];
  const { shape, start, seen, side } = cropped(scene.photo!.width / scene.photo!.height, roomW / roomH, parts.map((it) => it.at![1]));
  const width = Math.min(roomW, roomH * shape);
  const height = width / shape;
  const x = W / 2 - width / 2;
  const y = (space.y1 + space.y2 - height) / 2;
  const print: Box = { x1: x, y1: y, x2: x + width, y2: y + height };
  put(main.step, `<rect class="photo y${side}" x="${n(x)}" y="${n(y)}" width="${n(width)}" height="${n(height)}" fill="#e8edf0"/>`);
  placed.set(main.id, { center: middle(print), box: print, label: [] });

  const targets = new Map(parts.map((it): [string, Pt] => [it.id, [x + (it.at![0] / 100) * width, y + ((it.at![1] - start) / seen) * height]]));
  const strips: Box[] = [{ x1: W / 2 - 9, y1: y - 9, x2: W / 2 + 9, y2: y + 9 }];
  const arrows: Pt[][] = [];
  const along = (a: Pt, b: Pt): Pt[] => Array.from({ length: 9 }, (_, i) => [a[0] + ((b[0] - a[0]) * i) / 8, a[1] + ((b[1] - a[1]) * i) / 8]);
  for (const item of parts) {
    const target = targets.get(item.id)!;
    const words = fit(item.label, 124, 18, 2);
    const w = Math.max(...words.lines.map((l) => estimateTextWidth(l, words.size))) + 12;
    const h = tall(words) + 5;
    let best: { score: number; box: Box; from: Pt } | null = null;
    // Every direction and a few distances: the nearest strip that covers no other word, arrow or part wins.
    for (const far of [20, 32, 46, 64, 86]) {
      for (let turn = 0; turn < 16; turn++) {
        const angle = (turn / 16) * Math.PI * 2;
        const [ux, uy] = [Math.cos(angle), Math.sin(angle)];
        const cx = clamp(target[0] + ux * (far + w / 2), print.x1 + w / 2 + 3, print.x2 - w / 2 - 3);
        const cy = clamp(target[1] + uy * (far + h / 2), print.y1 + h / 2 + 3, print.y2 - h / 2 - 3);
        const box: Box = { x1: cx - w / 2, y1: cy - h / 2, x2: cx + w / 2, y2: cy + h / 2 };
        const from: Pt = [clamp(target[0], box.x1 + 4, box.x2 - 4), clamp(target[1], box.y1, box.y2)];
        const reach = Math.hypot(from[0] - target[0], from[1] - target[1]);
        const line = along(from, target);
        let score = Math.abs(reach - 24) + far * 0.2;
        if (reach < 13) score += 400;
        for (const s of strips) {
          if (overlap(pad(box, 3), s)) score += 1000;
          score += line.filter((p) => inside(p, pad(s, 2))).length * 120;
        }
        for (const [id, t] of targets) if (id !== item.id && inside(t, pad(box, 8))) score += 500;
        for (const a of arrows) score += a.filter((p) => inside(p, pad(box, 3))).length * 150 + a.filter((p) => line.some((q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 7)).length * 40;
        if (!best || score < best.score) best = { score, box, from };
      }
    }
    const { box, from } = best!;
    strips.push(box);
    arrows.push(along(from, target));
    const arrow = `M ${n(from[0])} ${n(from[1])} L ${n(target[0])} ${n(target[1])}${arrowHead(target, from, 8)}`;
    put(item.step, `<rect class="strip" x="${n(box.x1)}" y="${n(box.y1)}" width="${n(w)}" height="${n(h)}" fill="#ffffff" fill-opacity="0.94"/>`);
    put(item.step, `<path class="halo" d="${arrow}" stroke="#ffffff" stroke-width="6.5" stroke-linecap="round" stroke-linejoin="round"/>`);
    put(item.step, pathSvg(arrow, HEX[item.color], 3.2));
    const lines = setLines(words, (box.x1 + box.x2) / 2, box.y1 + 2, "middle");
    lines.forEach((l) => put(item.step, textSvg(l, HEX.blue)));
    taken.push(box);
    placed.set(item.id, { center: target, box, label: lines });
  }
}

export const BOARDS: Partial<Record<LayoutKind, (tools: BoardTools) => void>> = { place, geometry, numberline, lines, timeline, tree, groups, table };
