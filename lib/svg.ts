import DOMPurify from "isomorphic-dompurify";
import { JSDOM } from "jsdom";
import type { BoardStep, Drawing } from "./types";

export const SVG_TAGS = [
  "svg",
  "g",
  "path",
  "line",
  "polyline",
  "polygon",
  "rect",
  "circle",
  "ellipse",
  "text",
  "tspan",
  "title",
  "desc",
  "defs",
  "marker",
  "use",
] as const;

export const SVG_ATTRS = [
  "xmlns",
  "viewBox",
  "width",
  "height",
  "fill",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "stroke-dasharray",
  "stroke-opacity",
  "fill-opacity",
  "opacity",
  "d",
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "points",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "dx",
  "dy",
  "text-anchor",
  "dominant-baseline",
  "font-size",
  "font-weight",
  "font-style",
  "font-family",
  "letter-spacing",
  "marker-end",
  "marker-start",
  "markerWidth",
  "markerHeight",
  "refX",
  "refY",
  "orient",
  "markerUnits",
  "id",
  "class",
  "data-step",
  "data-caption",
  "data-fix",
  "data-dim",
  "data-hide",
] as const;

const TAG_SET = new Set<string>(SVG_TAGS);
const ATTR_SET = new Set<string>(SVG_ATTRS.map((a) => a.toLowerCase()));
const SVG_NS = "http://www.w3.org/2000/svg";
const ID_RE = /^[A-Za-z][A-Za-z0-9_-]{0,30}$/;

export const MAX_RAW_SVG = 60_000;
export const MAX_CAPTION_CHARS = 160;
export const MAX_TEXTS_PER_STEP = 10;

export type SvgValidation =
  | { ok: true; drawing: Drawing }
  | { ok: false; errors: string[] };

const graphemes = new Intl.Segmenter("en", { granularity: "grapheme" });
const INDIC = /[\u0900-\u0DFF]/;

type Box = { x1: number; y1: number; x2: number; y2: number };

function boxesOverlap(a: Box, b: Box, tol = 1): boolean {
  return a.x1 + tol < b.x2 && a.x2 - tol > b.x1 && a.y1 + tol < b.y2 && a.y2 - tol > b.y1;
}

function textBoxFor(el: Element, content: string, x: number, y: number, fs: number): Box {
  const width = estimateTextWidth(content, fs);
  const anchor = (el.getAttribute("text-anchor") ?? "start").trim().toLowerCase();
  const x1 = anchor === "middle" ? x - width / 2 : anchor === "end" ? x - width : x;
  return { x1, y1: y - fs * 0.85, x2: x1 + width, y2: y + fs * 0.2 };
}

function filledShapeBox(el: Element): Box | null {
  const fill = (el.getAttribute("fill") ?? "").trim().toLowerCase();
  if (!fill || fill === "none" || fill === "transparent" || fill.startsWith("url(")) return null;
  const op = el.getAttribute("fill-opacity");
  if (op !== null && Number(op) <= 0.05) return null;

  const tag = el.tagName.toLowerCase();
  const n = (name: string) => parseNumber(el.getAttribute(name));
  if (tag === "rect") {
    const x = n("x");
    const y = n("y");
    const w = n("width");
    const h = n("height");
    return [x, y, w, h].every(Number.isFinite) && w > 0 && h > 0 ? { x1: x, y1: y, x2: x + w, y2: y + h } : null;
  }
  if (tag === "circle") {
    const cx = n("cx");
    const cy = n("cy");
    const r = n("r");
    return [cx, cy, r].every(Number.isFinite) && r > 0 ? { x1: cx - r, y1: cy - r, x2: cx + r, y2: cy + r } : null;
  }
  if (tag === "ellipse") {
    const cx = n("cx");
    const cy = n("cy");
    const rx = n("rx");
    const ry = n("ry");
    return [cx, cy, rx, ry].every(Number.isFinite) && rx > 0 && ry > 0
      ? { x1: cx - rx, y1: cy - ry, x2: cx + rx, y2: cy + ry }
      : null;
  }
  return null;
}

/** Rough rendered width of one text label. Counts glyph clusters, not code points, so
 *  Indic vowel signs (which pile on one consonant) do not inflate the width. */
function estimateTextWidth(text: string, fontSize: number): number {
  const count = Array.from(graphemes.segment(text)).length;
  return (INDIC.test(text) ? 0.62 : 0.56) * fontSize * count;
}

