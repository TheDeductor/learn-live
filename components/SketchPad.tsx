"use client";

import { useRef, type PointerEvent } from "react";
import type { LangCode } from "@/lib/langs";
import type { Strings } from "@/lib/strings";
import Board, { type BoardDrawing } from "./Board";
import styles from "./SketchPad.module.css";

/** Marker colours on the pad, in the order they lie on the tray. */
const PENS = ["blue", "red", "green"] as const;
type Pen = (typeof PENS)[number];
type Mark = { pen: Pen; dots: [number, number][] } | { name: string; at: [number, number] };

export type Pad = {
  marks: Mark[];
  pen: Pen;
  /** A part name waiting to be written where the student taps. */
  holding: string | null;
  /** How much of the board shows the student's drawing, once both are up. Null while drawing. */
  split: number | null;
  ticked: string[];
};

export const EMPTY_PAD: Pad = { marks: [], pen: "blue", holding: null, split: null, ticked: [] };

type Change = (next: Pad | ((pad: Pad) => Pad)) => void;

/** The pad is this wide, whatever the screen. Its height follows the board. */
const WIDTH = 1000;

const line = (dots: [number, number][]) =>
  dots.length === 1
    ? `M ${dots[0].join(" ")} l 0.1 0.1`
    : dots.reduce((d, [x, y], i) => {
        if (!i) return `M ${x} ${y}`;
        const [px, py] = dots[i - 1];
        // Curves through the middle of each pair of points, so a quick hand still looks smooth.
        return `${d} Q ${px} ${py} ${((px + x) / 2).toFixed(1)} ${((py + y) / 2).toFixed(1)}`;
      }, "");

/** A clean board to draw on from memory. Afterwards the teacher's drawing slides in beside it. */
export function SketchPad({ t, drawing, lang, pad, onChange }: { t: Strings; drawing: BoardDrawing; lang: LangCode; pad: Pad; onChange: Change }) {
  const padRef = useRef<SVGSVGElement>(null);
  const active = useRef<number | null>(null);
  const comparing = pad.split !== null;
  const steps = drawing.kind === "svg" ? drawing.steps.length : 1;

  const where = (e: { clientX: number; clientY: number }): [number, number] => {
    const box = padRef.current!.getBoundingClientRect();
    const scale = WIDTH / box.width;
    return [Math.round((e.clientX - box.left) * scale), Math.round((e.clientY - box.top) * scale)];
  };

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (comparing || active.current !== null || e.button !== 0) return;
    e.preventDefault();
    const at = where(e);
    if (pad.holding) {
      onChange((p) => (p.holding ? { ...p, marks: [...p.marks, { name: p.holding, at }], holding: null } : p));
      return;
    }
    active.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    onChange((p) => ({ ...p, marks: [...p.marks, { pen: p.pen, dots: [at] }] }));
  };

  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (active.current !== e.pointerId) return;
    const fresh = (e.nativeEvent.getCoalescedEvents?.() ?? []).map(where);
    const dots = fresh.length ? fresh : [where(e)];
    onChange((p) => {
      const last = p.marks[p.marks.length - 1];
      if (!last || !("dots" in last)) return p;
      const [x, y] = last.dots[last.dots.length - 1];
      const far = dots.filter(([nx, ny]) => Math.hypot(nx - x, ny - y) > 2);
      return far.length ? { ...p, marks: [...p.marks.slice(0, -1), { ...last, dots: [...last.dots, ...far] }] } : p;
    });
  };

  const up = (e: PointerEvent<SVGSVGElement>) => {
    if (active.current === e.pointerId) active.current = null;
  };

  const share = pad.split ?? 100;
  return (
    <div className={styles.pad} data-comparing={comparing || undefined}>
      {comparing && (
        <div className={styles.theirs} style={{ clipPath: `inset(0 0 0 ${share}%)` }}>
          <Board drawing={drawing} step={steps} lang={lang} plain quiet line="" />
        </div>
      )}
      <svg
        ref={padRef}
        className={pad.holding ? `${styles.mine} ${styles.placing}` : styles.mine}
        style={comparing ? { clipPath: `inset(0 ${100 - share}% 0 0)` } : undefined}
        role="img"
        aria-label={t.drawHow}
        data-draw-here={!comparing || undefined}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        <Scaled>
          {pad.marks.map((m, i) =>
            "dots" in m ? (
              <path key={i} d={line(m.dots)} style={{ stroke: `var(--${m.pen})` }} />
            ) : (
              <text key={i} x={m.at[0]} y={m.at[1]} lang={lang}>
                {m.name}
              </text>
            ),
          )}
        </Scaled>
      </svg>
      {!comparing && !pad.marks.length && <p className={styles.blank}>{t.drawHow}</p>}
      {comparing && (
        <>
          <span className={styles.edge} style={{ left: `${share}%` }} aria-hidden="true" />
          <span className={`${styles.tag} ${styles.tagMine}`}>{t.drawMine}</span>
          <span className={`${styles.tag} ${styles.tagTheirs}`}>{t.drawTheirs}</span>
        </>
      )}
    </div>
  );
}

