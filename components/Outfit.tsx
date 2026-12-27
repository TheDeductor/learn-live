import type { SubjectId } from "@/lib/subjects";
import styles from "./Outfit.module.css";

/** What the teacher wears: a hat for the subject and something at the neck for the class. Same ink and colouring as the teacher. */

const INK = "var(--ink)";
const PAPER = "var(--board)";

export type Wear = "bow" | "scarf" | "tie" | "blazer";
export const wearFor = (classLevel: number): Wear => (classLevel <= 5 ? "bow" : classLevel <= 8 ? "scarf" : classLevel <= 10 ? "tie" : "blazer");

const line = { stroke: INK, strokeWidth: 3.4 } as const;

function Goggles({ glass, strap }: { glass: string; strap: string }) {
  return (
    <>
      <path d="M62 43 C90 47 134 47 161 42" stroke={strap} strokeWidth="11" strokeLinecap="butt" />
      <path d="M62 37 C90 41 134 41 161 36 M62 49 C90 53 134 53 161 48" stroke={INK} strokeWidth="2" />
      <path d="M78 30 C88 26 101 27 107 32 C111 40 108 54 101 58 C91 61 80 59 76 54 C71 46 73 36 78 30 Z M119 32 C127 26 140 26 148 30 C153 36 153 48 149 55 C142 60 130 60 123 57 C116 52 115 40 119 32 Z" fill={glass} {...line} />
      <path d="M107 41 C111 38 115 38 118 41" {...line} />
      <path d="M83 48 L95 34 M127 47 L138 34" stroke={PAPER} strokeWidth="4" />
    </>
  );
}

const HATS: Record<SubjectId, React.ReactNode> = {
  // A sharp pencil and a set square, kept in the cap.
  maths: (
    <>
      <path d="M144 26 L170 -30 L180 -26 L155 31 Z" fill="#f2a71b" {...line} />
      <path d="M170 -30 L179 -43 L180 -26 Z" fill={PAPER} {...line} />
      <path d="M176 -38 L179 -43 L179.5 -36 Z" fill={INK} stroke={INK} strokeWidth="2" />
      <path d="M74 54 L75 -14 L122 50 Z M86 42 L86.5 18 L103 41 Z" fill="#bcd3f5" fillRule="evenodd" {...line} />
      <path d="M75 4 H80 M75 16 H80 M75 28 H80 M75 40 H80" stroke={INK} strokeWidth="2" />
    </>
  ),
  // A sun hat for looking at the garden.
  world: (
    <>
      <path d="M68 22 C68 -6 88 -20 113 -20 C139 -20 157 -5 158 21 Z" fill="#ffdf7e" {...line} />
      <path d="M67 12 C95 19 131 19 158 11 L158 23 C130 29 94 29 67 24 Z" fill="var(--red)" {...line} />
      <path d="M38 27 C60 17 166 15 188 25 C194 33 168 41 113 42 C58 43 31 36 38 27 Z" fill="#ffdf7e" {...line} />
      <path d="M88 -10 C84 0 83 8 83 12 M113 -18 V12 M137 -11 C141 -2 142 6 142 11" stroke={INK} strokeWidth="1.8" opacity="0.4" />
      <path d="M140 10 C132 2 142 -5 146 3 C151 -5 161 2 153 10 C162 14 154 25 147 18 C141 26 131 17 140 10 Z" fill={PAPER} stroke={INK} strokeWidth="2.6" />
      <circle cx="147" cy="11" r="3.5" fill="#f2a71b" />
    </>
  ),
  science: <Goggles glass="#c5e4f2" strap="var(--orange)" />,
  chemistry: (
    <>
      <Goggles glass="#cdebd4" strap="var(--purple)" />
      <path d="M96 8 C92 2 98 -4 103 0 C108 4 103 11 96 8 Z M114 -6 C108 -15 119 -23 126 -17 C132 -9 123 -1 114 -6 Z M131 9 C129 5 133 2 136 4 C138 8 134 11 131 9 Z" fill="#e3d5f7" stroke={INK} strokeWidth="2.6" />
    </>
  ),
  // A hard hat for forces and current.
  physics: (
    <>
      <path d="M65 28 C64 -2 86 -19 113 -19 C141 -19 162 -2 160 27 Z" fill="#ffd447" {...line} />
      <path d="M101 -17 C99 -3 99 12 100 27 M125 -18 C127 -3 127 12 126 27" stroke={INK} strokeWidth="2.4" />
      <path d="M52 29 C80 22 146 22 174 28 C177 34 173 38 167 38 C135 33 92 33 59 39 C52 38 49 34 52 29 Z" fill="#ffd447" {...line} />
      <path d="M116 -11 L104 8 L112 8 L108 23 L123 2 L114 3 Z" fill="var(--red)" stroke={INK} strokeWidth="2.2" />
    </>
  ),
  biology: (
    <>
      <path d="M72 24 C74 4 80 -8 88 -12 C104 -15 125 -15 138 -12 C147 -7 152 5 153 23 Z" fill="#a9d6a0" {...line} />
      <path d="M71 13 C97 18 128 18 153 12" stroke="var(--green)" strokeWidth="7" />
      <path d="M71 21 C62 26 50 35 47 43 C70 36 154 35 180 42 C176 33 163 25 154 21 C130 26 95 26 71 21 Z" fill="#a9d6a0" {...line} />
      <path d="M137 14 C140 2 147 -10 156 -18" stroke={INK} strokeWidth="2.8" />
      <path d="M145 -3 C132 -8 131 -20 135 -26 C145 -23 151 -14 145 -3 Z M151 -11 C153 -25 164 -32 174 -32 C175 -20 166 -11 151 -11 Z" fill="var(--green)" stroke={INK} strokeWidth="2.6" />
    </>
  ),
  // An explorer's hat for places and past times.
  social: (
    <>
      <path d="M74 23 C75 -2 83 -17 95 -17 C103 -17 108 -10 113 -10 C119 -10 123 -18 132 -17 C145 -15 151 0 152 22 Z" fill="#c99b63" {...line} />
      <path d="M73 11 C98 17 128 17 152 10 L153 23 C128 28 98 28 73 24 Z" fill="#6b4423" {...line} />
      <path d="M34 20 C45 31 70 36 113 36 C156 36 181 29 193 17 C194 34 164 47 113 47 C62 47 33 37 34 20 Z" fill="#c99b63" {...line} />
    </>
  ),
  // A clerk's visor, for keeping accounts.
  economics: (
    <>
      <path d="M99 -13 C108 -21 122 -20 129 -11 C134 0 130 13 121 18 C110 22 98 17 94 7 C92 -1 94 -8 99 -13 Z" fill="#ffd447" {...line} />
      <path d="M104 -9 H122 M104 -3 H122 M108 -9 C119 -9 119 3 106 3 L118 12" stroke={INK} strokeWidth="2.6" />
      <path d="M61 24 C88 31 136 31 162 23 L162 38 C136 45 88 45 61 39 Z" fill={PAPER} {...line} />
      <path d="M59 37 C86 45 138 45 164 36 C177 46 187 58 186 68 C150 54 76 55 38 70 C38 59 47 47 59 37 Z" fill="#6fbf8f" {...line} />
    </>
  ),
  computer: (
    <>
      <path d="M62 74 C46 24 72 -14 113 -14 C154 -14 180 24 163 74" stroke={INK} strokeWidth="13" />
      <path d="M62 72 C48 26 73 -9 113 -9 C153 -9 178 26 163 72" stroke="var(--purple)" strokeWidth="6" />
      <path d="M50 64 C56 58 67 59 70 65 C73 76 72 92 68 100 C61 104 51 102 48 96 C45 85 46 73 50 64 Z M156 64 C160 58 171 58 176 64 C180 74 180 87 176 97 C171 103 161 103 157 98 C153 88 153 74 156 64 Z" fill="var(--purple)" {...line} />
    </>
  ),
  // A writer's beret.
  english: (
    <>
      <path d="M58 31 C40 14 64 -16 108 -19 C150 -21 187 2 177 21 C171 33 152 33 136 34 C108 36 74 41 58 31 Z" fill="var(--red)" {...line} />
      <path d="M112 -19 C111 -25 114 -30 118 -31" stroke={INK} strokeWidth="5" />
      <path d="M72 4 C82 -5 95 -9 108 -10" stroke={PAPER} strokeWidth="3" opacity="0.5" />
      <path d="M66 31 C92 39 134 37 160 29" stroke={INK} strokeWidth="5" />
    </>
  ),
};

