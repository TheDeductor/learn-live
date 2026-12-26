/**
 * Builds lib/pictures.json from OpenMoji 15.1.0 (https://openmoji.org, CC BY-SA 4.0).
 *
 *   npx tsx scripts/build-pictures.mts <folder for downloads>
 *
 * Each picture becomes marker art: the line layer turns into strokes, and the
 * colour layer turns into light tints in the six marker colours.
 */
import fs from "node:fs";
import path from "node:path";
import { JSDOM } from "jsdom";
import { placePath } from "../lib/scene";

const BASE = "https://cdn.jsdelivr.net/gh/hfg-gmuend/openmoji@15.1.0";
const OUT = path.join(import.meta.dirname, "../lib/pictures.json");
const cache = path.resolve(process.argv[2] ?? "openmoji-cache");
fs.mkdirSync(cache, { recursive: true });

/** Topics a school lesson can need. Brands, flags, faces and real people are left out. */
const KEEP = new Set([
  "animal-mammal", "animal-bird", "animal-bug", "animal-marine", "animal-reptile", "animal-amphibian",
  "plant-other", "plant-flower", "food-fruit", "food-vegetable", "food-prepared", "food-marine", "sky-weather", "place-geographic",
  "tool", "science", "medical", "household", "light-video", "money", "book-paper", "writing", "computer", "sound",
  "musical-instrument", "transport-ground", "transport-water", "transport-air", "sport", "mail", "office", "phone",
  "healthcare", "climate-environment", "technology", "gardening", "place-building", "other-object", "dishware", "body-parts", "animals-nature",
]);
const DROP = /weapon|gun|pistol|bomb|dagger|sword|crossed|cigarette|coffin|urn|casket|funeral|razor|love|hotel|ruin|moai|placard|slot|worker|explorer|doctor|nurse|gardener|HAL|protection|face$|kiss|poo|skull|middle|tooth fairy|credit|mirror ball|spaetzle|maultasche/i;
const KEEP_FACE = new Set(["tiger face", "cow face", "horse face", "dog face", "pig face", "rabbit face", "monkey face", "mouse face"]);

/** Useful pictures from groups that are otherwise left out. */
const ALSO = new Set(["cooked rice", "glass of milk", "honey pot", "hourglass not done", "alarm clock", "world map", "globe showing Asia-Australia", "teacup without handle", "ice"]);

type Meta = { hexcode: string; annotation: string; subgroups: string; skintone: string };
type Shape = [kind: "line" | "tint" | "solid", color: string, d: string];

