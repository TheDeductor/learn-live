/**
 * Marker ink for model-made SVG drawings. Runs in the browser only.
 *
 * inkify() redraws ruler-straight shapes with a slightly unsteady hand.
 * playInk() draws one step stroke by stroke, with a marker following the line.
 */

const SVG_NS = "http://www.w3.org/2000/svg";
const SHAPES = "line, polyline, polygon, rect, circle, ellipse, path";
const GEOMETRY = new Set([
  "x", "y", "x1", "y1", "x2", "y2", "width", "height", "points", "cx", "cy", "r", "rx", "ry",
]);

const UNITS_PER_MS = 0.32;
const PAUSE_MS = 60;
const MAX_STEP_MS = 3600;

type Point = [number, number];

/** Repeatable noise from -1 to 1, so a drawing looks the same on every visit. */
function makeNoise(seed: number) {
  let s = (Math.abs(Math.floor(seed * 1000)) % 2147483646) + 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s / 2147483647) * 2 - 1;
  };
}

const f = (n: number) => n.toFixed(2);

/** One straight edge with a small bend. Ends stay exact so corners and arrows still meet. */
function edge([x1, y1]: Point, [x2, y2]: Point, noise: () => number): string {
  const length = Math.hypot(x2 - x1, y2 - y1);
  if (length < 12) return `L ${f(x2)} ${f(y2)}`;
  const bend = Math.min(1.6, length * 0.012);
  const nx = -(y2 - y1) / length;
  const ny = (x2 - x1) / length;
  const at = (t: number) => {
    const off = noise() * bend;
    return `${f(x1 + (x2 - x1) * t + nx * off)} ${f(y1 + (y2 - y1) * t + ny * off)}`;
  };
  return `C ${at(0.33)} ${at(0.67)} ${f(x2)} ${f(y2)}`;
}

function polygonPath(points: Point[], closed: boolean, noise: () => number): string {
  const parts = [`M ${f(points[0][0])} ${f(points[0][1])}`];
  for (let i = 1; i < points.length; i++) parts.push(edge(points[i - 1], points[i], noise));
  if (closed) parts.push(edge(points[points.length - 1], points[0], noise), "Z");
  return parts.join(" ");
}

function ovalPath(cx: number, cy: number, rx: number, ry: number, noise: () => number): string {
  const count = 8;
  const wobble = Math.min(0.012, 0.45 / Math.max(rx, ry, 1));
  const pts: Point[] = Array.from({ length: count }, (_, i) => {
    const angle = -Math.PI / 2 + (i / count) * Math.PI * 2;
    const k = 1 + noise() * wobble;
    return [cx + Math.cos(angle) * rx * k, cy + Math.sin(angle) * ry * k];
  });
  const at = (i: number) => pts[(i + count) % count];
  let d = `M ${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < count; i++) {
    const [a, b, c, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    d += ` C ${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
  }
  return `${d} Z`;
}