/** Keeps the pad's own units, so the drawing grows and shrinks with the board. */
function Scaled({ children }: { children: React.ReactNode }) {
  return (
    <svg viewBox={`0 0 ${WIDTH} 1`} preserveAspectRatio="xMinYMin meet" overflow="visible" width="100%" height="100%">
      {children}
    </svg>
  );
}

type Looks = Record<"main" | "other" | "text" | "chip" | "chips" | "title" | "hint" | "actions", string>;

export function SketchPanel({ t, pad, onChange, names, className: c, onDone }: { t: Strings; pad: Pad; onChange: Change; names: string[]; /** The app's own styles. */ className: Looks; onDone: () => void }) {
  if (pad.split !== null) {
    return (
      <>
        <h2 className={c.title} role="status">
          {t.drawScore(pad.ticked.length, names.length)}
        </h2>
        <label className={styles.slide}>
          <span className={c.hint}>{t.drawSlide}</span>
          <input type="range" min={0} max={100} value={pad.split} onChange={(e) => onChange({ ...pad, split: Number(e.target.value) })} />
        </label>
        <fieldset className={styles.ticks}>
          <legend>{t.drawTick}</legend>
          {names.map((name) => (
            <label key={name}>
              <input
                type="checkbox"
                checked={pad.ticked.includes(name)}
                onChange={(e) => onChange({ ...pad, ticked: e.target.checked ? [...pad.ticked, name] : pad.ticked.filter((n) => n !== name) })}
              />
              <span>{name}</span>
            </label>
          ))}
        </fieldset>
        <div className={c.actions}>
          <button type="button" className={c.main} onClick={onDone}>
            {t.themeDone}
          </button>
          <button type="button" className={c.other} onClick={() => onChange(EMPTY_PAD)}>
            {t.sketchAgain}
          </button>
        </div>
      </>
    );
  }
  const placed = pad.marks.flatMap((m) => ("name" in m ? [m.name] : []));
  return (
    <>
      <h2 className={c.title}>{t.drawStart}</h2>
      <p className={c.hint}>{t.drawHow}</p>
      <div className={styles.pens} role="radiogroup" aria-label={t.whiteboard}>
        {PENS.map((pen, i) => (
          <label key={pen} style={{ "--pen": `var(--${pen})` } as React.CSSProperties}>
            <input type="radio" name="pen" checked={pad.pen === pen && !pad.holding} onChange={() => onChange({ ...pad, pen, holding: null })} aria-label={t.penNames[i]} />
            <span aria-hidden="true" />
          </label>
        ))}
      </div>
      <div className={c.chips}>
        {names.map((name) => (
          <button key={name} type="button" className={c.chip} aria-pressed={pad.holding === name} disabled={placed.includes(name)} onClick={() => onChange({ ...pad, holding: pad.holding === name ? null : name })}>
            {name}
          </button>
        ))}
      </div>
      <div className={c.actions}>
        <button type="button" className={c.main} disabled={!pad.marks.length} onClick={() => onChange({ ...pad, holding: null, split: 50, ticked: placed })}>
          {t.drawCompare}
        </button>
        <button type="button" className={c.other} disabled={!pad.marks.length} onClick={() => onChange({ ...pad, marks: pad.marks.slice(0, -1) })}>
          {t.drawUndo}
        </button>
        <button type="button" className={c.other} disabled={!pad.marks.length} onClick={() => onChange({ ...EMPTY_PAD, pen: pad.pen })}>
          {t.drawClear}
        </button>
      </div>
      <button type="button" className={c.text} onClick={onDone}>
        {t.close}
      </button>
    </>
  );
}
