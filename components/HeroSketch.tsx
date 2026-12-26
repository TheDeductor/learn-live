"use client";

import { useEffect, useRef } from "react";
import type { LangCode } from "@/lib/langs";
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

function sketch([sun, water, food]: [string, string, string]): string {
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

/** A small drawing on the start screen that shows what the teacher does. */
export default function HeroSketch({ lang }: { lang: LangCode }) {
  const ref = useRef<HTMLDivElement>(null);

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
  }, [lang]);

  return (
    <div ref={ref} className={styles.canvas} dangerouslySetInnerHTML={{ __html: sketch(LABELS[lang]) }} />
  );
}
