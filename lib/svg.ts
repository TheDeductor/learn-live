import createDOMPurify from "dompurify";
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
export const MAX_CAPTION_CHARS = 180;
export const MAX_TEXTS_PER_STEP = 10;

export type SvgValidation =
  | { ok: true; drawing: Drawing }
  | { ok: false; errors: string[] };

const graphemes = new Intl.Segmenter("en", { granularity: "grapheme" });
const INDIC = /[\u0900-\u0DFF]/;

type Box = { x1: number; y1: number; x2: number; y2: number };

function boxesOverlap(a: Box, b: Box, tol = 3): boolean {
  return a.x1 + tol < b.x2 && a.x2 - tol > b.x1 && a.y1 + tol < b.y2 && a.y2 - tol > b.y1;
}

function textBoxFor(el: Element, content: string, x: number, y: number, fs: number): Box {
  const width = estimateTextWidth(content, fs);
  const anchor = (el.getAttribute("text-anchor") ?? "start").trim().toLowerCase();
  const x1 = anchor === "middle" ? x - width / 2 : anchor === "end" ? x - width : x;
  return { x1, y1: y - fs * 0.85, x2: x1 + width, y2: y + fs * 0.2 };
}

/** Rough rendered width of one text label. Counts glyph clusters, not code points, so
 *  Indic vowel signs (which pile on one consonant) do not inflate the width. */
