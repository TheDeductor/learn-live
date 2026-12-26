"use client";

import { useEffect, useId, useRef, type SVGProps } from "react";
import { mouthNow } from "@/lib/mouth";
import { advance, attrsFor, EYES, makeRig, poke, REST_ATTRS, setMood, settle, type Rig, type Senses, type TeacherMood, type Vec } from "@/lib/rig";
import styles from "./Teacher.module.css";

export type { TeacherMood };

const INK = "#1c2733";
const BODY = "#ffbd2e";
const SHADE = "#f09a13";
const CAP = "#2457d6";
const CAP_DARK = "#173fa8";
const SHOE = "#e2392b";

/** First-paint attributes for a moving part. After that the rig writes to the element directly. */
const part = (name: string) => ({ "data-part": name, ...REST_ATTRS[name] }) as SVGProps<never>;

function Hand({ side }: { side: "L" | "R" }) {
  return (
    <g {...part(`hand${side}`)}>
      <path {...part(`fingers${side}`)} stroke={INK} strokeWidth="15.5" />
      <circle r="14" fill="#fff" stroke={INK} strokeWidth="4" />
      <path {...part(`fingers${side}in`)} stroke="#fff" strokeWidth="8" />
      <circle r="11" fill="#fff" />
      <path d="M-4 1 V6 M3 1 V6" stroke={INK} strokeWidth="2.2" />
    </g>
  );
}

const SHOE_ART = (
  <>
    <path d="M103 238 H88 C82 242 66 241 64 254 H103 Z" fill={SHOE} stroke={INK} strokeWidth="4" />
    <path d="M61 253 H105 V260 H65 C62 260 61 257 61 253 Z" fill="#fff" stroke={INK} strokeWidth="3.4" />
    <path d="M82 243 L86 249 M89 241 L92 247" stroke="#fff" strokeWidth="2.6" />
  </>
);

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
    const box = svg.getBoundingClientRect();
    const scale = box.width / 210 || 1;
    const eye: Vec = [box.left + 114 * scale, box.top + 110 * scale];
    const hand: Vec = [box.left + 52 * scale, box.top + 142 * scale];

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

