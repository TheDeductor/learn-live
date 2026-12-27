"use client";

import { useEffect, useRef } from "react";
import type { LangCode } from "@/lib/langs";
import type { SubjectId } from "@/lib/subjects";
import { inkify, playInk } from "./ink";
import styles from "./Board.module.css";

const LABELS: Record<LangCode, [sun: string, water: string, food: string]> = {
  "hi-IN": ["धूप", "पानी", "खाना"],
  "te-IN": ["ఎండ", "నీరు", "ఆహారం"],
  "ta-IN": ["வெயில்", "தண்ணீர்", "உணவு"],
  "en-IN": ["sunlight", "water", "food"],
};

const INK = "#22303c";
const GREEN = "#2c6e4a";
const ORANGE = "#b45309";
const HIGHLIGHT = "#ffe066";

function plant([sun, water, food]: [string, string, string]): string {
  const line = `stroke="${INK}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"`;
  const leaf = `stroke="${GREEN}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"`;
  const sunny = `stroke="${ORANGE}" stroke-width="2.6"`;
  const vein = `stroke="${GREEN}" stroke-width="1.4"`;
  const arrow = `stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"`;
  const label = `font-size="19" fill="${INK}"`;
  return (
    `<svg viewBox="0 0 320 300" fill="none" aria-hidden="true">` +
    `<g data-step="1">` +
    `<circle cx="66" cy="62" r="24" ${sunny}/>` +
    `<path d="M66 28 V16 M91 38 L99 29 M101 62 H113 M91 87 L99 95 M66 97 V108 M41 87 L33 95 M31 62 H19 M41 38 L33 29" ${sunny}/>` +
    `<text x="116" y="42" ${label}>${sun}</text>` +
    `</g><g data-step="2">` +
    `<path d="M196 236 C193 205 200 180 195 142" ${leaf}/>` +
    `<path d="M195 176 C168 178 148 164 142 138 C172 134 192 148 195 176 Z" ${leaf}/>` +
    `<path d="M196 152 C199 122 220 106 250 108 C250 138 226 156 196 152 Z" ${leaf}/>` +
    `<path d="M195 176 L160 149 M182 166 L181 153 M174 160 L163 163 M196 152 L234 121 M210 141 L211 126 M219 133 L231 135" ${vein}/>` +
    `<path d="M112 238 C150 231 238 232 282 238" ${line}/>` +
    `<path d="M196 238 C190 252 178 258 170 270 M196 238 C198 254 199 262 197 278 M196 238 C204 250 214 256 224 268" ${line}/>` +
    `</g><g data-step="3">` +
    `<path d="M104 92 C116 100 126 108 136 121 M136 109 L137 122 L124 120" stroke="${ORANGE}" ${arrow}/>` +
    `<path d="M112 278 C128 284 144 283 160 277 M150 273 L161 277 L154 286" stroke="${INK}" ${arrow}/>` +
    `<text x="104" y="270" text-anchor="end" ${label}>${water}</text>` +
    `<path d="M256 120 C268 126 274 136 275 150 M267 143 L275 151 L282 142" stroke="${GREEN}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>` +
    `<text x="272" y="174" text-anchor="middle" font-size="21" fill="${GREEN}">${food}</text>` +
    `<path d="M242 170 L302 168" stroke="${HIGHLIGHT}" stroke-width="16"/>` +
    `</g></svg>`
  );
}

/** Marker pens for the sketches below. */
const pen = (d: string, color = INK, width = 2.6) =>
  `<path d="${d}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const word = (x: number, y: number, text: string, size = 20, color = INK, anchor = "middle") =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${color}" text-anchor="${anchor}">${text}</text>`;
const mark = (x1: number, x2: number, y: number) => `<path d="M${x1} ${y} L${x2} ${y - 2}" stroke="${HIGHLIGHT}" stroke-width="16"/>`;
const page = (...steps: string[]) =>
  `<svg viewBox="0 0 320 300" fill="none" aria-hidden="true">${steps.map((s, i) => `<g data-step="${i + 1}">${s}</g>`).join("")}</svg>`;

const RED = "#b8362a";
const PURPLE = "#6b35b8";

