import type { CSSProperties } from "react";
import { mathWords } from "@/lib/mathtext";
import { MathParts } from "./MathText";
import styles from "./Handwriting.module.css";

/** Text that appears word by word, as if a teacher is writing it. `now` marks the word being spoken. */
export default function Handwriting({ text, now = null }: { text: string; now?: number | null }) {
  const words = mathWords(text);
  const pace = Math.min(90, 1800 / Math.max(words.length, 1));
  return (
    <span key={text}>
      {words.map(({ parts, from, to }, i) => (
        <span key={i}>
          <span
            className={now !== null && from <= now && now <= to ? `${styles.word} ${styles.now}` : styles.word}
            style={{ "--delay": `${Math.round(i * pace)}ms` } as CSSProperties}
          >
            <MathParts parts={parts} />
          </span>{" "}
        </span>
      ))}
    </span>
  );
}
