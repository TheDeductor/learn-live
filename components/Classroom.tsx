"use client";

import { useSyncExternalStore } from "react";
import type { LangCode } from "@/lib/langs";
import { STRINGS, type Strings } from "@/lib/strings";
import { scribbleIn, wobble } from "@/lib/wobble";
import styles from "./Classroom.module.css";

const never = () => () => {};

/** Light from the window that matches the time of day outside. */
function lightNow(): "morning" | "day" | "evening" | "night" {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 10) return "morning";
  if (hour >= 10 && hour < 16) return "day";
  if (hour >= 16 && hour < 19) return "evening";
  return "night";
}

export const useLight = () => useSyncExternalStore(never, lightNow, () => "day" as const);

const INK = "var(--ink)";
export const ring = (x: number, y: number, r: number) => `M ${x} ${y - r} A ${r} ${r} 0 0 1 ${x} ${y + r} A ${r} ${r} 0 0 1 ${x} ${y - r} Z`;

/** A shape coloured in by hand and then outlined. */
export function Drawn({ d, color, line = INK, size = 0.9, width = 2.2 }: { d: string; color?: string; line?: string; size?: number; width?: number }) {
  return (
    <>
      {color && <path d={scribbleIn(d, 3.4, 130)} stroke={color} strokeWidth="4" />}
      <path d={wobble(d, size)} stroke={line} strokeWidth={width} />
    </>
  );
}

const PLANETS: [x: number, y: number, r: number, color: string][] = [
  [72, 70, 6, "#b9a48c"], [118, 92, 9, "#e3b25c"], [62, 122, 10, "#4f8fc9"], [122, 146, 8, "#cf6a45"],
  [66, 184, 19, "#d9a679"], [128, 220, 14, "#e2c57f"], [62, 250, 11, "#8cc7cf"], [116, 276, 11, "#5273c4"],
];

/** Charts pinned up beside the board. There is only room for them on a wide screen. */
function SolarChart({ t }: { t: Strings }) {
  return (
    <svg className={`${styles.chart} ${styles.chartLeft}`} viewBox="0 0 180 316" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="8" width="176" height="304" fill="#fbf6e6" />
      <text x="90" y="38" textAnchor="middle" fontSize="19" fontWeight="700" fill={INK}>{t.solarTitle}</text>
      <Drawn d="M 8 58 C 34 100 36 220 8 300" color="#f0b429" line="#c77d12" />
      {PLANETS.map(([x, y, r, color], i) => (
        <g key={i}>
          <Drawn d={ring(x, y, r)} color={color} width={1.8} />
          {i === 5 && <path d={wobble("M 106 226 C 112 236 146 222 151 212", 0.8)} stroke={INK} strokeWidth="2" />}
          <text x={x < 90 ? x + r + 6 : x - r - 6} y={y + 4} textAnchor={x < 90 ? "start" : "end"} fontSize="11" fill={INK}>{t.planets[i]}</text>
        </g>
      ))}
      <Tape />
    </svg>
  );
}

function PlantChart({ t }: { t: Strings }) {
  return (
    <svg className={`${styles.chart} ${styles.chartRight}`} viewBox="0 0 180 316" fill="none" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="8" width="176" height="304" fill="#eef5ec" />
      <text x="90" y="38" textAnchor="middle" fontSize="19" fontWeight="700" fill={INK}>{t.plantTitle}</text>
      <Drawn d={ring(90, 84, 13)} color="#e8a92c" />
      {[0, 60, 120, 180, 240, 300].map((turn) => (
        <g key={turn} transform={`rotate(${turn} 90 84)`}>
          <Drawn d="M 82 70 C 74 52 82 46 90 46 C 98 46 106 52 98 70 Z" color="#d8574a" />
        </g>
      ))}
      <path d={wobble("M 90 122 C 86 160 94 190 90 236", 1)} stroke="#2f7a4c" strokeWidth="4" />
      <Drawn d="M 91 190 C 104 160 134 156 146 162 C 142 184 118 198 91 190 Z" color="#5fae6c" line="#2f7a4c" />
      <Drawn d="M 89 168 C 76 144 50 142 38 148 C 44 168 66 178 89 168 Z" color="#5fae6c" line="#2f7a4c" />
      <path d={wobble("M 26 238 C 60 232 120 234 154 238", 1)} stroke="#8a6240" strokeWidth="2.6" />
      <path d={["M 90 238 C 86 258 72 262 62 282", "M 90 238 C 92 262 90 272 94 292", "M 90 238 C 98 256 112 262 122 280"].map((d) => wobble(d, 0.9)).join(" ")} stroke="#8a6240" strokeWidth="2.2" />
      <g fontSize="12" fill={INK}>
        <text x="134" y="78">{t.plantParts[0]}</text>
        <text x="136" y="208">{t.plantParts[1]}</text>
        <text x="58" y="212">{t.plantParts[2]}</text>
        <text x="130" y="296">{t.plantParts[3]}</text>
      </g>
      <Tape />
    </svg>
  );
}

