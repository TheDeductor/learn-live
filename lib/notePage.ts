import { langInfo, type LangCode } from "./langs";
import { mathSvg } from "./mathtext";
import type { Strings } from "./strings";

/**
 * Draws the student's notes as one picture: the finished drawing, what the teacher said, and what to remember.
 * Runs in the browser. The page is an SVG with its fonts inside, so it looks the same when shared or printed.
 */

export type NoteSection = {
  /** The name of the part, in a lesson that has several. */
  title?: string;
  /** The drawing as it stands on the board. Null for a lesson in words. */
  board: SVGSVGElement | null;
  /** Who took the photo on the board. */
  photo?: string;
  steps: string[];
};

export type Notes = {
  t: Strings;
  lang: LangCode;
  title: string;
  /** "Class 7", "Science", "27 December 2026" */
  facts: string[];
  /** One drawing with its steps. A lesson in parts has several. */
  sections: NoteSection[];
  remember: string;
  /** A wrong idea the lesson put right. */
  fixed: { before: string; now: string } | null;
  score: string | null;
  site: string;
};

export const PAGE_WIDTH = 900;
const EDGE = 58;
const WIDE = PAGE_WIDTH - EDGE * 2;
const INK = "#1c2733";
const BLUE = "#1a45b0";
const RED = "#c02718";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** Breaks text into lines no wider than `width`. A single long word keeps its own line. */
export function wrapText(text: string, width: number, measure: (s: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const word of text.trim().split(/\s+/)) {
    const longer = line ? `${line} ${word}` : word;
    if (line && measure(longer) > width) {
      lines.push(line);
      line = word;
    } else line = longer;
  }
  return line ? [...lines, line] : lines;
}

