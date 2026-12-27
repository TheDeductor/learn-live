import type { LangCode } from "@/lib/langs";
import type { Strings } from "@/lib/strings";
import type { ExamQuestion, ExamResult } from "@/lib/types";
import Handwriting from "./Handwriting";
import MathText from "./MathText";
import styles from "./ExamSheet.module.css";

/** The exam question on the board, then a mark or a gap for each point. */
export default function ExamSheet({ t, lang, exam }: { t: Strings; lang: LangCode; exam: ExamQuestion & { result: ExamResult | null } }) {
  return (
    <div className={exam.result ? `${styles.sheet} ${styles.marked}` : styles.sheet} lang={lang}>
      <p className={styles.question}>
        <Handwriting text={exam.question} />
      </p>
      <p className={styles.worth}>{t.examMarks}</p>
      {exam.result && (
        <ol className={styles.points}>
          {exam.result.points.map((p) => (
            <li key={p.text} className={p.got ? styles.got : styles.missed}>
              <svg viewBox="0 0 32 32" role="img" aria-label={p.got ? t.examGot : t.examMissed}>
                <path d={p.got ? "M5 17 C8 19 11 23 13 27 C17 17 22 10 28 5" : "M7 7 C13 13 19 20 25 26 M25 6 C19 12 12 19 7 25"} pathLength="1" />
              </svg>
              <div>
                <p><MathText text={p.text} /></p>
                {!p.got && p.note && <p className={styles.note}><MathText text={p.note} /></p>}
              </div>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
