"use client";

import { useEffect, useId, useRef, useState, type SVGProps } from "react";
import { mouthNow } from "@/lib/mouth";
import { advance, attrsFor, makeRig, poke, REST_ATTRS, setMood, settle, type Rig, type Senses, type TeacherMood, type Vec } from "@/lib/rig";
import type { SubjectId } from "@/lib/subjects";
import { Hat, Neckwear, wearFor } from "./Outfit";
import styles from "./Teacher.module.css";

export type { TeacherMood };

const INK = "var(--ink)";
const PAPER = "var(--board)";
const BLUE = "var(--blue)";
const RED = "var(--red)";

/** Drawn on twos: twelve pictures a second, as in hand-drawn cartoons. */
const PICTURE_MS = 1000 / 12;
/** The same drawing traced three times. Swapping them makes the ink line breathe. */
const TRACINGS = [3, 11, 27];
const TRACING_MS = 330;
/** Halfway through the turn. */
const CHANGE_MS = 260;

/** Colouring in with a marker: one zigzag stroke that leaves slivers of white. */
function scribble(x1: number, x2: number, y1: number, y2: number, gap: number): string {
  let d = `M ${x1} ${y1 + 5}`;
  for (let x = x1, i = 0; x < x2; x += gap, i++) {
    const uneven = ((i * 7) % 5) - 2;
    d += ` L ${x + gap * 0.9} ${y1 + uneven} L ${x + gap * 0.55} ${y2 - uneven}`;
  }
  return d;
}

const CAP_SHAPE = "M64 62 C62 50 62 36 65 24 C67 17 74 15 84 14 C101 12 124 12 140 14 C151 15 158 18 159 25 C162 37 161 50 160 62 C137 66 87 67 64 62 Z";
const BAND_SHAPE = "M69 184 C95 189 130 189 156 183 C157 202 153 216 136 219 C120 221 104 221 89 219 C73 217 69 204 69 184 Z";

/** First-paint attributes for a moving part. After that the rig writes to the element directly. */
const part = (name: string) => ({ "data-part": name, ...REST_ATTRS[name] }) as SVGProps<never>;

/** Hands with the wrist at 0,0 and the fingers up: [outline, inner lines]. */
const HAND_ART = {
  fist: [
    "M-6 2 C-11 -2 -13 -8 -11 -13 C-9 -18 -4 -19 -1 -17 C2 -20 7 -19 9 -15 C13 -14 14 -8 12 -4 C11 -1 9 1 6 2 C2 4 -3 4 -6 2 Z",
    "M-1 -17 C-2 -14 -1 -12 0 -11 M9 -15 C7 -13 6 -12 7 -10 M-11 -7 C-6 -10 1 -9 3 -5",
  ],
  point: [
    "M-6 2 C-11 -1 -13 -7 -11 -12 C-10 -15 -9 -16 -8 -17 C-9 -24 -9 -31 -8 -35 C-7 -40 -1 -40 0 -35 C1 -30 1 -24 1 -18 C4 -21 9 -20 10 -16 C14 -15 15 -9 13 -5 C12 -1 10 1 6 2 C2 4 -3 4 -6 2 Z",
    "M1 -18 C0 -15 1 -13 2 -12 M10 -16 C8 -14 7 -12 8 -10 M-11 -8 C-6 -11 2 -10 4 -5",
  ],
  open: [
    "M-6 2 C-9 -2 -11 -6 -14 -8 C-19 -10 -24 -13 -23 -18 C-21 -22 -15 -19 -11 -16 C-13 -22 -17 -30 -13 -33 C-8 -35 -6 -27 -4 -21 C-4 -28 -4 -38 1 -38 C6 -38 5 -28 5 -21 C7 -27 10 -35 15 -33 C19 -30 14 -21 12 -14 C12 -7 10 -1 6 2 C2 4 -3 4 -6 2 Z",
    "M-4 -8 C-1 -6 3 -7 5 -9",
  ],
} as const;

function Hand({ side }: { side: "L" | "R" }) {
  return (
    <g {...part(`hand${side}`)}>
      <g transform={side === "L" ? "scale(-1 1)" : undefined}>
        {(["fist", "point", "open"] as const).map((name) => (
          <g key={name} {...part(`${name}${side}`)}>
            <path d={HAND_ART[name][0]} fill={PAPER} stroke={INK} strokeWidth="3.2" />
            <path d={HAND_ART[name][1]} stroke={INK} strokeWidth="2" />
          </g>
        ))}
      </g>
    </g>
  );
}

