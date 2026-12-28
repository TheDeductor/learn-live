import { isMove, type Move } from "./subjects";
import { figureFor, mainParts, partNamed } from "./figures";
import { plotScene, type Axes } from "./formula";
import { safeEvalNumber } from "./senior/mathcheck";
import { iconFor } from "./pictures";
import { MAX_CAPTION_CHARS } from "./svg";
import type { Photo } from "./pinned";

/**
 * A scene says WHAT to draw: things, links and steps. It holds no board
 * coordinates. lib/layout.ts decides where everything goes.
 */

export const LAYOUTS = [
  "place", "labelled", "geometry", "graph", "numberline", "bars", "groups", "lines", "timeline", "table", "tree", "compare", "cycle", "hub", "flow",
] as const;
export const BACKDROPS = ["land", "water", "space", "room"] as const;
export const LEVELS = ["sky", "ground", "below"] as const;
export const SHAPES = ["polygon", "line", "arrow", "circle", "angle", "point"] as const;
export const COLORS = ["blue", "green", "orange", "purple", "grey"] as const;
export const MARKERS = ["fine", "normal", "thick"] as const;

export type LayoutKind = (typeof LAYOUTS)[number];
export type SceneColor = (typeof COLORS)[number];
export type SceneMarker = (typeof MARKERS)[number];
export type Pt = [number, number];

/** Red is kept for the heart and the plus sign in icons. The model cannot pick it. */
/** tint: light colouring with no outline. solid: a small filled spot, such as an eye. */
export type SketchPath = { d: string; marker: SceneMarker | "tint" | "solid"; color: SceneColor | "red"; fill: boolean };

export type SceneItem = {
  id: string;
  label: string;
  note: string;
  step: number;
  color: SceneColor;
  /** Paths on a 100 x 100 canvas. */
  sketch: SketchPath[];
  /** labelled: the spot on the main sketch (0 to 100) this label points at. */
  at: Pt | null;
  /** bars: equal parts, and how many are shaded. */
  parts: number;
  filled: number;
  /** graph and geometry: points, 0 to 100, y going up. */
  points: Pt[];
  /** graph: a curve with a formula, worked out by code. It has a gap where the function has one. */
  runs?: Pt[][];
  shape: (typeof SHAPES)[number];
  /** place: how far across, 0 to 100, and how high. */
  x: number;
  level: (typeof LEVELS)[number];
  /** numberline: where it stands. */
  value: number | null;
  /** groups: how many things, and how many in one row. Parts and filled shade a grid. */
  count: number;
  across: number;
  /** tree: the id of the item above. */
  parent: string;
  /** table: the words in this row. */
  cells: string[];
};

export type SceneLink = {
  from: string;
  to: string;
  label: string;
  step: number;
  color: SceneColor;
  marker: SceneMarker;
};

export type SceneStep = { caption: string; highlight: string; fix: boolean; move?: Move };

export type Scene = {
  layout: LayoutKind;
  title: string;
  x_label: string;
  y_label: string;
  /** graph: where the axes cross and their numbers, when a curve has a formula. */
  axes?: Axes;
  backdrop: (typeof BACKDROPS)[number];
  /** numberline: both ends. */
  range: Pt;
  items: SceneItem[];
  links: SceneLink[];
  wrong_idea: string;
  right_idea: string;
  steps: SceneStep[];
  /** A real photo hangs where the drawing would be. */
  photo?: { width: number; height: number };
};

const ID_RE = /^[a-z][a-z0-9_]{0,24}$/;
const MAX_SKETCH_PATHS = 16;
const ARITY: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };

/**
 * Move a path from the 100 x 100 sketch canvas to its place on the board.
 * Returns null when the path is broken or leaves the sketch canvas.
 */
