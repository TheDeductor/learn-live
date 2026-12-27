import { figureFor } from "./figures";
import { iconFor } from "./pictures";
import { MAX_CAPTION_CHARS } from "./svg";

/**
 * A scene says WHAT to draw: things, links and steps. It holds no board
 * coordinates. lib/layout.ts decides where everything goes.
 */

export const LAYOUTS = ["flow", "cycle", "hub", "compare", "labelled", "bars", "graph"] as const;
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
  /** graph: curve points, 0 to 100, y going up. */
  points: Pt[];
};

export type SceneLink = {
  from: string;
  to: string;
  label: string;
  step: number;
  color: SceneColor;
  marker: SceneMarker;
};

export type SceneStep = { caption: string; highlight: string; fix: boolean };

export type Scene = {
  layout: LayoutKind;
  title: string;
  x_label: string;
  y_label: string;
  items: SceneItem[];
  links: SceneLink[];
  wrong_idea: string;
  right_idea: string;
  steps: SceneStep[];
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

const text = (v: unknown, max: number) =>
  (typeof v === "string" ? v : "").replace(/[-=]+>/g, "→").replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max);
const pick = <T extends string>(v: unknown, from: readonly T[], fallback: T): T =>
  from.includes(v as T) ? (v as T) : fallback;
const whole = (v: unknown, min: number, max: number) =>
  Math.min(max, Math.max(min, Math.round(typeof v === "number" && Number.isFinite(v) ? v : min)));
function point(v: unknown): Pt | null {
  return Array.isArray(v) && v.length === 2 && v.every((k) => typeof k === "number" && k >= 0 && k <= 100)
    ? [v[0], v[1]]
    : null;
}

export type SceneOptions = { fixExpected: boolean; stepsMin: number; stepsMax: number };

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

  const figure = figureFor(raw.figure);
  const layout = figure ? "labelled" : pick(raw.layout, LAYOUTS, "flow");
  if (!figure && layout !== raw.layout) errors.push(`layout must be one of ${LAYOUTS.join(", ")}`);

  const steps: SceneStep[] = list(raw.steps).map((s) => ({
    caption: wholeSentences(text(s.caption, 600), MAX_CAPTION_CHARS),
    highlight: text(s.highlight, 25),
    fix: opts.fixExpected && s.fix === true,
  }));
  if (steps.length < opts.stepsMin || steps.length > opts.stepsMax) {
    errors.push(`steps must have ${opts.stepsMin} to ${opts.stepsMax} entries`);
  }
  if (steps.some((s) => !s.caption)) errors.push("every step needs a caption");

  const items: SceneItem[] = [];
  const ids = new Set<string>();
  for (const r of list(raw.items)) {
    const id = text(r.id, 25);
    if (!ID_RE.test(id) || ids.has(id)) {
      errors.push(`item id "${id}" must be unique, short and lower case`);
      continue;
    }
    ids.add(id);
    const parts = whole(r.parts, 0, 12);
    items.push({
      id,
      label: text(r.label, 40),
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
      filled: whole(r.filled, 0, parts),
      points: Array.isArray(r.points) ? r.points.map(point).filter((p): p is Pt => p !== null).slice(0, 12) : [],
    });
  }

  if (figure) {
    // The figure knows where its parts are. A part it does not have is left out, never guessed.
    const spots = new Map(Object.entries(figure.parts));
    const seen = new Set<string>();
    const partOf = new Map(list(raw.items).map((r) => [r.id, typeof r.part === "string" ? r.part : ""]));
    const labels = items.flatMap((it) => {
      const name = partOf.get(it.id) || it.id;
      const at = spots.get(name);
      if (!at || seen.has(name)) return [];
      seen.add(name);
      return [{ ...it, sketch: [], at }];
    });
    const whole: SceneItem = {
      id: "whole_figure", label: "", note: "", step: 1, color: "blue",
      sketch: figure.paths, at: null, parts: 0, filled: 0, points: [],
    };
    items.splice(0, items.length, whole, ...labels.slice(0, 8));
    ids.clear();
    items.forEach((it) => ids.add(it.id));
  }

  const max = layout === "labelled" ? 9 : layout === "hub" ? 7 : layout === "bars" ? 4 : 6;
  const min = layout === "bars" || layout === "graph" ? 1 : 2;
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
  if (layout === "graph" && !items.some((it) => it.points.length > 1)) {
    errors.push('graph: at least one item needs 2 or more "points"');
  }

  const links: SceneLink[] = [];
  for (const r of list(raw.links).slice(0, 8)) {
    const a = items.find((it) => it.id === r.from);
    const b = items.find((it) => it.id === r.to);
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
  const pair = opts.fixExpected ? [text(raw.wrong_idea, 30), text(raw.right_idea, 30)] : ["", ""];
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
      items,
      links,
      wrong_idea,
      right_idea,
      steps,
    },
    errors: [],
  };
}