async function get(url: string, file: string): Promise<string> {
  const at = path.join(cache, file);
  if (!fs.existsSync(at)) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${res.status} ${url}`);
    fs.writeFileSync(at, await res.text());
  }
  return fs.readFileSync(at, "utf8");
}

/** Nearest marker colour. Null for white, which is the board itself. */
function marker(hex: string): string | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex === "black" ? "grey" : null;
  const full = m[1].length === 3 ? m[1].replace(/./g, "$&$&") : m[1];
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) / 255);
  const hi = Math.max(r, g, b);
  const lo = Math.min(r, g, b);
  if (lo > 0.93) return null;
  if (hi - lo < 0.12) return "grey";
  const h = (hi === r ? ((g - b) / (hi - lo) + 6) % 6 : hi === g ? (b - r) / (hi - lo) + 2 : (r - g) / (hi - lo) + 4) * 60;
  if (h < 12 || h > 335) return "red";
  if (h < 65) return "orange";
  if (h < 175) return "green";
  if (h < 255) return "blue";
  return "purple";
}

const num = (el: Element, name: string) => Number(el.getAttribute(name) ?? 0);
const oval = (cx: number, cy: number, rx: number, ry: number) =>
  `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;

function pathOf(el: Element): string | null {
  switch (el.tagName.toLowerCase()) {
    case "path":
      return el.getAttribute("d");
    case "circle":
      return oval(num(el, "cx"), num(el, "cy"), num(el, "r"), num(el, "r"));
    case "ellipse":
      return oval(num(el, "cx"), num(el, "cy"), num(el, "rx"), num(el, "ry"));
    case "line":
      return `M ${num(el, "x1")} ${num(el, "y1")} L ${num(el, "x2")} ${num(el, "y2")}`;
    case "rect": {
      const [x, y, w, h] = [num(el, "x"), num(el, "y"), num(el, "width"), num(el, "height")];
      return `M ${x} ${y} L ${x + w} ${y} L ${x + w} ${y + h} L ${x} ${y + h} Z`;
    }
    case "polyline":
    case "polygon": {
      const pts = (el.getAttribute("points") ?? "").trim().split(/[\s,]+/);
      if (pts.length < 4) return null;
      return `M ${pts[0]} ${pts[1]} L ${pts.slice(2).join(" ")}${el.tagName.toLowerCase() === "polygon" ? " Z" : ""}`;
    }
    default:
      return null;
  }
}

const inherited = (el: Element, name: string): string | null => {
  for (let at: Element | null = el; at; at = at.parentElement) {
    const v = at.getAttribute(name);
    if (v !== null) return v;
  }
  return null;
};

/** Rough size of a path, to find the main colour. */
function spread(d: string): number {
  const n = d.match(/-?\d+\.?\d*/g)!.map(Number);
  const xs = n.filter((_, i) => i % 2 === 0);
  const ys = n.filter((_, i) => i % 2 === 1);
  return (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
}

function convert(svg: string): Shape[] | string {
  const doc = new JSDOM(svg, { contentType: "image/svg+xml" }).window.document;
  if (doc.querySelector("[transform], [style], use, clipPath, mask, linearGradient, radialGradient")) return "transform or style";
  // 72 x 72 to 100 x 100, with path data made absolute and rounded.
  const scale = (d: string) => placePath(d, 100 / 72, 0, 0)?.replace(/(\.\d)\d+/g, "$1") ?? null;

  const tints: Shape[] = [];
  let mainColor = "blue";
  let largest = 0;
  for (const el of doc.querySelectorAll("#color path, #color circle, #color ellipse, #color rect, #color polygon, #color polyline")) {
    const fill = inherited(el, "fill");
    const color = fill && fill !== "none" ? marker(fill) : null;
    const d = pathOf(el);
    if (!color || !d) continue;
    const placed = scale(d);
    if (!placed) return "path";
    if (spread(placed) > largest) {
      largest = spread(placed);
      mainColor = color;
    }
    tints.push(["tint", color, placed]);
  }

  const lines: Shape[] = [];
  for (const el of doc.querySelectorAll("#line path, #line circle, #line ellipse, #line line, #line rect, #line polygon, #line polyline")) {
    const d = pathOf(el);
    const placed = d && scale(d);
    if (!placed) return "path";
    const stroke = inherited(el, "stroke");
    if (stroke && stroke !== "none") lines.push(["line", mainColor, placed]);
    else if (inherited(el, "fill") !== "none") lines.push(["solid", mainColor, placed]);
  }
  if (!lines.length) return "no lines";
  // Outline first, then the colouring in, the way a teacher draws.
  return [...lines, ...tints];
}

const all = JSON.parse(await get(`${BASE}/data/openmoji.json`, "data.json")) as Meta[];
const wanted = all.filter(
  (m) => ALSO.has(m.annotation) || (!m.skintone && KEEP.has(m.subgroups) && (KEEP_FACE.has(m.annotation) || !DROP.test(m.annotation))),
);
const pictures: Record<string, Shape[]> = {};
const skipped: Record<string, number> = {};
const queue = [...wanted];
await Promise.all(
  Array.from({ length: 12 }, async () => {
    for (let m = queue.pop(); m; m = queue.pop()) {
      const name = m.annotation.toLowerCase().replace(/ face$/, "").replace(/[^a-z0-9]+/g, " ").trim();
      const shapes = convert(await get(`${BASE}/color/svg/${m.hexcode}.svg`, `${m.hexcode}.svg`));
      const why = typeof shapes === "string" ? shapes : JSON.stringify(shapes).length > 5200 ? "too detailed" : (shapes as Shape[]).some(([, , d]) => !placePath(d, 1, 0, 0)) ? "off canvas" : null;
      if (why) skipped[why] = (skipped[why] ?? 0) + 1;
      else if (!pictures[name] || m.annotation.endsWith(" face")) pictures[name] = shapes as Shape[];
    }
  }),
);

const names = Object.keys(pictures).sort();
fs.writeFileSync(OUT, `{\n${names.map((n) => `${JSON.stringify(n)}:${JSON.stringify(pictures[n])}`).join(",\n")}\n}\n`);
console.log(`${names.length} pictures, ${Math.round(fs.statSync(OUT).size / 1024)} KB, skipped`, skipped);
