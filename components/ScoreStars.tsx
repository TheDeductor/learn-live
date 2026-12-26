import styles from "./ScoreStars.module.css";

const STAR = "M24 5 L30 18 L44 19.5 L33.5 29 L36.5 43 L24 35.5 L11.5 43 L14.5 29 L4 19.5 L18 18 Z";

/** One star per question, drawn in marker for each right answer. */
export default function ScoreStars({ score, total }: { score: number; total: number }) {
  return (
    <div className={styles.stars} aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <svg key={i} className={i < score ? styles.on : undefined} viewBox="0 0 48 48" style={{ animationDelay: `${i * 220}ms` }}>
          <path d={STAR} pathLength="1" style={{ animationDelay: `${i * 220}ms` }} />
        </svg>
      ))}
    </div>
  );
}