/** Hand-drawn path data for a basic shape, or null when the shape should stay as it is. */
export function handPath(tag: string, attr: (name: string) => string | null): string | null {
  const n = (name: string) => Number(attr(name) ?? 0);
  if (tag === "line") {
    const v = [n("x1"), n("y1"), n("x2"), n("y2")];
    if (!v.every(Number.isFinite)) return null;
    return polygonPath([[v[0], v[1]], [v[2], v[3]]], false, makeNoise(v[0] + v[1] * 3 + v[2] * 7 + v[3] * 11));
  }
  if (tag === "rect") {
    const [x, y, w, h] = [n("x"), n("y"), n("width"), n("height")];
    if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return null;
    // Rounded boxes already look soft, and squaring them would change the drawing.
    if (n("rx") > 0 || n("ry") > 0) return null;
    return polygonPath([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true, makeNoise(x + y * 3 + w * 7 + h));
  }
  if (tag === "circle" || tag === "ellipse") {
    const rx = tag === "circle" ? n("r") : n("rx");
    const ry = tag === "circle" ? n("r") : n("ry");
    const [cx, cy] = [n("cx"), n("cy")];
    if (![cx, cy, rx, ry].every(Number.isFinite) || Math.min(rx, ry) < 4) return null;
    return ovalPath(cx, cy, rx, ry, makeNoise(cx + cy * 3 + rx * 7 + ry));
  }
  if (tag === "polyline" || tag === "polygon") {
    const nums = (attr("points") ?? "").trim().split(/[\s,]+/).map(Number);
    if (nums.length < 4 || nums.length % 2 || !nums.every(Number.isFinite)) return null;
    const pts: Point[] = [];
    for (let i = 0; i < nums.length; i += 2) pts.push([nums[i], nums[i + 1]]);
    // Many short edges mean a plotted curve: leave the data exact.
    if (pts.length > 12) return null;
    return polygonPath(pts, tag === "polygon", makeNoise(nums[0] + nums[1] * 3 + nums.length));
  }
  return null;
}

export type MarkerKind = "fine" | "bullet" | "chisel" | "highlighter";

/** Which marker a stroke belongs to. The widths match the rules in lib/prompts.ts. */
export function markerKind(width: number): MarkerKind {
  if (width >= 8) return "highlighter";
  if (width >= 3.5) return "chisel";
  if (width <= 1.6) return "fine";
  return "bullet";
}

const PEN_SCALE: Record<MarkerKind, number> = { fine: 0.72, bullet: 1, chisel: 1.3, highlighter: 1.55 };

export function inkify(root: SVGSVGElement) {
  if (root.dataset.ink) return;
  root.dataset.ink = "true";
  for (const el of Array.from(root.querySelectorAll(SHAPES))) {
    if (el.closest("defs, marker")) continue;
    const d = handPath(el.tagName.toLowerCase(), (name) => el.getAttribute(name));
    if (!d) continue;
    const path = document.createElementNS(SVG_NS, "path");
    for (const a of Array.from(el.attributes)) {
      if (!GEOMETRY.has(a.name)) path.setAttribute(a.name, a.value);
    }
    path.setAttribute("d", d);
    el.replaceWith(path);
  }
  for (const el of Array.from(root.querySelectorAll<SVGElement>(SHAPES))) {
    if (el.closest("defs, marker")) continue;
    const width = parseFloat(el.getAttribute("stroke-width") ?? "");
    if (el.hasAttribute("stroke") && Number.isFinite(width)) el.dataset.marker = markerKind(width);
  }
}

type Item = {
  el: SVGGraphicsElement;
  start: number;
  duration: number;
  set: (progress: number) => void;
  tip: (progress: number) => { x: number; y: number } | null;
};

function clearInk(el: SVGGraphicsElement) {
  for (const name of ["opacity", "stroke-dasharray", "stroke-dashoffset", "fill-opacity", "marker-start", "marker-end", "clip-path"]) {
    el.style.removeProperty(name);
  }
}

function textItem(el: SVGGraphicsElement): Omit<Item, "start"> {
  const box = el.getBBox();
  return {
    el,
    duration: Math.min(700, Math.max(180, box.width * 5)),
    set(p) {
      el.style.opacity = p > 0 ? "1" : "0";
      el.style.clipPath = `inset(-30% ${f((1 - p) * 100)}% -30% -5%)`;
    },
    tip: (p) => ({ x: box.x + box.width * p, y: box.y + box.height * (0.62 + 0.14 * Math.sin(p * box.width * 0.9)) }),
  };
}

function strokeItem(el: SVGGeometryElement): Omit<Item, "start"> {
  const length = el.getTotalLength();
  const style = getComputedStyle(el);
  // Dashed lines keep their own pattern, and shapes without an outline have no stroke to follow.
  const fades = style.stroke === "none" || style.strokeDasharray !== "none" || length < 1;
  return {
    el,
    duration: fades ? 260 : Math.min(900, Math.max(140, length / UNITS_PER_MS)),
    set(p) {
      if (fades) {
        el.style.opacity = f(p);
        return;
      }
      el.style.opacity = p > 0 ? "1" : "0";
      el.style.strokeDasharray = `${length} ${length}`;
      el.style.strokeDashoffset = f(length * (1 - p));
      el.style.fillOpacity = "0";
      el.style.markerStart = "none";
      el.style.markerEnd = "none";
    },
    tip: (p) => (fades ? null : el.getPointAtLength(length * p)),
  };
}

function makePen(root: SVGSVGElement): SVGGElement {
  root.querySelector(":scope > [data-pen]")?.remove();
  const pen = document.createElementNS(SVG_NS, "g");
  pen.setAttribute("data-pen", "");
  pen.setAttribute("aria-hidden", "true");
  // Tip at 0,0. The barrel leans up and to the right, like a right-handed writer.
  pen.innerHTML =
    '<g transform="rotate(38)">' +
    '<path data-pen-ink d="M-1.6 -5 L0 0 L1.6 -5 Z"/>' +
    '<path d="M-3 -11 L-1.8 -5 H1.8 L3 -11 Z" fill="#dfe6ea"/>' +
    '<rect x="-4" y="-44" width="8" height="33" rx="1.5" fill="#fff" stroke="#9aa8b1" stroke-width=".7"/>' +
    '<rect data-pen-ink x="-4" y="-30" width="8" height="10"/>' +
    '<rect data-pen-ink x="-3.4" y="-50" width="6.8" height="7" rx="1.5"/>' +
    "</g>";
  root.append(pen);
  return pen;
}

/** Draw one group. Returns a function that finishes the drawing at once. */
export function playInk(root: SVGSVGElement, group: SVGGElement, onDone?: () => void): () => void {
  const targets = Array.from(group.querySelectorAll<SVGGraphicsElement>(`${SHAPES}, text`)).filter(
    (el) => !el.closest("defs, marker"),
  );
  if (!targets.length || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    onDone?.();
    return () => {};
  }

  const items: Item[] = [];
  let total = 0;
  for (const el of targets) {
    try {
      const item = el.tagName.toLowerCase() === "text" ? textItem(el) : strokeItem(el as SVGGeometryElement);
      items.push({ ...item, start: total });
      total += item.duration + PAUSE_MS;
    } catch {
      // A shape the browser cannot measure simply shows without being drawn.
    }
  }
  const rate = Math.max(1, total / MAX_STEP_MS);
  for (const item of items) item.set(0);

  const pen = makePen(root);
  let frame = 0;
  let next = 0;
  let startedAt = -1;
  let finished = false;

  const finish = () => {
    if (finished) return;
    finished = true;
    cancelAnimationFrame(frame);
    for (const item of items) clearInk(item.el);
    pen.remove();
  };

  const tick = (now: number) => {
    if (startedAt < 0) startedAt = now;
    const time = (now - startedAt) * rate;
    while (next < items.length && time >= items[next].start + items[next].duration) {
      clearInk(items[next].el);
      next += 1;
    }
    if (next >= items.length) {
      finish();
      onDone?.();
      return;
    }
    const item = items[next];
    const p = Math.max(0, (time - item.start) / item.duration);
    if (p > 0) {
      item.set(p);
      const tip = item.tip(p);
      pen.style.opacity = tip ? "1" : "0";
      if (tip) {
        pen.setAttribute("transform", `translate(${f(tip.x)} ${f(tip.y)})`);
        const style = getComputedStyle(item.el);
        const scale = PEN_SCALE[(item.el.dataset.marker as MarkerKind | undefined) ?? "bullet"];
        pen.firstElementChild?.setAttribute("transform", `rotate(38) scale(${scale})`);
        pen.style.color = item.el.tagName.toLowerCase() === "text" ? style.fill : style.stroke;
      }
    }
    frame = requestAnimationFrame(tick);
  };
  frame = requestAnimationFrame(tick);
  return finish;
}