function parseNumber(value: string | null): number {
  if (value === null) return NaN;
  const n = Number(value.trim());
  return Number.isFinite(n) ? n : NaN;
}

function fontSizeFor(el: Element): number {
  let node: Element | null = el;
  while (node) {
    const raw = node.getAttribute("font-size");
    if (raw !== null) {
      const n = parseFloat(raw);
      if (Number.isFinite(n)) return n;
    }
    node = node.parentElement;
  }
  return 14;
}

/**
 * Clean one model-made SVG with DOMPurify, then check its structure and layout.
 * Any failure returns a list of plain errors. The route sends those back to the
 * model for one repair try.
 */
export function validateSvg(raw: unknown, opts: { fixExpected: boolean }): SvgValidation {
  if (typeof raw !== "string") return { ok: false, errors: ["svg must be a string"] };
  const input = raw.trim();
  if (input.length < 100) return { ok: false, errors: ["svg is too short"] };
  if (input.length > MAX_RAW_SVG) return { ok: false, errors: ["svg is too long"] };

  const preErrors: string[] = [];
  if (/<\s*(script|foreignObject|iframe|object|embed|image|style|a)\b/i.test(input)) {
    preErrors.push("forbidden tag used (script, style, image, link, or similar)");
  }
  if (/\son[a-z]+\s*=/i.test(input)) {
    preErrors.push("event attributes like onclick are not allowed");
  }
  if (/javascript\s*:|data\s*:/i.test(input)) {
    preErrors.push("javascript: or data: links are not allowed");
  }
  if (preErrors.length) return { ok: false, errors: preErrors };

  let clean: string;
  try {
    clean = String(
      DOMPurify.sanitize(input, {
        ALLOWED_TAGS: [...SVG_TAGS],
        ALLOW_DATA_ATTR: true,
      }),
    );
  } catch {
    return { ok: false, errors: ["svg could not be cleaned"] };
  }

  const dom = new JSDOM(`<!doctype html><html><body>${clean}</body></html>`);
  const doc = dom.window.document;
  const root = doc.body.querySelector("svg");
  if (!root) return { ok: false, errors: ["svg root element is missing"] };

  const errors: string[] = [];

  const strayText = Array.from(doc.body.childNodes).some(
    (node) => node.nodeType === 3 && (node.textContent || "").trim().length > 0,
  );
  if (strayText) errors.push("return only the <svg>, with no text outside it");

  const allElements: Element[] = [root, ...Array.from(root.querySelectorAll("*"))];

  for (const el of allElements) {
    const tag = el.tagName.toLowerCase();
    if (!TAG_SET.has(tag)) errors.push(`tag <${tag}> is not allowed`);
    for (const attr of Array.from(el.attributes)) {
      const name = attr.name.toLowerCase();
      if (!ATTR_SET.has(name)) {
        errors.push(`attribute "${attr.name}" is not allowed`);
        continue;
      }
      const value = attr.value;
      if (name === "xmlns") {
        if (value !== SVG_NS) errors.push("xmlns must be the SVG namespace");
        continue;
      }
      if (/javascript\s*:|data\s*:|https?:\/\//i.test(value)) {
        errors.push(`attribute "${attr.name}" must not hold a link`);
        continue;
      }
      const refs = value.match(/url\s*\(([^)]*)\)/gi) ?? [];
      for (const ref of refs) {
        if (!/^url\s*\(\s*#[A-Za-z][\w-]*\s*\)$/i.test(ref)) {
          errors.push(`attribute "${attr.name}" must only use url(#id) inside this drawing`);
        }
      }
    }
  }

  // Frame
  const vb = (root.getAttribute("viewBox") || "")
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  let frameHeight = 300;
  if (vb.length !== 4 || vb.some((n) => !Number.isFinite(n))) {
    errors.push('viewBox must be "0 0 320 300"');
  } else {
    const [minX, minY, w, h] = vb;
    if (minX !== 0 || minY !== 0) errors.push("viewBox must start at 0 0");
    if (w !== 320) errors.push("viewBox width must be 320");
    if (h < 240 || h > 360) errors.push("viewBox height must be between 240 and 360");
    frameHeight = h;
  }

  // Ids and references
  const ids = new Set<string>();
  for (const el of Array.from(root.querySelectorAll("[id]"))) {
    const id = el.getAttribute("id") ?? "";
    if (!ID_RE.test(id)) errors.push(`id "${id}" is not valid`);
    if (ids.has(id)) errors.push(`id "${id}" is used twice`);
    ids.add(id);
  }
  for (const el of allElements) {
    for (const attr of Array.from(el.attributes)) {
      const m = attr.value.match(/url\s*\(\s*#([^)\s]+)\s*\)/i);
      if (m && !ids.has(m[1])) errors.push(`reference url(#${m[1]}) has no matching id`);
    }
  }

  // Simple shapes must stay inside the frame.
  const shapeInFrame = (el: Element): boolean => {
    const tag = el.tagName.toLowerCase();
    const eps = 1;
    const n = (name: string, dflt = 0) => parseNumber(el.getAttribute(name) ?? (el.hasAttribute(name) ? "" : String(dflt)));
    if (tag === "rect") {
      const x = n("x");
      const y = n("y");
      const w = n("width");
      const h = n("height");
      if ([x, y, w, h].some((v) => !Number.isFinite(v))) return false;
      return w > 0 && h > 0 && x >= -eps && y >= -eps && x + w <= 320 + eps && y + h <= frameHeight + eps;
    }
    if (tag === "line") {
      const vals = [n("x1"), n("y1"), n("x2"), n("y2")];
      if (vals.some((v) => !Number.isFinite(v))) return false;
      return (
        vals[0] >= -eps && vals[0] <= 320 + eps && vals[2] >= -eps && vals[2] <= 320 + eps &&
        vals[1] >= -eps && vals[1] <= frameHeight + eps && vals[3] >= -eps && vals[3] <= frameHeight + eps
      );
    }
    if (tag === "circle") {
      const cx = n("cx");
      const cy = n("cy");
      const r = n("r");
      if ([cx, cy, r].some((v) => !Number.isFinite(v)) || r < 0) return false;
      return cx - r >= -eps && cy - r >= -eps && cx + r <= 320 + eps && cy + r <= frameHeight + eps;
    }
    if (tag === "ellipse") {
      const cx = n("cx");
      const cy = n("cy");
      const rx = n("rx");
      const ry = n("ry");
      if ([cx, cy, rx, ry].some((v) => !Number.isFinite(v)) || rx < 0 || ry < 0) return false;
      return cx - rx >= -eps && cy - ry >= -eps && cx + rx <= 320 + eps && cy + ry <= frameHeight + eps;
    }
    if (tag === "polyline" || tag === "polygon") {
      const nums = (el.getAttribute("points") || "")
        .trim()
        .split(/[\s,]+/)
        .filter(Boolean)
        .map(Number);
      if (nums.length < 4 || nums.length % 2 !== 0 || nums.some((v) => !Number.isFinite(v))) return false;
      for (let i = 0; i < nums.length; i += 2) {
        if (nums[i] < -eps || nums[i] > 320 + eps || nums[i + 1] < -eps || nums[i + 1] > frameHeight + eps) {
          return false;
        }
      }
      return true;
    }
    return true;
  };

  for (const el of Array.from(root.querySelectorAll("rect, line, circle, ellipse, polyline, polygon"))) {
    if (!shapeInFrame(el)) {
      errors.push(`a <${el.tagName.toLowerCase()}> shape is outside the 320 x ${frameHeight} frame`);
    }
  }

  // Step groups: direct children of <svg>, numbered 1..N
  const allStepGroups = Array.from(root.querySelectorAll("g[data-step]"));
  const stepGroups = Array.from(root.children).filter(
    (el): el is Element => el.tagName.toLowerCase() === "g" && el.hasAttribute("data-step"),
  );
  if (allStepGroups.length !== stepGroups.length) {
    errors.push("each step <g data-step> must be a direct child of <svg>");
  }
  if (stepGroups.length < 3) errors.push("need at least 3 step groups");
  if (stepGroups.length > 7) errors.push("use at most 7 step groups");

  const steps: BoardStep[] = [];
  const stepLayouts: {
    step: number;
    hideEarlier: boolean;
    texts: { label: string; box: Box }[];
    filled: Box[];
  }[] = [];
  let fixCount = 0;

  stepGroups.forEach((g, i) => {
    const rawNum = (g.getAttribute("data-step") ?? "").trim();
    const num = /^[1-9]\d*$/.test(rawNum) ? Number(rawNum) : NaN;
    if (num !== i + 1) {
      errors.push(`data-step must count 1, 2, 3 ... with no gaps (found "${rawNum}" at position ${i + 1})`);
    }

    const caption = (g.getAttribute("data-caption") ?? "").replace(/\s+/g, " ").trim();
    if (!caption) errors.push(`step ${i + 1} needs a data-caption`);
    else if (caption.length > MAX_CAPTION_CHARS) {
      errors.push(`step ${i + 1} caption is longer than ${MAX_CAPTION_CHARS} characters`);
    }

    const isFix = g.getAttribute("data-fix") === "true";
    if (isFix) fixCount++;

    const texts = Array.from(g.querySelectorAll("text"));
    if (texts.length > MAX_TEXTS_PER_STEP) {
      errors.push(`step ${i + 1} has more than ${MAX_TEXTS_PER_STEP} text labels`);
    }

    const layoutTexts: { label: string; box: Box }[] = [];
    for (const t of texts) {
      const content = (t.textContent ?? "").trim();
      if (!content) {
        errors.push(`step ${i + 1} has an empty text label`);
        continue;
      }
      const x = parseNumber(t.getAttribute("x"));
      const y = parseNumber(t.getAttribute("y"));
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        errors.push(`step ${i + 1}: every <text> needs a number for x and y`);
        continue;
      }
      const fs = fontSizeFor(t);
      if (fs < 10 || fs > 26) {
        errors.push(`step ${i + 1}: text size ${fs} is outside 10 to 26`);
      }
      const box = textBoxFor(t, content, x, y, fs);
      const estWidth = box.x2 - box.x1;
      if (box.x1 < 2 || y < 12 || y > frameHeight - 4 || box.x2 > 320) {
        errors.push(
          `step ${i + 1}: text "${content.slice(0, 26)}" may be outside the frame (x=${x}, y=${y}, estimated width=${Math.round(estWidth)})`,
        );
      }
      layoutTexts.push({ label: content.slice(0, 20), box });
    }

    // Intra-step text overlap check
    for (let a = 0; a < layoutTexts.length; a++) {
      for (let b = a + 1; b < layoutTexts.length; b++) {
        if (boxesOverlap(layoutTexts[a].box, layoutTexts[b].box)) {
          errors.push(
            `step ${i + 1}: text "${layoutTexts[a].label}" overlaps "${layoutTexts[b].label}"; move them apart`,
          );
        }
      }
    }

    const filledBoxes: Box[] = [];
    for (const shape of Array.from(g.querySelectorAll("rect, circle, ellipse"))) {
      const b = filledShapeBox(shape);
      if (b) filledBoxes.push(b);
    }

    stepLayouts.push({
      step: i + 1,
      hideEarlier: g.getAttribute("data-hide") === "true",
      texts: layoutTexts,
      filled: filledBoxes,
    });
    steps.push({ step: i + 1, caption, fix: isFix });
  });

  // Cross-step overlap check: an unhidden earlier step's text must not be covered by a later step.
  for (let i = 0; i < stepLayouts.length; i++) {
    const earlier = stepLayouts[i];
    if (earlier.hideEarlier) continue;
    for (let j = i + 1; j < stepLayouts.length; j++) {
      const later = stepLayouts[j];
      const textHit = earlier.texts.find((et) =>
        later.texts.some((lt) => boxesOverlap(et.box, lt.box)),
      );
      if (textHit) {
        errors.push(
          `step ${earlier.step} text "${textHit.label}" overlaps step ${later.step}; use separate vertical bands or add data-hide="true" on step ${earlier.step}`,
        );
        break;
      }
      const fillHit = earlier.texts.find((et) =>
        later.filled.some((fb) => boxesOverlap(et.box, fb)),
      );
      if (fillHit) {
        errors.push(
          `step ${later.step} filled shape covers step ${earlier.step} text "${fillHit.label}"; move it or add data-hide="true" on step ${earlier.step}`,
        );
        break;
      }
    }
  }

  if (opts.fixExpected && fixCount !== 1) {
    errors.push('exactly one step group needs data-fix="true" to fix the misconception');
  }
  if (!opts.fixExpected && fixCount > 0) {
    errors.push('do not use data-fix="true" when no misconception is being fixed');
  }

  if (errors.length) {
    return { ok: false, errors: Array.from(new Set(errors)).slice(0, 12) };
  }

  return { ok: true, drawing: { svg: root.outerHTML, steps } };
}
