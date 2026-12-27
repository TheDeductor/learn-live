"use client";

import { useEffect, useRef } from "react";
import { inkify, playInk } from "./ink";
import styles from "./Board.module.css";

/** One small picture, drawn by hand on the board. */
export default function Sketch({ svg, className }: { svg: string; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current?.querySelector("svg");
    const group = root?.querySelector("g");
    if (!root || !group) return;
    inkify(root);
    return playInk(root, group);
  }, [svg]);
  return <div ref={ref} className={`${styles.canvas} ${className ?? ""}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />;
}
