import { placePath, type Pt, type Scene, type SceneColor, type SceneItem, type SceneMarker, type SketchPath } from "./scene";
import type { Spot } from "./point";
import { estimateTextWidth as roughWidth } from "./svg";

/** Turns a scene into board SVG. All spacing, colours and arrows are decided here. */

/** Wrapped labels use one <text> per line, so a full board holds more than raw SVG may. */
export const MAX_SCENE_TEXTS = 30;

/** Phone boards are nearly square. Laptops have a wide board, so they get their own arrangement. */
export const TALL_W = 320;
export const WIDE_W = 440;
const H = 300;
const MARGIN = 14;

const HEX: Record<SceneColor, string> = {
  blue: "#22303c",
  green: "#2c6e4a",
  orange: "#b45309",
  purple: "#6b35b8",
  grey: "#55616c",
};
const RED = "#b8362a";
const YELLOW = "#ffe066";
const WIDTH: Record<SceneMarker, number> = { fine: 1.4, normal: 2.6, thick: 4 };

/** The handwriting fonts for Indian scripts run wider than the general estimate (measured in the browser). */
const scriptWidth = (text: string) =>
  /[\u0B80-\u0BFF\u0C00-\u0C7F]/.test(text) ? 1.5 : /[\u0900-\u097F]/.test(text) ? 1.25 : 1;
const estimateTextWidth = (text: string, size: number) => roughWidth(text, size) * scriptWidth(text);

type Box = { x1: number; y1: number; x2: number; y2: number };
type Align = "start" | "middle" | "end";
type Line = { text: string; x: number; y: number; size: number; box: Box };
type Placed = { center: Pt; box: Box; label: Line[] };

const n = (v: number) => String(Math.round(v * 10) / 10);
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));
const join = (boxes: Box[]): Box => ({
  x1: Math.min(...boxes.map((b) => b.x1)),
  y1: Math.min(...boxes.map((b) => b.y1)),
  x2: Math.max(...boxes.map((b) => b.x2)),
  y2: Math.max(...boxes.map((b) => b.y2)),
});
const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1)) * Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1));
const pad = (b: Box, p: number): Box => ({ x1: b.x1 - p, y1: b.y1 - p, x2: b.x2 + p, y2: b.y2 + p });
const inside = ([x, y]: Pt, b: Box) => x > b.x1 && x < b.x2 && y > b.y1 && y < b.y2;

function wrap(text: string, width: number, size: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const last = lines[lines.length - 1];
    if (last !== undefined && estimateTextWidth(`${last} ${word}`, size) <= width) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** Largest size, from `size` down to 11, that fits the width in `maxLines` lines. */
function fit(text: string, width: number, size: number, maxLines: number): { lines: string[]; size: number } {
  for (let s = size; s >= 11; s--) {
    const lines = wrap(text, width, s);
    if (lines.length <= maxLines && lines.every((l) => estimateTextWidth(l, s) <= width)) return { lines, size: s };
  }
  return { lines: wrap(text, width, 11).slice(0, maxLines), size: 11 };
}

const lineHeight = (size: number) => size * 1.28;

function placeLines(W: number, fitted: { lines: string[]; size: number }, x: number, top: number, align: Align): Line[] {
  const { size } = fitted;
  return fitted.lines.map((text, i) => {
    const width = Math.min(estimateTextWidth(text, size), W - 8);
    const left = clamp(align === "middle" ? x - width / 2 : align === "end" ? x - width : x, 4, W - 4 - width);
    const y = top + size + i * lineHeight(size);
    return { text, x: left + width / 2, y, size, box: { x1: left, y1: y - size * 0.85, x2: left + width, y2: y + size * 0.25 } };
  });
}

const textSvg = (l: Line, color: string) =>
  `<text x="${n(l.x)}" y="${n(l.y)}" font-size="${l.size}" text-anchor="middle" fill="${color}">${esc(l.text)}</text>`;
const pathSvg = (d: string, color: string, width: number, extra = "") =>
  `<path d="${d}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;

function sketchSvg(sketch: SketchPath[], x: number, y: number, size: number): string[] {
  return sketch.flatMap((p) => {
    const d = placePath(p.d, size / 100, x, y);
    if (!d) return [];
    const color = p.color === "red" ? RED : HEX[p.color];
    if (p.marker === "tint" || p.marker === "solid") {
      return [`<path d="${d}" fill="${color}"${p.marker === "tint" ? ' fill-opacity="0.2"' : ""}/>`];
    }
    return [pathSvg(d, color, WIDTH[p.marker], p.fill ? ` fill="${color}" fill-opacity="0.16"` : "")];
  });
}

/** One picture on its own, for the teacher's opening question. */
export function pictureSvg(sketch: SketchPath[]): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 160" fill="none"><g>${sketchSvg(sketch, 12, 12, 136).join("")}</g></svg>`;
}