/** The teacher is a marker pen who came to life. lib/rig.ts moves him; this file draws him. */
export default function Teacher({ mood }: { mood: TeacherMood }) {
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
    let onScreen = true;
    const tick = (time: number) => {
      const seconds = before ? (time - before) / 1000 : 0;
      before = time;
      advance(rig, seconds, page.read(rig.mood));
      paint();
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
    <svg ref={svgRef} className={styles.teacher} viewBox="0 0 210 262" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <defs>
        {(["left", "right"] as const).map((side) => (
          <clipPath key={side} id={`${id}${side}`}>
            <ellipse cx={EYES[side].x} cy={EYES[side].y} rx={EYES[side].rx} ry={EYES[side].ry} />
          </clipPath>
        ))}
        <clipPath id={`${id}mouth`}>
          <path {...part("mouthClip")} />
        </clipPath>
      </defs>

      <ellipse {...part("shadow")} cx="112" cy="259" ry="5" fill={INK} />
      <path {...part("legL")} stroke={INK} strokeWidth="9" />
      <path {...part("legR")} stroke={INK} strokeWidth="9" />
      <g {...part("shoeL")}>{SHOE_ART}</g>
      <g {...part("shoeR")}>
        <g transform="translate(224 0) scale(-1 1)">{SHOE_ART}</g>
      </g>

      <g {...part("body")}>
        <path {...part("armR")} stroke={INK} strokeWidth="9" />
        <Hand side="R" />

        {/* pops out only to listen */}
        <g {...part("ear")}>
          <path d="M76 82 C46 64 28 88 39 108 C46 123 60 130 76 126 Z" fill={BODY} stroke={INK} strokeWidth="4" />
          <path d="M66 96 C52 90 46 104 57 111" stroke={INK} strokeWidth="3" />
        </g>

        {/* barrel */}
        <path d="M67 58 H157 V190 C157 210 146 220 130 220 H94 C78 220 67 210 67 190 Z" fill={BODY} stroke={INK} strokeWidth="4.5" />
        <path d="M143 60 H155 V190 C155 206 146 217 131 218 C140 210 143 202 143 190 Z" fill={SHADE} />
        <path d="M69 190 C76 194 148 194 155 190 C155 209 146 218 130 218 H94 C78 218 69 209 69 190 Z" fill={CAP} />
        <path d="M69 190 C76 194 148 194 155 190" stroke={INK} strokeWidth="3.4" />
        <path d="M91 207 C96 198 101 198 105 205 S114 211 118 204 S127 200 132 205" stroke="#fff" strokeWidth="4" />
        <path d="M75.5 78 V98" stroke="#fff" strokeWidth="4" opacity="0.6" />

        {/* face */}
        <g fill="#ff7f5c" opacity="0.6">
          <ellipse cx="80" cy="141" rx="8" ry="5.5" />
          <ellipse cx="146" cy="141" rx="8" ry="5.5" />
        </g>
        {(["right", "left"] as const).map((side) => {
          const eye = EYES[side];
          return <ellipse key={side} cx={eye.x} cy={eye.y} rx={eye.rx} ry={eye.ry} fill="#fff" stroke={INK} strokeWidth="4" />;
        })}
        <g {...part("pupils")}>
          <circle cx="96" cy="110" r="9.5" fill={INK} />
          <circle cx="131" cy="110" r="8.8" fill={INK} />
          <circle cx="99.5" cy="106" r="3.2" fill="#fff" />
          <circle cx="134" cy="106.5" r="2.8" fill="#fff" />
        </g>
        {(["right", "left"] as const).map((side) => {
          const eye = EYES[side];
          return (
            <g key={side}>
              <g clipPath={`url(#${id}${side})`}>
                <rect {...part(side === "left" ? "lidL" : "lidR")} x={eye.x - eye.rx - 4} y={eye.y - eye.ry - 1} width={eye.rx * 2 + 8} fill="#f5a81c" stroke={INK} strokeWidth="3.4" />
              </g>
              <ellipse cx={eye.x} cy={eye.y} rx={eye.rx} ry={eye.ry} stroke={INK} strokeWidth="4" />
            </g>
          );
        })}
        <g stroke={INK} strokeWidth="6">
          <path {...part("browL")} d="M78 81 C84 74 96 73 103 78" />
          <path {...part("browR")} d="M123 79 C130 74 140 75 146 82" />
        </g>

        <path {...part("mouth")} fill="#7c1f2b" />
        <g clipPath={`url(#${id}mouth)`}>
          <ellipse {...part("tongue")} fill="#ff7f7a" />
        </g>
        <path {...part("mouthLine")} stroke={INK} strokeWidth="4.5" />
        <path {...part("teeth")} d="M-9 0.5 V8 H-1 V1" fill="#fff" stroke={INK} strokeWidth="2.8" />

        {/* sunglasses for a right answer */}
        <g {...part("shades")}>
          <path d="M61 85 H163" stroke={INK} strokeWidth="8" />
          <path d="M69 83 H115 C119 120 112 139 94 139 C75 139 66 120 69 83 Z M117 83 H158 C161 119 153 136 137 136 C121 136 114 119 117 83 Z" fill={INK} />
          <path d="M79 101 L92 97 M79 111 L87 109 M127 101 L139 97 M127 111 L134 109" stroke="#7fa6ff" strokeWidth="4" />
        </g>

        {/* the felt tip, seen only when the cap flies off */}
        <g {...part("tip")}>
          <path d="M88 58 L95 42 H129 L136 58 Z" fill="#e8eef2" stroke={INK} strokeWidth="4" />
          <path d="M102 42 L107 26 C109 22 117 21 119 25 L122 42 Z" fill={CAP} stroke={INK} strokeWidth="4" />
        </g>

        {/* cap, worn like a hat */}
        <g {...part("cap")}>
          <path d="M150 34 C176 30 180 44 178 86 C178 93 168 93 168 86 C168 64 168 54 152 54 Z" fill={CAP_DARK} stroke={INK} strokeWidth="4" />
          <path d="M61 64 V38 C61 22 72 14 88 14 H136 C152 14 163 22 163 38 V64 C140 71 84 71 61 64 Z" fill={CAP} stroke={INK} strokeWidth="4.5" />
          <path d="M63 54 C86 61 138 61 161 54 V63 C138 69 86 69 63 63 Z" fill={CAP_DARK} />
          <path d="M76 30 C79 25 84 23 91 23" stroke="#fff" strokeWidth="5" opacity="0.75" />
        </g>

        <path {...part("armL")} stroke={INK} strokeWidth="9" />
        <Hand side="L" />
      </g>

      <g {...part("dots")} fill={CAP} stroke={INK} strokeWidth="3">
        <g className={styles.rise}>
          <circle cx="46" cy="58" r="5" />
          <circle cx="33" cy="41" r="7.5" />
          <circle cx="16" cy="19" r="11" />
        </g>
      </g>
      <g {...part("zzz")} stroke={CAP} strokeWidth="5">
        <g className={styles.rise}>
          <path d="M178 34 H190 L178 48 H190" />
          <path d="M194 6 H210 L194 24 H210" />
        </g>
      </g>
    </svg>
  );
}