const SHOE_ART = <path d="M99 243 C99 238 88 238 86 243 C82 249 68 247 66 255 C66 260 72 259 80 259 L97 259 C102 259 101 250 99 243 Z" fill={INK} stroke={INK} strokeWidth="2.5" />;

const centre = (box: DOMRect): Vec => [box.left + box.width / 2, box.top + box.height / 2];
const TYPING = "textarea, input[type=text]";

/** What on the page deserves his attention: the label being said, the marker, or the student. */
function watchPage(svg: SVGSVGElement) {
  let pointer: Vec | null = null;
  let pointerAt = -1e6;
  let typedAt = -1e6;
  let lastSign = performance.now();
  let boardSpot: Vec | null = null;
  let checkedAt = 0;

  const onMove = (e: PointerEvent) => {
    pointer = [e.clientX, e.clientY];
    pointerAt = lastSign = performance.now();
  };
  const onInput = () => {
    typedAt = lastSign = performance.now();
  };
  window.addEventListener("pointermove", onMove, { passive: true });
  window.addEventListener("pointerdown", onMove, { passive: true });
  window.addEventListener("input", onInput);
  window.addEventListener("keydown", onInput);

  const read = (mood: TeacherMood): Senses => {
    const time = performance.now();
    const m = svg.getScreenCTM();
    const onPage = (x: number, y: number): Vec => (m ? [m.a * x + m.e, m.d * y + m.f] : [x, y]);
    const eye = onPage(114, 110);
    const hand = onPage(52, 142);

    // Finding the spot on the board costs more than drawing him, so it happens ten times a second.
    if (time - checkedAt > 100) {
      checkedAt = time;
      const spot = document.querySelector("[data-said]") ?? document.querySelector("[data-pen]");
      boardSpot = spot ? centre(spot.getBoundingClientRect()) : null;
    }

    let target: Vec | null = null;
    if (mood === "talking") target = boardSpot;
    else if (mood === "idle" || mood === "listening") {
      const field = document.activeElement;
      if (time - typedAt < 2500 && field?.matches(TYPING)) {
        const r = field.getBoundingClientRect();
        const typed = (field as HTMLTextAreaElement).value.length;
        target = [r.left + Math.min(r.width, 20 + (typed * 9) % Math.max(r.width, 1)), r.top + 24];
      } else if (pointer && time - pointerAt < 3000) target = pointer;
      else target = boardSpot;
    }

    let look: Vec | null = null;
    if (target) {
      const dx = target[0] - eye[0];
      const dy = target[1] - eye[1];
      const far = Math.hypot(dx, dy) || 1;
      const pull = Math.min(1, far / 140);
      look = [(dx / far) * pull, (dy / far) * pull];
    }
    const point =
      mood === "talking" && boardSpot && boardSpot[0] < hand[0]
        ? (Math.atan2(boardSpot[0] - hand[0], hand[1] - boardSpot[1]) * 180) / Math.PI
        : null;
    return { look, point, mouth: mouthNow(), quiet: (time - lastSign) / 1000 };
  };

  const stop = () => {
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerdown", onMove);
    window.removeEventListener("input", onInput);
    window.removeEventListener("keydown", onInput);
  };
  return { read, stop };
}

