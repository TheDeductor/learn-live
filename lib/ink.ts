import { mathSvg } from "./mathtext";
import { placePath, type Pt, type SceneColor, type SceneMarker, type SketchPath } from "./scene";
import { estimateTextWidth as roughWidth } from "./svg";

/** The pens: how a word, a line, a picture or an arrow head becomes board SVG. */

/** Wrapped labels use one <text> per line, so a full board holds more than raw SVG may. */
export const MAX_SCENE_TEXTS = 30;

/** Phone boards are nearly square. Laptops have a wide board, so they get their own arrangement. */
export const TALL_W = 320;
export const WIDE_W = 440;
export const H = 300;
export const MARGIN = 14;

export const HEX: Record<SceneColor, string> = {
  blue: "#22303c",
  green: "#2c6e4a",
  orange: "#b45309",
  purple: "#6b35b8",
  grey: "#55616c",
};
export const RED = "#b8362a";
export const YELLOW = "#ffe066";
export const WIDTH: Record<SceneMarker, number> = { fine: 1.4, normal: 2.6, thick: 4 };

/** The handwriting fonts for Indian scripts run wider than the general estimate (measured in the browser). */
export const scriptWidth = (text: string) =>
  /[\u0B80-\u0BFF\u0C00-\u0C7F]/.test(text) ? 1.5 : /[\u0900-\u097F]/.test(text) ? 1.25 : 1;
export const estimateTextWidth = (text: string, size: number) => roughWidth(text, size) * scriptWidth(text);

export type Box = { x1: number; y1: number; x2: number; y2: number };
export type Align = "start" | "middle" | "end";
export type Line = { text: string; x: number; y: number; size: number; box: Box };
export type Placed = { center: Pt; box: Box; label: Line[] };

export const n = (v: number) => String(Math.round(v * 10) / 10);
export const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
export const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), Math.max(lo, hi));
export const join = (boxes: Box[]): Box => ({
  x1: Math.min(...boxes.map((b) => b.x1)),
  y1: Math.min(...boxes.map((b) => b.y1)),
  x2: Math.max(...boxes.map((b) => b.x2)),
  y2: Math.max(...boxes.map((b) => b.y2)),
});
export const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1)) * Math.max(0, Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1));
export const pad = (b: Box, p: number): Box => ({ x1: b.x1 - p, y1: b.y1 - p, x2: b.x2 + p, y2: b.y2 + p });
export const inside = ([x, y]: Pt, b: Box) => x > b.x1 && x < b.x2 && y > b.y1 && y < b.y2;

export function wrap(text: string, width: number, size: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const last = lines[lines.length - 1];
    if (last !== undefined && estimateTextWidth(`${last} ${word}`, size) <= width) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}

/** Largest size, from `size` down to 11, that fits the width in `maxLines` lines. */
export function fit(text: string, width: number, size: number, maxLines: number): { lines: string[]; size: number } {
  for (let s = size; s >= 11; s--) {
    const lines = wrap(text, width, s);
    if (lines.length <= maxLines && lines.every((l) => estimateTextWidth(l, s) <= width)) return { lines, size: s };
  }
  // What is left after a cut must not end in half a bracket: "Image (real," becomes "Image".
  const kept = wrap(text, width, 11).slice(0, maxLines).join("\n");
  const open = kept.lastIndexOf("(");
  const whole = open > 0 && !kept.includes(")", open) ? kept.slice(0, open) : kept;
  return { lines: whole.replace(/[\s,;:=(]+$/, "").split("\n"), size: 11 };
}

export const lineHeight = (size: number) => size * 1.28;

export function placeLines(W: number, fitted: { lines: string[]; size: number }, x: number, top: number, align: Align): Line[] {
  const { size } = fitted;
  return fitted.lines.map((text, i) => {
    const width = Math.min(estimateTextWidth(text, size), W - 8);
    const left = clamp(align === "middle" ? x - width / 2 : align === "end" ? x - width : x, 4, W - 4 - width);
    const y = top + size + i * lineHeight(size);
    return { text, x: left + width / 2, y, size, box: { x1: left, y1: y - size * 0.85, x2: left + width, y2: y + size * 0.25 } };
  });
}

export const textSvg = (l: Line, color: string) =>
  `<text x="${n(l.x)}" y="${n(l.y)}" font-size="${l.size}" text-anchor="middle" fill="${color}">${mathSvg(l.text, l.size)}</text>`;
/** Starts exactly at the left edge, so that lines of writing line up. */
export const leftTextSvg = (l: Line, color: string) =>
  `<text x="${n(l.box.x1)}" y="${n(l.y)}" font-size="${l.size}" text-anchor="start" fill="${color}">${mathSvg(l.text, l.size)}</text>`;
export const pathSvg = (d: string, color: string, width: number, extra = "") =>
  `<path d="${d}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;

export function sketchSvg(sketch: SketchPath[], x: number, y: number, size: number): string[] {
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
export function arrowHead(tip: Pt, from: Pt, size: number): string {
  const angle = Math.atan2(tip[1] - from[1], tip[0] - from[0]);
  const wing = (turn: number) =>
    `${n(tip[0] - Math.cos(angle + turn) * size)} ${n(tip[1] - Math.sin(angle + turn) * size)}`;
  return ` M ${wing(0.5)} L ${n(tip[0])} ${n(tip[1])} L ${wing(-0.5)}`;
}

export const quad = (a: Pt, c: Pt, b: Pt, t: number): Pt => [
  (1 - t) ** 2 * a[0] + 2 * (1 - t) * t * c[0] + t * t * b[0],
  (1 - t) ** 2 * a[1] + 2 * (1 - t) * t * c[1] + t * t * b[1],
];

