"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { askInstall, installWay, watchInstall } from "@/lib/install";
import type { ViewPrefs } from "@/lib/view";
import type { Strings } from "@/lib/strings";
import styles from "./SoundMenu.module.css";

export type SoundPrefs = { voice: boolean; slow: boolean; auto: boolean; effects: boolean };

export const DEFAULT_PREFS: SoundPrefs = { voice: true, slow: false, auto: false, effects: true };

const ROWS: (keyof SoundPrefs)[] = ["voice", "slow", "auto", "effects"];

type Props = {
  t: Strings;
  prefs: SoundPrefs;
  onChange: (next: SoundPrefs) => void;
  view: ViewPrefs;
  onView: (next: ViewPrefs) => void;
};

export default function SoundMenu({ t, prefs, onChange, view, onView }: Props) {
  const install = useSyncExternalStore(watchInstall, installWay, () => null);
  const [steps, setSteps] = useState(false);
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
        aria-label={`${t.settings}. ${t.sound}: ${prefs.voice ? t.voiceIsOn : t.voiceIsOff}`}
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
        <span className={styles.word}>{t.settings}</span>
      </button>
      {open && (
        <div className={styles.menu} role="group" aria-label={t.settings}>
          <h2 className={styles.head}>{t.sound}</h2>
          {ROWS.map((key) => (
            <label key={key} className={styles.row}>
              <span>
                <strong>{t.soundRows[key][0]}</strong>
                <span className={styles.hint}>{t.soundRows[key][1]}</span>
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
          <h2 className={styles.head}>{t.readingRows}</h2>
          {(["large", "contrast"] as const).map((key) => (
            <label key={key} className={styles.row}>
              <span>
                <strong>{t.viewRows[key][0]}</strong>
                <span className={styles.hint}>{t.viewRows[key][1]}</span>
              </span>
              <input type="checkbox" role="switch" checked={view[key]} onChange={(e) => onView({ ...view, [key]: e.target.checked })} />
            </label>
          ))}
          {install && (
            <>
              <button type="button" className={styles.install} onClick={() => (install === "ask" ? void askInstall() : setSteps(true))}>
                {t.installApp}
              </button>
              {steps && <p className={styles.hint} role="status">{t.installHow}</p>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
