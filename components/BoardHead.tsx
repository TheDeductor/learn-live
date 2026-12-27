import { useSyncExternalStore } from "react";
import { LANGS, type LangCode } from "@/lib/langs";
import { SUBJECTS, type SubjectId } from "@/lib/subjects";
import styles from "./BoardHead.module.css";

type Props = {
  classLevel: number;
  lang: LangCode;
  subject: SubjectId | null;
  /** What the class choice changes. */
  note: string;
  /** Given only before a lesson, when the student may change these. */
  onChange?: (change: { classLevel?: number; lang?: LangCode }) => void;
};

const today = () => new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const never = () => () => {};

/** The top line of a school board: class, subject and date. It stays when the board is rubbed clean. */
export default function BoardHead({ classLevel, lang, subject, note, onChange }: Props) {
  // Written in the browser: the page itself is built ahead of time, on another day.
  const date = useSyncExternalStore(never, today, () => "");
  return (
    <div className={styles.head}>
      {onChange ? (
        <>
          <label className={styles.item}>
            Class
            <select
              id="class-select"
              name="classLevel"
              className={styles.select}
              value={classLevel}
              title={note}
              onChange={(e) => onChange({ classLevel: Number(e.target.value) })}
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
          <span className={styles.note} aria-live="polite">
            {note}
          </span>
          <fieldset className={styles.langs}>
            <legend>Teach me in</legend>
            {LANGS.map((l) => (
              <label key={l.code} className={styles.lang}>
                <input type="radio" name="lang" value={l.code} checked={lang === l.code} onChange={() => onChange({ lang: l.code })} />
                <span lang={l.code}>{l.label}</span>
              </label>
            ))}
          </fieldset>
        </>
      ) : (
        <>
          <p className={styles.item}>
            Class <b>{classLevel}</b>
          </p>
          {subject && (
            <p className={styles.item}>
              <span className={styles.word}>Subject</span> <b>{SUBJECTS[subject].label}</b>
            </p>
          )}
        </>
      )}
      <p className={`${styles.item} ${styles.date}`}>
        <span className={styles.dateWord}>Date</span> <b>{date}</b>
      </p>
      <svg className={styles.rule} viewBox="0 0 1000 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path d="M2 5 C 90 1.5 170 6.8 262 4.2 C 350 1.8 402 6 498 4.8 C 590 3.4 650 6.6 742 3.6 C 838 1.4 900 6.4 998 4.4" />
      </svg>
    </div>
  );
}
