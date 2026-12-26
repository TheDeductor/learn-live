import type { SketchPath } from "./scene";

/**
 * Ready-made sketches on a 100 x 100 canvas. The model picks one by name, so
 * common objects always look right and cost almost no tokens.
 */

type Color = SketchPath["color"];
const p = (d: string, color: Color, marker: SketchPath["marker"] = "normal", fill = false): SketchPath => ({ d, color, marker, fill });
const ring = (cx: number, cy: number, r: number) =>
  `M ${cx - r} ${cy} A ${r} ${r} 0 1 0 ${cx + r} ${cy} A ${r} ${r} 0 1 0 ${cx - r} ${cy} Z`;
const oval = (cx: number, cy: number, rx: number, ry: number) =>
  `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;

const CLOUD = "M 26 86 C 8 86 6 64 24 62 C 24 42 50 36 58 52 C 72 42 90 54 84 68 C 98 72 94 86 80 86 Z";

export const ICONS = {
  sun: [
    p(ring(50, 50, 20), "orange", "normal", true),
    p("M 50 20 L 50 6 M 71 29 L 81 19 M 80 50 L 94 50 M 71 71 L 81 81 M 50 80 L 50 94 M 29 71 L 19 81 M 20 50 L 6 50 M 29 29 L 19 19", "orange"),
    p("M 60 17 L 63 9 M 83 60 L 91 63 M 40 83 L 37 91 M 17 40 L 9 37", "orange", "fine"),
    p("M 38 46 C 40 39 46 36 52 37", "orange", "fine"),
  ],
  cloud: [
    p(CLOUD, "blue", "normal", true),
    p("M 34 68 C 38 62 44 62 48 66 M 62 64 C 68 60 74 62 76 68", "blue", "fine"),
  ],
  rain: [
    p("M 26 52 C 8 52 6 32 24 30 C 24 10 50 6 58 20 C 72 12 90 22 84 36 C 98 40 94 52 80 52 Z", "grey", "normal", true),
    p("M 28 62 L 23 74 M 48 62 L 43 74 M 68 62 L 63 74 M 38 78 L 33 90 M 58 78 L 53 90 M 78 78 L 73 90", "blue"),
  ],
  drop: [
    p("M 50 8 C 62 30 78 46 78 64 C 78 82 66 93 50 93 C 34 93 22 82 22 64 C 22 46 38 30 50 8 Z", "blue", "normal", true),
    p("M 34 64 C 34 74 40 81 48 83", "blue", "fine"),
  ],
  sea: [
    p("M 5 38 C 14 26 24 26 32 38 C 40 50 50 50 58 38 C 66 26 78 26 95 38 L 95 90 L 5 90 Z", "blue", "normal", true),
    p("M 10 56 C 18 48 26 48 34 56 C 42 64 50 64 58 56 C 66 48 76 48 90 56", "blue", "fine"),
    p("M 18 74 C 26 67 34 67 42 74 C 50 81 58 81 66 74 C 72 69 78 69 84 73", "blue", "fine"),
  ],
  mountain: [
    p("M 4 88 L 38 18 L 58 58 L 70 38 L 96 88 Z", "blue", "normal", true),
    p("M 27 41 L 34 47 L 39 40 L 45 47 L 50 42", "blue", "fine"),
    p("M 20 72 L 30 60 M 74 64 L 82 78 M 50 78 L 56 70", "blue", "fine"),
  ],
  tree: [
    p("M 43 94 C 46 80 46 72 44 60 M 57 94 C 54 80 54 72 56 60", "orange"),
    p("M 28 62 C 8 62 8 38 24 36 C 22 14 50 4 60 18 C 80 12 94 34 80 46 C 86 62 68 68 60 60 C 50 70 36 70 28 62 Z", "green", "normal", true),
    p("M 34 44 C 38 40 42 40 45 44 M 56 34 C 60 30 65 31 67 35 M 60 50 C 64 47 68 48 70 51", "green", "fine"),
    p("M 30 94 L 70 94", "orange", "fine"),
  ],
  plant: [
    p("M 50 74 C 47 58 53 44 50 24", "green"),
    p("M 50 56 C 32 58 18 48 14 30 C 34 28 48 38 50 56 Z", "green", "normal", true),
    p("M 50 42 C 52 24 66 12 86 14 C 86 34 70 46 50 42 Z", "green", "normal", true),
    p("M 50 56 L 27 39 M 38 47 L 38 39 M 50 42 L 74 23 M 61 33 L 62 25", "green", "fine"),
    p("M 14 74 C 34 70 66 70 86 74", "orange"),
    p("M 50 74 L 50 94 M 50 78 C 44 84 38 86 32 92 M 50 78 C 56 84 62 86 68 92", "orange", "fine"),
  ],
  leaf: [
    p("M 14 84 C 6 40 40 10 90 12 C 92 60 60 94 14 84 Z", "green", "normal", true),
    p("M 6 94 C 26 72 50 48 76 26", "green"),
    p("M 30 68 L 28 46 M 44 54 L 43 32 M 58 41 L 58 24 M 34 64 L 54 68 M 47 51 L 68 53 M 60 39 L 78 40", "green", "fine"),
  ],
  root: [
    p("M 10 22 C 36 17 64 17 90 22", "orange"),
    p("M 50 6 L 50 86", "orange", "thick"),
    p("M 50 34 C 38 42 28 46 18 60 M 50 34 C 62 42 72 46 82 60 M 50 56 C 42 64 36 70 32 84 M 50 56 C 58 64 64 70 68 84", "orange"),
    p("M 28 48 L 20 47 M 24 53 L 28 62 M 72 48 L 80 47 M 76 53 L 72 62 M 39 69 L 32 68 M 61 69 L 68 68", "orange", "fine"),
  ],
  flower: [
    p("M 50 54 L 50 95 M 50 80 C 60 80 68 74 70 66 C 60 65 52 71 50 80", "green"),
    p("M 50 28 C 38 8 62 8 50 28 C 68 14 78 34 58 36 C 78 46 62 62 50 44 C 38 62 22 46 42 36 C 22 34 32 14 50 28 Z", "purple", "normal", true),
    p(ring(50, 36, 7), "orange", "normal", true),
  ],
  battery: [
    p("M 6 32 L 84 32 L 84 70 L 6 70 Z", "blue", "normal", true),
    p("M 84 43 L 94 43 L 94 59 L 84 59", "blue"),
    p("M 58 32 L 58 70", "blue", "fine"),
    p("M 71 44 L 71 58 M 64 51 L 78 51 M 18 51 L 34 51", "red"),
  ],
  bulb: [
    p("M 36 68 C 36 58 22 52 22 34 C 22 18 34 8 50 8 C 66 8 78 18 78 34 C 78 52 64 58 64 68 Z", "orange", "normal", true),
    p("M 42 66 L 40 42 L 46 48 L 50 40 L 54 48 L 60 42 L 58 66", "orange", "fine"),
    p("M 37 74 L 63 74 M 38 81 L 62 81 M 42 88 C 46 94 54 94 58 88", "grey"),
  ],
  fire: [
    p("M 50 94 C 24 94 16 72 28 54 C 32 62 36 64 40 62 C 34 40 48 22 58 6 C 58 26 82 40 80 66 C 78 84 68 94 50 94 Z", "orange", "normal", true),
    p("M 50 92 C 38 90 36 76 48 62 C 50 72 62 72 62 82 C 61 88 57 92 50 92 Z", "orange", "fine", true),
  ],
  thermometer: [
    p("M 40 62 L 40 16 C 40 4 60 4 60 16 L 60 62 C 76 72 68 95 50 95 C 32 95 24 72 40 62 Z", "blue"),
    p(ring(50, 78, 10), "orange", "normal", true),
    p("M 50 68 L 50 34", "orange", "thick"),
    p("M 66 18 L 74 18 M 66 30 L 72 30 M 66 42 L 74 42 M 66 54 L 72 54", "blue", "fine"),
  ],
  earth: [
    p(ring(50, 50, 42), "blue", "normal", true),
    p("M 24 20 C 36 24 46 22 44 34 C 42 44 30 42 28 54 C 26 60 18 58 10 60 M 58 10 C 56 22 70 24 76 32 C 72 44 58 40 58 52 C 60 66 70 62 72 76 C 70 82 66 86 62 89", "green"),
    p("M 34 72 C 40 68 48 72 46 80", "green", "fine"),
  ],
  moon: [
    p("M 64 8 C 30 8 12 36 20 62 C 28 88 62 98 84 78 C 56 78 40 56 46 34 C 49 22 56 14 64 8 Z", "purple", "normal", true),
    p("M 32 46 C 35 43 39 45 38 49 M 44 74 C 48 71 52 74 50 78", "purple", "fine"),
  ],
  magnet: [
    p("M 14 10 L 34 10 L 34 50 C 34 72 66 72 66 50 L 66 10 L 86 10 L 86 52 C 86 98 14 98 14 52 Z", "blue", "normal", true),
    p("M 14 28 L 34 28 M 66 28 L 86 28", "blue"),
    p("M 42 14 C 46 8 54 8 58 14 M 42 26 C 46 20 54 20 58 26", "orange", "fine"),
  ],
  beaker: [
    p("M 26 10 L 26 80 C 26 90 32 93 40 93 L 62 93 C 70 93 76 90 76 80 L 76 10 M 18 10 L 82 10", "blue"),
    p("M 26 48 C 38 43 50 53 62 48 C 68 46 72 47 76 48 L 76 80 C 76 90 70 93 62 93 L 40 93 C 32 93 26 90 26 80 Z", "green", "fine", true),
    p("M 64 24 L 76 24 M 68 34 L 76 34 M 64 60 L 76 60", "blue", "fine"),
    p(ring(42, 68, 4), "green", "fine"),
    p(ring(54, 78, 3), "green", "fine"),
  ],
  atom: [
    p(oval(50, 50, 44, 16), "blue"),
    p("M 28 12 C 40 4 66 30 78 54 C 88 76 86 94 72 88 C 60 84 36 60 24 40 C 16 26 18 16 28 12 Z", "blue"),
    p("M 72 12 C 60 4 34 30 22 54 C 12 76 14 94 28 88 C 40 84 64 60 76 40 C 84 26 82 16 72 12 Z", "blue"),
    p(ring(50, 50, 8), "orange", "normal", true),
    p(ring(92, 46, 3.5), "purple", "normal", true),
    p(ring(24, 14, 3.5), "purple", "normal", true),
    p(ring(28, 88, 3.5), "purple", "normal", true),
  ],
  person: [
    p(ring(50, 22, 15), "blue", "normal", true),
    p("M 20 94 C 20 60 32 46 50 46 C 68 46 80 60 80 94 Z", "blue", "normal", true),
    p("M 36 94 L 36 74 M 64 94 L 64 74", "blue", "fine"),
    p("M 44 25 C 47 29 53 29 56 25", "blue", "fine"),
  ],
  house: [
    p("M 18 46 L 18 92 L 82 92 L 82 46", "blue"),
    p("M 6 50 L 50 10 L 94 50 Z", "orange", "normal", true),
    p("M 42 92 L 42 66 L 58 66 L 58 92", "blue"),
    p("M 25 58 L 36 58 L 36 70 L 25 70 Z M 64 58 L 75 58 L 75 70 L 64 70 Z", "blue", "fine", true),
  ],
  coin: [
    p(ring(50, 50, 42), "orange", "normal", true),
    p(ring(50, 50, 33), "orange", "fine"),
    p("M 36 32 L 66 32 M 36 43 L 66 43 M 38 32 C 60 32 60 54 38 54 L 58 74", "orange"),
  ],
  heart: [
    p("M 42 28 C 28 20 12 32 16 54 C 20 74 40 86 56 94 C 72 80 88 62 82 42 C 78 28 62 24 54 34 Z", "red", "normal", true),
    p("M 42 28 C 38 18 40 10 46 6 M 54 34 C 52 20 60 10 72 12 M 62 28 C 66 20 74 18 82 22", "red"),
    p("M 28 48 C 34 54 34 62 30 68 M 56 50 C 54 64 58 74 62 80", "red", "fine"),
  ],
  eye: [
    p("M 4 50 C 24 20 76 20 96 50 C 76 80 24 80 4 50 Z", "blue"),
    p(ring(50, 50, 18), "blue", "normal", true),
    p(ring(50, 50, 7), "blue", "thick", true),
    p("M 20 26 L 14 17 M 38 19 L 35 9 M 62 19 L 65 9 M 80 26 L 86 17", "blue", "fine"),
  ],
  ball: [
    p(ring(50, 50, 38), "blue", "normal", true),
    p("M 24 38 C 30 26 40 20 52 20", "blue", "fine"),
    p("M 20 72 C 36 84 64 84 80 72", "blue", "fine"),
  ],
  cube: [
    p("M 10 34 L 60 34 L 60 90 L 10 90 Z", "blue", "normal", true),
    p("M 10 34 L 36 10 L 90 10 L 60 34 M 90 10 L 90 64 L 60 90", "blue"),
  ],
  car: [
    p("M 6 68 L 6 50 C 14 46 20 46 26 44 C 34 26 40 24 54 24 C 68 24 74 32 80 44 C 92 46 95 50 95 68 Z", "blue", "normal", true),
    p("M 34 44 C 38 34 42 32 50 32 L 50 44 Z M 56 32 C 64 32 68 36 71 44 L 56 44 Z", "blue", "fine"),
    p(ring(26, 70, 10), "grey", "normal", true),
    p(ring(74, 70, 10), "grey", "normal", true),
  ],
} satisfies Record<string, SketchPath[]>;

export type IconName = keyof typeof ICONS;
export const ICON_NAMES = Object.keys(ICONS) as IconName[];
