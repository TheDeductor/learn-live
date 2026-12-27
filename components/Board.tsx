"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";
import type { LangCode } from "@/lib/langs";
import type { BoardStep } from "@/lib/types";
import { labelsForWord } from "@/lib/voice";
import Handwriting from "./Handwriting";
import { inkify, playInk } from "./ink";
import styles from "./Board.module.css";

export type BoardDrawing =
  | { kind: "svg"; svg: string; wide?: string; steps: BoardStep[] }
  | { kind: "text"; captions: string[] };

type Props = {
  drawing: BoardDrawing;
  step: number;
  lang?: LangCode;
  /** Word of the caption being spoken, or null. */
  now?: number | null;
  /** The key word is not marked while a question is being asked: it could give the answer away. */
  plain?: boolean;
  /** Change this to draw the current step again. */
  replay?: number;
};

const WIDE_BOARD = "(min-width: 901px)";
function watchWidth(changed: () => void) {
  const query = window.matchMedia(WIDE_BOARD);
  query.addEventListener("change", changed);
  return () => query.removeEventListener("change", changed);
}

const TEXT_FALLBACK_TITLE: Record<LangCode, string> = {
  "en-IN": "My sketch failed. Here is the idea in words.",
  "hi-IN": "चित्र नहीं बन पाया। आइए इसे शब्दों में समझते हैं।",
  "te-IN": "బొమ్మ గీయడం కుదరలేదు. దీనిని మాటల్లో చూద్దాం.",
  "ta-IN": "படம் வரைய முடியவில்லை. இதை வார்த்தைகளில் பார்ப்போம்.",
};

type Box = { x1: number; y1: number; x2: number; y2: number };

const FILLED_SHAPE_SELECTOR = "rect, circle, ellipse, polygon, path";

function safeBBox(el: SVGGraphicsElement): Box | null {
  try {
    const r = el.getBBox();
    if (!Number.isFinite(r.width) || !Number.isFinite(r.height) || (r.width === 0 && r.height === 0)) {
      return null;
    }
    return { x1: r.x, y1: r.y, x2: r.x + r.width, y2: r.y + r.height };
  } catch {
    return null;
  }
}

function boxesOverlap(a: Box, b: Box, pad = 0): boolean {
  return a.x1 - pad < b.x2 && a.x2 + pad > b.x1 && a.y1 - pad < b.y2 && a.y2 + pad > b.y1;
}

function overlapArea(a: Box, b: Box): number {
  const w = Math.min(a.x2, b.x2) - Math.max(a.x1, b.x1);
  const h = Math.min(a.y2, b.y2) - Math.max(a.y1, b.y1);
  return w > 0 && h > 0 ? w * h : 0;
}

function isOpaqueFill(el: Element): boolean {
  const fill = (el.getAttribute("fill") ?? "").trim().toLowerCase();
  if (!fill || fill === "none" || fill === "transparent") return false;
  const opacity = el.getAttribute("fill-opacity");
  if (opacity !== null && Number(opacity) <= 0.05) return false;
  return true;
}

function groupMetrics(g: SVGGElement) {
  const box = safeBBox(g);
  const textBoxes: Box[] = [];
  for (const t of Array.from(g.querySelectorAll("text"))) {
    const b = safeBBox(t);
    if (b) textBoxes.push(b);
  }
  const filledBoxes: Box[] = [];
  for (const shape of Array.from(g.querySelectorAll(FILLED_SHAPE_SELECTOR))) {
    if (!isOpaqueFill(shape) || shape.closest("[data-pressed]")) continue;
    const b = safeBBox(shape as SVGGraphicsElement);
    if (b) filledBoxes.push(b);
  }
  return { box, textBoxes, filledBoxes, coverBoxes: [...textBoxes, ...filledBoxes] };
}

function earlierCollidesWithLater(
  earlier: ReturnType<typeof groupMetrics>,
  later: ReturnType<typeof groupMetrics>,
): boolean {
  // Hide if any earlier text collides with later text or a later opaque filled shape.
  for (const tb of earlier.textBoxes) {
    for (const cb of later.coverBoxes) {
      if (boxesOverlap(tb, cb, 1)) return true;
    }
  }
  // Hide only if a later OPAQUE filled shape covers most of the earlier group
  // (do NOT hide just because hollow rays/arrows surround a central circle).
  if (earlier.box) {
    const area = (earlier.box.x2 - earlier.box.x1) * (earlier.box.y2 - earlier.box.y1);
    if (area > 0) {
      for (const fb of later.filledBoxes) {
        if (overlapArea(earlier.box, fb) / area > 0.5) return true;
      }
    }
  }
  return false;
}

/** Zooms in on what is drawn, counting every step, so a small diagram fills the board and never moves. */
function fillBoard(root: SVGSVGElement) {
  const boxes = Array.from(root.querySelectorAll<SVGGElement>(":scope > g[data-step]"), safeBBox).filter((b): b is Box => b !== null);
  if (!boxes.length) return;
  const pad = 9;
  const x1 = Math.min(...boxes.map((b) => b.x1)) - pad;
  const y1 = Math.min(...boxes.map((b) => b.y1)) - pad;
  const w = Math.max(...boxes.map((b) => b.x2)) + pad - x1;
  const h = Math.max(...boxes.map((b) => b.y2)) + pad - y1;
  // A tiny drawing is not blown up without limit.
  const width = Math.max(w, 260);
  const height = Math.max(h, 170);
  root.setAttribute("viewBox", [x1 - (width - w) / 2, y1 - (height - h) / 2, width, height].map((n) => n.toFixed(1)).join(" "));
  root.parentElement?.parentElement?.style.setProperty("--shape", (width / height).toFixed(3));
}