const Tape = () => (
  <g fill="#e9d9a0" opacity="0.85">
    <path d="M-2 12 L22 -2 L30 8 L6 22 Z" />
    <path d="M182 12 L158 -2 L150 8 L174 22 Z" />
  </g>
);

/** The wall behind the board: school paint, the light of a barred window, a neem branch outside, and charts. */
export default function Classroom({ lang }: { lang: LangCode }) {
  const light = useLight();
  return (
    <div className={`${styles.wall} ${styles[light]}`} aria-hidden="true">
      <div className={styles.window}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <i key={i} />
        ))}
      </div>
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
      <SolarChart t={STRINGS[lang]} />
      <PlantChart t={STRINGS[lang]} />
    </div>
  );
}

const LEAVES: [number, number, number][] = [
  [200, 130, 150], [232, 112, 70], [240, 108, 210], [282, 88, 62], [290, 84, 222], [336, 68, 235],
  [380, 54, 226], [430, 40, 74], [440, 38, 230], [384, 72, 24], [366, 98, 172], [352, 124, 20],
  [338, 150, 168], [328, 178, 34], [320, 210, 98],
];

function eachMinute(changed: () => void) {
  const timer = setInterval(changed, 5000);
  return () => clearInterval(timer);
}
const minuteNow = () => {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
};

/** The classroom clock. It shows the real time. */
export function WallClock() {
  const minute = useSyncExternalStore(eachMinute, minuteNow, () => null);
  return (
    <svg className={styles.clock} viewBox="0 0 60 60" fill="none" strokeLinecap="round" aria-hidden="true" focusable="false">
      <path d={wobble(ring(30, 30, 26), 0.8)} fill="#fffdf6" stroke={INK} strokeWidth="3.4" />
      {Array.from({ length: 12 }, (_, i) => (
        <path key={i} d={i % 3 ? "M30 9 V11" : "M30 9 V13.5"} stroke={INK} strokeWidth={i % 3 ? 1.6 : 2.6} transform={`rotate(${i * 30} 30 30)`} />
      ))}
      {minute !== null && (
        <>
          <path d="M30 32 L30.5 19" stroke={INK} strokeWidth="3.4" transform={`rotate(${minute / 2} 30 30)`} />
          <path d="M30 33 L29.7 13" stroke={INK} strokeWidth="2.2" transform={`rotate(${(minute % 60) * 6} 30 30)`} />
        </>
      )}
      <circle cx="30" cy="30" r="2.6" fill="var(--red)" />
    </svg>
  );
}

/** Things left on the cupboard under the board. */
export function DeskThings() {
  return (
    <svg className={styles.things} viewBox="0 0 250 62" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <Drawn d="M 8 48 L 92 47 L 92 60 L 8 60 Z" color="#c2503f" />
      <Drawn d="M 16 35 L 86 34 L 87 47 L 15 47 Z" color="#3f7fb0" />
      <Drawn d="M 12 24 L 78 23 L 79 34 L 12 35 Z" color="#e0a63a" />
      <path d="M22 54 H40 M28 41 H44 M24 29 H38" stroke="#fffdf6" strokeWidth="2.4" />
      <Drawn d="M 40 23 C 33 12 38 5 45 9 C 53 4 58 13 50 23 Z" color="#d8453a" />
      <path d={wobble("M 45 9 C 45 5 47 3 50 2", 0.6)} stroke="#4c7a3b" strokeWidth="2.4" />
      <g stroke={INK} strokeWidth="1.8">
        <path d="M126 34 L121 8 L125 4 L129 8 L132 34" fill="#e9b949" />
        <path d="M134 34 L136 10 L140 7 L143 11 L140 34" fill="#5f9e6e" />
        <path d="M143 34 L151 13 L155 13 L156 17 L148 35" fill="#c2503f" />
      </g>
      <Drawn d="M 118 32 L 154 32 L 151 60 L 121 60 Z" color="#6f8fb8" />
      <Drawn d="M 184 60 C 184 54 210 54 210 60 Z" color="#8a6240" />
      <path d={wobble("M 176 14 C 164 32 176 52 197 53 L 197 57", 0.7)} stroke="#8a6240" strokeWidth="3" />
      <Drawn d={ring(196, 28, 20)} color="#7db6d6" />
      <path d={wobble("M 188 14 C 200 14 204 22 198 28 C 202 36 194 42 190 34 C 182 30 182 18 188 14 Z", 0.6)} fill="#6fae74" stroke="#2f7a4c" strokeWidth="1.6" />
    </svg>
  );
}
