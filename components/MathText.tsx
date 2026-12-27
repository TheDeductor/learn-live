import { mathParts, type MathPart } from "@/lib/mathtext";
import styles from "./MathText.module.css";

const aloudOf = (parts: MathPart[]): string =>
  parts.map((p) => (p.kind === "frac" ? `${aloudOf(p.top)}/${aloudOf(p.bottom)}` : p.kind === "root" ? `√(${aloudOf(p.inner)})` : p.text)).join("");

/** Parts of written maths: a bar for a fraction, a roof for a root, small raised and lowered numbers. */
export function MathParts({ parts }: { parts: MathPart[] }) {
  return parts.map((p, i) => {
    if (p.kind === "text") return p.text;
    if (p.kind === "sup") return <sup key={i} className={styles.sup}>{p.text}</sup>;
    if (p.kind === "sub") return <sub key={i} className={styles.sub}>{p.text}</sub>;
    if (p.kind === "root") {
      return (
        <span key={i} className={styles.root}>
          <span className={styles.sign}>√</span>
          <span className={styles.roof}><MathParts parts={p.inner} /></span>
        </span>
      );
    }
    return (
      <span key={i} className={styles.frac}>
        <span className={styles.words}>{`${aloudOf(p.top)}/${aloudOf(p.bottom)}`}</span>
        <span className={styles.top} aria-hidden="true"><MathParts parts={p.top} /></span>
        <span className={styles.bottom} aria-hidden="true"><MathParts parts={p.bottom} /></span>
      </span>
    );
  });
}

export default function MathText({ text }: { text: string }) {
  return <MathParts parts={mathParts(text)} />;
}