/**
 * Shows the drawing on the whiteboard. For an SVG drawing, steps up to the current step stay
 * visible when they sit in separate areas; any earlier step whose text or box
 * collides with a later visible step is automatically hidden so layers never
 * stack into unreadable overlap.
 */
export default function Board({ drawing, step, lang = "en-IN", now = null, plain = false, replay = 0 }: Props) {
  const pageRef = useRef<HTMLDivElement>(null);
  const roomy = useSyncExternalStore(watchWidth, () => window.matchMedia(WIDE_BOARD).matches, () => false);
  const wide = roomy && drawing.kind === "svg" && Boolean(drawing.wide);

  useEffect(() => {
    if (drawing.kind !== "svg") return;
    const root = pageRef.current?.querySelector("svg");
    if (!root) return;

    inkify(root);
    fillBoard(root);

    let cancelled = false;
    const applyLayout = () => {
      if (cancelled) return;
      const groups = Array.from(root.children)
        .filter((el): el is SVGGElement => el.tagName.toLowerCase() === "g" && el.hasAttribute("data-step"))
        .sort((a, b) => Number(a.getAttribute("data-step")) - Number(b.getAttribute("data-step")));

      // Scenes are laid out without overlaps (lib/layout.ts), so nothing needs hiding.
      const placed = root.classList.contains("placed");
      const keptLater: ReturnType<typeof groupMetrics>[] = [];
      const opacities = new Map<SVGGElement, number>();

      for (let i = groups.length - 1; i >= 0; i--) {
        const g = groups[i];
        const n = Number(g.getAttribute("data-step"));
        if (n > step) {
          opacities.set(g, 0);
          continue;
        }
        if (n === step) {
          opacities.set(g, 1);
          keptLater.push(groupMetrics(g));
          continue;
        }
        if (g.getAttribute("data-hide") === "true") {
          opacities.set(g, 0);
          continue;
        }
        const metrics = groupMetrics(g);
        const collides = !placed && keptLater.some((later) => earlierCollidesWithLater(metrics, later));
        if (collides) {
          opacities.set(g, 0);
          continue;
        }
        opacities.set(g, g.getAttribute("data-dim") === "true" ? 0.25 : 1);
        keptLater.push(metrics);
      }

      for (const g of groups) {
        const opacity = opacities.get(g) ?? 0;
        g.style.opacity = String(opacity);
        g.toggleAttribute("data-current", g.getAttribute("data-step") === String(step));
        g.style.pointerEvents = opacity === 0 ? "none" : "auto";
        g.style.transition = "opacity var(--speed) var(--ease)";
      }
    };

    applyLayout();
    const current = root.querySelector<SVGGElement>(`:scope > g[data-step="${step}"]`);
    const finishInk = current ? playInk(root, current) : null;
    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(() => {
        if (cancelled) return;
        fillBoard(root);
        applyLayout();
      });
    }

    return () => {
      cancelled = true;
      finishInk?.();
    };
  }, [drawing, step, replay, wide]);

  // A label lights up as the teacher says it.
  useEffect(() => {
    if (drawing.kind !== "svg" || now === null) return;
    const root = pageRef.current?.querySelector("svg");
    if (!root) return;
    const caption = drawing.steps[step - 1]?.caption ?? "";
    const labels = Array.from(root.querySelectorAll<SVGTextElement>(":scope > g[data-step] text")).filter(
      (el) => Number(el.closest("g[data-step]")?.getAttribute("data-step")) <= step,
    );
    const said = labelsForWord(caption, now, labels.map((el) => el.textContent ?? "")).map((i) => labels[i]);
    for (const el of said) el.setAttribute("data-said", "");
    return () => {
      for (const el of said) el.removeAttribute("data-said");
    };
  }, [drawing, step, now, wide]);

  if (drawing.kind === "text") {
    const total = drawing.captions.length;
    const caption = drawing.captions[Math.min(Math.max(step, 1), total) - 1] ?? "";
    return (
      <div className={styles.wrap}>
        <div className={styles.textPage}>
          <p className={styles.textTitle}>{TEXT_FALLBACK_TITLE[lang]}</p>
          <p className={styles.textCaption} aria-live="polite">
            <Handwriting text={caption} now={now} />
          </p>
        </div>
      </div>
    );
  }

  const total = drawing.steps.length;
  const current = drawing.steps[Math.min(Math.max(step, 1), total) - 1];

  return (
    <div className={styles.wrap}>
      <div className={styles.surface}>
        <div
          ref={pageRef}
          className={plain ? `${styles.canvas} ${styles.plain}` : styles.canvas}
          dangerouslySetInnerHTML={{ __html: (wide && drawing.wide) || drawing.svg }}
        />
      </div>
      <div
        className={current?.fix ? `${styles.captionBar} ${styles.captionFix}` : styles.captionBar}
        aria-live="polite"
      >
        <p className={styles.caption}><Handwriting text={current?.caption ?? ""} now={now} /></p>
      </div>
    </div>
  );
}
