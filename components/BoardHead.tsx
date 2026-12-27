import { useSyncExternalStore } from "react";
import type { LangCode } from "@/lib/langs";
import { STRINGS } from "@/lib/strings";
import type { SubjectId } from "@/lib/subjects";
import styles from "./BoardHead.module.css";

type Props = {
  classLevel: number;
  lang: LangCode;
  subject: SubjectId | null;
  /** Given only before a lesson, when the student may change the class. */
  onChange?: (change: { classLevel: number }) => void;
};

const never = () => () => {};

/** The top line of a school board: class, subject and date. It stays when the board is rubbed clean. */
export default function BoardHead({ classLevel, lang, subject, onChange }: Props) {
  const t = STRINGS[lang];
  // Written in the browser: the page itself is built ahead of time, on another day.
  const date = useSyncExternalStore(
    never,
    () => new Date().toLocaleDateString(lang, { day: "numeric", month: "long", year: "numeric" }),
    () => "",
  );
  return (
    <div className={styles.head}>
      {onChange ? (
        <label className={styles.item}>
          {t.classWord}
          <span className={styles.pick}>
            <select
              id="class-select"
              name="classLevel"
              className={styles.select}
              value={classLevel}
              onChange={(e) => onChange({ classLevel: Number(e.target.value) })}
            >
              {Array.from({ length: 12 }, (_, i) => (
                <option key={i} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
            <svg viewBox="0 0 16 12" aria-hidden="true" focusable="false">
              <path d="M2 3 C5 5 6 7.4 8.2 9.4 C9.8 7 11.4 5 14 2.6" />
            </svg>
          </span>
        </label>
      ) : (
        <p className={styles.item}>
          {t.classWord} <b>{classLevel}</b>
        </p>
      )}
      <p className={`${styles.item} ${styles.subject}`}>
        {subject && (
          <>
            <span className={styles.word}>{t.subjectWord}</span> <b>{t.subjects[subject]}</b>
          </>
        )}
      </p>
      <p className={`${styles.item} ${styles.date}`}>
        <span className={styles.word}>{t.dateWord}</span> <b>{date}</b>
      </p>
      <svg className={styles.rule} viewBox="0 0 1000 8" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path d="M2 5 C 90 1.5 170 6.8 262 4.2 C 350 1.8 402 6 498 4.8 C 590 3.4 650 6.6 742 3.6 C 838 1.4 900 6.4 998 4.4" />
      </svg>
    </div>
  );
}