export function placePath(d: string, scale: number, dx: number, dy: number): string | null {
  if (/[^MLHVCSQTAZmlhvcsqtaz0-9eE\s,.+-]/.test(d)) return null;
  const tokens = d.match(/[MLHVCSQTAZmlhvcsqtaz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens || !/^[Mm]$/.test(tokens[0])) return null;
  const out: string[] = [];
  const n = (v: number) => String(Math.round(v * 100) / 100);
  let i = 0;
  let x = 0;
  let y = 0;
  let sx = 0;
  let sy = 0;
  while (i < tokens.length) {
    let cmd = tokens[i++];
    if (!/^[A-Za-z]$/.test(cmd)) return null;
    const arity = ARITY[cmd.toUpperCase()];
    if (arity === 0) {
      out.push("Z");
      x = sx;
      y = sy;
      continue;
    }
    let first = true;
    while (first || (i < tokens.length && !/^[A-Za-z]$/.test(tokens[i]))) {
      const v = tokens.slice(i, i + arity).map(Number);
      if (v.length < arity || v.some((k) => !Number.isFinite(k))) return null;
      i += arity;
      const upper = cmd.toUpperCase();
      const rel = cmd !== upper;
      const pts: Pt[] = [];
      if (upper === "H") pts.push([rel ? x + v[0] : v[0], y]);
      else if (upper === "V") pts.push([x, rel ? y + v[0] : v[0]]);
      else {
        for (let k = upper === "A" ? 5 : 0; k < arity; k += 2) {
          pts.push([rel ? x + v[k] : v[k], rel ? y + v[k + 1] : v[k + 1]]);
        }
      }
      if (pts.some(([px, py]) => px < -2 || px > 102 || py < -2 || py > 102)) return null;
      const placed = pts.map(([px, py]) => `${n(px * scale + dx)} ${n(py * scale + dy)}`).join(" ");
      if (upper === "A") {
        out.push(`A ${n(v[0] * scale)} ${n(v[1] * scale)} ${v[2]} ${v[3] ? 1 : 0} ${v[4] ? 1 : 0} ${placed}`);
      } else {
        out.push(`${upper === "H" || upper === "V" ? "L" : upper} ${placed}`);
      }
      [x, y] = pts[pts.length - 1];
      if (upper === "M") {
        sx = x;
        sy = y;
        cmd = rel ? "l" : "L";
      }
      first = false;
    }
  }
  return out.length > 1 ? out.join(" ") : null;
}

type Raw = Record<string, unknown>;
const isRaw = (v: unknown): v is Raw => !!v && typeof v === "object" && !Array.isArray(v);
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isRaw) : []);
/** Shortens a caption without stopping in the middle of a sentence, or of a word if it is one long sentence. */
export function wholeSentences(caption: string, max: number): string {
  if (caption.length <= max) return caption;
  let kept = "";
  for (const part of caption.match(/.+?(?:[.!?।](?=\s|$)|$)/g) ?? []) {
    if ((kept + part).trimEnd().length > max) break;
    kept += part;
  }
  return kept.trim() || caption.slice(0, max).replace(/\s+\S*$/, "");
}

const clean = (v: unknown) =>
  (typeof v === "string" ? v : "").replace(/[-=]+>/g, "→").replace(/<\/?[a-z!][^>]*>?/gi, "").replace(/\s+/g, " ").trim();
/** Text that is too long ends at a whole word, never in the middle of one. */
const text = (v: unknown, max: number) => {
  const all = clean(v);
  if (all.length <= max) return all;
  const cut = all.slice(0, max);
  return (/\s/.test(all[max]) ? cut : cut.replace(/\s+\S*$/, "")).trim();
};
/** A phrase that means something else when it is cut, so it is kept whole or left out. */
const phrase = (v: unknown, max: number) => (clean(v).length <= max ? clean(v) : "");
const pick = <T extends string>(v: unknown, from: readonly T[], fallback: T): T =>
  from.includes(v as T) ? (v as T) : fallback;
const whole = (v: unknown, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(typeof v === "number" && Number.isFinite(v) ? v : min)));
function point(v: unknown): Pt | null {
  return Array.isArray(v) && v.length === 2 && v.every((k) => typeof k === "number" && k >= 0 && k <= 100)
    ? [v[0], v[1]]
    : null;
}