/** The page's own font files, for the letters used, as CSS that works inside a picture. */
async function fontCss(families: string[], text: string): Promise<string> {
  const codes = new Set(Array.from(text, (c) => c.codePointAt(0) ?? 0));
  const covers = (range: string) =>
    !range ||
    range.split(",").some((part) => {
      const [from, to = from] = part.trim().replace(/^U\+/i, "").split("-");
      const low = parseInt(from.replace(/\?/g, "0"), 16);
      const high = parseInt(to.replace(/\?/g, "F"), 16);
      return [...codes].some((c) => c >= low && c <= high);
    });
  const faces: CSSFontFaceRule[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    try {
      for (const rule of Array.from(sheet.cssRules)) if (rule instanceof CSSFontFaceRule) faces.push(rule);
    } catch {
      // A sheet from an extension cannot be read.
    }
  }
  const css = await Promise.all(
    faces
      .filter((f) => families.includes(f.style.getPropertyValue("font-family").replace(/["']/g, "")) && covers(f.style.getPropertyValue("unicode-range")))
      .map(async (f) => {
        const url = f.style.getPropertyValue("src").match(/url\(["']?([^"')]+)/)?.[1];
        if (!url) return "";
        const data = await asData(new URL(url, f.parentStyleSheet?.href ?? location.href).href);
        return `@font-face{font-family:${f.style.getPropertyValue("font-family")};font-weight:${f.style.getPropertyValue("font-weight") || "400"};src:url(${data})}`;
      }),
  );
  return css.join("");
}

/** Colours are named by CSS variables on the page. A picture needs the real ones. */
function plainColours(markup: string): string {
  const root = getComputedStyle(document.documentElement);
  return markup.replace(/var\((--[\w-]+)\)/g, (_, name: string) => root.getPropertyValue(name).trim() || INK);
}

const asData = async (url: string) => {
  const res = await fetch(url);
  if (!res.ok) throw new Error("no photo");
  const blob = await res.blob();
  return new Promise<string>((done, fail) => {
    const reader = new FileReader();
    reader.onload = () => done(String(reader.result));
    reader.onerror = () => fail(reader.error);
    reader.readAsDataURL(blob);
  });
};

/** A picture file cannot load other files, so the photo goes inside it. */
async function withPhotos(markup: string): Promise<string> {
  const href = /<image\b[^>]*?\bhref="([^"]+)"/.exec(markup)?.[1];
  if (!href || href.startsWith("data:")) return markup;
  const data = await asData(href.replace(/&amp;/g, "&")).catch(() => "");
  return data ? markup.replace(href, () => data) : markup.replace(/<image\b[^>]*?(?:\/>|><\/image>)/, "");
}

function boardMarkup(board: SVGSVGElement, hand: string, top: number): { markup: string; height: number } {
  const copy = board.cloneNode(true) as SVGSVGElement;
  // The page's stylesheet turns the drawing's ink into marker colours. A picture has no stylesheet, so they are written in.
  const shapes = "path, line, circle, ellipse, rect, polyline, polygon, text, tspan";
  const from = board.querySelectorAll(shapes);
  copy.querySelectorAll(shapes).forEach((el, i) => {
    const look = getComputedStyle(from[i]);
    if (!el.hasAttribute("data-overlay")) {
      if (!look.fill.startsWith("url")) el.setAttribute("fill", look.fill);
      if (!look.stroke.startsWith("url")) el.setAttribute("stroke", look.stroke);
      // Labels have a white edge that must lie under the letters, not over them.
      if (el.tagName === "text" || el.tagName === "tspan") {
        el.setAttribute("paint-order", "stroke");
        el.setAttribute("stroke-width", look.strokeWidth);
        el.setAttribute("stroke-linejoin", "round");
      }
    }
  });
  copy.querySelectorAll('[data-overlay], [data-pen], [data-marker="highlighter"]').forEach((el) => el.remove());
  const placed = board.classList.contains("placed");
  for (const g of Array.from(copy.querySelectorAll<SVGGElement>(":scope > g[data-step]"))) {
    const shown = placed || g.style.opacity !== "0";
    g.removeAttribute("style");
    if (!shown) g.remove();
  }
  copy.querySelectorAll("path, line, circle").forEach((el) => {
    (el as SVGElement).style.removeProperty("stroke-dasharray");
    (el as SVGElement).style.removeProperty("stroke-dashoffset");
    (el as SVGElement).style.removeProperty("visibility");
  });
  copy.querySelectorAll("text").forEach((el) => {
    el.setAttribute("font-family", hand);
    el.removeAttribute("data-said");
  });
  const [, , w, h] = (copy.getAttribute("viewBox") ?? "0 0 320 300").split(/\s+/).map(Number);
  const scale = Math.min(WIDE / w, 520 / h);
  const [width, height] = [w * scale, h * scale];
  copy.setAttribute("x", String((PAGE_WIDTH - width) / 2));
  copy.setAttribute("y", String(top));
  copy.setAttribute("width", String(width));
  copy.setAttribute("height", String(height));
  copy.removeAttribute("class");
  copy.removeAttribute("style");
  return { markup: new XMLSerializer().serializeToString(copy), height };
}

export async function notesSvg(n: Notes): Promise<{ svg: string; height: number }> {
  const root = getComputedStyle(document.documentElement);
  const stack = (names: string[]) => names.map((v) => root.getPropertyValue(v).trim()).filter(Boolean).join(", ");
  const hand = `${stack(["--font-hand", "--font-telugu", "--font-tamil"])}, cursive`;
  const ui = `${stack(["--font-ui", "--font-ui-devanagari", "--font-ui-telugu", "--font-ui-tamil"])}, sans-serif`;
  const { t } = n;

  const all = [n.title, ...n.facts, ...n.sections.flatMap((s) => [s.title, ...s.steps, s.photo, s.board?.textContent]), n.remember, n.fixed?.before, n.fixed?.now, n.score, n.site, t.app, t.teacherSaid, t.remember, t.firstThought, t.nowKnow].join(" ");
  // One family at a time: a stand-in font that this computer lacks must not stop the real ones.
  const families = `${hand},${ui}`.split(",").map((f) => f.trim().replace(/["']/g, ""));
  await Promise.allSettled(families.flatMap((f) => ["400", "700"].map((weight) => document.fonts.load(`${weight} 24px "${f}"`, all))));
  const pen = document.createElement("canvas").getContext("2d");
  if (!pen) throw new Error("no canvas");
  const wrap = (text: string, size: number, width: number, font = hand) =>
    wrapText(text, width, (s) => {
      pen.font = `${size}px ${font}`;
      return pen.measureText(s).width;
    });

  const out: string[] = [];
  let y = 0;
  const write = (lines: string[], x: number, size: number, gap: number, look = `fill="${INK}"`, font = hand) => {
    for (const line of lines) {
      y += gap;
      out.push(`<text x="${x}" y="${y.toFixed(1)}" font-size="${size}" font-family="${esc(font)}" ${look}>${mathSvg(line, size)}</text>`);
    }
  };
  /** A note with uneven corners. The text is measured first, so the paper always fits it. */
  const paper = (x: number, width: number, title: string, text: string, fill: string, ink: string) => {
    const lines = wrap(text, 23, width - 44);
    const from = y;
    const height = 58 + lines.length * 32;
    out.push(`<path d="M${x + 4} ${from + 2}L${x + width - 2} ${from}L${x + width} ${from + height - 3}L${x} ${from + height}Z" fill="${fill}"/>`);
    y = from + 4;
    write([title], x + 22, 19, 28, `fill="${ink}" font-weight="700"`, ui);
    write(lines, x + 22, 23, 32);
    y = from + height;
  };

  // Heading.
  y = 40;
  write([t.app], EDGE, 21, 24, `fill="${INK}" font-weight="700"`, ui);
  out.push(`<text x="${PAGE_WIDTH - EDGE}" y="${y}" text-anchor="end" font-size="18" font-family="${esc(ui)}" fill="#4d5c69">${esc(n.facts.join("   "))}</text>`);
  y += 14;
  out.push(`<path d="M${EDGE} ${y}Q${PAGE_WIDTH / 2} ${y - 4} ${PAGE_WIDTH - EDGE} ${y + 1}" fill="none" stroke="${INK}" stroke-width="2"/>`);
  y += 14;
  const title = wrap(n.title, 36, WIDE);
  write(title, EDGE, 36, 46);
  pen.font = `36px ${hand}`;
  const under = pen.measureText(title[title.length - 1] ?? "").width / 320;
  y += 12;
  out.push(`<path d="M${EDGE} ${y}C${EDGE + 90 * under} ${y - 7} ${EDGE + 190 * under} ${y + 4} ${EDGE + 320 * under} ${y - 3}" fill="none" stroke="${RED}" stroke-width="4" stroke-linecap="round"/>`);
  y += 22;

  for (const [at, part] of n.sections.entries()) {
    if (part.title) {
      if (at) y += 14;
      write(wrap(`${at + 1}. ${part.title}`, 28, WIDE), EDGE, 28, 38, `fill="${BLUE}"`);
      y += 14;
    }
    if (part.board) {
      const drawn = boardMarkup(part.board, hand, y);
      out.push(await withPhotos(drawn.markup));
      y += drawn.height + 16;
      if (part.photo) out.push(`<text x="${PAGE_WIDTH - EDGE}" y="${y}" text-anchor="end" font-size="14" font-family="${esc(ui)}" fill="#4d5c69">${esc(part.photo)}</text>`);
    }

    y += 6;
    if (!part.title) write([t.teacherSaid], EDGE, 20, 26, `fill="${BLUE}" font-weight="700"`, ui);
    y += 4;
    part.steps.forEach((step, i) => {
      const lines = wrap(step, 24, WIDE - 40);
      const from = y;
      out.push(`<text x="${EDGE}" y="${from + 33}" font-size="24" font-family="${esc(hand)}" fill="${BLUE}">${i + 1}.</text>`);
      write(lines, EDGE + 40, 24, 33);
      y += 3;
    });
    y += 22;
  }

  if (n.fixed) {
    const half = (WIDE - 24) / 2;
    const from = y;
    paper(EDGE, half, t.firstThought, n.fixed.before, "#fdeae7", RED);
    const left = y;
    y = from;
    paper(EDGE + half + 24, half, t.nowKnow, n.fixed.now, "#e2f3ea", "#0c6b41");
    y = Math.max(left, y) + 24;
  }
  paper(EDGE, WIDE, t.remember, n.remember, "#ffec9f", "#6b4a00");
  y += 40;
  out.push(
    `<text x="${EDGE}" y="${y}" font-size="17" font-family="${esc(ui)}" fill="#4d5c69">${esc(n.score ?? "")}</text>`,
    `<text x="${PAGE_WIDTH - EDGE}" y="${y}" text-anchor="end" font-size="17" font-family="${esc(ui)}" fill="#4d5c69">${esc(n.site)}</text>`,
  );
  const height = Math.ceil(y + 48);

  const css = await fontCss(families, all);
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" lang="${langInfo(n.lang).code}" width="${PAGE_WIDTH}" height="${height}" viewBox="0 0 ${PAGE_WIDTH} ${height}">` +
    `<style>${css}text{white-space:pre}</style>` +
    // The board: a grey frame with dark corners, as in the lesson.
    `<rect width="${PAGE_WIDTH}" height="${height}" fill="#b4c0c7"/><rect x="12" y="12" width="${PAGE_WIDTH - 24}" height="${height - 24}" rx="6" fill="#fff" stroke="#7f8f99" stroke-width="2"/>` +
    [[0, 0], [PAGE_WIDTH - 34, 0], [0, height - 34], [PAGE_WIDTH - 34, height - 34]].map(([x, top]) => `<rect x="${x}" y="${top}" width="34" height="34" rx="7" fill="#4a5a66"/>`).join("") +
    `<rect x="14" y="14" width="${PAGE_WIDTH - 28}" height="${height - 28}" rx="5" fill="#fff"/>` +
    plainColours(out.join("")) +
    "</svg>";
  return { svg, height };
}

/** The page as a PNG, twice its size so it stays sharp when someone zooms in. */
export async function notesPicture(n: Notes): Promise<Blob> {
  const { svg, height } = await notesSvg(n);
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    // Fonts inside a picture can arrive a moment after the picture itself.
    await new Promise((done) => setTimeout(done, 120));
    const canvas = document.createElement("canvas");
    canvas.width = PAGE_WIDTH * 2;
    canvas.height = height * 2;
    const pen = canvas.getContext("2d");
    if (!pen) throw new Error("no canvas");
    pen.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error("no picture"))), "image/png"));
  } finally {
    URL.revokeObjectURL(url);
  }
}
