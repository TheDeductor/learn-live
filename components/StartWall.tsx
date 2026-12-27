"use client";

import { useState, useSyncExternalStore } from "react";
import type { LangCode } from "@/lib/langs";
import { playSound } from "@/lib/sounds";
import { STRINGS } from "@/lib/strings";
import { wobble } from "@/lib/wobble";
import { Drawn, ring, useLight } from "./Classroom";
import styles from "./StartWall.module.css";

const SKY = { morning: "#cfe6ee", day: "#a9d8ee", evening: "#f6c08d", night: "#243a5e" } as const;
const GROUND = { morning: "#a9c48f", day: "#93bd7c", evening: "#a59a62", night: "#2c4a4a" } as const;
const TREE = { morning: "#5fa06a", day: "#4d9a5c", evening: "#5d7f4c", night: "#1d3f42" } as const;

/** The school ground through a barred window. The sky follows the real time of day. */
function BarredWindow() {
  const light = useLight();
  const night = light === "night";
  return (
    <svg className={styles.window} viewBox="0 0 210 200" fill="none" strokeLinecap="round" strokeLinejoin="round" focusable="false">
      <rect x="14" y="12" width="182" height="164" fill={SKY[light]} />
      {night ? (
        <>
          <path d="M152 32 A17 17 0 1 0 168 58 A14 14 0 0 1 152 32 Z" fill="#f7efcf" />
          <path d="M40 34 v5 M37.5 36.5 h5 M92 28 v4 M90 30 h4 M66 62 v4 M64 64 h4 M118 56 v4 M116 58 h4" stroke="#f7efcf" strokeWidth="1.6" />
        </>
      ) : (
        <>
          <circle cx={light === "evening" ? 150 : 156} cy={light === "evening" ? 112 : 46} r="15" fill={light === "evening" ? "#f2703d" : "#fbd65a"} />
          <path d="M34 54 C32 44 46 40 50 46 C56 36 72 42 70 52 C78 54 76 62 68 62 L38 62 C30 62 29 55 34 54 Z" fill="#fff" opacity="0.85" />
        </>
      )}
      <path d="M14 134 C60 124 150 126 196 136 L196 176 L14 176 Z" fill={GROUND[light]} />
      <path d="M66 140 C68 122 66 112 68 98 L77 98 C77 112 78 124 82 140 Z" fill={night ? "#14282e" : "#8a6240"} />
      <path d="M44 100 C28 96 30 76 46 76 C46 58 70 54 78 66 C94 58 112 72 104 86 C116 98 100 110 88 104 C76 114 52 112 44 100 Z" fill={TREE[light]} />
      {night ? (
        <>
          <path d="M150 140 V88 C150 80 164 80 164 88" stroke="#0f2027" strokeWidth="3" />
          <path d="M156 92 L172 92 L186 138 L142 138 Z" fill="#ffe9a3" opacity="0.2" />
          <circle cx="164" cy="92" r="4.5" fill="#ffe9a3" />
        </>
      ) : (
        <g className={styles.kite}>
          <path d="M120 70 L132 58 L142 72 L129 84 Z" fill="#d8453a" />
          <path d="M120 70 L142 72 M132 58 L129 84 M129 84 C124 96 134 102 126 114" stroke="#7d2a22" strokeWidth="1.4" />
        </g>
      )}
      {/* grille */}
      <path d="M44 12 V176 M74 12 V176 M136 12 V176 M166 12 V176" stroke="#4b5a63" strokeWidth="3.6" />
      <path d="M14 66 H196 M14 122 H196" stroke="#4b5a63" strokeWidth="3.6" />
      <path d="M105 12 V176" stroke="#3f7382" strokeWidth="9" />
      <path d={wobble("M 10 8 L 200 8 L 200 180 L 10 180 Z", 0.8)} stroke="#3f7382" strokeWidth="10" />
      <path d={wobble("M 4 2 L 206 2 L 206 186 L 4 186 Z", 0.8)} stroke="var(--ink)" strokeWidth="2" />
      <path d={wobble("M 1 186 L 209 186 L 209 196 L 1 196 Z", 0.8)} fill="#d9d3c0" stroke="var(--ink)" strokeWidth="2" />
    </svg>
  );
}