const BLANK = {
  sketch: [] as SketchPath[], at: null, parts: 0, filled: 0, points: [] as Pt[], shape: "point" as const, x: 50, level: "ground" as const,
  value: null, count: 0, across: 0, parent: "", cells: [] as string[],
};
const number = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && Math.abs(v) < 1e9 ? v : null);
/** How many items each layout can hold. */
const ROOM: Record<LayoutKind, [number, number]> = {
  place: [2, 8], labelled: [2, 9], geometry: [1, 9], graph: [1, 6], numberline: [1, 6], bars: [1, 4], groups: [1, 3], lines: [2, 6],
  timeline: [2, 6], table: [2, 7], tree: [3, 9], compare: [2, 6], cycle: [2, 6], hub: [2, 7], flow: [2, 6],
};

/** Shapes are scaled to fit, so their corners may be anywhere. */
const anyPoint = (v: unknown): Pt | null =>
  Array.isArray(v) && v.length === 2 && v.every((k) => typeof k === "number" && Math.abs(k) <= 1000) ? [v[0], v[1]] : null;

/** "Angle A" and "angleA" are fine names. They only have to match each other. */
const idOf = (v: unknown) => text(v, 60).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").replace(/^(?=\d)/, "n").slice(0, 25);

export type SceneOptions = { fixExpected: boolean; stepsMin: number; stepsMax: number; photo?: Photo | null; /** The student found a drawing confusing, so this one gets few labels. */ clearer?: boolean };

/** Labels on a ready figure, and on one drawn again to be clearer. */
const FIGURE_LABELS = 8;
const FEW_LABELS = 5;

/** Stands in for the photo until it is hung (lib/pinned.ts). */
const FRAME: SketchPath[] = [{ d: "M 0 0 L 100 0 L 100 100 Z", marker: "normal", color: "grey", fill: false }];

/**
 * Check a scene from the model. Small slips are repaired here; only problems
 * that change the lesson are returned as errors.
 */
