/**
 * Marker ink for model-made SVG drawings. Runs in the browser only.
 *
 * inkify() redraws every clean shape with an unsteady hand (lib/wobble.ts).
 * playInk() draws one step stroke by stroke, with a marker following the line.
 */

import { pressure, scribbleIn, wobble } from "@/lib/wobble";

const SVG_NS = "http://www.w3.org/2000/svg";
const SHAPES = "line, polyline, polygon, rect, circle, ellipse, path";
const GEOMETRY = new Set([
  "x", "y", "x1", "y1", "x2", "y2", "width", "height", "points", "cx", "cy", "r", "rx", "ry",
]);

const UNITS_PER_MS = 0.32;
const PAUSE_MS = 60;
const MAX_STEP_MS = 3600;

type Point = [number, number];

const f = (n: number) => n.toFixed(2);

const through = (points: Point[], closed: boolean) =>
  points.map(([x, y], i) => `${i ? "L" : "M"} ${f(x)} ${f(y)}`).join(" ") + (closed ? " Z" : "");

/** The outline of a basic shape as a path, or null when it is not one. */
export function shapePath(tag: string, attr: (name: string) => string | null): string | null {
  const n = (name: string) => Number(attr(name) ?? 0);
  if (tag === "path") return attr("d");
  if (tag === "line") {
    const v = [n("x1"), n("y1"), n("x2"), n("y2")];
    return v.every(Number.isFinite) ? through([[v[0], v[1]], [v[2], v[3]]], false) : null;
  }
  if (tag === "rect") {
    const [x, y, w, h] = [n("x"), n("y"), n("width"), n("height")];
    if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return null;
    const r = Math.min(Math.max(n("rx"), n("ry"), 0) || 0, w / 2, h / 2);
    if (!r) return through([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true);
    const [right, foot] = [x + w, y + h];
    return (
      `M ${f(x + r)} ${f(y)} L ${f(right - r)} ${f(y)} Q ${f(right)} ${f(y)} ${f(right)} ${f(y + r)} L ${f(right)} ${f(foot - r)} ` +
      `Q ${f(right)} ${f(foot)} ${f(right - r)} ${f(foot)} L ${f(x + r)} ${f(foot)} Q ${f(x)} ${f(foot)} ${f(x)} ${f(foot - r)} L ${f(x)} ${f(y + r)} Q ${f(x)} ${f(y)} ${f(x + r)} ${f(y)} Z`
    );
  }
  if (tag === "circle" || tag === "ellipse") {
    const rx = tag === "circle" ? n("r") : n("rx");
    const ry = tag === "circle" ? n("r") : n("ry");
    const [cx, cy] = [n("cx"), n("cy")];
    if (![cx, cy, rx, ry].every(Number.isFinite) || Math.min(rx, ry) < 4) return null;
    return `M ${f(cx)} ${f(cy - ry)} A ${f(rx)} ${f(ry)} 0 0 1 ${f(cx)} ${f(cy + ry)} A ${f(rx)} ${f(ry)} 0 0 1 ${f(cx)} ${f(cy - ry)} Z`;
  }
  if (tag === "polyline" || tag === "polygon") {
    const nums = (attr("points") ?? "").trim().split(/[\s,]+/).map(Number);
    if (nums.length < 4 || nums.length % 2 || !nums.every(Number.isFinite)) return null;
    return through(Array.from({ length: nums.length / 2 }, (_, i) => [nums[i * 2], nums[i * 2 + 1]] as Point), tag === "polygon");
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
    if (el.closest("defs, marker, [data-pin], .exact")) continue;
    const clean = shapePath(el.tagName.toLowerCase(), (name) => el.getAttribute(name));
    if (!clean) continue;
    const d = wobble(clean);
    if (el.tagName.toLowerCase() === "path") {
      el.setAttribute("d", d);
      continue;
    }
    const path = document.createElementNS(SVG_NS, "path");
    for (const a of Array.from(el.attributes)) {
      if (!GEOMETRY.has(a.name)) path.setAttribute(a.name, a.value);
    }
    path.setAttribute("d", d);
    el.replaceWith(path);
  }
  for (const el of Array.from(root.querySelectorAll<SVGElement>(SHAPES))) {
    if (el.classList.contains("halo")) {
      // The white edge under an arrow on a photo appears with its arrow.
      const arrow = el.nextElementSibling;
      if (arrow) halos.set(arrow, el);
      continue;
    }
    if (el.closest("defs, marker, [data-pin], .exact")) continue;
    const width = parseFloat(el.getAttribute("stroke-width") ?? "");
    if (el.hasAttribute("stroke") && Number.isFinite(width)) el.dataset.marker = markerKind(width);
    if (el.tagName.toLowerCase() === "path") {
      colourIn(el);
      pressDown(el, width);
    }
  }
}

const halos = new WeakMap<Element, SVGElement>();

/** The extra ink of each stroke, kept back until that stroke has been drawn. */
const pressed = new WeakMap<Element, SVGGElement>();

/** Lets a line swell and darken a little where the hand presses. */
function pressDown(el: SVGElement, width: number) {
  const color = el.getAttribute("stroke") ?? "none";
  if (color === "none" || !(width >= 1.2 && width < 8) || el.hasAttribute("stroke-dasharray")) return;
  const d = pressure(el.getAttribute("d") ?? "", width);
  if (!d) return;
  const group = document.createElementNS(SVG_NS, "g");
  group.setAttribute("data-pressed", "");
  for (const [fill, opacity] of [[color, "1"], ["#0b1630", "0.2"]]) {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", d);
    path.setAttribute("fill", fill);
    path.setAttribute("fill-opacity", opacity);
    group.append(path);
  }
  el.after(group);
  pressed.set(el, group);
}

/** Swaps a flat tint for marker scribble: one pass all over, then a second, looser one that leaves darker bands. */
function colourIn(el: SVGElement) {
  const fill = el.getAttribute("fill") ?? "none";
  const opacity = Number(el.getAttribute("fill-opacity") ?? 1);
  if (fill === "none" || opacity > 0.35) return;
  const d = el.getAttribute("d") ?? "";
  const passes = [
    [3.1, 128, 3.5, opacity * 1.7],
    [7.5, 141, 3.8, opacity],
  ] as const;
  const scribbles = passes.map(([gap, angle, width, strength]) => {
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", scribbleIn(d, gap, angle));
    path.setAttribute("stroke", fill);
    path.setAttribute("stroke-width", String(width));
    path.setAttribute("stroke-opacity", strength.toFixed(2));
    path.setAttribute("stroke-linecap", "round");
    path.setAttribute("stroke-linejoin", "round");
    path.setAttribute("fill", "none");
    return path;
  });
  if (!scribbles[0].getAttribute("d")) return;
  el.setAttribute("fill-opacity", (opacity * 0.5).toFixed(3));
  el.after(...scribbles.filter((p) => p.getAttribute("d")));
}

type Item = {
  el: SVGGraphicsElement;
  start: number;
  duration: number;
  set: (progress: number) => void;
  tip: (progress: number) => { x: number; y: number } | null;
};

function clearInk(el: SVGGraphicsElement) {
  pressed.get(el)?.style.removeProperty("opacity");
  halos.get(el)?.style.removeProperty("opacity");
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
    (el) => !el.closest("defs, marker, [data-pressed], [data-pin], .halo"),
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
  for (const item of items) {
    item.set(0);
    pressed.get(item.el)?.style.setProperty("opacity", "0");
    halos.get(item.el)?.style.setProperty("opacity", "0");
  }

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
