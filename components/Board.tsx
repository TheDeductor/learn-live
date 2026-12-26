"use client";

import { useEffect, useRef } from "react";
import type { BoardStep } from "@/lib/types";
import styles from "./Board.module.css";

export type BoardDrawing =
  | { kind: "svg"; svg: string; steps: BoardStep[] }
  | { kind: "text"; captions: string[] };

type Props = {
  drawing: BoardDrawing;
  step: number;
};

/**
 * Shows the notebook page. For an SVG drawing, only steps up to the current
 * step are visible: past and current steps stay, future steps are hidden.
 * data-dim="true" fades an earlier step; data-hide="true" hides it.
 */
export default function Board({ drawing, step }: Props) {
  const pageRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (drawing.kind !== "svg") return;
    const root = pageRef.current?.querySelector("svg");
    if (!root) return;
    const groups = Array.from(root.children).filter(
      (el): el is SVGGElement => el.tagName.toLowerCase() === "g" && el.hasAttribute("data-step"),
    );
    for (const g of groups) {
      const n = Number(g.getAttribute("data-step"));
      let opacity = 1;
      if (n > step) opacity = 0;
      else if (n < step && g.getAttribute("data-hide") === "true") opacity = 0;
      else if (n < step && g.getAttribute("data-dim") === "true") opacity = 0.25;
      g.style.opacity = String(opacity);
      g.style.transition = "opacity var(--speed) var(--ease)";
    }
  }, [drawing, step]);

  if (drawing.kind === "text") {
    const total = drawing.captions.length;
    const caption = drawing.captions[Math.min(Math.max(step, 1), total) - 1] ?? "";
    return (
      <div className={styles.wrap}>
        <div className={styles.page}>
          <p className={styles.textTitle}>My sketch failed. Here is the idea in words.</p>
          <p className={styles.textCaption} aria-live="polite">
            {caption}
          </p>
        </div>
      </div>
    );
  }

  const total = drawing.steps.length;
  const current = drawing.steps[Math.min(Math.max(step, 1), total) - 1];

  return (
    <div className={styles.wrap}>
      <div className={styles.page}>
        <div
          ref={pageRef}
          className={styles.canvas}
          dangerouslySetInnerHTML={{ __html: drawing.svg }}
        />
      </div>
      <div
        className={current?.fix ? `${styles.captionBar} ${styles.captionFix}` : styles.captionBar}
        aria-live="polite"
      >
        <span className={styles.captionLabel}>Teacher says</span>
        <p className={styles.caption}>{current?.caption ?? ""}</p>
      </div>
    </div>
  );
}