export function normalizeScene(
  raw: unknown,
  opts: SceneOptions,
): { scene: Scene; errors: [] } | { scene: null; errors: string[] } {
  if (!isRaw(raw)) return { scene: null, errors: ["Reply was not a JSON object."] };
  const errors: string[] = [];

  const { photo } = opts;
  const figure = photo ? { parts: Object.fromEntries(photo.parts.map((p) => [p.label, p.at])), paths: FRAME } : figureFor(raw.figure);
  let layout = figure ? "labelled" : pick(raw.layout, LAYOUTS, "flow");
  // Labels that point nowhere are things of their own, so they stand side by side instead.
  const loose = !figure && layout === "labelled" && (list(raw.items).slice(1).some((r) => !point(r.at)) || !list(list(raw.items)[0]?.sketch).length);
  if (loose) layout = "place";
  if (!figure && !loose && layout !== raw.layout) errors.push(`layout must be one of ${LAYOUTS.join(", ")}`);

  const steps: SceneStep[] = list(raw.steps).map((s) => ({
    caption: wholeSentences(text(s.caption, 600), MAX_CAPTION_CHARS),
    highlight: idOf(s.highlight),
    fix: opts.fixExpected && s.fix === true,
    ...(isMove(s.move) && { move: s.move }),
  }));
  // One step more or less is still a good lesson. Sending it back could lose the whole drawing.
  if (steps.length < Math.max(2, opts.stepsMin - 1) || steps.length > opts.stepsMax + 1) {
    errors.push(`steps must have ${opts.stepsMin} to ${opts.stepsMax} entries`);
  }
  if (steps.some((s) => !s.caption)) errors.push("every step needs a caption");

  const items: SceneItem[] = [];
  const ids = new Set<string>();
  for (const r of list(raw.items)) {
    const id = idOf(r.id);
    if (!ID_RE.test(id) || ids.has(id)) {
      errors.push(`item id "${id}" must be unique, short and lower case`);
      continue;
    }
    ids.add(id);
    const parts = whole(r.parts, 0, 12);
    const count = whole(r.count, 0, 100);
    const cells = Array.isArray(r.cells) ? r.cells.slice(0, 4).map((c) => text(typeof c === "number" ? String(c) : c, 40)) : [];
    items.push({
      ...BLANK,
      id,
      label: text(r.label, layout === "lines" ? 80 : 40) || (layout === "table" ? (cells.find(Boolean) ?? "") : ""),
      note: text(r.note, 40),
      step: whole(r.step, 1, Math.max(1, steps.length)),
      color: pick(r.color, COLORS, "blue"),
      // The label is the surest name when it is in English.
      sketch: iconFor(r.label) ?? iconFor(r.icon) ?? list(r.sketch)
        .slice(0, MAX_SKETCH_PATHS)
        .map((p) => ({
          d: typeof p.d === "string" ? p.d.slice(0, 600) : "",
          marker: pick(p.marker, MARKERS, "normal"),
          color: pick(p.color, COLORS, pick(r.color, COLORS, "blue")),
          fill: p.fill === true,
        }))
        // One bad path should not cost the whole drawing.
        .filter((p) => placePath(p.d, 1, 0, 0) !== null),
      at: point(r.at),
      parts,
      filled: whole(r.filled, 0, layout === "groups" ? count : parts),
      points: Array.isArray(r.points) ? r.points.map(layout === "geometry" || layout === "graph" ? anyPoint : point).filter((p): p is Pt => p !== null).slice(0, 12) : [],
      shape: pick(r.shape, SHAPES, "line"),
      x: Math.min(100, Math.max(0, number(r.x) ?? (items.length * 30) % 100)),
      level: pick(r.level, LEVELS, "ground"),
      value: number(r.value),
      count,
      across: whole(r.across, 0, 20),
      parent: idOf(r.parent),
      cells,
    });
  }

  if (figure) {
    // The figure knows where its parts are. A part it does not have is left out, never guessed.
    const spots = new Map(Object.entries(figure.parts));
    const seen = new Set<string>();
    const names = Object.keys(figure.parts);
    const partOf = new Map(
      list(raw.items).map((r) => {
        const part = (typeof r.part === "string" && r.part) || idOf(r.id);
        const english = typeof r.english === "string" && r.english ? r.english : String(r.label ?? "");
        return [idOf(r.id), photo ? part : partNamed(part, english, names)];
      }),
    );
    const labels = items.flatMap((it) => {
      const name = partOf.get(it.id) || it.id;
      const at = spots.get(name);
      if (!at || seen.has(name)) return [];
      seen.add(name);
      return [{ ...it, ...(photo && { label: name }), sketch: [], at }];
    });
    const main = opts.clearer ? mainParts(raw.figure) : null;
    const kept = main ? labels.filter((it) => main.includes(partOf.get(it.id) || it.id)) : labels;
    const whole: SceneItem = {
      ...BLANK, id: "whole_figure", label: "", note: "", step: 1, color: "blue", sketch: figure.paths,
    };
    items.splice(0, items.length, whole, ...kept.slice(0, opts.clearer ? FEW_LABELS : FIGURE_LABELS));
    ids.clear();
    items.forEach((it) => ids.add(it.id));
  }

  const [min, max] = ROOM[layout];
  if (items.length < min || items.length > max) errors.push(`layout "${layout}" needs ${min} to ${max} items`);
  const main = items[0];
  if (items.some((it, i) => !it.label && !(layout === "labelled" && i === 0))) errors.push("every item needs a label");
  if (layout === "labelled" && main) {
    if (!main.sketch.length) errors.push("labelled: the first item needs a sketch of the whole thing");
    if (items.slice(1).some((it) => !it.at)) errors.push('labelled: every other item needs "at": [x, y] on the sketch');
  }
  if (layout === "bars") {
    if (items.some((it) => it.parts < 1)) errors.push('bars: every item needs "parts" of 1 or more');
    // A bar must show the fraction written beside it. One bar is one whole, so it cannot show 6/4.
    for (const { label, parts, filled } of items) {
      const [, top, bottom] = label.match(/^(\d+)\s*\/\s*(\d+)$/) ?? [];
      if (bottom && Number(top) * parts !== Number(bottom) * filled) {
        errors.push(`bars: the bar "${label}" shades ${filled} of ${parts} parts, which is not ${label}. One bar is one whole. For a number above 1 use layout "flow"`);
      }
    }
  }
  const formula = layout === "graph" ? plotScene(items, list(raw.items).map((r) => ({ id: idOf(r.id), expr: r.expr })), raw.x_range) : null;
  if (layout === "graph") {
    // A market with its curves the wrong way round teaches the opposite of the law.
    const demand = /\bdemand\b|मांग|माँग|డిమాండ్|தேவை/i;
    const supply = /\bsupply\b|आपूर्ति|पूर्ति|సరఫరా|సప్లై|அளிப்பு|வழங்கல்|விநியோக/i;
    for (const { label, points } of items) {
      const [isDemand, isSupply] = [demand.test(label), supply.test(label)];
      if (points.length < 2 || isDemand === isSupply) continue;
      const ends = [...points].sort((a, b) => a[0] - b[0]);
      const [run, rise] = [ends[ends.length - 1][0] - ends[0][0], ends[ends.length - 1][1] - ends[0][1]];
      if (run > 0 && (isDemand ? rise > 0 : rise < 0)) {
        errors.push(`graph: "${label}" slopes the wrong way. Demand goes down to the right and supply goes up to the right. Correct the points of both curves and where they meet`);
      }
    }
  }
  if (layout === "graph" && !formula) {
    // Real units, such as 3 seconds and 9 metres, are stretched to fill the axes. Zero stays at the corner.
    for (const axis of [0, 1] as const) {
      const all = items.flatMap((it) => it.points.map((p) => p[axis]));
      const [low, high] = [Math.min(0, ...all), Math.max(...all)];
      if (low >= 0 && high <= 100 && high >= 55) continue;
      for (const it of items) it.points = it.points.map((p) => { const q: Pt = [...p]; q[axis] = high > low ? ((q[axis] - low) / (high - low)) * 90 : 50; return q; });
    }
  }
  if (layout === "graph" && !formula && !items.some((it) => it.points.length > 1)) {
    errors.push('graph: no curve can be drawn. Give at least one item 2 or more "points" [x, y] from 0 to 100, or an "expr" in the letter x together with "x_range"');
  }

  if (layout === "geometry") {
    const NEED = { polygon: [3, 12], line: [2, 12], arrow: [2, 12], circle: [2, 2], angle: [3, 3], point: [1, 1] };
    for (const it of items) {
      const [least, most] = NEED[it.shape];
      if (it.points.length < least) errors.push(`geometry: ${it.shape} "${it.id}" needs "points" with ${least} or more [x, y] pairs, as in "shape": "line", "points": [[10, 10], [90, 10]]`);
      it.points = it.points.slice(0, most);
    }
  }
  const range: Pt = [number(Array.isArray(raw.range) ? raw.range[0] : null) ?? 0, number(Array.isArray(raw.range) ? raw.range[1] : null) ?? 10];
  if (layout === "numberline") {
    if (range[1] <= range[0]) errors.push('numberline: "range" must be [lowest, highest]');
    if (items.some((it) => it.value === null || it.value < range[0] || it.value > range[1])) {
      errors.push('numberline: every item needs a "value" inside "range"');
    }
  }
  if (layout === "groups") {
    // "25 shaded" with nothing shaded would teach the wrong amount.
    for (const it of items) {
      const said = it.label.match(/\d+/g) ?? [];
      if (!it.filled && said.length === 1 && Number(said[0]) < it.count && items.some((o) => o !== it && o.count === it.count)) it.filled = Number(said[0]);
    }
  }
  if (layout === "groups" && items.some((it) => it.count < 1)) errors.push('groups: every item needs a "count" of 1 to 100');
  if (layout === "timeline" && items.filter((it) => /\p{N}/u.test(it.note)).length < items.length / 2) {
    errors.push('timeline: "note" must be the date, year, day or age, with its number. If the lesson has none, use another layout');
  }
  if (layout === "table") {
    const width = items[0]?.cells.length ?? 0;
    if (width < 2) errors.push('table: every item needs "cells", 2 to 4 words or short phrases, the same number in every row');
    for (const it of items) it.cells = Array.from({ length: width }, (_, i) => it.cells[i] ?? "");
  }
  if (layout === "tree") {
    // Everything hangs from the first item. A parent that is missing, or listed later, would leave a loose end.
    items.forEach((it, i) => {
      if (i && !items.slice(0, i).some((o) => o.id === it.parent)) it.parent = items[0].id;
      if (!i) it.parent = "";
      const above = items.find((o) => o.id === it.parent);
      if (above) it.step = Math.max(it.step, above.step);
    });
  }

  const links: SceneLink[] = [];
  for (const r of list(raw.links).slice(0, 8)) {
    const a = items.find((it) => it.id === idOf(r.from));
    const b = items.find((it) => it.id === idOf(r.to));
    if (!a || !b || a === b) continue;
    links.push({
      from: a.id,
      to: b.id,
      label: text(r.label, 24),
      // An arrow cannot appear before the two things it joins.
      step: Math.max(whole(r.step, 1, Math.max(1, steps.length)), a.step, b.step),
      color: pick(r.color, COLORS, "blue"),
      marker: pick(r.marker, MARKERS, "normal"),
    });
  }

  // A jump from 0 marked (-5)^2 must land on 25.
  if (layout === "numberline") {
    for (const l of links) {
      const [from, to] = [l.from, l.to].map((id) => items.find((it) => it.id === id)!.value);
      const made = from === 0 && /[²³^]/.test(l.label) ? safeEvalNumber(l.label.replace(/²/g, "^2").replace(/³/g, "^3")) : null;
      if (made !== null && Math.abs(made - (to ?? 0)) > 1e-6) errors.push(`numberline: "${l.label}" is ${made}, but its arrow ends at ${to}. Use the same numbers everywhere`);
    }
  }

  // The same thing drawn twice ("Body cells" at both ends of a loop) is one thing the arrows come back to.
  if (layout === "flow" || layout === "cycle" || layout === "hub") {
    const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
    for (const it of [...items]) {
      const first = items.find((o) => same(o.label, it.label));
      if (!first || first === it || items.length <= 3) continue;
      items.splice(items.indexOf(it), 1);
      ids.delete(it.id);
      first.step = Math.min(first.step, it.step);
      for (const l of links) {
        if (l.from === it.id) l.from = first.id;
        if (l.to === it.id) l.to = first.id;
      }
      for (const s of steps) if (s.highlight === it.id) s.highlight = first.id;
    }
    for (let i = links.length - 1; i >= 0; i--) {
      const l = links[i];
      if (l.from === l.to || links.findIndex((o) => o.from === l.from && o.to === l.to) < i) links.splice(i, 1);
    }
  }

  // One thing with three or more arrows belongs in the middle, or the arrows cross.
  let shape = layout;
  if (layout === "flow" && items.length >= 4 && items.length <= 7) {
    const degree = (it: SceneItem) => links.filter((l) => l.from === it.id || l.to === it.id).length;
    const centre = items.reduce((a, b) => (degree(b) > degree(a) ? b : a));
    if (degree(centre) >= 3) {
      shape = "hub";
      items.splice(items.indexOf(centre), 1);
      items.unshift(centre);
    }
  }

  // Shown only as a pair. Without them the fix step still teaches through its caption.
  const pair = opts.fixExpected ? [raw.wrong_idea, raw.right_idea].map((v) => phrase(v, 44)) : ["", ""];
  const [wrong_idea, right_idea] = pair.every(Boolean) ? pair : ["", ""];
  if (opts.fixExpected) {
    if (steps.filter((s) => s.fix).length !== 1) errors.push('exactly one step needs "fix": true');
  }
  for (const s of steps) if (!ids.has(s.highlight)) s.highlight = "";

  if (errors.length) return { scene: null, errors: Array.from(new Set(errors)).slice(0, 10) };
  return {
    scene: {
      layout: shape,
      title: text(raw.title, 44),
      x_label: text(raw.x_label, 36),
      y_label: text(raw.y_label, 36),
      backdrop: loose ? "space" : pick(raw.backdrop, BACKDROPS, "land"),
      ...(formula && { axes: formula }),
      range,
      items,
      links,
      wrong_idea,
      right_idea,
      steps,
      ...(photo && { photo: { width: photo.width, height: photo.height } }),
    },
    errors: [],
  };
}