/** The teacher is a doodle of a whiteboard marker, in the same ink as the board. lib/rig.ts moves it; this file draws it. */
export default function Teacher({ mood, subject, classLevel }: { mood: TeacherMood; subject: SubjectId | null; classLevel: number }) {
  const wear = wearFor(classLevel);
  const [on, setOn] = useState({ subject, wear });
  const changing = on.subject !== subject || on.wear !== wear;
  useEffect(() => {
    if (!changing) return;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      svgRef.current?.animate([{ transform: "none" }, { transform: "translateY(-3%) scaleX(0.04)" }, { transform: "none" }], { duration: CHANGE_MS * 2, easing: "ease-in-out" });
    }
    const timer = window.setTimeout(() => setOn({ subject, wear }), CHANGE_MS);
    return () => window.clearTimeout(timer);
  }, [changing, subject, wear]);

  const svgRef = useRef<SVGSVGElement>(null);
  const rigRef = useRef<Rig | null>(null);
  const showRef = useRef<() => void>(() => {});
  const id = useId();

  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const rig = (rigRef.current = makeRig());
    const parts = new Map(Array.from(svg.querySelectorAll("[data-part]"), (el) => [el.getAttribute("data-part")!, el]));
    const last = new Map<string, string>();
    const paint = () => {
      const all = attrsFor(rig.now);
      for (const name in all) {
        const el = parts.get(name);
        if (!el) continue;
        for (const key in all[name]) {
          const value = all[name][key];
          if (last.get(name + key) === value) continue;
          last.set(name + key, value);
          el.setAttribute(key, value);
        }
      }
    };

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const page = watchPage(svg);
    let frame = 0;
    let before = 0;
    let picturedAt = 0;
    let onScreen = true;
    const trace = svg.querySelector("feTurbulence");
    const tick = (time: number) => {
      const seconds = before ? (time - before) / 1000 : 0;
      before = time;
      advance(rig, seconds, page.read(rig.mood));
      if (time - picturedAt >= PICTURE_MS - 4) {
        picturedAt = time;
        paint();
        const seed = String(TRACINGS[Math.floor(time / TRACING_MS) % TRACINGS.length]);
        if (last.get("seed") !== seed) {
          last.set("seed", seed);
          trace?.setAttribute("seed", seed);
        }
      }
      frame = requestAnimationFrame(tick);
    };
    const start = () => {
      cancelAnimationFrame(frame);
      before = 0;
      if (calm.matches) {
        settle(rig, { look: null, point: null, mouth: null, quiet: 0 });
        paint();
      } else if (onScreen) frame = requestAnimationFrame(tick);
    };
    showRef.current = () => {
      if (calm.matches) start();
    };
    // He rests while scrolled out of view.
    const seen = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      start();
    });
    seen.observe(svg);
    calm.addEventListener("change", start);
    const onPoke = () => poke(rig);
    svg.addEventListener("pointerdown", onPoke);
    start();

    return () => {
      cancelAnimationFrame(frame);
      seen.disconnect();
      calm.removeEventListener("change", start);
      svg.removeEventListener("pointerdown", onPoke);
      page.stop();
    };
  }, []);

  useEffect(() => {
    if (!rigRef.current) return;
    setMood(rigRef.current, mood);
    showRef.current();
  }, [mood]);

  return (
    <svg ref={svgRef} className={styles.teacher} data-hat={on.subject ?? undefined} viewBox={on.subject ? "0 -46 210 308" : "0 0 210 262"} fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <defs>
        <filter id={`${id}ink`} filterUnits="userSpaceOnUse" x="-40" y="-110" width="290" height="385" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.022" numOctaves="1" seed={TRACINGS[0]} />
          <feDisplacementMap in="SourceGraphic" scale="8" xChannelSelector="R" yChannelSelector="G" />
        </filter>
        <clipPath id={`${id}cap`}>
          <path d={CAP_SHAPE} />
        </clipPath>
        <clipPath id={`${id}band`}>
          <path d={BAND_SHAPE} />
        </clipPath>
        <clipPath id={`${id}mouth`}>
          <path {...part("mouthClip")} />
        </clipPath>
      </defs>

      <g filter={`url(#${id}ink)`}>
        <ellipse {...part("shadow")} cx="112" cy="260" ry="3.5" fill={INK} />
        <path {...part("legL")} stroke={INK} strokeWidth="5" />
        <path {...part("legR")} stroke={INK} strokeWidth="5" />
        <g {...part("shoeL")}>{SHOE_ART}</g>
        <g {...part("shoeR")}>
          <g transform="translate(224 0) scale(-1 1)">{SHOE_ART}</g>
        </g>

        <g {...part("body")}>
          <path {...part("armR")} stroke={INK} strokeWidth="5" />
          <Hand side="R" />

          {/* pops out only to listen */}
          <g {...part("ear")}>
            <path d="M74 92 C56 78 43 92 48 108 C51 119 63 123 74 118" fill={PAPER} stroke={INK} strokeWidth="3.6" />
            <path d="M66 98 C57 95 54 104 61 109" stroke={INK} strokeWidth="2.4" />
          </g>

          {/* the felt tip, seen only when the cap flies off */}
          <g {...part("tip")}>
            <path d="M85 60 C87 53 90 47 93 43 C105 41 119 41 131 43 C135 48 138 54 140 60" fill={PAPER} stroke={INK} strokeWidth="3.6" />
            <path d="M102 42 C103 34 106 25 111 22 C117 20 121 24 122 42 Z" fill={BLUE} stroke={INK} strokeWidth="3.4" />
          </g>

          {/* barrel, with its colour label at the foot */}
          <path d="M71 58 C69 98 70 146 69 188 C69 207 74 217 90 219 C104 221 121 221 135 219 C151 216 156 206 156 186 C157 142 156 96 154 58 Z" fill={PAPER} stroke={INK} strokeWidth="4" />
          <g clipPath={`url(#${id}band)`}>
            <path d={scribble(64, 160, 183, 222, 10.5)} stroke={BLUE} strokeWidth="7.6" />
            <path d="M84 190 L94 218 L106 189 M124 192 L134 216 L145 188" stroke="var(--blue-deep)" strokeWidth="6" opacity="0.4" />
          </g>
          <path d="M70 184 C95 189 130 189 156 183" stroke={INK} strokeWidth="3" />
          <path d="M145 74 C146 104 146 132 145 166 M138 152 C138 158 138 164 137 169" stroke={INK} strokeWidth="1.8" opacity="0.35" />

          <g {...part("face")}>
            <path d="M80 131 L75 138 M87 131 L82 139 M141 131 L136 138 M148 131 L143 138" stroke={RED} strokeWidth="2.4" opacity="0.75" />
            <g {...part("eyes")} fill={INK}>
              <ellipse {...part("eyeL")} cx="97" cy="110" rx="5.2" />
              <ellipse {...part("eyeR")} cx="131" cy="109" rx="5" />
            </g>
            <g stroke={INK} strokeWidth="3.6">
              <path {...part("browL")} d="M89 92 C93 87 100 86 105 89" />
              <path {...part("browR")} d="M124 88 C129 85 136 86 139 91" />
            </g>
            <path d="M113 116 C121 115 124 125 114 127" stroke={INK} strokeWidth="3" />

            <path {...part("mouth")} fill={INK} />
            <g clipPath={`url(#${id}mouth)`}>
              <ellipse {...part("tongue")} fill="#e8705f" />
            </g>
            <path {...part("mouthLine")} stroke={INK} strokeWidth="3.6" />

            {/* dark glasses for a right answer, scribbled in */}
            <g {...part("shades")}>
              <path d="M72 101 C100 98 128 98 153 100" stroke={INK} strokeWidth="4.5" />
              <path d="M80 100 H112 C113 114 108 123 96 123 C84 123 79 114 80 100 Z M117 100 H148 C149 113 144 122 132 122 C121 122 116 113 117 100 Z" fill={INK} stroke={INK} strokeWidth="3" />
              <path d="M87 113 L95 105 M124 112 L132 104" stroke={PAPER} strokeWidth="2.6" />
            </g>
          </g>

          {/* cap */}
          <g {...part("cap")}>
            <path d={CAP_SHAPE} fill={PAPER} />
            <g clipPath={`url(#${id}cap)`}>
              <path d={scribble(58, 168, 13, 67, 11.5)} stroke={BLUE} strokeWidth="8.4" />
              <path d="M70 26 L82 58 L93 22 L101 60 M118 20 L127 58 L139 24" stroke="var(--blue-deep)" strokeWidth="6" opacity="0.4" />
            </g>
            <path d={CAP_SHAPE} stroke={INK} strokeWidth="4" />
            <path d="M157 25 C168 22 175 26 175 36 C176 52 176 66 174 80 C173 86 167 86 166 80 C167 66 167 52 165 41 C164 38 162 37 159 37" fill={PAPER} stroke={INK} strokeWidth="3.4" />
            <Hat key={on.subject} subject={on.subject} />
          </g>

          <Neckwear key={on.wear} wear={on.wear} />
          <path {...part("armL")} stroke={INK} strokeWidth="5" />
          <Hand side="L" />
        </g>

        <g {...part("dots")} stroke={BLUE} strokeWidth="3.2">
          <g className={styles.rise}>
            <circle cx="50" cy="56" r="3.5" />
            <circle cx="37" cy="39" r="6" />
            <circle cx="19" cy="17" r="9.5" />
          </g>
        </g>
        <g {...part("zzz")} stroke={BLUE} strokeWidth="3.6">
          <g className={styles.rise}>
            <path d="M180 32 H191 L180 46 H192" />
            <path d="M195 4 H210 L196 21 H211" />
          </g>
        </g>
      </g>
    </svg>
  );
}
