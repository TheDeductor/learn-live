"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./SoundMenu.module.css";

export type SoundPrefs = { voice: boolean; slow: boolean; auto: boolean; effects: boolean };

export const DEFAULT_PREFS: SoundPrefs = { voice: true, slow: false, auto: false, effects: true };

const ROWS: { key: keyof SoundPrefs; label: string; hint: string }[] = [
  { key: "voice", label: "Teacher's voice", hint: "She reads each step aloud" },
  { key: "slow", label: "Speak slower", hint: "More time for every word" },
  { key: "auto", label: "Play all steps", hint: "Moves on when she finishes" },
  { key: "effects", label: "Classroom sounds", hint: "Eraser, magnets and answers" },
];

export default function SoundMenu({ prefs, onChange }: { prefs: SoundPrefs; onChange: (next: SoundPrefs) => void }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className={styles.root}>
      <button
        ref={buttonRef}
        type="button"
        className={prefs.voice ? `${styles.button} ${styles.on}` : styles.button}
        aria-expanded={open}
        aria-label={`Sound. Voice is ${prefs.voice ? "on" : "off"}`}
        onClick={() => setOpen(!open)}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5z" fill="currentColor" />
          <path
            d={prefs.voice ? "M15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11" : "M16 9.5l5 5M21 9.5l-5 5"}
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          />
        </svg>
        <span className={styles.word}>Sound</span>
      </button>
      {open && (
        <div className={styles.menu} role="group" aria-label="Sound settings">
          {ROWS.map(({ key, label, hint }) => (
            <label key={key} className={styles.row}>
              <span>
                <strong>{label}</strong>
                <span className={styles.hint}>{hint}</span>
              </span>
              <input
                type="checkbox"
                role="switch"
                checked={prefs[key]}
                disabled={!prefs.voice && (key === "slow" || key === "auto")}
                onChange={(e) => onChange({ ...prefs, [key]: e.target.checked })}
              />
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
