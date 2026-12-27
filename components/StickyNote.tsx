import { ICONS, type IconName } from "@/lib/icons";
import type { LangCode } from "@/lib/langs";
import type { SketchPath } from "@/lib/scene";
import { pressure, scribbleIn, wobble } from "@/lib/wobble";
import { playSound } from "@/lib/sounds";
import styles from "./StickyNote.module.css";

export type NoteArt = IconName | OwnArt;
type OwnArt = "fraction" | "curve" | "array" | "triangle" | "slope" | "abc" | "cell" | "loop";

const WIDTH: Record<SketchPath["marker"], number> = { fine: 2, normal: 3.4, thick: 5, tint: 0, solid: 0 };

const OWN: Record<OwnArt, SketchPath[]> = {
  fraction: [
    { d: "M 50 50 L 50 8 A 42 42 0 0 1 50 92 Z", color: "blue", marker: "normal", fill: true },
    { d: "M 50 8 A 42 42 0 1 0 50 92 A 42 42 0 1 0 50 8 Z M 8 50 L 50 50", color: "blue", marker: "normal", fill: false },
  ],
  curve: [
    { d: "M 14 8 L 14 88 L 94 88", color: "grey", marker: "normal", fill: false },
    { d: "M 22 18 C 34 52 56 70 88 76", color: "blue", marker: "thick", fill: false },
  ],
  array: [
    { d: [22, 50, 78].flatMap((y) => [14, 38, 62, 86].map((x) => `M ${x - 7} ${y} a 7 7 0 1 0 14 0 a 7 7 0 1 0 -14 0`)).join(" "), color: "blue", marker: "normal", fill: true },
  ],
  triangle: [
    { d: "M 14 86 L 14 16 L 90 86 Z", color: "blue", marker: "normal", fill: true },
    { d: "M 14 72 L 28 72 L 28 86", color: "red", marker: "fine", fill: false },
  ],
  slope: [
    { d: "M 14 8 L 14 88 L 94 88", color: "grey", marker: "normal", fill: false },
    { d: "M 20 80 L 88 18", color: "blue", marker: "thick", fill: false },
    { d: "M 42 60 L 68 60 L 68 37", color: "orange", marker: "fine", fill: false },
  ],
  abc: [
    { d: "M 6 80 L 24 22 L 42 80 M 13 60 L 35 60", color: "blue", marker: "thick", fill: false },
    { d: "M 56 20 L 56 80 M 56 54 C 66 40 88 44 88 62 C 88 82 66 86 56 72", color: "red", marker: "thick", fill: false },
  ],
  cell: [
    { d: "M 50 24 C 32 4 6 20 8 50 C 6 80 32 96 50 76 C 68 96 94 80 92 50 C 94 20 68 4 50 24 Z", color: "green", marker: "normal", fill: true },
    { d: "M 20 50 a 9 9 0 1 0 18 0 a 9 9 0 1 0 -18 0 M 62 50 a 9 9 0 1 0 18 0 a 9 9 0 1 0 -18 0", color: "purple", marker: "normal", fill: true },
  ],
  loop: [
    { d: "M 82 34 C 70 10 30 8 16 40 M 18 66 C 30 92 70 92 84 60", color: "blue", marker: "thick", fill: false },
    { d: "M 84 14 L 83 36 L 62 32 M 16 86 L 17 64 L 38 68", color: "blue", marker: "normal", fill: false },
  ],
};

type Props = {
  /** A small picture, or short words such as "Class 7" for a lesson already taken. */
  art?: NoteArt;
  tag?: string;
  text: string;
  lang: LangCode;
  onPick: () => void;
};

/** A paper note held to the board by a magnet. */
export default function StickyNote({ art, tag, text, lang, onPick }: Props) {
  const paths: SketchPath[] = !art ? [] : art in OWN ? OWN[art as OwnArt] : ICONS[art as IconName];
  return (
    <button
      type="button"
      className={styles.note}
      data-own-sound
      lang={lang}
      onClick={() => {
        playSound("stick");
        onPick();
      }}
    >
      {tag && <span className={styles.tag} lang="en">{tag}</span>}
      {art && <svg className={styles.art} viewBox="0 0 100 100" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        {paths.map((p, i) => (
          <g key={i} stroke={`var(--${p.color})`}>
            {p.fill && <path d={scribbleIn(p.d, 7, 128)} strokeWidth="6.5" strokeOpacity="0.32" />}
            {p.fill && <path d={scribbleIn(p.d, 17, 141)} strokeWidth="8" strokeOpacity="0.14" />}
            <path d={wobble(p.d, 1.7)} strokeWidth={WIDTH[p.marker]} />
            <path d={pressure(wobble(p.d, 1.7), WIDTH[p.marker])} stroke="none" fill={`var(--${p.color})`} />
          </g>
        ))}
      </svg>}
      <span className={styles.words}>{text}</span>
    </button>
  );
}
