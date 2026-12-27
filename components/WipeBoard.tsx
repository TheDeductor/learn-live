"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { playSound } from "@/lib/sounds";
import styles from "./WipeBoard.module.css";

const WIPE_MS = 620;

/** Leaves a picture of the old writing on the board and rubs it off with an eraser. */
function wipe(old: HTMLElement, board: HTMLElement, top: number) {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  board.querySelector(`:scope > .${styles.layer}`)?.remove();
  const layer = document.createElement("div");
  layer.className = styles.layer;
  // Class, subject and date above stay on the board.
  layer.style.top = `${top}px`;
  layer.setAttribute("aria-hidden", "true");
  layer.inert = true;
  old.classList.add(styles.old);
  for (const el of old.querySelectorAll("[id], [name]")) {
    el.removeAttribute("id");
    el.removeAttribute("name");
  }
  const eraser = document.createElement("span");
  eraser.className = styles.eraser;
  layer.append(old, eraser);
  board.append(layer);

  const timing = { duration: WIPE_MS, easing: "cubic-bezier(0.45, 0.05, 0.4, 1)", fill: "forwards" } as const;
  old.animate([{ clipPath: "inset(0 0 0 0)" }, { clipPath: "inset(0 0 0 100%)" }], timing);
  const width = board.clientWidth;
  const moves = eraser.animate(
    [0, 0.25, 0.5, 0.75, 1].map((t, i) => ({
      transform: `translate(${width * t - 60}px, ${i % 2 ? 46 : -46}px) rotate(${i % 2 ? 6 : -6}deg)`,
    })),
    timing,
  );
  const done = () => layer.remove();
  moves.onfinish = done;
  moves.oncancel = done;
  playSound("wipe");
}

function Page({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = ref.current;
    const board = node?.parentElement;
    return () => {
      if (!node || !board) return;
      const old = node.cloneNode(true) as HTMLElement;
      const top = node.offsetTop;
      // Skipped when only React's development check ran, or the whole board went away.
      queueMicrotask(() => {
        if (!node.isConnected && board.isConnected) wipe(old, board, top);
      });
    };
  }, []);
  return (
    <div ref={ref} className={styles.page}>
      {children}
    </div>
  );
}

/** What is written on the board. When `name` changes, the old writing is rubbed off. */
export default function WipeBoard({ name, children }: { name: string; children: ReactNode }) {
  return <Page key={name}>{children}</Page>;
}