export function estimateTextWidth(text: string, fontSize: number): number {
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

function hasRawEventOrUriAttr(input: string): { hasEvent: boolean; hasBadUri: boolean } {
  let hasEvent = false;
  let hasBadUri = false;
  const tagRe = /<[a-zA-Z][^>]*>/g;
  const attrRe = /([A-Za-z_:][\w:.-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;

  for (const tagMatch of input.matchAll(tagRe)) {
    const tagText = tagMatch[0];
    for (const attrMatch of tagText.matchAll(attrRe)) {
      const name = attrMatch[1].toLowerCase();
      const val = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? "";
      if (/^on[a-z]+$/.test(name)) {
        hasEvent = true;
      }
      if (name !== "data-caption" && /(?:javascript|data)\s*:/i.test(val)) {
        hasBadUri = true;
      }
    }
  }

  return { hasEvent, hasBadUri };
}

function pathInFrame(d: string, frameWidth: number, frameHeight: number, eps = 1): boolean {
  const tokens = d.match(/[A-Za-z]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g);
  if (!tokens || tokens.length === 0) return false;

  const inBounds = (x: number, y: number) =>
    Number.isFinite(x) &&
    Number.isFinite(y) &&
    x >= -eps &&
    x <= frameWidth + eps &&
    y >= -eps &&
    y <= frameHeight + eps;

  let i = 0;
  let cmd = "";
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let sawPoint = false;

  const readNum = (): number | null => {
    const tok = tokens[i];
    if (tok === undefined || /^[A-Za-z]$/.test(tok)) return null;
    i += 1;
    const n = Number(tok);
    return Number.isFinite(n) ? n : null;
  };

  while (i < tokens.length) {
    if (/^[A-Za-z]$/.test(tokens[i])) {
      cmd = tokens[i++];
    } else if (!cmd) {
      return false;
    }

    const rel = cmd === cmd.toLowerCase();
    const upper = cmd.toUpperCase();

    if (upper === "Z") {
      cx = sx;
      cy = sy;
      continue;
    }
    if (upper === "M" || upper === "L" || upper === "T") {
      const a = readNum();
      const b = readNum();
      if (a === null || b === null) return false;
      cx = rel ? cx + a : a;
      cy = rel ? cy + b : b;
      if (!inBounds(cx, cy)) return false;
      sawPoint = true;
      if (upper === "M") {
        sx = cx;
        sy = cy;
        cmd = rel ? "l" : "L";
      }
      continue;
    }
    if (upper === "H") {
      const a = readNum();
      if (a === null) return false;
      cx = rel ? cx + a : a;
      if (!inBounds(cx, cy)) return false;
      sawPoint = true;
      continue;
    }
    if (upper === "V") {
      const a = readNum();
      if (a === null) return false;
      cy = rel ? cy + a : a;
      if (!inBounds(cx, cy)) return false;
      sawPoint = true;
      continue;
    }
    if (upper === "C") {
      const x1 = readNum();
      const y1 = readNum();
      const x2 = readNum();
      const y2 = readNum();
      const x = readNum();
      const y = readNum();
      if ([x1, y1, x2, y2, x, y].some((v) => v === null)) return false;
      const p1x = rel ? cx + x1! : x1!;
      const p1y = rel ? cy + y1! : y1!;
      const p2x = rel ? cx + x2! : x2!;
      const p2y = rel ? cy + y2! : y2!;
      cx = rel ? cx + x! : x!;
      cy = rel ? cy + y! : y!;
      if (!inBounds(p1x, p1y) || !inBounds(p2x, p2y) || !inBounds(cx, cy)) return false;
      sawPoint = true;
      continue;
    }
    if (upper === "S" || upper === "Q") {
      const x1 = readNum();
      const y1 = readNum();
      const x = readNum();
      const y = readNum();
      if ([x1, y1, x, y].some((v) => v === null)) return false;
      const p1x = rel ? cx + x1! : x1!;
      const p1y = rel ? cy + y1! : y1!;
      cx = rel ? cx + x! : x!;
      cy = rel ? cy + y! : y!;
      if (!inBounds(p1x, p1y) || !inBounds(cx, cy)) return false;
      sawPoint = true;
      continue;
    }
    if (upper === "A") {
      const vals = [readNum(), readNum(), readNum(), readNum(), readNum(), readNum(), readNum()];
      if (vals.some((v) => v === null)) return false;
      cx = rel ? cx + vals[5]! : vals[5]!;
      cy = rel ? cy + vals[6]! : vals[6]!;
      if (!inBounds(cx, cy)) return false;
      sawPoint = true;
      continue;
    }
    return false;
  }

  return sawPoint;
}

type TextSegment = { label: string; x: number; y: number; fs: number; box: Box };

function textSegmentsFor(t: Element, baseX: number, baseY: number, baseFs: number): TextSegment[] {
  const tspans = Array.from(t.children).filter((el) => el.tagName.toLowerCase() === "tspan");
  // Raised and lowered numbers (lib/mathtext.ts) stay in the line, so the line is measured as one.
  const inline = tspans.every((el) => !el.hasAttribute("x") && !el.hasAttribute("y") && !el.hasAttribute("dx") && Math.abs(parseNumber(el.getAttribute("dy") ?? "0")) < baseFs * 0.7);
  if (inline) {
    const content = (t.textContent ?? "").trim();
    if (!content) return [];
    return [
      {
        label: content.slice(0, 26),
        x: baseX,
        y: baseY,
        fs: baseFs,
        box: textBoxFor(t, content, baseX, baseY, baseFs),
      },
    ];
  }

  const segments: TextSegment[] = [];
  let curX = baseX;
  let curY = baseY;

  for (const child of Array.from(t.childNodes)) {
    if (child.nodeType === 3) {
      const content = (child.textContent ?? "").trim();
      if (!content) continue;
      segments.push({
        label: content.slice(0, 26),
        x: curX,
        y: curY,
        fs: baseFs,
        box: textBoxFor(t, content, curX, curY, baseFs),
      });
      continue;
    }
    if (child.nodeType === 1) {
      const el = child as Element;
      if (el.tagName.toLowerCase() !== "tspan") continue;
      const content = (el.textContent ?? "").trim();
      const rawX = el.getAttribute("x");
      const rawY = el.getAttribute("y");
      const rawDx = el.getAttribute("dx");
      const rawDy = el.getAttribute("dy");
      if (rawX !== null && Number.isFinite(parseNumber(rawX))) curX = parseNumber(rawX);
      if (rawY !== null && Number.isFinite(parseNumber(rawY))) curY = parseNumber(rawY);
      if (rawDx !== null && Number.isFinite(parseNumber(rawDx))) curX += parseNumber(rawDx);
      if (rawDy !== null && Number.isFinite(parseNumber(rawDy))) curY += parseNumber(rawDy);
      if (!content) continue;
      const fs = fontSizeFor(el);
      const anchorEl = el.hasAttribute("text-anchor") ? el : t;
      segments.push({
        label: content.slice(0, 26),
        x: curX,
        y: curY,
        fs,
        box: textBoxFor(anchorEl, content, curX, curY, fs),
      });
    }
  }

  return segments;
}

let purify: ReturnType<typeof createDOMPurify> | null = null;
const purifier = () => (purify ??= createDOMPurify(new JSDOM("").window));

/**
 * Clean one model-made SVG with DOMPurify, then check its structure and layout.
 * Any failure returns a list of plain errors. The route sends those back to the
 * model for one repair try.
 */
export function validateSvg(raw: unknown, opts: { fixExpected: boolean; maxTexts?: number; width?: number }): SvgValidation {
  const frameWidth = opts.width ?? 320;
  if (typeof raw !== "string") return { ok: false, errors: ["svg must be a string"] };
  const input = raw.trim();
  if (input.length < 100) return { ok: false, errors: ["svg is too short"] };
  if (input.length > MAX_RAW_SVG) return { ok: false, errors: ["svg is too long"] };

  const preErrors: string[] = [];
  if (/<\s*(script|foreignObject|iframe|object|embed|image|style|a|use)\b/i.test(input)) {
    preErrors.push("forbidden tag used (script, style, image, link, use, or similar)");
  }
  const { hasEvent, hasBadUri } = hasRawEventOrUriAttr(input);
  if (hasEvent) {
    preErrors.push("event attributes like onclick are not allowed");
  }
  if (hasBadUri) {
    preErrors.push("javascript: or data: links are not allowed");
  }
  if (preErrors.length) return { ok: false, errors: preErrors };

  let clean: string;
  let dom: JSDOM;
  try {
    clean = String(
      // Broken half-characters can crash this parser (GHSA-wp8c-jm64-5g84), so they are repaired first.
      purifier().sanitize(input.replace(/\p{Surrogate}/gu, "\uFFFD"), {
        ALLOWED_TAGS: [...SVG_TAGS],
        ALLOW_DATA_ATTR: true,
      }),
    );
    dom = new JSDOM(`<!doctype html><html><body>${clean}</body></html>`);
  } catch {
    return { ok: false, errors: ["svg could not be cleaned"] };
  }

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
      const badUri =
        name === "data-caption"
          ? /javascript\s*:|https?:\/\//i.test(value)
          : /javascript\s*:|data\s*:|https?:\/\//i.test(value);
      if (badUri) {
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
    errors.push(`viewBox must be "0 0 ${frameWidth} 300"`);
  } else {
    const [minX, minY, w, h] = vb;
    if (minX !== 0 || minY !== 0) errors.push("viewBox must start at 0 0");
    if (w !== frameWidth) errors.push(`viewBox width must be ${frameWidth}`);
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
      for (const m of attr.value.matchAll(/url\s*\(\s*#([^)\s]+)\s*\)/gi)) {
        if (!ids.has(m[1])) errors.push(`reference url(#${m[1]}) has no matching id`);
      }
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
      return w > 0 && h > 0 && x >= -eps && y >= -eps && x + w <= frameWidth + eps && y + h <= frameHeight + eps;
    }
    if (tag === "line") {
      const vals = [n("x1"), n("y1"), n("x2"), n("y2")];
      if (vals.some((v) => !Number.isFinite(v))) return false;
      return (
        vals[0] >= -eps && vals[0] <= frameWidth + eps && vals[2] >= -eps && vals[2] <= frameWidth + eps &&
        vals[1] >= -eps && vals[1] <= frameHeight + eps && vals[3] >= -eps && vals[3] <= frameHeight + eps
      );
    }
    if (tag === "circle") {
      const cx = n("cx");
      const cy = n("cy");
      const r = n("r");
      if ([cx, cy, r].some((v) => !Number.isFinite(v)) || r < 0) return false;
      return cx - r >= -eps && cy - r >= -eps && cx + r <= frameWidth + eps && cy + r <= frameHeight + eps;
    }
    if (tag === "ellipse") {
      const cx = n("cx");
      const cy = n("cy");
      const rx = n("rx");
      const ry = n("ry");
      if ([cx, cy, rx, ry].some((v) => !Number.isFinite(v)) || rx < 0 || ry < 0) return false;
      return cx - rx >= -eps && cy - ry >= -eps && cx + rx <= frameWidth + eps && cy + ry <= frameHeight + eps;
    }
    if (tag === "polyline" || tag === "polygon") {
      const nums = (el.getAttribute("points") || "")
        .trim()
        .split(/[\s,]+/)
        .filter(Boolean)
        .map(Number);
      if (nums.length < 4 || nums.length % 2 !== 0 || nums.some((v) => !Number.isFinite(v))) return false;
      for (let i = 0; i < nums.length; i += 2) {
        if (nums[i] < -eps || nums[i] > frameWidth + eps || nums[i + 1] < -eps || nums[i + 1] > frameHeight + eps) {
          return false;
        }
      }
      return true;
    }
    if (tag === "path") {
      const d = (el.getAttribute("d") ?? "").trim();
      if (!d) return false;
      return pathInFrame(d, frameWidth, frameHeight, eps);
    }
    return true;
  };

  for (const el of Array.from(root.querySelectorAll("rect, line, circle, ellipse, polyline, polygon, path"))) {
    if (!shapeInFrame(el)) {
      errors.push(`a <${el.tagName.toLowerCase()}> shape is outside the ${frameWidth} x ${frameHeight} frame`);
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
    const maxTexts = opts.maxTexts ?? MAX_TEXTS_PER_STEP;
    if (texts.length > maxTexts) {
      errors.push(`step ${i + 1} has more than ${maxTexts} text labels`);
    }

    const stepCircles = Array.from(g.querySelectorAll("circle"))
      .map((c) => ({
        cx: parseNumber(c.getAttribute("cx")),
        cy: parseNumber(c.getAttribute("cy")),
        r: parseNumber(c.getAttribute("r")),
      }))
      .filter((c) => Number.isFinite(c.cx) && Number.isFinite(c.cy) && Number.isFinite(c.r) && c.r > 0);

    const layoutTexts: { owner: number; label: string; box: Box }[] = [];
    texts.forEach((t, textIndex) => {
      const content = (t.textContent ?? "").trim();
      if (!content) {
        errors.push(`step ${i + 1} has an empty text label`);
        return;
      }
      const x = parseNumber(t.getAttribute("x"));
      const y = parseNumber(t.getAttribute("y"));
      if (!Number.isFinite(x) || !Number.isFinite(y)) {
        errors.push(`step ${i + 1}: every <text> needs a number for x and y`);
        return;
      }
      const fs = fontSizeFor(t);
      const segments = textSegmentsFor(t, x, y, fs);
      for (const seg of segments) {
        if (seg.fs < 10 || seg.fs > 26) {
          errors.push(`step ${i + 1}: text size ${seg.fs} is outside 10 to 26`);
        }
        const estWidth = seg.box.x2 - seg.box.x1;
        if (seg.box.x1 < 2 || seg.y < 12 || seg.y > frameHeight - 4 || seg.box.x2 > frameWidth) {
          errors.push(
            `step ${i + 1}: text "${seg.label}" may be outside the frame (x=${seg.x}, y=${seg.y}, estimated width=${Math.round(estWidth)})`,
          );
        }
        for (const c of stepCircles) {
          const dist = Math.hypot(seg.x - c.cx, seg.y - c.cy);
          if (dist < c.r && Math.abs(seg.y - c.cy) <= c.r * 0.5 && estWidth > c.r * 2 + 4) {
            errors.push(
              `step ${i + 1}: text "${seg.label}" overflows circle (r=${c.r}); make the circle larger or put the label outside`,
            );
          }
        }
        layoutTexts.push({ owner: textIndex, label: seg.label.slice(0, 20), box: seg.box });
      }
    });

    // Intra-step text overlap check across distinct <text> elements. Cross-step overlaps
    // are safely auto-hidden by Board.tsx at runtime using real browser getBBox().
    for (let a = 0; a < layoutTexts.length; a++) {
      for (let b = a + 1; b < layoutTexts.length; b++) {
        if (layoutTexts[a].owner === layoutTexts[b].owner) continue;
        if (boxesOverlap(layoutTexts[a].box, layoutTexts[b].box)) {
          errors.push(
            `step ${i + 1}: text "${layoutTexts[a].label}" overlaps "${layoutTexts[b].label}"; move them apart`,
          );
        }
      }
    }

    steps.push({ step: i + 1, caption, fix: isFix });
  });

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
