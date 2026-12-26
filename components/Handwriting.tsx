import type { CSSProperties } from "react";
import styles from "./Handwriting.module.css";

/** Text that appears word by word, as if a teacher is writing it. `now` marks the word being spoken. */
export default function Handwriting({ text, now = null }: { text: string; now?: number | null }) {
  const words = text.split(/\s+/).filter(Boolean);
  const pace = Math.min(90, 1800 / Math.max(words.length, 1));
  return (
    <span key={text}>
      {words.map((word, i) => (
        <span key={i}>
          <span
            className={i === now ? `${styles.word} ${styles.now}` : styles.word}
            style={{ "--delay": `${Math.round(i * pace)}ms` } as CSSProperties}
          >
            {word}
          </span>{" "}
        </span>
      ))}
    </span>
  );
}