const TIE = <path d="M106 166 H121 L118 175 L125 207 L114 217 L103 207 L109 175 Z" fill="var(--red)" stroke={INK} strokeWidth="3" />;

const WEARS: Record<Wear, React.ReactNode> = {
  bow: (
    <>
      <path d="M109 171 C98 160 84 158 80 162 C76 170 77 182 82 187 C90 188 102 183 109 177 Z M118 171 C129 160 143 157 148 161 C152 169 151 181 146 186 C137 188 125 183 118 177 Z" fill="#ffd447" {...line} />
      <path d="M108 168 C112 165 117 165 120 168 C122 173 121 178 119 181 C115 183 111 183 108 181 C106 177 106 172 108 168 Z" fill="var(--red)" {...line} />
      <path d="M89 169 h0.1 M91 179 h0.1 M137 168 h0.1 M137 179 h0.1" stroke="var(--red)" strokeWidth="6" />
    </>
  ),
  scarf: (
    <>
      <path d="M128 172 C133 186 136 204 135 224 L152 226 C155 206 152 188 146 170 Z" fill="var(--red)" {...line} />
      <path d="M133 193 L151 192 M135 208 L152 208" stroke="#ffd447" strokeWidth="6" strokeLinecap="butt" />
      <path d="M65 163 C93 172 134 172 160 161 C164 168 163 177 159 182 C132 190 94 190 67 183 C62 177 62 169 65 163 Z" fill="var(--red)" {...line} />
      <path d="M81 168 L79 185 M102 170 L101 188 M124 170 L125 187" stroke="#ffd447" strokeWidth="6" strokeLinecap="butt" />
    </>
  ),
  tie: (
    <>
      {TIE}
      <path d="M105 187 L120 180 M104 200 L124 192" stroke={PAPER} strokeWidth="3" />
      <path d="M92 163 L113 169 L105 180 Z M135 163 L114 169 L122 180 Z" fill={PAPER} stroke={INK} strokeWidth="3" />
    </>
  ),
  blazer: (
    <>
      <path d="M69 166 C68 186 67 206 74 216 C86 221 140 221 151 216 C159 207 157 186 157 165 L132 163 L114 212 L95 163 Z" fill="#33476b" {...line} />
      {TIE}
      <path d="M95 162 L82 172 L89 181 L84 185 L113 214 M132 162 L145 172 L138 181 L143 185 L114 214" fill="#33476b" {...line} />
      <path d="M137 197 H149 L147 207 L143 210 L139 207 Z" fill="#ffd447" stroke={INK} strokeWidth="2" />
    </>
  ),
};

/** Sits on the cap, so it flies off with the cap too. */
export const Hat = ({ subject }: { subject: SubjectId | null }) => (subject ? <g className={styles.hat}>{HATS[subject]}</g> : null);
export const Neckwear = ({ wear }: { wear: Wear }) => <g className={styles.wear}>{WEARS[wear]}</g>;
