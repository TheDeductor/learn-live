"use client";

import { useSyncExternalStore } from "react";
import styles from "./WindowLight.module.css";

const never = () => () => {};

/** Classroom light that matches the time of day outside. */
function lightNow(): "morning" | "day" | "evening" | "night" {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 10) return "morning";
  if (hour >= 10 && hour < 16) return "day";
  if (hour >= 16 && hour < 19) return "evening";
  return "night";
}

/** Light on the wall. On the start screen a neem branch outside the window moves in the breeze. */
export default function WindowLight({ branch }: { branch: boolean }) {
  const light = useSyncExternalStore(never, lightNow, () => "day" as const);
  return (
    <div className={`${styles.wall} ${styles[light]}`} aria-hidden="true">
      {branch && (
        <svg className={styles.branch} viewBox="0 0 520 300" focusable="false">
          <g fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round">
            <path d="M520 20 C420 40 320 60 200 130" />
            <path d="M400 46 C360 100 330 140 320 210" />
          </g>
          <g fill="currentColor">
            {LEAVES.map(([x, y, turn]) => (
              <path key={`${x}-${y}`} d="M0 0 C14 -16 44 -18 66 0 C44 14 14 14 0 0 Z" transform={`translate(${x} ${y}) rotate(${turn})`} />
            ))}
          </g>
        </svg>
      )}
    </div>
  );
}

const LEAVES: [number, number, number][] = [
  [200, 130, 150], [232, 112, 70], [240, 108, 210], [282, 88, 62], [290, 84, 222], [336, 68, 235],
  [380, 54, 226], [430, 40, 74], [440, 38, 230], [384, 72, 24], [366, 98, 172], [352, 124, 20],
  [338, 150, 168], [328, 178, 34], [320, 210, 98],
];
