import styles from "./Teacher.module.css";

export type TeacherMood = "idle" | "talking" | "thinking" | "happy" | "listening";

const INK = "#1c2733";
const SKIN = "#b9784c";
const HAIR = "#2a1d1c";
const KURTA = "#f0a22e";
const SCARF = "#a8283f";

/** A sleeve is one thick line with a darker line behind it for the outline. */
function Arm({ d, hand }: { d: string; hand: [number, number] }) {
  return (
    <>
      <path d={d} stroke={INK} strokeWidth="29" />
      <path d={d} stroke={KURTA} strokeWidth="23" />
      <circle cx={hand[0]} cy={hand[1]} r="11.5" fill={SKIN} stroke={INK} strokeWidth="3" />
    </>
  );
}

function Pen({ x, y, turn }: { x: number; y: number; turn: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${turn})`} stroke={INK} strokeWidth="2.4">
      <path d="M-3 -27 L0 -35 L3 -27 Z" fill="#1a45b0" />
      <rect x="-4.5" y="-27" width="9" height="33" rx="2" fill="#fff" />
      <rect x="-4.5" y="-8" width="9" height="9" fill="#1a45b0" />
    </g>
  );
}

/** The teacher beside the board. Her pose follows what the lesson is doing. */
export default function Teacher({ mood }: { mood: TeacherMood }) {
  return (
    <svg className={`${styles.teacher} ${styles[mood]}`} viewBox="0 0 210 262" fill="none" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {/* far arm, holding a notebook */}
      <path d="M160 172 C184 196 186 218 158 226" stroke={INK} strokeWidth="29" />
      <path d="M160 172 C184 196 186 218 158 226" stroke={KURTA} strokeWidth="23" />

      {/* body */}
      <path d="M58 262 C56 216 54 184 66 166 C78 152 96 150 112 150 C130 150 148 152 160 166 C172 184 168 216 168 262 Z" fill={KURTA} stroke={INK} strokeWidth="3" />
      <path d="M97 128 V152 C102 166 122 166 127 152 V128 Z" fill={SKIN} stroke={INK} strokeWidth="3" />
      <path d="M112 176 V262" stroke={INK} strokeWidth="2" opacity="0.35" />
      <circle cx="112" cy="190" r="2.6" fill={INK} />
      <circle cx="112" cy="206" r="2.6" fill={INK} />
      {/* scarf */}
      <path d="M91 147 C98 170 126 170 134 147 L147 153 C146 182 88 188 78 154 Z" fill={SCARF} stroke={INK} strokeWidth="3" />
      <path d="M137 168 C148 190 150 224 146 262 H164 C168 222 162 184 147 154 Z" fill={SCARF} stroke={INK} strokeWidth="3" />
      <path d="M150 196 L160 193 M153 220 L163 217 M153 243 L164 240" stroke="#f3c9a0" strokeWidth="2.4" />

      {/* notebook and near hand */}
      <g transform="rotate(-9 140 222)">
        <rect x="112" y="200" width="48" height="58" rx="4" fill="#1a45b0" stroke={INK} strokeWidth="3" />
        <rect x="121" y="211" width="30" height="13" rx="2" fill="#fff" />
        <path d="M126 217.5 H146" stroke={INK} strokeWidth="1.8" />
      </g>
      <circle cx="156" cy="230" r="11.5" fill={SKIN} stroke={INK} strokeWidth="3" />

      {/* head */}
      <g className={styles.head}>
        <circle cx="146" cy="41" r="17" fill={HAIR} stroke={INK} strokeWidth="3" />
        <path d="M137 31 C144 37 152 37 158 31" stroke={KURTA} strokeWidth="4" />
        <path d="M71 92 C62 44 84 24 113 24 C143 24 163 46 153 92 C150 106 146 112 140 116 H84 C76 110 73 104 71 92 Z" fill={HAIR} stroke={INK} strokeWidth="3" />
        <ellipse cx="75" cy="92" rx="7" ry="9" fill={SKIN} stroke={INK} strokeWidth="3" />
        <ellipse cx="149" cy="92" rx="7" ry="9" fill={SKIN} stroke={INK} strokeWidth="3" />
        <circle cx="74" cy="105" r="3.4" fill={KURTA} stroke={INK} strokeWidth="1.8" />
        <circle cx="150" cy="105" r="3.4" fill={KURTA} stroke={INK} strokeWidth="1.8" />
        <path d="M79 84 C79 58 94 52 112 52 C130 52 145 58 145 84 C145 116 132 137 112 137 C92 137 79 116 79 84 Z" fill={SKIN} stroke={INK} strokeWidth="3" />
        {/* parted hair */}
        <path d="M112 43 C98 49 86 62 78 86 C72 58 88 38 112 38 C136 38 152 58 146 86 C138 62 126 49 112 43 Z" fill={HAIR} />

        <g className={styles.brows} stroke={INK} strokeWidth="3">
          <path d="M87 78 C91 74 98 74 102 77" />
          <path d="M122 77 C126 74 133 74 137 78" />
        </g>
        <g stroke={INK} strokeWidth="2.6">
          <circle cx="95" cy="91" r="12.5" fill="#fff" fillOpacity="0.16" />
          <circle cx="129" cy="91" r="12.5" fill="#fff" fillOpacity="0.16" />
          <path d="M107.5 90 C110 87 114 87 116.5 90" />
        </g>
        <g className={styles.eyes} fill={INK}>
          <circle cx="95" cy="91" r="3.8" />
          <circle cx="129" cy="91" r="3.8" />
        </g>
        <g className={styles.smileEyes} stroke={INK} strokeWidth="3.2">
          <path d="M89 93 C92 87 98 87 101 93" />
          <path d="M123 93 C126 87 132 87 135 93" />
        </g>
        <path d="M112 97 C109 103 110 106 114 106" stroke={INK} strokeWidth="2.4" />
        <g fill="#e07b5a" opacity="0.45">
          <circle cx="88" cy="110" r="5" />
          <circle cx="136" cy="110" r="5" />
        </g>
        <path className={styles.mouthRest} d="M101 117 C107 124 118 124 124 117" stroke={INK} strokeWidth="3" />
        <path className={styles.mouthHmm} d="M106 120 C110 117 116 122 120 119" stroke={INK} strokeWidth="3" />
        <path className={styles.mouthOpen} d="M101 115 C106 117 119 117 124 115 C123 127 118 131 112.5 131 C107 131 102 127 101 115 Z" fill="#7c1f2b" stroke={INK} strokeWidth="2.6" />
      </g>

      {/* near arm: one per pose */}
      <g className={styles.armPoint}>
        <Pen x={20} y={122} turn={-24} />
        <Arm d="M70 178 C50 206 32 200 24 142" hand={[21, 128]} />
      </g>
      <g className={styles.armThink}>
        <Arm d="M70 180 C40 226 62 226 88 156" hand={[93, 143]} />
      </g>
      <g className={styles.armListen}>
        <Arm d="M70 180 C30 200 28 140 58 106" hand={[62, 98]} />
      </g>
      <g className={styles.armCheer}>
        <Pen x={24} y={62} turn={-14} />
        <Arm d="M70 176 C44 180 34 140 28 84" hand={[26, 70]} />
        <g stroke="#1a45b0" strokeWidth="4">
          <path d="M8 34 L2 24" />
          <path d="M26 20 V8" />
          <path d="M44 30 L52 21" />
        </g>
      </g>
    </svg>
  );
}
