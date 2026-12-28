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
  fridge: [
    p("M 26 6 C 24 6 22 8 22 10 L 22 88 C 22 90 24 92 26 92 L 74 92 C 76 92 78 90 78 88 L 78 10 C 78 8 76 6 74 6 Z", "blue", "normal", true),
    p("M 22 36 L 78 36", "blue"),
    p("M 32 16 L 32 28 M 32 46 L 32 66", "grey", "thick"),
    p("M 28 92 L 28 96 M 72 92 L 72 96", "grey"),
  ],
  fan: [
    p(ring(50, 38, 32), "grey"),
    p("M 50 38 C 38 30 38 14 50 10 C 60 16 58 30 50 38 Z M 50 38 C 63 33 77 41 75 53 C 64 57 53 50 50 38 Z M 50 38 C 49 52 36 60 26 53 C 27 42 39 35 50 38 Z", "blue", "normal", true),
    p(ring(50, 38, 4), "grey", "normal", true),
    p("M 50 70 L 50 88 M 32 92 C 36 86 64 86 68 92 Z", "grey", "thick"),
  ],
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
  steam: [
    p("M 24 60 C 12 46 36 38 24 22 C 20 16 22 10 26 6 M 50 60 C 38 46 62 38 50 22 C 46 16 48 10 52 6 M 76 60 C 64 46 88 38 76 22 C 72 16 74 10 78 6", "orange"),
    p("M 8 78 C 18 70 28 70 36 78 C 44 86 54 86 62 78 C 70 70 82 70 92 78", "blue"),
    p("M 18 92 C 26 86 34 86 40 92 M 54 93 C 62 87 72 87 80 92", "blue", "fine"),
  ],
  river: [
    p("M 40 10 C 62 22 26 36 44 50 C 60 62 20 72 14 94 L 74 94 C 74 76 92 64 72 48 C 56 36 78 24 54 10 Z", "blue", "normal", true),
    p("M 48 20 C 54 26 50 32 48 36 M 60 52 C 66 60 56 66 50 74 M 40 80 C 38 84 36 88 36 90", "blue", "fine"),
    p("M 10 40 L 18 28 L 26 40 M 84 30 L 90 20 L 96 30", "green"),
  ],
  wire: [
    p("M 4 56 C 18 30 32 30 42 50 C 52 70 66 70 78 50 L 96 50", "orange", "thick"),
    p("M 88 42 L 88 58", "grey", "fine"),
  ],
  switch: [
    p("M 4 66 L 26 66 M 74 66 L 96 66", "blue"),
    p(ring(30, 66, 5), "blue", "normal", true),
    p(ring(70, 66, 5), "blue", "normal", true),
    p("M 34 62 L 66 34", "blue", "thick"),
  ],
  seed: [
    p("M 50 92 C 26 92 18 66 32 46 C 40 36 60 36 68 46 C 82 66 74 92 50 92 Z", "orange", "normal", true),
    p("M 50 40 C 48 26 56 18 66 10 M 55 26 C 46 24 40 18 38 10 C 48 10 54 16 55 26 Z", "green"),
    p("M 40 56 C 34 66 36 76 42 82", "orange", "fine"),
  ],
  apple: [
    p("M 50 30 C 36 18 12 26 14 54 C 16 80 34 96 50 90 C 66 96 84 80 86 54 C 88 26 64 18 50 30 Z", "red", "normal", true),
    p("M 50 30 C 50 20 52 12 58 6", "orange"),
    p("M 54 18 C 62 8 74 8 80 12 C 74 22 62 24 54 18 Z", "green", "normal", true),
    p("M 24 50 C 24 42 28 38 34 36", "red", "fine"),
  ],
  fish: [
    p("M 6 50 C 22 24 56 24 72 46 L 94 28 C 90 42 90 58 94 72 L 72 54 C 56 76 22 76 6 50 Z", "blue", "normal", true),
    p(ring(24, 46, 3), "blue"),
    p("M 36 36 C 42 44 42 56 36 64 M 50 42 C 54 46 54 54 50 58 M 60 44 C 62 48 62 52 60 56", "blue", "fine"),
  ],
  clock: [
    p(ring(50, 50, 42), "blue", "normal", true),
    p("M 50 50 L 50 24 M 50 50 L 68 60", "blue", "thick"),
    p("M 50 12 L 50 18 M 50 82 L 50 88 M 12 50 L 18 50 M 82 50 L 88 50", "blue", "fine"),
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
  // OpenMoji, CC BY-SA 4.0 (see README).
  heart: [
    p("M 55.1 5.6 L 55.8 12 L 56.8 12.2 L 59.6 6.8 L 64.1 8.5 C 63.8 11.8 60.5 17.3 66.3 19.4 C 62.4 20.8 60.5 22 56.8 19.4 C 54.5 17.9 51.2 19.5 50 20 C 48.3 20.8 46.6 21.5 46.8 24.1 C 46.8 24.8 47.6 25.6 45.9 27.7 C 42.7 31.4 40.2 31.1 36.1 38.4 C 30.9 31.7 33.7 17.9 42.2 12.8 L 41.2 8.8 L 45.5 7 L 48.9 12.3 L 50.9 5.6 L 55.1 5.6 Z", "red", "fine", true),
    p("M 53.9 81.8 C 57.5 74 59 65.4 58.2 56.9 C 57.3 49.4 57.8 50 58.7 46.7 C 64.6 51.3 72.1 50.6 78.1 49.1 C 79.9 51.8 80.3 55.2 79.6 58.4 C 77.8 69.8 72.5 80.4 64.4 88.7 C 57.7 95.6 50.9 96.4 43.4 90.5 C 32.8 82.2 23.6 72.6 20.2 59.2 C 18.2 51.8 24.2 40.1 31.2 37.4 C 32.9 36.8 34.8 37.1 36.1 38.4 C 39.9 42.1 42.8 46.6 44.6 51.5 C 45.8 54.8 47 58.1 48.2 61.6 C 42.2 44.3 39.5 41.3 36.1 38.4 C 38.3 33.3 44.2 29.4 45.9 27.7 C 46.7 26.9 47 25.8 47 24.8 C 46.2 23.2 47.2 21.2 48.8 20.5 C 48.9 20.5 49.1 20.5 49.2 20.3 C 52.1 19.2 54.8 17.6 57.9 20.2 C 59.6 21 61.6 21 63.2 20.5 C 67.8 19 72.2 17.2 76.1 15.5 L 81.4 26.2 C 78.2 28.4 74.3 30.9 70.6 33.8 C 67.6 35.9 64.8 38.3 62.3 40.8", "red", "fine", true),
    p("M 36.1 38.4 C 29.9 33.2 22.7 44.8 20.6 50.4 C 18.7 47 18 42.8 18.8 38.9 C 21 30.5 23.6 22.2 25.8 14.3 L 40.1 14.3 C 38.8 15.5 37.6 16.8 36.7 18.5 C 33.7 23.4 32.8 29.4 34.4 35.2 C 34.8 36.3 35.4 37.4 36.1 38.4 Z", "red", "fine", true),
    p("M 70.6 33.8 C 73.6 36.8 75.4 40.8 75.4 45.2 C 75.4 46.1 75.5 49.7 74.8 49.7 C 70.8 50.6 66.8 50.3 62.9 49.1 C 57.9 47.3 58.6 45.3 60.8 42.7 C 63.7 39.3 66.9 36.3 70.6 33.8 Z", "red", "fine", true),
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
  tiger: [
    p("M 20 34 C 8 24 14 8 28 14 M 80 34 C 92 24 86 8 72 14", "orange"),
    p("M 50 14 C 78 12 92 34 88 58 C 84 82 68 92 50 92 C 32 92 16 82 12 58 C 8 34 22 12 50 14 Z", "orange", "normal", true),
    p("M 50 16 L 50 30 M 40 17 L 42 28 M 60 17 L 58 28 M 13 50 L 26 52 M 14 62 L 26 61 M 87 50 L 74 52 M 86 62 L 74 61", "grey", "thick"),
    p(`${ring(35, 46, 3)} ${ring(65, 46, 3)}`, "grey", "thick"),
    p("M 43 60 L 57 60 L 50 68 Z M 50 68 L 50 74 M 50 74 C 44 82 38 80 36 76 M 50 74 C 56 82 62 80 64 76", "grey"),
  ],
  lion: [
    p("M 50 5 C 60 10 72 8 78 18 C 90 22 90 36 95 48 C 92 60 94 72 82 80 C 74 92 62 90 50 95 C 38 90 26 92 18 80 C 6 72 8 60 5 48 C 10 36 10 22 22 18 C 28 8 40 10 50 5 Z", "orange", "thick", true),
    p(ring(50, 52, 28), "orange", "normal", true),
    p(`${ring(39, 46, 2.5)} ${ring(61, 46, 2.5)}`, "grey", "thick"),
    p("M 44 57 L 56 57 L 50 64 Z M 50 64 L 50 68 M 50 68 C 45 74 40 73 38 70 M 50 68 C 55 74 60 73 62 70", "grey"),
  ],
  goat: [
    p("M 38 26 C 34 14 26 8 16 8 M 62 26 C 66 14 74 8 84 8", "grey", "thick"),
    p("M 34 34 C 22 30 12 34 8 44 C 18 48 28 46 34 42 M 66 34 C 78 30 88 34 92 44 C 82 48 72 46 66 42", "grey"),
    p("M 34 30 C 40 22 60 22 66 30 C 70 44 66 60 60 72 C 56 78 44 78 40 72 C 34 60 30 44 34 30 Z", "grey", "normal", true),
    p(`${ring(41, 42, 2.5)} ${ring(59, 42, 2.5)}`, "blue", "thick"),
    p("M 45 64 L 47 66 M 55 64 L 53 66 M 45 72 C 48 74 52 74 55 72", "blue"),
    p("M 46 78 L 48 94 M 50 78 L 50 96 M 54 78 L 52 94", "grey"),
  ],
  cow: [
    p("M 32 24 C 24 20 22 12 26 5 M 68 24 C 76 20 78 12 74 5", "grey", "thick"),
    p("M 28 32 C 16 26 6 32 4 42 C 14 48 24 46 30 40 M 72 32 C 84 26 94 32 96 42 C 86 48 76 46 70 40", "blue"),
    p("M 30 26 C 40 20 60 20 70 26 C 74 40 72 54 68 64 L 32 64 C 28 54 26 40 30 26 Z", "blue", "normal", true),
    p("M 30 62 C 20 74 28 92 50 92 C 72 92 80 74 70 62 C 60 56 40 56 30 62 Z", "purple", "normal", true),
    p(`${ring(40, 42, 2.5)} ${ring(60, 42, 2.5)} ${ring(42, 74, 2)} ${ring(58, 74, 2)}`, "blue", "thick"),
  ],
  rabbit: [
    p("M 38 44 C 24 26 24 8 32 5 C 42 6 46 26 46 40 M 62 44 C 76 26 76 8 68 5 C 58 6 54 26 54 40", "grey", "normal"),
    p("M 50 38 C 70 38 80 52 78 68 C 76 84 64 94 50 94 C 36 94 24 84 22 68 C 20 52 30 38 50 38 Z", "grey", "normal", true),
    p(`${ring(39, 60, 2.5)} ${ring(61, 60, 2.5)}`, "blue", "thick"),
    p("M 46 70 L 54 70 L 50 75 Z", "red", "normal", true),
    p("M 50 75 L 50 80 M 44 83 C 47 85 49 83 50 80 C 51 83 53 85 56 83 M 36 72 L 14 68 M 36 77 L 14 80 M 64 72 L 86 68 M 64 77 L 86 80", "grey", "fine"),
  ],
  bird: [
    p("M 88 36 L 98 40 L 88 45", "orange"),
    p("M 88 40 C 88 26 72 22 64 32 C 54 44 34 40 6 58 C 22 62 26 66 34 72 C 52 82 78 76 84 54 C 86 48 88 46 88 40 Z", "blue", "normal", true),
    p("M 62 48 C 50 46 36 52 28 60 C 42 68 58 64 62 48 Z", "blue", "normal", true),
    p(ring(77, 36, 2), "blue", "thick"),
    p("M 52 76 L 50 92 M 44 92 L 56 92 M 62 75 L 62 92 M 56 92 L 68 92", "orange"),
  ],
  snake: [
    p("M 10 88 C 40 96 88 92 86 74 C 84 58 18 66 18 48 C 18 30 60 42 68 26", "green", "thick"),
    p("M 62 28 C 60 14 74 6 86 14 C 92 20 88 30 78 32 C 72 34 66 32 62 28 Z", "green", "normal", true),
    p(ring(77, 19, 1.8), "blue", "thick"),
    p("M 88 20 L 95 20 M 95 20 L 98 16 M 95 20 L 98 24", "red", "fine"),
    p("M 34 88 L 36 94 M 54 87 L 56 93 M 72 82 L 77 87 M 30 57 L 34 51", "green", "fine"),
  ],
  frog: [
    p(`${ring(30, 28, 12)} ${ring(70, 28, 12)}`, "green", "normal", true),
    p(`${ring(30, 28, 4)} ${ring(70, 28, 4)}`, "blue", "thick"),
    p("M 20 36 C 4 50 8 82 50 84 C 92 82 96 50 80 36 C 68 32 32 32 20 36 Z", "green", "normal", true),
    p("M 24 58 C 38 72 62 72 76 58 M 46 46 L 46 48 M 54 46 L 54 48", "green"),
  ],
  insect: [
    p("M 50 32 C 72 32 78 52 74 70 C 70 88 58 94 50 94 C 42 94 30 88 26 70 C 22 52 28 32 50 32 Z", "green", "normal", true),
    p("M 50 32 L 50 94", "green"),
    p("M 34 32 C 34 16 66 16 66 32", "green", "normal", true),
    p("M 42 20 C 40 12 34 8 28 6 M 58 20 C 60 12 66 8 72 6", "grey"),
    p("M 28 46 L 10 36 M 25 62 L 6 62 M 29 78 L 12 90 M 72 46 L 90 36 M 75 62 L 94 62 M 71 78 L 88 90", "grey"),
  ],
  car: [
    p("M 6 68 L 6 50 C 14 46 20 46 26 44 C 34 26 40 24 54 24 C 68 24 74 32 80 44 C 92 46 95 50 95 68 Z", "blue", "normal", true),
    p("M 34 44 C 38 34 42 32 50 32 L 50 44 Z M 56 32 C 64 32 68 36 71 44 L 56 44 Z", "blue", "fine"),
    p(ring(26, 70, 10), "grey", "normal", true),
    p(ring(74, 70, 10), "grey", "normal", true),
  ],
} satisfies Record<string, SketchPath[]>;

export type IconName = keyof typeof ICONS;
/** Other words for the same picture. Only true matches: a wrong picture teaches a wrong idea. */
export const SAME: Record<string, IconName> = {
  refrigerator: "fridge", freezer: "fridge", "electric fan": "fan", "table fan": "fan",
  sunlight: "sun", raindrop: "drop", droplet: "drop", water: "drop", "water drop": "drop",
  vapour: "steam", vapor: "steam", "water vapour": "steam", "water vapor": "steam", evaporation: "steam",
  ocean: "sea", lake: "sea", pond: "sea", rainfall: "rain", hill: "mountain", "rain cloud": "rain",
  grass: "plant", seedling: "plant", crop: "plant", stream: "river",
  "electric cell": "battery", lamp: "bulb", "light bulb": "bulb", "electric bulb": "bulb",
  flame: "fire", heat: "fire", globe: "earth",
  flask: "beaker", solution: "beaker", acid: "beaker", base: "beaker", box: "cube", block: "cube", crystal: "cube",
  human: "person", man: "person", woman: "person", boy: "person", girl: "person", child: "person",
  student: "person", farmer: "person", people: "person", buyer: "person", seller: "person",
  home: "house", rupee: "coin", price: "coin", "human heart": "heart",
  fruit: "apple", watch: "clock", time: "clock", "electric wire": "wire",
 sparrow: "bird", bunny: "rabbit", hare: "rabbit", bull: "cow",
  grasshopper: "insect", beetle: "insect", bug: "insect",
};