const never = () => () => {};
const today = () => Math.floor(Date.now() / 86_400_000);

/** What hangs on the wall beside the board before class starts: the window and the thought for the day. */
export default function StartWall({ lang }: { lang: LangCode }) {
  const t = STRINGS[lang];
  const day = useSyncExternalStore(never, today, () => 0);
  return (
    <div className={styles.row}>
      <div className={styles.windowBox} aria-hidden="true">
        <BarredWindow />
      </div>
      <div className={styles.slate}>
        <p className={styles.slateTitle}>{t.thoughtTitle}</p>
        <p className={styles.thought}>{t.thoughts[day % t.thoughts.length]}</p>
      </div>
    </div>
  );
}

/** The brass school bell. It rings when it is pressed. */
export function SchoolBell({ label }: { label: string }) {
  const [rung, setRung] = useState(0);
  return (
    <button
      type="button"
      className={styles.bell}
      data-own-sound=""
      aria-label={label}
      title={label}
      onClick={() => {
        playSound("bell");
        setRung((n) => n + 1);
      }}
    >
      <svg key={rung} className={rung ? styles.ringing : undefined} viewBox="0 0 48 52" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <path d="M24 2 V9" stroke="var(--ink)" strokeWidth="3" />
        <circle cx="24" cy="44" r="4.5" fill="#8a5a1d" stroke="var(--ink)" strokeWidth="2" />
        <Drawn d="M 24 8 C 35 8 36 19 37 27 C 38 34 41 36 43 40 L 5 40 C 7 36 10 34 11 27 C 12 19 13 8 24 8 Z" color="#e0a63a" />
        <path d="M18 15 C16 20 16 26 15 31" stroke="#fff3cf" strokeWidth="2.6" />
      </svg>
    </button>
  );
}

/** Where students leave their things. Only in the space beside a wide layout. */
export function Belongings() {
  return (
    <>
      <svg className={styles.bag} viewBox="0 0 110 170" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <Drawn d="M 4 10 L 106 9 L 106 22 L 4 23 Z" color="#b9824f" />
        <path d="M34 18 V30 C34 36 42 36 42 30 M84 18 V30 C84 36 92 36 92 30" stroke="var(--ink)" strokeWidth="3" />
        <path d={wobble("M 22 62 C 22 34 54 34 54 62", 0.6)} stroke="#7d2a22" strokeWidth="5" />
        <Drawn d="M 8 66 C 8 56 16 54 38 54 C 60 54 68 56 68 66 L 71 132 C 71 142 64 144 38 144 C 12 144 5 142 5 132 Z" color="#c2503f" />
        <Drawn d="M 14 98 L 62 97 L 63 132 L 13 133 Z" color="#e0a63a" />
        <path d="M14 108 L62 107 M38 104 V113" stroke="var(--ink)" strokeWidth="2" />
        <path d={wobble("M 88 34 C 78 50 80 62 84 74", 0.6)} stroke="#2f5f8a" strokeWidth="3" />
        <Drawn d="M 82 74 L 98 74 L 98 84 L 82 84 Z" color="#2f5f8a" />
        <Drawn d="M 78 86 C 78 84 102 84 102 86 L 102 138 C 102 144 78 144 78 138 Z" color="#7db6d6" />
      </svg>
      <svg className={styles.bat} viewBox="0 0 90 210" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        <g transform="rotate(9 45 200)">
          <Drawn d="M 39 8 C 39 4 51 4 51 8 L 51 74 L 39 74 Z" color="#2f5f8a" />
          <Drawn d="M 39 72 L 51 72 C 60 80 62 86 62 96 L 62 196 C 62 206 28 206 28 196 L 28 96 C 28 86 30 80 39 72 Z" color="#e6c48d" />
          <path d="M45 86 V198" stroke="#b9824f" strokeWidth="1.8" />
        </g>
        <Drawn d={ring(14, 194, 12)} color="#c2503f" />
        <path d="M8 186 C14 190 14 198 9 203" stroke="#fff3cf" strokeWidth="1.8" />
      </svg>
    </>
  );
}