/** One small example per subject, in signs that need no translation. */
const SKETCHES: Partial<Record<SubjectId, string>> = {
  maths: page(
    pen("M84 210 L84 90 L244 210 Z") + pen("M84 194 L100 194 L100 210", RED, 1.4),
    word(66, 156, "3") + word(164, 236, "4") + word(176, 138, "5", 22, GREEN),
    word(160, 276, "3² + 4² = 5²", 24) + mark(206, 240, 270),
  ),
  physics: page(
    pen("M60 120 V84 H132 M168 84 H254 V120 M60 160 V232 H128 M192 232 H254 V160") + pen("M132 66 V102 M144 74 V94 M156 66 V102 M168 74 V94"),
    pen("M128 232 L136 218 L148 246 L160 218 L172 246 L184 218 L192 232", ORANGE, 2.6) + pen("M60 120 V160 M254 120 V160") + pen("M247 132 L254 144 L261 132", ORANGE),
    word(150, 54, "V") + word(160, 274, "R") + word(284, 146, "I") + word(156, 164, "V = I R", 26) + mark(110, 202, 158),
  ),
  chemistry: page(
    `<circle cx="160" cy="130" r="38" stroke="${RED}" stroke-width="2.6"/>` + word(160, 138, "O", 26),
    `<circle cx="98" cy="190" r="25" stroke="${INK}" stroke-width="2.6"/><circle cx="222" cy="190" r="25" stroke="${INK}" stroke-width="2.6"/>` + word(98, 197, "H", 22) + word(222, 197, "H", 22),
    pen("M130 156 L118 170 M190 156 L202 170", ORANGE, 4) + word(160, 262, "H + H + O = H₂O", 23) + mark(196, 246, 256),
  ),
  social: page(
    `<circle cx="160" cy="150" r="78" stroke="${INK}" stroke-width="2.6"/>` + pen("M82 150 C120 160 200 160 238 150 M96 106 C130 116 190 116 224 106 M96 194 C130 204 190 204 224 194 M160 72 C118 110 118 190 160 228 M160 72 C202 110 202 190 160 228", INK, 1.4),
    pen("M150 112 C164 106 182 112 184 126 C178 136 176 150 166 164 C158 150 154 136 146 128 C144 120 146 116 150 112 Z", GREEN),
    word(160, 58, "N", 22) + word(160, 260, "S", 22) + word(264, 157, "E", 22) + word(56, 157, "W", 22),
  ),
  economics: page(
    pen("M76 66 V236 H262") + word(58, 84, "₹", 22),
    pen("M96 92 C122 152 176 194 240 210", INK, 4) + pen("M98 212 C150 194 204 150 236 92", ORANGE, 4) + word(254, 220, "D") + word(250, 92, "S", 20, ORANGE),
    `<circle cx="166" cy="178" r="7" stroke="${GREEN}" stroke-width="4"/>` + pen("M166 190 V234 M78 178 H156", GREEN, 1.4),
  ),
  computer: page(
    pen("M92 62 H228 V102 H92 Z") + word(160, 90, "x = 1"),
    pen("M160 104 V128 M153 120 L160 129 L167 120") + pen("M160 130 L230 172 L160 214 L90 172 Z", PURPLE) + word(160, 179, "x &lt; 5 ?"),
    pen("M160 216 V240 M153 232 L160 241 L167 232") + word(160, 266, "x + 1", 22, GREEN) + pen("M126 260 C56 262 38 196 82 174 M69 173 L83 173 L78 186", ORANGE),
  ),
  english: page(
    word(160, 120, "The cat sat on the mat.", 25),
    pen("M92 132 C104 129 116 134 128 131", ORANGE, 4) + word(108, 168, "noun", 20, ORANGE) + pen("M134 132 C144 129 152 134 162 131", PURPLE, 4) + word(160, 168, "verb", 20, PURPLE),
    pen("M104 246 C96 226 104 208 112 200 L118 212 H138 L144 200 C152 210 158 228 150 246 C138 256 116 256 104 246 Z") + pen("M116 226 V230 M138 226 V230 M124 238 C127 241 130 241 133 238 M150 244 C178 252 186 230 174 220"),
  ),
};

/** A small drawing on the start screen that shows what the teacher does. */
export default function HeroSketch({ lang, subject }: { lang: LangCode; subject: SubjectId | null }) {
  const ref = useRef<HTMLDivElement>(null);
  const drawing = (subject && SKETCHES[subject]) || plant(LABELS[lang]);

  useEffect(() => {
    const root = ref.current?.querySelector("svg");
    if (!root) return;
    inkify(root);
    const groups = Array.from(root.querySelectorAll<SVGGElement>(":scope > g[data-step]"));
    for (const g of groups) {
      g.style.opacity = "0";
      g.setAttribute("data-current", "");
    }
    let stop = () => {};
    const draw = (i: number) => {
      if (i >= groups.length) return;
      groups[i].style.opacity = "1";
      stop = playInk(root, groups[i], () => draw(i + 1));
    };
    draw(0);
    return () => stop();
  }, [drawing]);

  return (
    <div ref={ref} className={styles.canvas} dangerouslySetInnerHTML={{ __html: drawing }} />
  );
}
