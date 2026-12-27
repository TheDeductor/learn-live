"use client";

import { useEffect, useRef } from "react";
import styles from "./ClickInk.module.css";

/** Four short ink ticks where the mouse clicked. */
export default function ClickInk() {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onDown = (e: PointerEvent) => {
      const svg = ref.current;
      const target = e.target as Element | null;
      if (!svg || e.pointerType !== "mouse" || e.button !== 0 || calm.matches) return;
      if (target?.closest("textarea, input, select, :disabled, [data-draw-here]")) return;
      const turn = Math.random() * 40 - 20;
      svg.style.translate = `${e.clientX}px ${e.clientY}px`;
      svg.style.rotate = `${turn}deg`;
      svg.getAnimations({ subtree: true }).forEach((a) => a.cancel());
      svg.querySelectorAll("path").forEach((path, i) =>
        path.animate(
          [
            { opacity: 1, strokeDashoffset: 1 },
            { opacity: 1, strokeDashoffset: 0, offset: 0.35 },
            { opacity: 1, strokeDashoffset: 0, offset: 0.7 },
            { opacity: 0, strokeDashoffset: -1 },
          ],
          { duration: 420 + i * 25, easing: "cubic-bezier(0.2, 0.6, 0.2, 1)" },
        ),
      );
    };
    window.addEventListener("pointerdown", onDown, { passive: true });
    return () => window.removeEventListener("pointerdown", onDown);
  }, []);

  return (
    <svg ref={ref} className={styles.ink} viewBox="-30 -30 60 60" aria-hidden="true" focusable="false">
      <path pathLength="1" d="M-13 -11Q-18 -14 -22 -19" />
      <path pathLength="1" d="M13 -12Q17 -17 23 -20" />
      <path pathLength="1" d="M14 11Q20 14 23 19" />
      <path pathLength="1" d="M-13 12Q-16 18 -22 20" />
    </svg>
  );
}
