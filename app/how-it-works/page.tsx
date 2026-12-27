import type { Metadata } from "next";
import Link from "next/link";
import styles from "./page.module.css";

export const metadata: Metadata = {
  title: "How Whiteboard Teacher works",
  description: "The problem, the lesson from start to finish, and where each of the six Sarvam products does its work.",
};

/** The lesson in order. Each step names the Sarvam product behind it. */
const STEPS = [
  { does: "Ask", how: "Type a doubt, say it, or photograph a homework page. The photo becomes text the student can correct.", by: ["Document AI", "Saaras"] },
  { does: "Think first", how: "The teacher asks what the student already believes. The full lesson is written while they answer.", by: ["DeepSeek"] },
  { does: "Find the mistake", how: "The answer is compared with the common wrong ideas for this topic. When it is unsure, the teacher asks one more question and never guesses.", by: ["Prism", "Sarvam 105B"] },
  { does: "Draw and speak", how: "The drawing is built step by step, with a red step for the mistake. The voice follows the drawing in Hindi, Telugu, Tamil or English.", by: ["DeepSeek", "Bulbul"] },
  { does: "Interrupt", how: "The student just speaks. The teacher stops, answers aloud, and goes back to the same step.", by: ["Saaras", "Sarvam 105B", "Bulbul"] },
  { does: "Prove it", how: "Ring a part on the board, draw it from memory, teach it back, take a quiz, or write an exam answer for three marks.", by: ["DeepSeek"] },
];

const CHECKS = [
  ["Drawings", "The AI only describes the picture. Our code places every part, so labels do not overlap, and unsafe code is removed."],
  ["Quiz answers", "Each question is solved a second time without seeing the answer. If the two disagree, the question is dropped."],
  ["Marks on the board", "Code knows where each part is, so ringing the right one is measured and not judged by AI."],
  ["No internet, or a slow day", "Recorded lessons in all four languages play in full, with the common mistakes already answered."],
];

export default function HowItWorks() {
  return (
    <main className={styles.page}>
      <div className={styles.board}>
        <header className={styles.head}>
          <h1>A teacher who asks before explaining</h1>
          <p>
            A student who is stuck usually has a wrong idea, and a longer explanation does not remove it. In a full classroom nobody has time to find it. Whiteboard Teacher finds the
            wrong idea first, then draws the lesson that fixes it, in the student&apos;s own language, for Classes 1 to 12.
          </p>
          <Link href="/" className={styles.open}>
            Start a lesson
          </Link>
        </header>

        <section aria-labelledby="steps">
          <h2 id="steps">One lesson, and the Sarvam product behind each step</h2>
          <ol className={styles.steps}>
            {STEPS.map((s) => (
              <li key={s.does}>
                <h3>{s.does}</h3>
                <p>{s.how}</p>
                <ul aria-label="Sarvam products used">
                  {s.by.map((name) => (
                    <li key={name}>{name}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="checks">
          <h2 id="checks">Why a student can trust it</h2>
          <dl className={styles.checks}>
            {CHECKS.map(([what, how]) => (
              <div key={what}>
                <dt>{what}</dt>
                <dd>{how}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </main>
  );
}
