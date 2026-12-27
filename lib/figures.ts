import type { Pt, SketchPath } from "./scene";

/**
 * Textbook figures with fixed label points, on a 100 x 100 canvas. The model
 * names the figure and the parts it wants; it never guesses where a part is.
 */

type Color = SketchPath["color"];
type Figure = { paths: SketchPath[]; parts: Record<string, Pt> };

const p = (d: string, color: Color, marker: SketchPath["marker"] = "normal", fill = false): SketchPath => ({ d, color, marker, fill });
const oval = (cx: number, cy: number, rx: number, ry = rx) =>
  `M ${cx - rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx + rx} ${cy} A ${rx} ${ry} 0 1 0 ${cx - rx} ${cy} Z`;
const chloroplast = (x: number, y: number) => [
  p(oval(x, y, 9, 5), "green", "normal", true),
  p(`M ${x - 4} ${y - 2} L ${x - 4} ${y + 2} M ${x} ${y - 3} L ${x} ${y + 3} M ${x + 4} ${y - 2} L ${x + 4} ${y + 2}`, "green", "fine"),
];
const mitochondrion = (x: number, y: number) => [
  p(oval(x, y, 10, 5.5), "orange", "normal", true),
  p(`M ${x - 7} ${y} L ${x - 4} ${y - 3} L ${x - 1} ${y + 3} L ${x + 2} ${y - 3} L ${x + 5} ${y + 2} L ${x + 7} ${y}`, "orange", "fine"),
];

