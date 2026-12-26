import { ICONS, type IconName } from "@/lib/icons";
import type { LangCode } from "@/lib/langs";
import type { SketchPath } from "@/lib/scene";
import { playSound } from "@/lib/sounds";
import styles from "./StickyNote.module.css";

export type NoteArt = IconName | "fraction" | "curve";

const WIDTH: Record<SketchPath["marker"], number> = { fine: 2, normal: 3.4, thick: 5, tint: 0, solid: 0 };

const OWN: Record<"fraction" | "curve", SketchPath[]> = {
  fraction: [
    { d: "M 50 50 L 50 8 A 42 42 0 0 1 50 92 Z", color: "blue", marker: "normal", fill: true },
    { d: "M 50 8 A 42 42 0 1 0 50 92 A 42 42 0 1 0 50 8 Z M 8 50 L 50 50", color: "blue", marker: "normal", fill: false },
  ],
  curve: [
    { d: "M 14 8 L 14 88 L 94 88", color: "grey", marker: "normal", fill: false },
    { d: "M 22 18 C 34 52 56 70 88 76", color: "blue", marker: "thick", fill: false },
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
  const paths: SketchPath[] = !art ? [] : art === "fraction" || art === "curve" ? OWN[art] : ICONS[art];
  return (
    <button
      type="button"
      className={styles.note}
      lang={lang}
      onClick={() => {
        playSound("stick");
        onPick();
      }}
    >
      {tag && <span className={styles.tag} lang="en">{tag}</span>}
      {art && <svg className={styles.art} viewBox="0 0 100 100" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
        {paths.map((p, i) => (
          <path key={i} d={p.d} stroke={`var(--${p.color})`} strokeWidth={WIDTH[p.marker]} fill={p.fill ? `var(--${p.color})` : "none"} fillOpacity={0.16} />
        ))}
      </svg>}
      <span className={styles.words}>{text}</span>
    </button>
  );
}
