import { canOpen, type Course } from "@/lib/senior/course";
import type { STRINGS } from "@/lib/strings";
import MathText from "./MathText";
import styles from "./PartsList.module.css";

type Props = {
  course: Course;
  t: (typeof STRINGS)["en-IN"];
  /** Whether another part can be opened now. */
  open: boolean;
  busy: boolean;
  onOpen: (at: number) => void;
};

/** The parts of a long lesson, as a list in the student's notebook, with the symbols they share. */
export default function PartsList({ course, t, open, busy, onOpen }: Props) {
  const { parts, notation } = course.outline;
  const board = course.boards[course.at];
  return (
    <div className={styles.parts}>
      <ol aria-label={t.partsTitle}>
        {parts.map((part, i) => {
          const mark = course.marks[i];
          const now = i === course.at;
          const inside = (
            <>
              <span className={styles.number} data-mark={mark ?? undefined} aria-hidden="true">
                {mark === "right" ? (
                  <svg viewBox="0 0 44 40" focusable="false"><path d="M5 22 C10 25 14 30 16 35 C22 21 30 11 40 5" /></svg>
                ) : (
                  i + 1
                )}
              </span>
              <span className={styles.name}>
                <MathText text={part.title} />
                {mark === "again" && <small>{t.partAgain}</small>}
              </span>
            </>
          );
          return (
            <li key={`${i}-${part.title}`} aria-current={now ? "step" : undefined}>
              {open && !now && canOpen(course, i) ? (
                <button type="button" onClick={() => onOpen(i)} disabled={busy}>
                  {inside}
                </button>
              ) : (
                <span>{inside}</span>
              )}
            </li>
          );
        })}
      </ol>
      {board && board.checked !== null && <p className={board.checked ? styles.agreed : styles.doubt}>{board.checked ? t.workChecked : t.workDoubt}</p>}
      {notation.length > 0 && (
        <details className={styles.symbols}>
          <summary>{t.symbols}</summary>
          <dl>
            {notation.map((n) => (
              <div key={n.symbol}>
                <dt><MathText text={n.symbol} /></dt>
                <dd>
                  <MathText text={n.unit ? `${n.meaning} (${n.unit})` : n.meaning} />
                </dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </div>
  );
}