export const FIGURES = {
  plant_cell: {
    paths: [
      p("M 10 6 L 90 6 C 94 6 96 8 96 12 L 96 88 C 96 92 94 94 90 94 L 10 94 C 6 94 4 92 4 88 L 4 12 C 4 8 6 6 10 6 Z", "green", "thick"),
      p("M 15 12 L 85 12 C 88 12 90 14 90 17 L 90 83 C 90 86 88 88 85 88 L 15 88 C 12 88 10 86 10 83 L 10 17 C 10 14 12 12 15 12 Z", "orange", "fine"),
      p("M 48 36 C 58 28 78 30 83 40 C 87 50 84 62 74 65 C 62 68 48 66 45 56 C 43 48 43 41 48 36 Z", "blue", "normal", true),
      p(oval(27, 34, 12), "purple", "normal", true),
      p(oval(29, 33, 4), "purple", "fine", true),
      ...chloroplast(24, 76),
      ...chloroplast(52, 78),
      ...chloroplast(77, 77),
      ...mitochondrion(63, 21),
    ],
    parts: {
      cell_wall: [4, 20],
      cell_membrane: [90, 50],
      nucleus: [27, 36],
      vacuole: [66, 50],
      chloroplast: [24, 76],
      cytoplasm: [84, 68],
      mitochondrion: [63, 21],
    },
  },
  animal_cell: {
    paths: [
      p("M 50 5 C 74 3 96 20 95 48 C 95 76 76 96 50 95 C 24 96 5 78 5 50 C 4 24 26 6 50 5 Z", "orange", "thick"),
      p(oval(47, 47, 17), "purple", "normal", true),
      p(oval(50, 45, 5.5), "purple", "fine", true),
      ...mitochondrion(77, 38),
      ...mitochondrion(31, 77),
      p(oval(69, 74, 7), "blue", "normal", true),
      p(`${oval(24, 28, 1.2)} ${oval(33, 20, 1.2)} ${oval(80, 58, 1.2)} ${oval(52, 85, 1.2)} ${oval(62, 18, 1.2)}`, "grey", "fine"),
    ],
    parts: {
      cell_membrane: [95, 50],
      nucleus: [43, 50],
      cytoplasm: [18, 48],
      mitochondrion: [31, 77],
      vacuole: [69, 74],
      ribosome: [62, 18],
    },
  },
  flower_parts: {
    paths: [
      p("M 47 78 L 47 97 M 53 78 L 53 97", "green"),
      p("M 40 72 C 22 72 6 54 8 26 C 26 28 40 44 43 64 Z", "purple", "normal", true),
      p("M 60 72 C 78 72 94 54 92 26 C 74 28 60 44 57 64 Z", "purple", "normal", true),
      p("M 44 78 C 32 80 24 76 19 70 C 30 66 38 68 45 72 Z", "green", "normal", true),
      p("M 56 78 C 68 80 76 76 81 70 C 70 66 62 68 55 72 Z", "green", "normal", true),
      p("M 50 50 C 42 54 40 70 44 78 L 56 78 C 60 70 58 54 50 50 Z", "green", "normal", true),
      p(`${oval(50, 64, 2)} ${oval(50, 71, 2)}`, "orange", "fine", true),
      p("M 50 50 L 50 25", "green"),
      p(oval(50, 21, 6, 4), "green", "normal", true),
      p("M 43 60 C 40 48 37 40 34 33 M 57 60 C 60 48 63 40 66 33", "orange"),
      p(oval(33, 28, 3.5, 6), "orange", "normal", true),
      p(oval(67, 28, 3.5, 6), "orange", "normal", true),
    ],
    parts: {
      petal: [16, 40],
      sepal: [28, 73],
      anther: [67, 28],
      filament: [61, 46],
      stigma: [50, 20],
      style: [50, 38],
      ovary: [54, 66],
      stem: [47, 92],
    },
  },
  heart_parts: {
    paths: [
      p("M 47 32 C 34 24 14 28 12 46 C 12 70 34 88 56 95 C 76 84 90 64 88 46 C 86 28 66 24 53 32 Z", "red", "thick"),
      p("M 50 34 L 52 88", "red", "thick"),
      p("M 15 53 L 28 58 M 36 58 L 50 54 M 50 54 L 62 58 M 70 58 L 86 53", "grey"),
      p("M 45 36 C 32 30 18 34 17 46 L 17 50 L 28 54 L 36 54 L 46 50 Z", "blue", "fine", true),
      p("M 18 59 L 28 63 L 36 63 L 46 60 L 47 84 C 32 78 21 70 18 59 Z", "blue", "fine", true),
      p("M 55 36 C 68 30 82 34 83 46 L 83 50 L 70 54 L 62 54 L 55 50 Z", "red", "fine", true),
      p("M 55 60 L 62 63 L 70 63 L 82 59 C 80 72 70 82 57 87 Z", "red", "fine", true),
      p("M 18 32 L 18 8 M 27 28 L 27 8", "blue"),
      p("M 46 30 C 44 12 52 5 62 6 C 74 6 80 12 80 20 M 56 30 C 55 20 58 15 63 15 C 68 15 70 17 71 20", "red"),
      p("M 36 28 C 36 18 34 14 31 11 M 43 30 C 44 18 42 10 37 5", "blue"),
    ],
    parts: {
      right_atrium: [28, 44],
      right_ventricle: [36, 70],
      left_atrium: [70, 44],
      left_ventricle: [66, 70],
      septum: [51, 74],
      aorta: [64, 10],
      vena_cava: [22, 16],
      pulmonary_artery: [39, 18],
    },
  },
  eye_parts: {
    paths: [
      p("M 28 22 C 40 8 64 6 80 20 C 94 32 94 66 80 80 C 64 94 40 92 28 78 Z", "blue", "normal", true),
      p("M 28 24 C 10 34 6 44 6 50 C 6 56 10 66 28 76", "blue"),
      p("M 28 26 L 28 42 M 28 58 L 28 74", "purple", "thick"),
      p(oval(36, 50, 6, 15), "orange", "normal", true),
      p("M 42 14 C 58 8 70 14 77 23 C 88 34 88 64 77 77 C 70 86 58 92 42 86", "orange"),
      p("M 87 44 L 98 42 M 87 56 L 98 60", "grey", "thick"),
    ],
    parts: {
      cornea: [7, 47],
      pupil: [28, 50],
      iris: [28, 68],
      lens: [37, 50],
      retina: [84, 35],
      optic_nerve: [95, 50],
    },
  },
  earth_layers: {
    paths: [
      p(oval(50, 50, 45), "green", "thick"),
      p(oval(50, 50, 40), "orange", "normal", true),
      p(oval(50, 50, 25), "orange", "normal", true),
      p(oval(50, 50, 12), "red", "normal", true),
      p("M 22 34 C 27 26 33 22 39 20 M 78 66 C 73 74 67 78 61 80", "orange", "fine"),
    ],
    parts: {
      crust: [93, 36],
      mantle: [18, 50],
      outer_core: [68, 58],
      inner_core: [46, 50],
    },
  },
  volcano: {
    paths: [
      p("M 4 82 L 38 32 C 42 36 58 36 62 32 L 96 82 Z", "grey", "normal", true),
      p("M 46 36 C 47 54 45 66 44 78 M 54 36 C 53 54 55 66 56 78", "orange"),
      p("M 20 88 C 26 76 74 76 80 88 C 76 97 24 97 20 88 Z", "orange", "normal", true),
      p("M 60 34 C 66 44 66 52 74 58 C 76 66 82 70 84 78", "red", "thick"),
      p("M 40 26 C 26 28 24 14 36 14 C 38 4 56 2 60 10 C 74 6 80 22 66 26 Z", "grey", "normal", true),
      p("M 44 33 L 41 28 M 50 34 L 50 27 M 56 33 L 60 28", "red"),
    ],
    parts: {
      ash_cloud: [66, 15],
      crater: [41, 34],
      vent: [50, 58],
      lava: [74, 58],
      magma_chamber: [36, 88],
    },
  },
  // Sizes and distances are not to scale: the order and the shadows are what matter.
  solar_eclipse: {
    paths: [
      p(oval(16, 50, 14), "orange", "normal", true),
      p("M 16 28 L 16 22 M 16 72 L 16 78 M 32 33 L 36 29 M 32 67 L 36 71", "orange", "fine"),
      p("M 55 43 L 78 50 L 55 57 Z", "grey", "fine", true),
      p("M 55 43 L 80 33 M 55 57 L 80 67", "grey", "fine"),
      p("M 16 36 L 55 43 M 16 64 L 55 57", "orange", "fine"),
      p(oval(55, 50, 7), "purple", "normal", true),
      p(oval(86, 50, 12), "blue", "normal", true),
      p("M 80 43 C 85 42 86 47 83 50 M 88 56 C 91 53 95 55 96 53", "green", "fine"),
    ],
    parts: { sun: [16, 50], moon: [55, 47], umbra: [69, 51], penumbra: [71, 40], earth: [89, 47] },
  },
  lunar_eclipse: {
    paths: [
      p(oval(16, 50, 14), "orange", "normal", true),
      p("M 16 28 L 16 22 M 16 72 L 16 78 M 32 33 L 36 29 M 32 67 L 36 71", "orange", "fine"),
      p("M 56 38 L 97 45 L 97 55 L 56 62 Z", "grey", "fine", true),
      p("M 56 38 L 96 24 M 56 62 L 96 76", "grey", "fine"),
      p("M 16 36 L 56 38 M 16 64 L 56 62", "orange", "fine"),
      p(oval(56, 50, 12), "blue", "normal", true),
      p("M 50 43 C 55 42 56 47 53 50 M 58 56 C 61 53 65 55 66 53", "green", "fine"),
      p(oval(87, 50, 5), "red", "normal", true),
    ],
    parts: { sun: [16, 50], earth: [57, 46], umbra: [76, 52], penumbra: [80, 36], moon: [87, 50] },
  },
} satisfies Record<string, Figure>;

export type FigureName = keyof typeof FIGURES;
export const FIGURE_NAMES = Object.keys(FIGURES) as FigureName[];

export function figureFor(name: unknown): Figure | null {
  return typeof name === "string" && Object.hasOwn(FIGURES, name) ? FIGURES[name as FigureName] : null;
}