/** Open arrow head drawn as part of the same stroke, so the marker draws it too. */
function arrowHead(tip: Pt, from: Pt, size: number): string {
  const angle = Math.atan2(tip[1] - from[1], tip[0] - from[0]);
  const wing = (turn: number) =>
    `${n(tip[0] - Math.cos(angle + turn) * size)} ${n(tip[1] - Math.sin(angle + turn) * size)}`;
  return ` M ${wing(0.5)} L ${n(tip[0])} ${n(tip[1])} L ${wing(-0.5)}`;
}

const quad = (a: Pt, c: Pt, b: Pt, t: number): Pt => [
  (1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0],
  (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1],
];

/** `spots`, when given, is filled with where each named thing ended up. */
export function layoutScene(scene: Scene, W = TALL_W, spots?: Spot[]): string {
  const wide = W > TALL_W;
  const setLines = (fitted: { lines: string[]; size: number }, x: number, top: number, align: Align) =>
    placeLines(W, fitted, x, top, align);
  const groups = scene.steps.map(() => [] as string[]);
  const put = (step: number, svg: string) => groups[step - 1].push(svg);
  /** Everything already on the board, so later marks can avoid it. */
  const taken: Box[] = [];

  let top = MARGIN;
  if (scene.title) {
    const lines = setLines(fit(scene.title, W - 40, 18, 1), W / 2, 8, "middle");
    lines.forEach((l) => put(1, textSvg(l, HEX.blue)));
    taken.push(...lines.map((l) => l.box));
    top = 42;
  }
  const bottom = scene.wrong_idea ? 250 : H - MARGIN;
  const area: Box = { x1: MARGIN, y1: top, x2: W - MARGIN, y2: bottom };

  const placed = new Map<string, Placed>();
  const curves = new Map<string, Pt[]>();

  const drawSketch = (item: SceneItem, x: number, y: number, size: number) => {
    for (const line of sketchSvg(item.sketch, x, y, size)) put(item.step, line);
  };

  /** A sketch with its words under it, centred in a cell. */
  const drawItem = (item: SceneItem, cell: Box, textSize: number, tight = false, rowLines = 1) => {
    const width = cell.x2 - cell.x1;
    const cx = (cell.x1 + cell.x2) / 2;
    const label = fit(item.label, width, textSize, 2);
    // In a ring, or a crowded cell, the space goes to the sketch: the caption already gives the detail.
    let note = item.note && !(tight && item.sketch.length) ? fit(item.note, width, 12, 2) : null;
    const spare = cell.y2 - cell.y1 - label.lines.length * lineHeight(label.size) - 6;
    if (note && item.sketch.length && spare - note.lines.length * lineHeight(note.size) < 56) note = null;
    // Neighbours in a row keep the same room for words, so sketches and labels line up.
    const wordsHeight =
      Math.max(label.lines.length, rowLines) * lineHeight(label.size) + (note ? note.lines.length * lineHeight(note.size) + 2 : 0);
    const size = item.sketch.length ? clamp(Math.min(width, cell.y2 - cell.y1 - wordsHeight - 6), 0, 116) : 0;
    const height = wordsHeight + (size ? size + 4 : 0);
    let y = clamp((cell.y1 + cell.y2 - height) / 2, cell.y1, cell.y2);
    const boxes: Box[] = [];
    if (size) {
      drawSketch(item, cx - size / 2, y, size);
      boxes.push({ x1: cx - size / 2, y1: y, x2: cx + size / 2, y2: y + size });
      y += size + 4;
    }
    const labelLines = setLines(label, cx, y, "middle");
    labelLines.forEach((l) => put(item.step, textSvg(l, HEX.blue)));
    y += label.lines.length * lineHeight(label.size) + 2;
    const noteLines = note ? setLines(note, cx, y, "middle") : [];
    noteLines.forEach((l) => put(item.step, textSvg(l, HEX.grey)));
    boxes.push(...labelLines.map((l) => l.box), ...noteLines.map((l) => l.box));
    const box = join(boxes);
    taken.push(box);
    placed.set(item.id, { center: [(box.x1 + box.x2) / 2, (box.y1 + box.y2) / 2], box, label: labelLines });
  };

  const { items } = scene;
  const cellAt = (cx: number, cy: number, w: number, h: number): Box => {
    const x = clamp(cx, area.x1 + w / 2, area.x2 - w / 2);
    const y = clamp(cy, area.y1 + h / 2, area.y2 - h / 2);
    return { x1: x - w / 2, y1: y - h / 2, x2: x + w / 2, y2: y + h / 2 };
  };
  const midX = W / 2;
  const midY = (area.y1 + area.y2) / 2;
  const areaH = area.y2 - area.y1;

  if (scene.layout === "flow" || scene.layout === "compare") {
    const sketched = items.some((it) => it.sketch.length);
    const cols = scene.layout === "compare" || items.length === 2 || items.length === 4 ? 2 : items.length === 3 || sketched ? 3 : 2;
    const rows = Math.ceil(items.length / cols);
    const cw = (area.x2 - area.x1) / cols;
    const ch = areaH / rows;
    const cellWidth = cw - 26;
    items.forEach((item, i) => {
      const row = Math.floor(i / cols);
      const rowLines = Math.max(
        ...items.slice(row * cols, (row + 1) * cols).map((it) => fit(it.label, cellWidth, 17, 2).lines.length),
      );
      const inRow = i % cols;
      // A flow turns back at the end of a row so neighbours stay side by side.
      const col = scene.layout === "flow" && row % 2 ? cols - 1 - inRow : inRow;
      const cx = area.x1 + cw * (col + 0.5);
      const cy = area.y1 + ch * (row + 0.5);
      drawItem(item, { x1: cx - cw / 2 + 13, y1: cy - ch / 2 + 11, x2: cx + cw / 2 - 13, y2: cy + ch / 2 - 11 }, 17, false, rowLines);
    });
    if (scene.layout === "compare") {
      put(1, pathSvg(`M ${midX} ${n(area.y1 + 6)} L ${midX} ${n(area.y2 - 6)}`, "#9aa3ab", 1.4));
    }
  } else if (scene.layout === "cycle" || scene.layout === "hub") {
    const ring = scene.layout === "hub" ? items.slice(1) : items;
    const w = wide ? 118 : 90;
    const h = Math.min(96, areaH * (scene.layout === "hub" ? 0.32 : 0.41));
    if (scene.layout === "hub" && wide) {
      // Wide board: the main thing stands tall in the middle, with the rest in a column on each side.
      drawItem(items[0], cellAt(midX, midY, 128, Math.min(areaH, 180)), 18, true);
      const left = Math.ceil(ring.length / 2);
      ring.forEach((item, i) => {
        const onLeft = i < left;
        const rows = onLeft ? left : ring.length - left;
        const slot = areaH / rows;
        const cy = area.y1 + slot * ((onLeft ? i : i - left) + 0.5);
        drawItem(item, cellAt(onLeft ? area.x1 + w / 2 : area.x2 - w / 2, cy, w, Math.min(slot - 10, 132)), 16, true);
      });
    } else if (scene.layout === "hub") {
      drawItem(items[0], cellAt(midX, midY, 92, areaH - 2 * h - 8), 17, true);
    }
    if (!(scene.layout === "hub" && wide)) ring.forEach((item, i) => {
      const angle = -Math.PI / 2 + (i / ring.length) * Math.PI * 2;
      const cell = cellAt(midX + Math.cos(angle) * W * 0.4375, midY + Math.sin(angle) * (areaH / 2), w, h);
      drawItem(item, cell, 15, true);
    });
  } else if (scene.layout === "labelled") {
    const [main, ...parts] = items;
    const side = wide ? 112 : 72;
    const size = Math.min(W - 2 * (side + 10), areaH - 8);
    const ox = midX - size / 2;
    const oy = midY - size / 2;
    drawSketch(main, ox, oy, size);
    const mainBox = { x1: ox, y1: oy, x2: ox + size, y2: oy + size };
    placed.set(main.id, { center: [midX, midY], box: mainBox, label: [] });
    // Half the labels go each side, by where they point, so leader lines never cross the sketch.
    const byX = [...parts].sort((a, b) => a.at![0] - b.at![0]);
    // Split at the middle of the sketch when that is close to even, otherwise half and half.
    const onLeft = byX.filter((it) => it.at![0] <= 50).length;
    const half = Math.abs(byX.length - 2 * onLeft) <= 1 ? onLeft : Math.ceil(byX.length / 2);
    for (const [column, align] of [[byX.slice(0, half), "start"], [byX.slice(half), "end"]] as const) {
      const sorted = [...column].sort((a, b) => a.at![1] - b.at![1]);
      const slot = areaH / Math.max(sorted.length, 1);
      sorted.forEach((item, i) => {
        const label = fit(item.label, side, wide ? 16 : 15, 2);
        const top = area.y1 + slot * (i + 0.5) - (label.lines.length * lineHeight(label.size)) / 2;
        const lines = setLines(label, align === "start" ? 8 : W - 8, top, align);
        const box = join(lines.map((l) => l.box));
        const target: Pt = [ox + (item.at![0] / 100) * size, oy + (item.at![1] / 100) * size];
        const from: Pt = [align === "start" ? box.x2 + 4 : box.x1 - 4, (box.y1 + box.y2) / 2];
        lines.forEach((l) => put(item.step, textSvg(l, HEX.blue)));
        put(item.step, pathSvg(`M ${n(from[0])} ${n(from[1])} L ${n(target[0])} ${n(target[1])}`, HEX.grey, 1.4));
        put(item.step, `<circle cx="${n(target[0])}" cy="${n(target[1])}" r="2.2" fill="${HEX[item.color]}"/>`);
        taken.push(box);
        placed.set(item.id, { center: target, box, label: lines });
      });
    }
  } else if (scene.layout === "bars") {
    const slot = areaH / items.length;
    const barH = Math.min(38, slot - 34);
    items.forEach((item, i) => {
      const y = area.y1 + slot * i + (slot - barH - 26) / 2;
      const x = 36;
      const w = W - 72;
      const label = setLines(fit(item.label, w, 17, 1), x, y, "start");
      label.forEach((l) => put(item.step, textSvg(l, HEX.blue)));
      const by = y + 26;
      const unit = w / item.parts;
      if (item.filled) {
        put(item.step, `<rect x="${x}" y="${n(by)}" width="${n(unit * item.filled)}" height="${n(barH)}" fill="${HEX[item.color]}" fill-opacity="0.25"/>`);
      }
      put(item.step, `<rect x="${x}" y="${n(by)}" width="${w}" height="${n(barH)}" stroke="${HEX[item.color]}" stroke-width="2.6"/>`);
      for (let k = 1; k < item.parts; k++) {
        const lx = n(x + unit * k);
        put(item.step, pathSvg(`M ${lx} ${n(by)} L ${lx} ${n(by + barH)}`, HEX[item.color], 1.4));
      }
      const box = join([...label.map((l) => l.box), { x1: x, y1: by, x2: x + w, y2: by + barH }]);
      taken.push(box);
      placed.set(item.id, { center: [midX, by + barH / 2], box, label });
    });
  } else {
    const plot: Box = { x1: 46, y1: area.y1 + 22, x2: W - 40, y2: area.y2 - 24 };
    const at = ([px, py]: Pt): Pt => [
      plot.x1 + (px / 100) * (plot.x2 - plot.x1 - 12),
      plot.y2 - (py / 100) * (plot.y2 - plot.y1 - 12),
    ];
    const origin: Pt = [plot.x1, plot.y2];
    const yEnd: Pt = [plot.x1, plot.y1];
    const xEnd: Pt = [plot.x2, plot.y2];
    put(1, pathSvg(`M ${n(origin[0])} ${n(origin[1])} L ${n(yEnd[0])} ${n(yEnd[1])}${arrowHead(yEnd, origin, 7)}`, HEX.blue, 2.6));
    put(1, pathSvg(`M ${n(origin[0])} ${n(origin[1])} L ${n(xEnd[0])} ${n(xEnd[1])}${arrowHead(xEnd, origin, 7)}`, HEX.blue, 2.6));
    const axis = [
      ...(scene.y_label ? setLines(fit(scene.y_label, 150, 14, 1), 12, area.y1, "start") : []),
      ...(scene.x_label ? setLines(fit(scene.x_label, 180, 14, 1), plot.x2 + 20, plot.y2 + 5, "end") : []),
    ];
    axis.forEach((l) => put(1, textSvg(l, HEX.grey)));
    taken.push(...axis.map((l) => l.box));
    // Points all along every curve, so labels can keep off the lines.
    const dots: Pt[] = items.flatMap((it) => {
      const pts = it.points.map(at);
      return pts.flatMap((p, i) => {
        const q = pts[i + 1];
        if (!q) return [p];
        return Array.from({ length: 12 }, (_, k): Pt => [p[0] + ((q[0] - p[0]) * k) / 12, p[1] + ((q[1] - p[1]) * k) / 12]);
      });
    });
    for (const item of items) {
      const pts = item.points.map(at);
      if (!pts.length) continue;
      curves.set(item.id, pts);
      let d = `M ${n(pts[0][0])} ${n(pts[0][1])}`;
      for (let i = 0; i < pts.length - 1; i++) {
        const [a, b, c, e] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
        d += ` C ${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`;
      }
      if (pts.length > 1) put(item.step, pathSvg(d, HEX[item.color], 2.6));
      else put(item.step, `<circle cx="${n(pts[0][0])}" cy="${n(pts[0][1])}" r="4" fill="${HEX[item.color]}"/>`);
      const end = pts[pts.length - 1];
      const label = fit(item.label, 110, 15, 2);
      const tall = label.lines.length * lineHeight(label.size);
      const options: Line[][] = [
        setLines(label, end[0] + 8, end[1] - tall / 2, "start"),
        setLines(label, end[0], end[1] - tall - 8, "middle"),
        setLines(label, end[0], end[1] + 6, "middle"),
        setLines(label, end[0] - 8, end[1] - tall - 4, "end"),
        setLines(label, pts[0][0] + 8, pts[0][1] - tall, "start"),
        setLines(label, end[0] + 4, end[1] - tall - 12, "start"),
        setLines(label, end[0] - 14, end[1] - 4, "end"),
      ];
      const cost = (lines: Line[]) => {
        const box = pad(join(lines.map((l) => l.box)), 2);
        return (
          taken.reduce((sum, t) => sum + overlap(box, t), 0) +
          dots.filter((p) => inside(p, box)).length * 60 +
          Math.max(0, box.y2 - plot.y2) * 90 +
          Math.max(0, area.y1 - box.y1) * 90 +
          Math.max(0, plot.x1 + 5 - box.x1) * 90
        );
      };
      const best = options.reduce((a, b) => (cost(b) < cost(a) ? b : a));
      best.forEach((l) => put(item.step, textSvg(l, HEX.blue)));
      const box = join(best.map((l) => l.box));
      taken.push(box);
      placed.set(item.id, { center: end, box, label: best });
    }
  }

  // Links. Each arrow tries a few bends and keeps the one that crosses the least.
  if (scene.layout !== "labelled" && scene.layout !== "bars" && scene.layout !== "graph") {
    const arrows: { link: (typeof scene.links)[number]; start: Pt; control: Pt; end: Pt }[] = [];
    const tracks: Pt[] = [];
    for (const link of scene.links) {
      const a = placed.get(link.from)!;
      const b = placed.get(link.to)!;
      const length = Math.hypot(b.center[0] - a.center[0], b.center[1] - a.center[1]) || 1;
      const normal: Pt = [-(b.center[1] - a.center[1]) / length, (b.center[0] - a.center[0]) / length];
      // In a cycle the arrows bow outwards, away from the middle.
      const mid: Pt = [(a.center[0] + b.center[0]) / 2, (a.center[1] + b.center[1]) / 2];
      const out = (mid[0] - midX) * normal[0] + (mid[1] - midY) * normal[1] >= 0 ? 1 : -1;
      const twoWay = scene.links.some((l) => l.from === link.to && l.to === link.from);
      const bends = scene.layout === "cycle" ? [22 * out, 36 * out, 8 * out] : twoWay ? [16, 30] : [0, 18, -18, 40, -40, 66, -66];

      let best: { start: Pt; control: Pt; end: Pt; cost: number } | null = null;
      for (const bend of bends) {
        const control: Pt = [mid[0] + normal[0] * bend * 2, mid[1] + normal[1] * bend * 2];
        const samples = Array.from({ length: 61 }, (_, i) => quad(a.center, control, b.center, i / 60));
        const outA = pad(a.box, 5);
        const outB = pad(b.box, 6);
        const first = samples.findIndex((p) => !inside(p, outA));
        let last = samples.length - 1;
        while (last > 0 && inside(samples[last], outB)) last--;
        if (first < 0 || last - first < 4) continue;
        const run = samples.slice(first, last + 1);
        const others = [...placed.values()].filter((p) => p !== a && p !== b).map((p) => p.box);
        const cost =
          run.filter((p) => others.some((o) => inside(p, pad(o, 3)))).length * 10 +
          run.filter((p) => p[0] < 6 || p[0] > W - 6 || p[1] < area.y1 - 4 || p[1] > area.y2 + 4).length * 20 +
          Math.abs(bend) * 0.05;
        if (best && best.cost <= cost) continue;
        const m = run[Math.floor(run.length / 2)];
        const [s, e] = [run[0], run[run.length - 1]];
        best = { start: s, end: e, control: [clamp(2 * m[0] - (s[0] + e[0]) / 2, 6, W - 6), clamp(2 * m[1] - (s[1] + e[1]) / 2, 6, H - 6)], cost };
      }
      if (!best) continue;
      const { start, control, end } = best;
      const head = arrowHead(end, control, link.marker === "thick" ? 10 : 8);
      put(
        link.step,
        pathSvg(`M ${n(start[0])} ${n(start[1])} Q ${n(control[0])} ${n(control[1])} ${n(end[0])} ${n(end[1])}${head}`, HEX[link.color], WIDTH[link.marker]),
      );
      arrows.push({ link, start, control, end });
      tracks.push(...Array.from({ length: 25 }, (_, i) => quad(start, control, end, i / 24)));
    }
    // Labels go on after every arrow is known, so no arrow runs through one.
    for (const { link, start, control, end } of arrows) {
      if (link.label) {
        const m = quad(start, control, end, 0.5);
        const label = fit(link.label, 76, 13, 2);
        const tall = label.lines.length * lineHeight(label.size);
        const options = [
          setLines(label, m[0], m[1] - tall - 5, "middle"),
          setLines(label, m[0], m[1] + 3, "middle"),
          setLines(label, m[0] + 7, m[1] - tall / 2, "start"),
          setLines(label, m[0] - 7, m[1] - tall / 2, "end"),
          setLines(label, m[0] + 7, m[1] - tall - 3, "start"),
          setLines(label, m[0] - 7, m[1] + 3, "end"),
          setLines(label, m[0] + 7, m[1] + 3, "start"),
          setLines(label, m[0] - 7, m[1] - tall - 3, "end"),
        ];
        const cost = (lines: Line[]) => {
          const box = join(lines.map((l) => l.box));
          return taken.reduce((sum, t) => sum + overlap(box, t), 0) + tracks.filter((p) => inside(p, pad(box, 1))).length * 40;
        };
        const lines = options.reduce((p, q) => (cost(q) < cost(p) ? q : p));
        // A label that would sit on other words is left out: the caption still says it.
        if (cost(lines) < 60) {
          lines.forEach((l) => put(link.step, textSvg(l, HEX.grey)));
          taken.push(...lines.map((l) => l.box));
        }
      }
    }
  }

  // The idea to fix gets its own strip, so it never lands on the drawing.
  const fixStep = scene.steps.findIndex((s) => s.fix) + 1;
  if (scene.wrong_idea && fixStep) {
    const room = W / 2 - 38;
    const strip = (text: string) => {
      const oneLine = fit(text, room, 15, 1);
      return estimateTextWidth(text, oneLine.size) <= room ? oneLine : fit(text, room, 13, 2);
    };
    const wrong = setLines(strip(scene.wrong_idea), W / 4 + 2, 258, "middle");
    const right = setLines(strip(scene.right_idea), (W * 3) / 4 - 2, 258, "middle");
    wrong.forEach((l) => put(fixStep, textSvg(l, RED)));
    for (const l of wrong) {
      const y = l.y - l.size * 0.32;
      put(fixStep, pathSvg(`M ${n(l.box.x1 - 3)} ${n(y + 3)} L ${n(l.box.x2 + 3)} ${n(y - 3)}`, RED, 2.6));
    }
    const y = wrong[0].y - 5;
    put(fixStep, pathSvg(`M ${midX - 10} ${n(y)} L ${midX + 8} ${n(y)}${arrowHead([midX + 8, y], [midX - 10, y], 7)}`, HEX.grey, 2.6));
    right.forEach((l) => put(fixStep, textSvg(l, HEX.green)));
  }

  scene.steps.forEach((step, i) => {
    const target = placed.get(step.highlight);
    const item = items.find((it) => it.id === step.highlight);
    if (!target || !item || item.step > i + 1) return;
    for (const l of target.label) {
      const y = l.y - l.size * 0.3;
      put(i + 1, pathSvg(`M ${n(l.box.x1 - 2)} ${n(y + 1)} L ${n(l.box.x2 + 2)} ${n(y - 1)}`, YELLOW, 14));
    }
  });

  for (const item of items) {
    const p = placed.get(item.id);
    if (!spots || !p || !item.label) continue;
    const around = ([x, y]: Pt, r: number): Box => ({ x1: x - r, y1: y - r, x2: x + r, y2: y + r });
    const boxes = [p.box];
    if (scene.layout === "labelled") boxes.push(around(p.center, 11));
    boxes.push(...(curves.get(item.id) ?? []).map((pt) => around(pt, 9)));
    spots.push({
      id: item.id,
      label: item.label,
      boxes: boxes.map((b) => [Math.round(b.x1), Math.round(b.y1), Math.round(b.x2), Math.round(b.y2)]),
    });
  }

  const body = scene.steps
    .map(
      (s, i) =>
        `<g data-step="${i + 1}" data-caption="${esc(s.caption)}"${s.fix ? ' data-fix="true"' : ""}>${groups[i].join("")}</g>`,
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" fill="none" class="placed">${body}</svg>`;
}
