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
/** A broken line, for light that only seems to come from there. */
const dashes = (x1: number, y1: number, x2: number, y2: number, count = 5) =>
  Array.from({ length: count }, (_, i) => {
    const at = (t: number) => `${(x1 + (x2 - x1) * t).toFixed(1)} ${(y1 + (y2 - y1) * t).toFixed(1)}`;
    return `M ${at(i / count)} L ${at((i + 0.6) / count)}`;
  }).join(" ");
/** Energy levels side by side: orbitals of the same energy. */
const levels = (xs: number[], y: number, width: number) => xs.map((x) => `M ${x} ${y} L ${x + width} ${y}`).join(" ");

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
  circuit: {
    paths: [
      p("M 40 84 L 14 84 L 14 24 L 38 24 M 62 24 L 86 24 L 86 42 M 86 62 L 86 84 L 59 84", "blue"),
      p(oval(50, 21, 13), "orange", "thick", true),
      p("M 38 24 L 44 24 L 47 14 L 50 26 L 53 14 L 56 24 L 62 24", "red", "fine"),
      p("M 33 8 L 29 4 M 67 8 L 71 4 M 31 17 L 25 15 M 69 17 L 75 15", "orange", "fine"),
      p("M 40 76 L 56 76 L 56 92 L 40 92 Z M 56 81 L 59 81 L 59 87 L 56 87", "green", "normal", true),
      p("M 50 84 L 54 84 M 52 82 L 52 86", "red", "fine"),
      p("M 42 84 L 46 84", "blue", "fine"),
      p("M 86 62 L 86 42", "purple", "thick"),
      p(`${oval(86, 42, 2)} ${oval(86, 62, 2)}`, "purple", "normal", true),
      p("M 11 50 L 14 55 L 17 50 M 30 81 L 35 84 L 30 87 M 67 81 L 72 84 L 67 87 M 83 73 L 86 68 L 89 73", "green"),
    ],
    parts: { battery: [48, 80], wire: [14, 36], switch: [86, 52], bulb: [59, 13], filament: [50, 22], current: [14, 55] },
  },
  plant_parts: {
    paths: [
      p("M 50 24 C 52 42 48 56 50 70", "green", "thick"),
      p("M 50 54 C 40 36 22 38 14 46 C 26 60 42 60 50 54 Z M 50 44 C 60 26 78 28 86 34 C 76 50 60 50 50 44 Z", "green", "normal", true),
      p("M 22 47 C 32 48 42 50 50 54 M 78 36 C 68 38 58 40 50 44", "green", "fine"),
      p(`${oval(50, 7, 5, 6)} ${oval(41, 14, 6, 5)} ${oval(59, 14, 6, 5)} ${oval(45, 23, 5, 5)} ${oval(55, 23, 5, 5)}`, "purple", "normal", true),
      p(oval(50, 15, 4.5), "orange", "normal", true),
      p("M 4 70 L 96 70", "grey"),
      p("M 50 70 C 50 80 50 88 50 96 M 50 75 C 42 79 34 84 28 93 M 50 75 C 58 79 66 84 72 93 M 50 84 C 46 88 43 91 41 96 M 50 84 C 54 88 57 91 59 96", "orange"),
      p("M 12 78 L 14 78 M 20 88 L 22 88 M 82 80 L 84 80 M 90 90 L 92 90 M 10 93 L 12 93", "grey"),
    ],
    parts: { flower: [58, 14], leaf: [27, 48], stem: [50, 62], root: [37, 83], soil: [84, 76] },
  },
  fish_parts: {
    paths: [
      p("M 6 50 C 22 24 56 22 78 46 L 78 54 C 56 78 22 76 6 50 Z", "blue", "normal", true),
      p("M 77 46 L 95 28 C 90 43 90 57 95 72 L 77 54", "blue", "normal", true),
      p("M 42 29 C 48 14 62 16 68 34 M 40 70 C 44 82 54 82 56 72", "blue"),
      p(oval(19, 44, 3), "blue", "normal", true),
      p("M 6 50 L 15 52", "blue"),
      p("M 32 34 C 40 43 40 57 32 66", "red", "thick"),
      p("M 37 37 C 44 45 44 55 37 63 M 42 40 C 48 46 48 54 42 60", "red"),
      p("M 54 40 C 57 43 57 46 54 49 M 63 42 C 66 45 66 48 63 51 M 54 54 C 57 57 57 60 54 63", "blue", "fine"),
    ],
    parts: { mouth: [8, 50], eye: [19, 44], gills: [40, 50], fin: [56, 22], tail: [88, 50], body: [68, 57] },
  },
  lungs_parts: {
    paths: [
      p("M 46 4 L 46 28 C 44 36 36 40 30 46 M 54 4 L 54 28 C 56 36 64 40 70 46 M 50 32 C 48 38 40 42 34 48 M 50 32 C 52 38 60 42 66 48", "orange"),
      p("M 46 9 L 54 9 M 46 14 L 54 14 M 46 19 L 54 19 M 46 24 L 54 24", "orange", "fine"),
      p("M 41 28 C 24 24 8 50 8 74 C 8 84 22 82 40 76 C 44 68 44 42 41 28 Z M 59 28 C 76 24 92 50 92 74 C 92 84 78 82 60 76 C 56 68 56 42 59 28 Z", "red", "normal", true),
      p("M 30 46 C 24 52 22 58 21 63 M 30 46 C 32 54 33 60 34 66 M 70 46 C 76 52 78 58 79 63 M 70 46 C 68 54 67 60 66 66", "orange", "fine"),
      p(`${oval(19, 66, 3)} ${oval(24, 68, 3)} ${oval(20, 72, 3)} ${oval(34, 69, 3)} ${oval(79, 66, 3)} ${oval(75, 70, 3)} ${oval(81, 72, 3)}`, "purple", "fine", true),
      p("M 6 92 C 28 82 72 82 94 92", "blue", "thick"),
    ],
    parts: { windpipe: [50, 15], bronchus: [37, 41], lung: [82, 50], alveoli: [21, 69], diaphragm: [68, 86] },
  },
  digestive_system: {
    paths: [
      p(oval(50, 7, 10, 4), "red", "normal", true),
      p("M 48 11 L 48 32 M 53 11 L 53 30", "orange"),
      p("M 53 30 C 70 26 82 38 75 50 C 69 59 54 57 50 50 C 58 48 58 40 48 34", "red", "normal", true),
      p("M 45 34 C 30 28 16 36 18 48 C 30 53 42 47 46 41 Z", "green", "normal", true),
      p("M 25 88 L 25 64 C 25 58 29 57 34 58 L 68 58 C 75 58 77 61 77 66 L 77 84 C 77 91 64 91 55 91 L 51 97", "purple", "thick"),
      p("M 50 51 C 40 56 34 62 40 66 C 50 68 60 62 67 67 C 70 73 36 68 34 74 C 34 80 67 72 67 79 C 66 85 40 78 36 85", "orange"),
    ],
    parts: { mouth: [55, 7], food_pipe: [50, 21], stomach: [70, 42], liver: [29, 42], small_intestine: [50, 74], large_intestine: [77, 76] },
  },
  atom_parts: {
    paths: [
      p(oval(50, 50, 24), "grey", "fine"),
      p(oval(50, 50, 42), "grey", "fine"),
      p(`${oval(46, 45, 4.5)} ${oval(55, 48, 4.5)} ${oval(47, 55, 4.5)}`, "red", "normal", true),
      p(`${oval(53, 41, 4.5)} ${oval(41, 50, 4.5)} ${oval(54, 57, 4.5)}`, "grey", "normal", true),
      p("M 44 45 L 48 45 M 46 43 L 46 47 M 53 48 L 57 48 M 55 46 L 55 50 M 45 55 L 49 55 M 47 53 L 47 57", "red", "fine"),
      p(`${oval(50, 26, 3)} ${oval(50, 74, 3)} ${oval(92, 50, 3)}`, "blue", "normal", true),
    ],
    parts: { nucleus: [50, 50], proton: [46, 45], neutron: [54, 57], electron: [92, 50], shell: [20, 20] },
  },
  bar_magnet: {
    paths: [
      p("M 28 42 L 50 42 L 50 58 L 28 58 Z", "red", "normal", true),
      p("M 50 42 L 72 42 L 72 58 L 50 58 Z", "blue", "normal", true),
      p("M 36 54 L 36 46 L 42 54 L 42 46", "red"),
      p("M 64 47 C 59 44 57 49 61 50 C 66 51 63 56 58 53", "blue"),
      p("M 28 46 C 0 4 100 4 72 46 M 32 42 C 24 18 76 18 68 42 M 28 54 C 0 96 100 96 72 54 M 32 58 C 24 82 76 82 68 58", "green", "fine"),
      p("M 47 11 L 53 14.5 L 47 18 M 47 20.5 L 53 24 L 47 27.5 M 47 82 L 53 85.5 L 47 89 M 47 72.5 L 53 76 L 47 79.5", "green"),
    ],
    parts: { north_pole: [31, 50], south_pole: [69, 50], field_lines: [72, 22] },
  },
  water_cycle: {
    paths: [
      p(oval(86, 13, 8), "orange", "normal", true),
      p("M 73 13 L 69 13 M 77 22 L 74 25 M 86 25 L 86 29 M 95 22 L 97 25", "orange", "fine"),
      p("M 4 92 L 22 50 L 32 64 L 38 57 L 56 92 Z", "green", "normal", true),
      p("M 56 84 C 61 80 66 88 72 84 C 78 80 84 88 96 84 L 96 96 L 52 96 Z", "blue", "normal", true),
      p("M 31 66 C 27 74 40 77 42 83 C 44 89 50 90 55 90", "blue", "thick"),
      p("M 14 32 C 3 32 3 19 14 20 C 15 8 31 7 35 15 C 46 11 53 24 44 32 Z", "blue", "normal", true),
      p("M 15 37 L 12 44 M 24 37 L 21 44 M 33 37 L 30 44 M 42 37 L 39 44", "blue"),
      p("M 64 78 C 60 71 68 66 64 59 C 61 53 66 50 65 45 M 76 78 C 72 71 80 66 76 59 C 73 53 78 50 77 45", "orange"),
      p("M 61 49 L 65 44 L 68 49 M 73 49 L 77 44 L 80 49 M 70 34 C 66 26 60 23 52 22 M 57 18 L 51 22 L 57 26", "orange"),
    ],
    parts: { sun: [86, 13], vapour: [77, 58], cloud: [28, 21], rain: [22, 41], river: [37, 77], sea: [78, 90], mountain: [16, 76] },
  },
  // Sides 3, 4 and 5, with every unit square drawn: 9 + 16 = 25.
  pythagoras_squares: {
    paths: [
      p("M 33.2 37.6 L 33.2 62.8 L 8 62.8 L 8 37.6 Z", "green", "normal", true),
      p("M 16.4 37.6 L 16.4 62.8 M 8 46 L 33.2 46 M 24.8 37.6 L 24.8 62.8 M 8 54.4 L 33.2 54.4", "green", "fine"),
      p("M 33.2 62.8 L 66.8 62.8 L 66.8 96.4 L 33.2 96.4 Z", "purple", "normal", true),
      p("M 41.6 62.8 L 41.6 96.4 M 33.2 71.2 L 66.8 71.2 M 50 62.8 L 50 96.4 M 33.2 79.6 L 66.8 79.6 M 58.4 62.8 L 58.4 96.4 M 33.2 88 L 66.8 88", "purple", "fine"),
      p("M 33.2 37.6 L 66.8 62.8 L 92 29.2 L 58.4 4 Z", "orange", "normal", true),
      p("M 39.9 42.6 L 65.1 9 M 38.2 30.9 L 71.8 56.1 M 46.6 47.7 L 71.8 14.1 M 43.3 24.2 L 76.9 49.4 M 53.4 52.7 L 78.6 19.1 M 48.3 17.4 L 81.9 42.6 M 60.1 57.8 L 85.3 24.2 M 53.4 10.7 L 87 35.9", "orange", "fine"),
      p("M 33.2 37.6 L 66.8 62.8 L 33.2 62.8 Z", "blue", "thick"),
      p("M 33.2 57.8 L 38.2 57.8 L 38.2 62.8", "blue"),
    ],
    parts: { right_angle: [37, 59], side_a: [33, 50], side_b: [52, 63], hypotenuse: [50, 50], square_a: [21, 50], square_b: [46, 84], square_c: [63, 33] },
  },
  // The two lower angles fit beside the top one along the parallel line, so the three make a straight angle.
  triangle_angles: {
    paths: [
      p("M 42 16 L 12 86 L 88 86 Z", "blue", "thick"),
      p("M 4 16 L 96 16", "grey", "normal"),
      p("M 12 86 L 27 86 A 15 15 0 0 0 17.9 72.2 Z M 42 16 L 27 16 A 15 15 0 0 0 36.1 29.8 Z", "orange", "normal", true),
      p("M 88 86 L 79.8 73.5 A 15 15 0 0 0 73 86 Z M 42 16 L 57 16 A 15 15 0 0 1 50.2 28.5 Z", "purple", "normal", true),
      p("M 42 16 L 36.1 29.8 A 15 15 0 0 0 50.2 28.5 Z", "green", "normal", true),
    ],
    parts: { angle_a: [21, 80], angle_b: [79, 81], angle_c: [43, 26], copy_of_a: [33, 22], copy_of_b: [51, 21], parallel_line: [84, 16] },
  },
  // Half past three: the short hand has already left the 3.
  clock_face: {
    paths: [
      p(oval(50, 50, 46), "blue", "thick", true),
      p("M 50.0 10.0 L 50.0 6.0 M 70.0 15.4 L 72.0 11.9 M 84.6 30.0 L 88.1 28.0 M 90.0 50.0 L 94.0 50.0 M 84.6 70.0 L 88.1 72.0 M 70.0 84.6 L 72.0 88.1 M 50.0 90.0 L 50.0 94.0 M 30.0 84.6 L 28.0 88.1 M 15.4 70.0 L 11.9 72.0 M 10.0 50.0 L 6.0 50.0 M 15.4 30.0 L 11.9 28.0 M 30.0 15.4 L 28.0 11.9", "blue", "fine"),
      p("M 45 15 L 47 13 L 47 22 M 51 15 C 52 12 57 12 56 16 C 56 18 52 20 51 22 L 57 22", "blue"),
      p("M 80 46 C 82 44 86 45 84 48 C 83 50 82 50 82 50 C 86 50 86 55 83 55 C 81 55 80 54 80 53", "blue"),
      p("M 52 79 C 48 80 47 84 48 87 C 50 89 53 88 53 85 C 52 82 49 83 48 85", "blue"),
      p("M 15 54 C 19 53 20 49 19 46 C 17 44 14 45 14 48 C 15 51 18 50 19 48", "blue"),
      p("M 50 50 L 69.3 55.2", "red", "thick"),
      p("M 50 50 L 50 77", "green", "thick"),
      p(oval(50, 50, 2.5), "blue", "normal", true),
    ],
    parts: { hour_hand: [62, 53], minute_hand: [50, 67], twelve: [51, 17], three: [83, 50], six: [50, 84], nine: [17, 49], minute_marks: [28, 13] },
  },
  ionic_bond: {
    paths: [
      p(`${oval(26, 50, 9)}`, "red", "normal", true),
      p("M 26 46 L 26 54 M 22 50 L 30 50", "red"),
      p(oval(26, 50, 20), "grey", "fine"),
      p(oval(74, 50, 9), "red", "normal", true),
      p("M 74 46 L 74 54 M 70 50 L 78 50", "red"),
      p(oval(74, 50, 20), "grey", "fine"),
      p(oval(43, 40, 2.6), "orange", "normal", true),
      p("M 44 34 C 47 22 56 22 60 31 M 53.5 29 L 60 32 L 62 25", "orange"),
      p(`${oval(74, 30, 2.2)} ${oval(80, 31, 2.2)} ${oval(94, 50, 2.2)} ${oval(92, 57, 2.2)} ${oval(74, 70, 2.2)} ${oval(68, 69, 2.2)} ${oval(54, 53, 2.2)}`, "blue", "normal", true),
    ],
    parts: { sodium: [22, 58], chlorine: [78, 58], electron_given: [43, 40], outer_electrons: [94, 50], shell: [10, 38] },
  },
  // Two hydrogen atoms share electrons with one oxygen atom.
  covalent_bond: {
    paths: [
      p(oval(50, 40, 25), "blue", "normal", true),
      p(oval(19, 66, 16), "grey", "normal", true),
      p(oval(81, 66, 16), "grey", "normal", true),
      p(oval(50, 40, 6), "red", "normal", true),
      p(`${oval(19, 66, 4)} ${oval(81, 66, 4)}`, "red", "normal", true),
      p(`${oval(30, 53, 2.4)} ${oval(33, 58, 2.4)} ${oval(70, 53, 2.4)} ${oval(67, 58, 2.4)}`, "orange", "normal", true),
      p(`${oval(46, 20, 2.2)} ${oval(54, 20, 2.2)} ${oval(46, 60, 2.2)} ${oval(54, 60, 2.2)}`, "blue", "normal", true),
    ],
    parts: { oxygen: [50, 40], hydrogen: [84, 70], shared_pair: [32, 55], lone_pair: [54, 20] },
  },
  // Seen from above the North Pole. The lit half always faces the Sun.
  moon_phases: {
    paths: [
      p(oval(46, 50, 9), "blue", "normal", true),
      p("M 41 46 C 45 44 47 48 44 51 M 48 54 C 51 52 53 54 52 56", "green", "fine"),
      p(oval(46, 50, 34), "grey", "fine"),
      ...([[80, 50], [70, 26], [46, 16], [22, 26], [12, 50], [22, 74], [46, 84], [70, 74]] as Pt[]).flatMap(([x, y]) => [
        p(oval(x, y, 6), "grey", "normal", true),
        p(`M ${x} ${y - 6} A 6 6 0 0 1 ${x} ${y + 6} Z`, "orange", "normal", true),
      ]),
      p("M 98 20 L 88 20 M 98 40 L 90 40 M 98 60 L 90 60 M 98 80 L 88 80", "orange"),
      p("M 91 17 L 87 20 L 91 23 M 93 37 L 89 40 L 93 43 M 93 57 L 89 60 L 93 63 M 91 77 L 87 80 L 91 83", "orange", "fine"),
    ],
    parts: { sunlight: [94, 20], earth: [46, 50], new_moon: [78, 50], crescent: [70, 28], first_quarter: [46, 16], gibbous: [22, 26], full_moon: [12, 50], last_quarter: [46, 84] },
  },
  // The axis leans the same way on both sides of the Sun: that is the whole idea.
  seasons: {
    paths: [
      p(oval(50, 50, 38, 20), "grey", "fine"),
      p(oval(50, 50, 9), "orange", "normal", true),
      p("M 50 36 L 50 31 M 50 64 L 50 69 M 63 50 L 69 50 M 37 50 L 31 50 M 59 41 L 63 37 M 41 41 L 37 37 M 59 59 L 63 63 M 41 59 L 37 63", "orange"),
      ...([12, 88] as const).flatMap((x) => [
        p(oval(x, 50, 9), "blue", "normal", true),
        p(`M ${x - 5} 61.5 L ${x + 5} 38.5`, "red", "thick"),
        p(`M ${x - 8.2} 46.4 L ${x + 8.2} 53.6`, "green"),
      ]),
      p("M 48 27.5 L 42 30.3 L 48 33", "grey"),
    ],
    parts: { sun: [50, 50], summer_in_north: [15, 45], winter_in_north: [90, 44], tilted_axis: [17, 38.5], equator: [80, 46.5], orbit: [66, 68] },
  },
  // One pair of chromosomes. The tips have changed places, so all four cells at the end differ.
  meiosis_stages: {
    paths: [
      p(`${oval(50, 17, 18, 14)} ${oval(26, 51, 14, 12.5)} ${oval(74, 51, 14, 12.5)}`, "blue", "thick"),
      p([12, 37, 63, 88].map((x) => oval(x, 86, 10)).join(" "), "blue", "thick"),
      p("M 40 32 L 32 38 M 34 33.5 L 32 38 L 37 38.5 M 60 32 L 68 38 M 66 33.5 L 68 38 L 63 38.5", "grey"),
      p("M 20 65 L 15 73 M 14.5 68.5 L 15 73 L 19.5 71 M 31 65 L 35 73 M 30.5 71 L 35 73 L 36 68.5 M 69 65 L 65 73 M 64 68.5 L 65 73 L 69.5 71 M 80 65 L 85 73 M 80.5 71 L 85 73 L 85.5 68.5", "grey"),
      p("M 40 11 L 44 17 L 40 23 M 48 11 L 44 17 L 48 23 M 22 45 L 26 51 L 22 57 M 30 45 L 26 51 L 30 57", "purple", "thick"),
      p("M 52 11 L 56 17 L 52 23 M 60 11 L 56 17 L 60 23 M 70 45 L 74 51 L 70 57 M 78 45 L 74 51 L 78 57", "orange", "thick"),
      p("M 10.4 80.6 L 14 86 L 10.4 91.4 M 38.6 80.6 L 35 86 L 38.6 91.4", "purple", "thick"),
      p("M 61.4 80.6 L 65 86 L 61.4 91.4 M 89.6 80.6 L 86 86 L 89.6 91.4", "orange", "thick"),
      p("M 45.6 19.4 L 48 23 M 27.6 53.4 L 30 57 M 36.6 88.0 L 39 91.6", "orange", "thick"),
      p("M 54.4 19.4 L 52 23 M 72.4 53.4 L 70 57 M 63.4 88.0 L 61 91.6", "purple", "thick"),
    ],
    parts: { parent_cell: [63, 7.2], homologous_pair: [40, 12], crossing_over: [50, 23], first_division: [65, 35.5], two_cells: [12.5, 48], sister_chromatids: [78, 46], second_division: [18, 69], four_cells: [97.5, 83] },
  },
  mitosis_stages: {
    paths: [
      ...([[25, 26], [75, 26], [25, 74]] as Pt[]).map(([x, y]) => p(oval(x, y, 20, 19), "blue", "thick")),
      // Prophase: the copied chromosomes are thick, and the nucleus is still there.
      p(oval(25, 26, 13), "grey", "fine"),
      p("M 17 20 L 23 28 M 23 20 L 17 28", "purple", "thick"),
      p("M 27 24 L 33 32 M 33 24 L 27 32", "orange", "thick"),
      // Metaphase: in one line in the middle.
      p("M 57 26 L 75 18 L 93 26 L 75 34 Z M 57 26 L 93 26", "green", "fine"),
      p("M 72 14 L 78 22 M 78 14 L 72 22", "purple", "thick"),
      p("M 72 30 L 78 38 M 78 30 L 72 38", "orange", "thick"),
      // Anaphase: the sister chromatids move apart.
      p("M 7 74 L 14 69 M 7 74 L 14 79 M 43 74 L 36 69 M 43 74 L 36 79", "green", "fine"),
      p("M 19 65 L 14 69 L 19 73 M 31 65 L 36 69 L 31 73", "purple", "thick"),
      p("M 19 75 L 14 79 L 19 83 M 31 75 L 36 79 L 31 83", "orange", "thick"),
      // Telophase: two nuclei, and the cell pinches in.
      p("M 75 63 C 70 52 53 56 53 74 C 53 92 70 96 75 85 C 80 96 97 92 97 74 C 97 56 80 52 75 63 Z", "blue", "thick"),
      p(`${oval(64, 74, 7.5)} ${oval(86, 74, 7.5)}`, "grey", "fine"),
      p("M 61 71 L 65 73 M 83 71 L 87 73", "purple", "thick"),
      p("M 62 77 L 66 76 M 84 77 L 88 76", "orange", "thick"),
    ],
    parts: { prophase: [9, 15], metaphase: [91, 15], anaphase: [9, 85], telophase: [93, 87], chromosome: [20, 24], spindle_fibres: [63, 23.5], sister_chromatids: [33, 81], new_nucleus: [86, 67] },
  },
  day_and_night: {
    paths: [
      p(oval(10, 50, 6, 14), "orange", "normal", true),
      p("M 22 30 L 40 30 M 22 43 L 38 43 M 22 57 L 38 57 M 22 70 L 40 70", "orange"),
      p("M 36 27 L 41 30 L 36 33 M 34 40 L 39 43 L 34 46 M 34 54 L 39 57 L 34 60 M 36 67 L 41 70 L 36 73", "orange", "fine"),
      p(oval(70, 50, 25), "blue", "thick"),
      p("M 70 25 A 25 25 0 0 1 70 75 Z", "purple", "normal", true),
      p("M 54 40 C 62 36 64 46 58 52 C 54 56 50 50 52 46 M 74 56 C 82 52 86 58 80 64", "green", "normal", true),
      p("M 80 14 L 76 25 M 64 75 L 60 86", "grey", "thick"),
      p("M 56 90 C 64 96 78 95 85 86 M 79 87 L 86 85 L 86 92", "green"),
    ],
    parts: { sun: [10, 50], sunlight: [28, 43], day: [58, 60], night: [84, 44], axis: [79, 17], rotation: [70, 94] },
  },
  image_in_eye: {
    paths: [
      p(oval(70, 50, 25), "blue", "thick"),
      p("M 49 37 C 43 45 43 55 49 63 C 55 55 55 45 49 37 Z", "purple", "normal", true),
      p("M 8 68 L 8 32 M 4 38 L 8 32 L 12 38", "green", "thick"),
      p("M 8 32 L 88 67 M 8 68 L 88 33 M 8 32 L 49 40 L 88 67 M 8 68 L 49 60 L 88 33", "orange", "fine"),
      p("M 88 35 L 88 66 M 85 60 L 88 66 L 91 60", "green"),
      p("M 94 55 L 99 57 M 93 61 L 99 65", "grey", "thick"),
    ],
    parts: { object: [8, 50], light_rays: [28, 41], lens: [49, 57], image: [88, 58], retina: [93, 40], optic_nerve: [96, 60] },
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
  // Brass grows more than iron, so it is on the outside of the bend and the strip curls towards the iron.
  bimetallic_strip: {
    paths: [
      p("M 3 20 L 12 20 L 12 46 L 3 46 Z", "grey", "thick", true),
      p("M 64 28 L 69 28 M 73 28 L 78 28 M 82 28 L 87 28 M 91 28 L 96 28 L 96 33 M 96 36 L 96 38 L 92 38 M 88 38 L 83 38 M 79 38 L 77 38", "grey", "fine"),
      p("M 12 28 C 40 28 68 36 88 62 L 84 65 C 65 41 39 33 12 33 Z", "orange", "normal", true),
      p("M 12 33 C 39 33 65 41 84 65 L 80 68 C 62 46 38 38 12 38 Z", "blue", "normal", true),
      p("M 97 44 C 98 50 97 54 94 58 M 94 52 L 94 58 L 99 56", "red"),
      p("M 40 62 C 47 70 51 76 48 84 C 45 91 34 91 32 84 C 30 78 36 74 40 62 Z", "red", "normal", true),
      p("M 40 76 C 44 80 44 86 40 87 C 36 86 36 81 40 76 Z", "orange", "fine", true),
    ],
    parts: { fixed_end: [7, 33], brass: [52, 37], iron: [50, 43], cold_position: [84, 28], bent_free_end: [84, 64], flame: [40, 80] },
  },
  photosynthesis: {
    paths: [
      p(oval(14, 14, 8), "orange", "normal", true),
      p("M 14 2 L 14 -1 M 26 14 L 29 14 M 22 6 L 25 3 M 6 22 L 3 25 M 14 26 L 14 29", "orange", "fine"),
      p("M 28 17 L 42 27 M 37 27 L 42 27 L 41 22 M 19 28 L 29 36 M 24 36 L 29 36 L 28 31", "orange"),
      p("M 2 74 L 98 74", "orange", "thick"),
      p("M 49 74 C 51 62 49 48 51 28 M 53 74 C 55 62 53 48 54 28", "green"),
      p("M 52 30 C 46 20 46 10 53 3 C 60 11 60 21 52 30 Z", "green", "normal", true),
      p("M 50 50 C 40 52 28 48 24 37 C 36 33 47 38 50 50 Z", "green", "normal", true),
      p("M 54 58 C 60 42 74 36 88 40 C 84 56 70 64 54 58 Z", "green", "normal", true),
      p("M 52 28 L 53 10 M 49 49 L 31 39 M 56 57 L 80 44 M 64 52 L 65 45 M 70 49 L 75 52", "green", "fine"),
      p("M 51 74 L 51 95 M 51 79 C 44 82 38 84 34 90 M 51 79 C 58 82 64 84 68 90 M 51 86 C 47 89 45 92 44 96 M 51 86 C 55 89 57 92 58 96", "orange"),
      p("M 30 98 C 34 97 38 95 41 91 M 37 91 L 41 91 L 41 95", "blue"),
      p("M 51.5 70 L 51.5 60 M 49 63 L 51.5 60 L 54 63", "blue", "thick"),
      p("M 98 54 C 94 53 90 52 85 50 M 88 47 L 85 50 L 89 53", "grey", "thick"),
      p("M 76 36 C 77 29 80 24 86 20 M 81 20 L 86 20 L 85 25", "blue", "normal"),
      p(`${oval(90, 15, 2)} ${oval(95, 10, 1.5)} ${oval(88, 8, 1.3)}`, "blue", "fine", true),
      p("M 68 47 L 71 45 L 74 47 L 74 51 L 71 53 L 68 51 Z", "red", "normal", true),
    ],
    parts: { sunlight: [32, 20], leaf: [36, 42], carbon_dioxide: [93, 52], oxygen: [89, 15], glucose: [71, 49], water: [51, 66], roots: [40, 85], soil: [82, 74] },
  },
  induction_coil: {
    paths: [
      p("M 2 28 L 18 28 L 18 44 L 2 44 Z", "blue", "normal", true),
      p("M 18 28 L 34 28 L 34 44 L 18 44 Z", "red", "normal", true),
      p("M 12.5 33 C 8 30.5 6.5 35 10 36 C 13.5 37 12 41.5 7 39.5", "blue"),
      p("M 23 40 L 23 32 L 29 40 L 29 32", "red"),
      p("M 8 18 L 30 18 M 25 14.5 L 30 18 L 25 21.5", "orange", "thick"),
      p("M 36 32 C 42 26 50 25 58 27 M 36 36 L 58 36 M 36 40 C 42 46 50 47 58 45 M 44 24 L 48 26 L 44 29 M 44 33.5 L 48 36 L 44 38.5 M 44 43 L 48 46 L 44 48.5", "green", "fine"),
      ...[54, 62, 70, 78, 86].map((x) => p(oval(x, 36, 5, 19), "orange")),
      p("M 54 55 L 54 82 L 60 82 M 86 55 L 86 82 L 80 82", "blue"),
      p(oval(70, 82, 10), "blue", "thick", true),
      p("M 63 80 C 66 75 74 75 77 80", "grey", "fine"),
      p("M 70 88 L 75 78", "red"),
    ],
    parts: { magnet: [10, 42], north_pole: [31, 42], motion: [14, 18], field_lines: [42, 46], coil: [70, 18], near_face: [50, 29], wire: [86, 68], galvanometer: [70, 90] },
  },
  // f is 15 units and both drawings are to scale: 1/v = 1/f + 1/u.
  convex_lens_far: {
    paths: [
      p("M 1 50 L 99 50", "grey", "fine"),
      p("M 50 18 C 57 30 57 70 50 82 C 43 70 43 30 50 18 Z", "blue", "normal", true),
      p("M 10 50 L 10 30 M 6.5 35 L 10 30 L 13.5 35", "green", "thick"),
      p("M 10 30 L 50 30 L 74 62 M 27 26.5 L 32 30 L 27 33.5", "orange"),
      p("M 10 30 L 74 62 M 25 33.5 L 28 39 L 22 40", "red"),
      p("M 74 50 L 74 62 M 70.5 57 L 74 62 L 77.5 57", "purple", "thick"),
      p([20, 35, 65, 80].map((x) => oval(x, 50, 1.3)).join(" "), "purple", "normal", true),
    ],
    parts: { object: [10, 42], image: [74, 58], lens: [50, 22], focus_1: [35, 50], focus_2: [65, 50], twice_focus_1: [20, 50], twice_focus_2: [80, 50], optical_centre: [50, 50] },
  },
  convex_lens_near: {
    paths: [
      p("M 1 50 L 99 50", "grey", "fine"),
      p("M 38 18 C 45 30 45 70 38 82 C 31 70 31 30 38 18 Z", "blue", "normal", true),
      p("M 16 50 L 16 36 M 12.5 41 L 16 36 L 19.5 41", "green", "thick"),
      p("M 16 36 L 38 36 L 85 80 M 25 32.5 L 30 36 L 25 39.5", "orange"),
      p("M 16 36 L 85 80 M 59 59.5 L 61 64.5 L 55 65.5", "red"),
      p("M 85 50 L 85 80 M 81 74.5 L 85 80 L 89 74.5", "purple", "thick"),
      p([8, 23, 53, 68].map((x) => oval(x, 50, 1.3)).join(" "), "purple", "normal", true),
    ],
    parts: { object: [16, 44], image: [85, 70], lens: [38, 22], focus_1: [23, 50], focus_2: [53, 50], twice_focus_1: [8, 50], twice_focus_2: [68, 50], optical_centre: [38, 50] },
  },
  // f is 24 units in the first one and 20 in the second. Both are to scale: 1/v + 1/u = 1/f.
  // Glass of index 1.5 and light at 40 degrees: the ray inside is at 25.4 degrees, and leaves parallel to the first.
  // Light above the threshold frequency: one photon frees one electron, and some of its energy is used up in leaving.
  photoelectric_effect: {
    paths: [
      p("M 6 72 L 94 72 L 94 90 L 6 90 Z", "blue", "thick", true),
      p("M 4 20 q 7.3 -0.9 4.5 5.9 q -2.8 6.8 4.5 5.9 q 7.3 -0.9 4.5 5.9 q -2.8 6.8 4.5 5.9 q 7.3 -0.9 4.5 5.9 q -2.8 6.8 4.5 5.9 M 24 20 q 7.3 -0.9 4.5 5.9 q -2.8 6.8 4.5 5.9 q 7.3 -0.9 4.5 5.9 q -2.8 6.8 4.5 5.9 q 7.3 -0.9 4.5 5.9 q -2.8 6.8 4.5 5.9", "purple", "thick"),
      p("M 33.2 54.1 L 34 59 L 29.4 57 M 53.2 54.1 L 54 59 L 49.4 57", "purple", "thick"),
      p("M 62 65 L 72 32 M 67.7 36.2 L 72 32 L 73.2 37.9 M 78 65 L 93 38 M 87.9 41.2 L 93 38 L 93 44", "green", "thick"),
      p(`${[[61, 68], [77, 68], [20, 81], [36, 81], [52, 81], [68, 81], [84, 81]].map(([x, y]) => oval(x, y, 2.2)).join(" ")}`, "orange", "normal", true),
    ],
    parts: { photon: [17.5, 38], metal_surface: [90, 76], free_electron: [77, 68], bound_electron: [36, 81], kinetic_energy: [68, 45] },
  },
  // Gravity is the same size and points down at every place, also at the top, where the velocity is zero.
  ball_thrown_up: {
    paths: [
      p("M 4 94 L 96 94", "grey", "thick"),
      p(`${dashes(30, 86, 30, 20, 8)} ${dashes(70, 20, 70, 86, 8)} M 30 16 Q 50 2 70 16`, "grey"),
      p(`${oval(30, 88, 4)} ${oval(30, 50, 4)} ${oval(50, 9.5, 4)} ${oval(70, 50, 4)} ${oval(70, 88, 4)}`, "blue", "thick", true),
      p("M 22 88 L 22 58 M 19.6 62.4 L 22 58 L 24.4 62.4 M 22 50 L 22 36 M 19.6 40.4 L 22 36 L 24.4 40.4 M 78 50 L 78 64 M 80.4 59.6 L 78 64 L 75.6 59.6 M 78 68 L 78 90 M 80.4 85.6 L 78 90 L 75.6 85.6", "green", "thick"),
      p("M 38 50 L 38 66 M 40.4 61.6 L 38 66 L 35.6 61.6 M 50 15 L 50 31 M 52.4 26.6 L 50 31 L 47.6 26.6 M 62 50 L 62 66 M 64.4 61.6 L 62 66 L 59.6 61.6", "orange", "thick"),
    ],
    parts: { velocity_up: [22, 70], slowing_down: [22, 42], highest_point: [50, 5.5], gravity: [50, 24], speeding_up: [78, 58], ground: [92, 94], ball: [30, 88] },
  },
  // Demand moves right, supply stays. The meeting point moves up and to the right: a higher price, a larger amount.
  demand_rises: {
    paths: [
      p("M 10 6 L 10 92 L 96 92 M 7 11 L 10 6 L 13 11 M 91 89 L 96 92 L 91 95", "grey", "thick"),
      p("M 24 86 L 86 24", "green", "thick"),
      p("M 16 36 L 66 86", "blue", "thick"),
      p("M 28 18 L 92 82", "orange", "thick"),
      p(`${dashes(45, 65, 10, 65, 6)} ${dashes(45, 65, 45, 92, 5)} ${dashes(60, 50, 10, 50, 9)} ${dashes(60, 50, 60, 92, 7)}`, "grey"),
      p("M 26 40 L 47 40 M 42.2 37.4 L 47 40 L 42.2 42.6", "red", "thick"),
      p(`${oval(45, 65, 2)} ${oval(60, 50, 2)}`, "purple", "normal", true),
    ],
    parts: { supply: [82, 28], old_demand: [62, 82], new_demand: [88, 78], old_price: [10, 65], new_price: [10, 50], old_meeting_point: [45, 65], new_meeting_point: [60, 50], shift_right: [36, 40] },
  },
  // Supply moves left, demand stays. The meeting point moves up and to the left: a higher price, a smaller amount.
  supply_falls: {
    paths: [
      p("M 10 6 L 10 92 L 96 92 M 7 11 L 10 6 L 13 11 M 91 89 L 96 92 L 91 95", "grey", "thick"),
      p("M 18 16 L 88 86", "blue", "thick"),
      p("M 38 86 L 92 32", "green", "thick"),
      p("M 14 78 L 72 20", "orange", "thick"),
      p(`${dashes(63, 61, 10, 61, 9)} ${dashes(63, 61, 63, 92, 6)} ${dashes(47, 45, 10, 45, 7)} ${dashes(47, 45, 47, 92, 8)}`, "grey"),
      p("M 84 37 L 60 37 M 64.8 39.6 L 60 37 L 64.8 34.4", "red", "thick"),
      p(`${oval(63, 61, 2)} ${oval(47, 45, 2)}`, "purple", "normal", true),
    ],
    parts: { demand: [26, 24], old_supply: [88, 36], new_supply: [70, 22], old_price: [10, 61], new_price: [10, 45], old_meeting_point: [63, 61], new_meeting_point: [47, 45], shift_left: [72, 37] },
  },
  // One step: the nucleophile comes from behind, both are half joined in the middle, and the three bonds turn over.
  sn2_attack: {
    paths: [
      p("M 50 20 L 62 20 M 50 20 L 45 9 M 50 20 L 41 27 M 50 20 L 48 32 M 50 51 L 50 40 M 50 51 L 45 61 M 50 51 L 56 60 M 38 82 L 50 82 M 50 82 L 55 71 M 50 82 L 59 89 M 50 82 L 52 94", "blue", "thick"),
      p(`${dashes(38, 51, 46, 51, 3)} ${dashes(54, 51, 62, 51, 3)}`, "grey"),
      p("M 29 39 L 25 39 L 25 63 L 29 63 M 71 39 L 75 39 L 75 63 L 71 63", "grey"),
      p(`${oval(50, 20, 4)} ${oval(50, 51, 4)} ${oval(50, 82, 4)}`, "blue", "normal", true),
      p(`${oval(18, 20, 4)} ${oval(34, 51, 4)} ${oval(34, 82, 4)}`, "green", "normal", true),
      p(`${oval(66, 20, 4)} ${oval(66, 51, 4)} ${oval(76, 82, 4)}`, "red", "normal", true),
      p("M 24 20 L 38 20 M 33.6 17.6 L 38 20 L 33.6 22.4", "green", "thick"),
      p("M 62 82 L 70 82 M 66.5 80.1 L 70 82 L 66.5 83.9", "red"),
      p("M 87 24 L 87 44 M 89.4 39.6 L 87 44 L 84.6 39.6 M 87 58 L 87 78 M 89.4 73.6 L 87 78 L 84.6 73.6", "grey"),
    ],
    parts: { nucleophile: [18, 20], attack_from_behind: [30, 20], carbon: [50, 82], leaving_group: [66, 20], transition_state: [75, 43], turned_over: [55, 71], group_gone: [76, 82] },
  },
  // Two steps: the group leaves slowly and a flat ion is left. Then the nucleophile joins fast, from either side.
  sn1_steps: {
    paths: [
      p("M 44 20 L 56 20 M 44 20 L 39 9 M 44 20 L 35 27 M 44 20 L 42 32 M 50 51 L 50 40 M 50 51 L 45 61 M 50 51 L 56 60 M 14 82 L 27 82 M 27 82 L 32 71 M 27 82 L 36 89 M 27 82 L 29 94 M 63 82 L 76 82 M 63 82 L 58 71 M 63 82 L 54 89 M 63 82 L 61 94", "blue", "thick"),
      p(`${oval(44, 20, 4)} ${oval(50, 51, 4)} ${oval(27, 82, 4)} ${oval(63, 82, 4)}`, "blue", "normal", true),
      p(`${oval(60, 20, 4)}`, "red", "normal", true),
      p("M 66 20 L 76 20 M 72.5 18.1 L 76 20 L 72.5 21.9", "red"),
      p(`${oval(20, 51, 4)} ${oval(78, 51, 4)} ${oval(12, 82, 4)} ${oval(79, 82, 4)}`, "green", "normal", true),
      p("M 26 51 L 39 51 M 34.6 48.6 L 39 51 L 34.6 53.4 M 72 51 L 61 51 M 65.4 53.4 L 61 51 L 65.4 48.6", "green"),
      p("M 54.5 40 L 60.5 40 M 57.5 37 L 57.5 43", "orange", "thick"),
      p("M 91 24 L 91 44 M 93.4 39.6 L 91 44 L 88.6 39.6 M 91 58 L 91 78 M 93.4 73.6 L 91 78 L 88.6 73.6", "grey"),
    ],
    parts: { leaving_group: [60, 20], carbon: [44, 20], slow_step: [91, 33], flat_carbocation: [50, 51], nucleophile: [20, 51], fast_step: [91, 67], two_products: [27, 82] },
  },
  glass_slab: {
    paths: [
      p("M 6 34 L 94 34 L 94 68 L 6 68 Z", "blue", "normal", true),
      p(`${dashes(38, 10, 38, 56, 7)} ${dashes(54.1, 48, 54.1, 94, 7)}`, "grey"),
      p(`${dashes(38, 34, 86.9, 92.2, 11)}`, "grey"),
      p("M 14.9 6.4 L 38 34 M 26.6 16.4 L 27.7 21.7 L 22.6 19.7", "orange", "thick"),
      p("M 38 34 L 54.1 68 M 48 48.9 L 47.7 54.4 L 43.2 51.2", "orange", "thick"),
      p("M 54.1 68 L 76 94 M 64.6 76.4 L 65.7 81.8 L 60.6 79.8", "orange", "thick"),
      p("M 38 22 Q 33.8 22.4 30.3 24.8 M 38 47 Q 40.9 47.1 43.6 45.7", "green"),
      p("M 54.1 80.0 Q 58.4 79.8 61.8 77.2", "green"),
      p("M 69.6 86.4 L 76.8 80.3", "red"),
    ],
    parts: { incident_ray: [20, 12.6], normal: [38, 14], refracted_ray: [47.6, 54], emergent_ray: [74.1, 91.7], lateral_displacement: [73.2, 83.3], angle_of_incidence: [33.9, 22.7], angle_of_emergence: [58.2, 79.3], angle_of_refraction: [40.9, 46.7] },
  },
  // A slope of 30 degrees. The weight is 30 long, so its two parts are 26 into the slope and 15 along it.
  incline_forces: {
    paths: [
      p("M 6 90 L 96 90 L 96 38 Z", "blue", "normal", true),
      p("M 42.4 69 L 63.2 57 L 55.2 43.1 L 34.4 55.1 Z", "blue", "thick", true),
      p(`${dashes(48.8, 56.1, 61.8, 78.6, 5)} ${dashes(61.8, 78.6, 48.8, 86.1, 3)}`, "grey"),
      p("M 48.8 56.1 L 48.8 86.1 M 51.4 81.2 L 48.8 86.1 L 46.1 81.2", "orange", "thick"),
      p("M 48.8 56.1 L 35.8 33.6 M 35.9 39.1 L 35.8 33.6 L 40.5 36.4", "purple", "thick"),
      p("M 59.2 50.1 L 73 42.1 M 67.5 42.2 L 73 42.1 L 70.2 46.8", "green", "thick"),
      p("M 20 90 Q 20.2 85.8 18.1 83", "red"),
    ],
    parts: { block: [37.8, 53.1], weight: [48.8, 76.1], normal_force: [38.8, 38.8], friction: [67.8, 45.1], slope: [90, 60], angle: [19.6, 86.5], weight_into_slope: [58.8, 73.4], weight_along_slope: [55.3, 82.3] },
  },
  // Current up, so the field goes into the board on the right. A positive charge moving up is pulled to the wire.
  wire_and_charge: {
    paths: [
      p("M 30 4 L 30 96", "blue", "thick"),
      p("M 26.6 28.1 L 30 22 L 33.4 28.1", "red", "thick"),
      p("M 44 16 L 48 20 M 48 16 L 44 20 M 60 16 L 64 20 M 64 16 L 60 20 M 88 16 L 92 20 M 92 16 L 88 20 M 44 32 L 48 36 M 48 32 L 44 36 M 60 32 L 64 36 M 64 32 L 60 36 M 88 32 L 92 36 M 92 32 L 88 36 M 44 68 L 48 72 M 48 68 L 44 72 M 60 68 L 64 72 M 64 68 L 60 72 M 76 68 L 80 72 M 80 68 L 76 72 M 88 68 L 92 72 M 92 68 L 88 72", "grey"),
      p(`${[[8, 18], [18, 18], [8, 34], [18, 34], [8, 52], [18, 52], [8, 70], [18, 70]].map(([x, y]) => oval(x, y, 1.1)).join(" ")}`, "grey", "normal", true),
      p(`${oval(76, 50, 6)} M 73 50 L 79 50 M 76 47 L 76 53`, "purple", "thick"),
      p("M 76 44 L 76 16 M 73.1 21.3 L 76 16 L 78.9 21.3", "green", "thick"),
      p("M 70 50 L 42 50 M 47.3 52.9 L 42 50 L 47.3 47.1", "orange", "thick"),
      p("M 30 86 L 76 86 M 34 83.5 L 30 86 L 34 88.5 M 72 83.5 L 76 86 L 72 88.5", "grey"),
    ],
    parts: { wire: [30, 62], current: [30, 24], charge: [81, 53], velocity: [76, 24], force: [52, 50], field_into_board: [90, 34], field_out_of_board: [8, 34], distance: [56, 86] },
  },
  // Cut off from the battery: the same charge and the same field in both, and twice the gap below.
  capacitor_pulled_apart: {
    paths: [
      p("M 36 6 L 36 38", "red", "thick"),
      p("M 50 6 L 50 38", "blue", "thick"),
      p("M 28 10 L 32 10 M 30 8 L 30 12 M 28 18 L 32 18 M 30 16 L 30 20 M 28 26 L 32 26 M 30 24 L 30 28 M 28 34 L 32 34 M 30 32 L 30 36", "red"),
      p("M 54 10 L 58 10 M 54 18 L 58 18 M 54 26 L 58 26 M 54 34 L 58 34", "blue"),
      p("M 38 14 L 48 14 M 44.9 12.3 L 48 14 L 44.9 15.7 M 38 22 L 48 22 M 44.9 20.3 L 48 22 L 44.9 23.7 M 38 30 L 48 30 M 44.9 28.3 L 48 30 L 44.9 31.7", "purple"),
      p("M 36 44 L 50 44 M 36 42 L 36 46 M 50 42 L 50 46", "grey"),
      p("M 36 56 L 36 88", "red", "thick"),
      p("M 64 56 L 64 88", "blue", "thick"),
      p("M 28 60 L 32 60 M 30 58 L 30 62 M 28 68 L 32 68 M 30 66 L 30 70 M 28 76 L 32 76 M 30 74 L 30 78 M 28 84 L 32 84 M 30 82 L 30 86", "red"),
      p("M 68 60 L 72 60 M 68 68 L 72 68 M 68 76 L 72 76 M 68 84 L 72 84", "blue"),
      p("M 38 64 L 62 64 M 58.9 62.3 L 62 64 L 58.9 65.7 M 38 72 L 62 72 M 58.9 70.3 L 62 72 L 58.9 73.7 M 38 80 L 62 80 M 58.9 78.3 L 62 80 L 58.9 81.7", "purple"),
      p("M 36 94 L 64 94 M 36 92 L 36 96 M 64 92 L 64 96", "grey"),
      p("M 75 72 L 94 72 M 88.7 69.1 L 94 72 L 88.7 74.9", "orange", "thick"),
    ],
    parts: { positive_plate: [36, 10], negative_plate: [50, 10], small_gap: [43, 44], field_lines: [48, 72], same_charge: [30, 76], large_gap: [50, 94], pull_apart: [86, 72] },
  },
  concave_mirror_near: {
    paths: [
      p("M 2 56 L 98 56", "grey", "fine"),
      p("M 53 14 C 62.3 40 62.3 72 53 98", "blue", "thick"),
      p("M 48 56 L 48 42 M 45 46.5 L 48 42 L 51 46.5", "green", "thick"),
      p("M 48 42 L 60 42 L 24 63 M 44 47.5 L 39 54.2 L 46 53.9", "orange"),
      p("M 48 42 L 60 56 L 36 84 M 47.5 66.5 L 46 72.3 L 51.6 70.2", "red"),
      p(`${dashes(60, 42, 84, 28)} ${dashes(60, 56, 84, 28, 6)}`, "grey"),
      p("M 84 56 L 84 28 M 80 34 L 84 28 L 88 34", "purple", "thick"),
      p([12, 36].map((x) => oval(x, 56, 1.3)).join(" "), "purple", "normal", true),
    ],
    parts: { object: [48, 50], image: [84, 42], mirror: [55, 91], focus: [36, 56], centre_of_curvature: [12, 56], pole: [60, 56], reflected_ray: [40, 79] },
  },
  concave_mirror_far: {
    paths: [
      p("M 2 45 L 98 45", "grey", "fine"),
      p("M 83 5 C 92.3 30 92.3 60 83 85", "blue", "thick"),
      p("M 30 45 L 30 21 M 26.5 26.5 L 30 21 L 33.5 26.5", "green", "thick"),
      p("M 30 21 L 90 21 L 53 65.4 M 54 17.5 L 59 21 L 54 24.5", "orange"),
      p("M 30 21 L 90 45 L 38 65.8 M 57 28 L 62 33.8 L 54.5 34.6", "red"),
      p("M 60 45 L 60 57 M 56.5 52 L 60 57 L 63.5 52", "purple", "thick"),
      p([50, 70].map((x) => oval(x, 45, 1.3)).join(" "), "purple", "normal", true),
    ],
    parts: { object: [30, 36], image: [60, 53], mirror: [85, 79], focus: [70, 45], centre_of_curvature: [50, 45], pole: [90, 45] },
  },
  benzene_resonance: {
    paths: [
      p("M 23.0 10.0 L 36.9 18.0 L 36.9 34.0 L 23.0 42.0 L 9.1 34.0 L 9.1 18.0 Z", "blue", "thick"),
      p("M 23.0 14.2 L 33.2 20.1 M 33.2 31.9 L 23.0 37.8 M 12.8 31.9 L 12.8 20.1", "orange"),
      p("M 77.0 10.0 L 90.9 18.0 L 90.9 34.0 L 77.0 42.0 L 63.1 34.0 L 63.1 18.0 Z", "blue", "thick"),
      p("M 87.2 20.1 L 87.2 31.9 M 77.0 37.8 L 66.8 31.9 M 66.8 20.1 L 77.0 14.2", "orange"),
      p("M 43 26 L 57 26 M 47 22 L 43 26 L 47 30 M 53 22 L 57 26 L 53 30", "purple"),
      p("M 50.0 55.0 L 64.7 63.5 L 64.7 80.5 L 50.0 89.0 L 35.3 80.5 L 35.3 63.5 Z", "blue", "thick", true),
      p("M 50.0 55.0 L 50.0 49.0 M 64.7 63.5 L 69.9 60.5 M 64.7 80.5 L 69.9 83.5 M 50.0 89.0 L 50.0 95.0 M 35.3 80.5 L 30.1 83.5 M 35.3 63.5 L 30.1 60.5", "grey"),
      p(oval(50, 72, 10), "green", "thick"),
    ],
    parts: { first_structure: [10, 24], second_structure: [90, 24], resonance_arrow: [50, 26], resonance_hybrid: [35.3, 70], pi_cloud: [59, 76], carbon: [64.7, 63.5], hydrogen: [50, 94] },
  },
  synapse: {
    paths: [
      p("M 40 3 L 40 15 C 40 24 14 22 12 37 C 11 47 18 52 26 52 L 43 52 C 43 43 57 43 57 52 L 74 52 C 82 52 89 47 88 37 C 86 22 60 24 60 15 L 60 3", "blue", "thick", true),
      p(`${oval(31, 35, 6)} ${oval(50, 32, 6)} ${oval(69, 36, 6)}`, "purple", "normal", true),
      p([[29, 34], [33, 36], [48, 31], [52, 33], [67, 35], [71, 37], [47, 50], [53, 50], [50, 56], [42, 60], [58, 60], [51, 64]].map(([x, y]) => oval(x, y, 1.1)).join(" "), "orange", "normal", true),
      p("M 7 74 L 93 74 C 95 84 91 96 85 96 L 15 96 C 9 96 5 84 7 74 Z", "orange", "thick", true),
      p("M 27 69 L 27 79 M 33 69 L 33 79 M 47 69 L 47 79 M 53 69 L 53 79 M 67 69 L 67 79 M 73 69 L 73 79", "green", "thick"),
      p("M 9 34 L 17 36 M 8 41 L 17 41", "green", "thick"),
      p("M 50 3 L 50 18 M 46 13 L 50 18 L 54 13", "red"),
    ],
    parts: { impulse: [50, 7], axon_terminal: [80, 30], synaptic_vesicle: [69, 36], calcium_channel: [10, 38], neurotransmitter: [42, 60], synaptic_cleft: [84, 63], receptor: [27, 71], postsynaptic_membrane: [89, 75] },
  },
  octahedral_splitting: {
    paths: [
      p("M 5 94 L 5 6 M 1.5 12 L 5 6 L 8.5 12", "grey"),
      p(levels([11, 18, 25, 32, 39], 50, 3.5), "blue"),
      p(`${dashes(45, 50, 62, 26)} ${dashes(45, 50, 58, 66, 4)} ${dashes(46, 50, 90, 50, 9)}`, "grey", "fine"),
      p(levels([63, 74], 26, 8), "orange", "thick"),
      p(levels([59, 69, 79], 66, 7), "green", "thick"),
      p("M 94 27 L 94 65 M 91 32 L 94 27 L 97 32 M 91 60 L 94 65 L 97 60", "purple"),
    ],
    parts: { energy: [5, 14], five_d_orbitals: [27, 50], eg: [72, 26], t2g: [72, 66], splitting_energy: [94, 44], average_energy: [52, 50] },
  },
  tetrahedral_splitting: {
    paths: [
      p("M 5 94 L 5 6 M 1.5 12 L 5 6 L 8.5 12", "grey"),
      p(levels([11, 18, 25, 32, 39], 50, 3.5), "blue"),
      p(`${dashes(45, 50, 58, 38, 4)} ${dashes(45, 50, 62, 68, 4)} ${dashes(46, 50, 90, 50, 9)}`, "grey", "fine"),
      p(levels([59, 69, 79], 38, 7), "orange", "thick"),
      p(levels([63, 74], 68, 8), "green", "thick"),
      p("M 94 39 L 94 67 M 91 44 L 94 39 L 97 44 M 91 62 L 94 67 L 97 62", "purple"),
    ],
    parts: { energy: [5, 14], five_d_orbitals: [27, 50], t2: [72, 38], e: [72, 68], splitting_energy: [94, 56], average_energy: [52, 50] },
  },
  dna_replication: {
    paths: [
      // The old double helix on the right, and its two strands coming apart at the fork.
      p("M 98 43 C 92 43 90 57 84 57 C 78 57 76 43 70 43 C 65 43 62 47 58 47 C 44 45 30 28 4 16", "blue", "thick"),
      p("M 98 57 C 92 57 90 43 84 43 C 78 43 76 57 70 57 C 65 57 62 53 58 53 C 44 55 30 72 4 84", "purple", "thick"),
      p("M 96 45 L 96 55 M 84 44 L 84 56 M 81 46 L 81 54 M 71 44 L 71 56 M 67 45 L 67 55", "grey", "fine"),
      // The leading strand grows towards the fork in one piece.
      p("M 14 29 C 27 35 37 43 45 47 M 38 47 L 45 47 L 41 41", "green", "thick"),
      p("M 6 25 L 14 29", "orange", "thick"),
      // The lagging strand grows away from the fork, one piece at a time.
      p("M 41 56 L 32 61 M 36 56 L 32 61 L 38 62 M 25 65 L 16 69 M 20 64 L 16 69 L 22 70 M 14 70 L 5 74", "green", "thick"),
      p("M 46 54 L 41 56 M 30 63 L 25 65", "orange", "thick"),
      p("M 55 42 L 63 42 L 66 50 L 63 58 L 55 58 L 52 50 Z", "red", "normal", true),
      p(oval(33, 38, 6, 5), "orange", "normal", true),
      p(oval(14.5, 70, 4.5, 4), "blue", "normal", true),
    ],
    parts: { old_dna: [90, 50], helicase: [62, 44], leading_strand: [24, 34], lagging_strand: [7, 73], okazaki_fragment: [35, 59], rna_primer: [43, 55], dna_polymerase: [33, 36], ligase: [14, 72] },
  },
  lcr_circuit: {
    paths: [
      p("M 40 82 L 8 82 L 8 26 L 14 26 M 32 26 L 40 26 M 64 26 L 76 26 M 82 26 L 92 26 L 92 82 L 60 82", "blue"),
      p("M 14 26 L 16 19 L 19 33 L 22 19 L 25 33 L 28 19 L 31 31 L 32 26", "red"),
      p("M 40 26 C 40 15 48 15 48 26 C 48 15 56 15 56 26 C 56 15 64 15 64 26", "purple", "thick"),
      p("M 76 14 L 76 38 M 82 14 L 82 38", "green", "thick"),
      p(oval(50, 82, 10), "orange", "thick", true),
      p("M 43 82 C 45 74 49 74 50 82 C 51 90 55 90 57 82", "orange"),
      p("M 4 60 L 8 52 L 12 60", "blue"),
    ],
    parts: { resistor: [23, 20], inductor: [52, 18], capacitor: [79, 15], ac_source: [50, 91], current: [9, 55], wire: [92, 58] },
  },
  galvanic_cell: {
    paths: [
      p("M 5 58 L 41 58 L 41 93 L 5 93 Z", "grey", "fine", true),
      p("M 59 58 L 95 58 L 95 93 L 59 93 Z", "blue", "fine", true),
      p("M 4 46 L 4 90 C 4 93 5 94 8 94 L 38 94 C 41 94 42 93 42 90 L 42 46", "blue", "thick"),
      p("M 58 46 L 58 90 C 58 93 59 94 62 94 L 92 94 C 95 94 96 93 96 90 L 96 46", "blue", "thick"),
      p("M 11 30 L 20 30 L 20 84 L 11 84 Z", "grey", "normal", true),
      p("M 80 30 L 89 30 L 89 84 L 80 84 Z", "orange", "normal", true),
      p("M 29 80 L 29 46 C 29 37 33 34 40 34 L 60 34 C 67 34 71 37 71 46 L 71 80 L 64 80 L 64 47 C 64 43 62 41 58 41 L 42 41 C 38 41 36 43 36 47 L 36 80 Z", "purple", "normal", true),
      p("M 15.5 30 L 15.5 13 L 40 13 M 60 13 L 84.5 13 L 84.5 30", "grey"),
      p(oval(50, 13, 10), "green", "thick", true),
      p("M 46 9 L 50 18 L 54 9", "green"),
      p("M 20 7 L 34 7 M 30 4 L 34 7 L 30 10", "red"),
      p("M 22 66 L 26 70 M 22 74 L 27 76", "grey", "fine"),
      p(`${oval(27, 72, 1.4)} ${oval(26, 82, 1.4)} ${oval(8, 74, 1.2)}`, "grey", "fine", true),
      p(`${oval(75, 70, 1.4)} ${oval(76, 86, 1.4)} ${oval(92, 72, 1.4)} ${oval(62, 86, 1.2)}`, "blue", "fine", true),
    ],
    parts: { zinc_anode: [12, 50], copper_cathode: [88, 50], salt_bridge: [50, 38], voltmeter: [50, 22], electron_flow: [22, 7], zinc_solution: [10, 88], copper_solution: [91, 88] },
  },
} satisfies Record<string, Figure>;

export type FigureName = keyof typeof FIGURES;
export const FIGURE_NAMES = Object.keys(FIGURES) as FigureName[];

/** Topics that one figure shows best. The first match wins. */
const BEST: [RegExp, FigureName][] = [
  [/\bmoon\b.*\b(?:phases?|shapes?|crescent)\b|\bphases? of the moon\b|चंद्रमा की कला|चाँद का आकार|நிலவின் (?:கலை|வடிவ|பிறை)|చంద్ర(?:కళ|ుని ఆకార)/i, "moon_phases"],
  // "The rainy season" is not a lesson about why there are seasons.
  [/\bseasons\b|\bsummer and winter\b|\bseason\b.*\bchange|\bchange of season|ऋतुएँ|ऋतुएं|ऋतुओं|ऋतु परिवर्तन|मौसम (?:क्यों |कैसे )?बदल|(?:सर्दी|जाड़ा|जाड़े).*गर्मी.*(?:क्यों|कैसे|कारण)|गर्मी.*(?:सर्दी|जाड़ा|जाड़े).*(?:क्यों|कैसे|कारण)|(?:सर्दी|गर्मी)[- ](?:और )?(?:सर्दी|गर्मी) का कारण|కాలాలు (?:ఎందుకు|ఎలా)|(?:వేసవి|ఎండాకాలం).*(?:చలికాలం|శీతాకాలం)|(?:చలికాలం|శీతాకాలం).*(?:వేసవి|ఎండాకాలం)|கோடை.*குளிர்கால|குளிர்கால.*கோடை|பருவ ?காலங்கள்|பருவ ?கால மாற்ற|ఋతువులు|రుతువులు/i, "seasons"],
  [/^(?!.*(?:meiosis|अर्धसूत्री)).*(?:\bmitosis\b|समसूत्री|மைட்டாசிஸ்|సమవిభజన)/i, "mitosis_stages"],
  [/^(?!.*(?:mitosis|समसूत्री)).*(?:\bmeiosis\b|अर्धसूत्री|மியோசிஸ்|ஒடுக்கற்|క్షయకరణ)/i, "meiosis_stages"],
  [/\bsynap(?:se|tic)\b|सिनैप्|सिनेप्|சினாப்|సినాప్/i, "synapse"],
  [/\bbenzene\b|बेंजीन|बेंज़ीन|பென்சீன்|బెంజీన్/i, "benzene_resonance"],
  // Only how rain comes: not acid rain, a rainbow, or prices in the rainy season.
  [/\bwater cycle\b|^(?!.*\b(?:acid|artificial|crops?|prices?|shadow)\b).*(?:\bhow (?:is |does |do )?(?:the )?rain (?:is )?(?:form|fall|come|happen|made)|\bwhy does (?:the )?rain (?:fall|come|happen)|\b(?:how|why) does it rain\b(?! (?:more|less|so|only|in)\b)|\bwhere does (?:the )?rain come)|जल.?चक्र|(?:बारिश|वर्षा|बरसात) (?:कैसे|क्यों) (?:होती|आती|बनती|गिरती)|(?:నీటి|జల) ?చక్రం|(?:వర్షం|వాన) (?:ఎలా|ఎందుకు) (?:వస్తుంది|పడుతుంది|కురుస్తుంది|ఏర్పడుతుంది)|நீர்(?:ச்| )?சுழற்சி|மழை (?:எப்படி|எவ்வாறு|ஏன்) (?:பெய்|வரு|உருவா|பொழி)/i, "water_cycle"],
  [/\bphotoelectric\b|प्रकाश.?विद्युत|ஒளிமின்|కాంతి ?విద్యుత్/i, "photoelectric_effect"],
  [/\bball\b.*\bthrown (?:straight |vertically )?up/i, "ball_thrown_up"],
  [/^(?!.*\bSN_?1).*\bSN_?2/i, "sn2_attack"],
  [/^(?!.*\bSN_?2).*\bSN_?1/i, "sn1_steps"],
  [/^(?!.*\b(?:supply shifts|law of)\b).*(?:\bdemand (?:rises|rose|grows|increases|shifts right|shifts to the right)|\b(?:rise|increase|growth) in demand)|(?:मांग|माँग) (?:में वृद्धि|बढ़)|డిమాండ్ పెరు|தேவை (?:அதிகரி|உயர்)/i, "demand_rises"],
  [/^(?!.*\b(?:demand|rises in supply)\b).*(?:\b(?:crop|harvest)s?\b.*\b(?:fail|damage|bad|poor)|\b(?:bad|poor|failed) (?:crop|harvest)|\bsupply (?:falls|fell|drops|shifts left|decreases)|\b(?:fall|drop|decrease) in supply)|पूर्ति (?:में कमी|घट)|आपूर्ति (?:में कमी|घट)|సప్లై తగ్|సరఫరా తగ్|పంట దెబ్బ|அளிப்பு குறை|வழங்கல் குறை|விளைச்சல் குறை/i, "supply_falls"],
  [/\bangles? sum\b.*\btriangle|\btriangle\b.*\b(?:angles? sum|180)|\b(?:sum of|angles (?:of|in)) .*\btriangle|त्रिभुज.*कोण.*(?:योग|180)|త్రిభుజ.*కోణా.*(?:మొత్తం|180)|முக்கோண.*கோண.*(?:கூடுதல்|180)/i, "triangle_angles"],
  [/\bglass slab\b|(?:काँच|कांच).*(?:स्लैब|पट्टिका)|గాజు.*(?:దిమ్మ|పలక|స్లాబ్)|கண்ணாடி.*(?:பாளம்|கட்டி|பலகை)/i, "glass_slab"],
  [/\b(?:blocks?|box|forces?)\b.*\b(?:slope|inclined?|incline)\b|\b(?:slope|inclined plane)\b.*\b(?:blocks?|forces?)\b/i, "incline_forces"],
  [/\b(?:capacitor|plates)\b.*\bpulled apart\b/i, "capacitor_pulled_apart"],
];
export const bestFigure = (topic: string): FigureName | null => BEST.find(([re]) => re.test(topic))?.[1] ?? null;

/** What a lesson must be about for a figure of one special thing. A cell with two beakers is not a nerve. */
const ABOUT: Partial<Record<FigureName, RegExp>> = {
  galvanic_cell: /galvanic|voltaic|daniell|electro(?:de|chem|lyt)|nernst|salt bridge|redox|batter|\bcells?\b.*\b(?:zinc|copper|emf)|zinc|\bemf\b/i,
  benzene_resonance: /benzene|aromatic|kekul|arene/i,
  meiosis_stages: /meiosis|gamete|crossing over|haploid|germ cell/i,
  mitosis_stages: /mitosis|cell division|cell cycle|chromosom/i,
  seasons: /season|summer|winter|\btilt/i,
  synapse: /synap|neuro|nerve|neuron|impulse/i,
  dna_replication: /\bdna\b|replicat/i,
  lcr_circuit: /\blcr\b|\brlc\b|impedance|resonan|reactance|alternating|\bac\b|inductor|capacitor/i,
  induction_coil: /induc|lenz|faraday|magnet|flux/i,
  photoelectric_effect: /photoelectric|photon|work function|threshold/i,
  ball_thrown_up: /thrown|upward|free fall|gravity/i,
  supply_falls: /supply|price|demand/i,
  demand_rises: /supply|price|demand/i,
  sn2_attack: /\bsn_?\s?2|nucleophil|substitution/i,
  sn1_steps: /\bsn_?\s?1|nucleophil|substitution|carbocation/i,
  glass_slab: /slab|refract/i,
  incline_forces: /slope|inclin/i,
  wire_and_charge: /wire/i,
  capacitor_pulled_apart: /capacit|plates/i,
  concave_mirror_near: /mirror/i,
  concave_mirror_far: /mirror/i,
  convex_lens_far: /lens/i,
  convex_lens_near: /lens/i,
  octahedral_splitting: /crystal|ligand|octahedr|splitting|orbital|complex/i,
  tetrahedral_splitting: /crystal|ligand|tetrahedr|splitting|orbital|complex/i,
};

/** In meiosis whole pairs part first, so the figure of mitosis would teach it wrongly. */
export const figureSuits = (name: unknown, title: string) => name !== "mitosis_stages" || !/meiosis|अर्धसूत्री|క్షయకరణ|மியோசிஸ்|ஒடுக்கற்/i.test(title);

/** Lessons in an Indian script are not checked: the names above are English. */
export function figureFits(name: unknown, lesson: string): boolean {
  const about = typeof name === "string" && Object.hasOwn(ABOUT, name) ? ABOUT[name as FigureName] : undefined;
  return !about || about.test(lesson) || (lesson.match(/[\u0900-\u0DFF]/g)?.length ?? 0) > lesson.length / 5;
}

const wordsOf = (s: string) =>
  s.toLowerCase().replace(/['’]s\b/g, "").split(/[^a-z0-9]+/).map((w) => (w.length > 3 ? w.replace(/(?<!s)s$/, "") : w)).filter((w) => w && !/^(?:of|the|a|an|in|at|to|and|on|is)$/.test(w));

/**
 * The part that a label really names. "Weight W = mg" belongs on the weight, also when the model said weight_into_slope.
 * Only a label with exactly the words of another part is moved: symbols, numbers and units do not count.
 */
export function partNamed(chosen: string, english: string, parts: string[]): string {
  const known = new Set(parts.flatMap(wordsOf));
  const said = wordsOf(english);
  const key = (words: string[]) => [...new Set(words)].sort().join(" ");
  // Any other word, as in "torn copy of angle A", says more than the name of a part.
  if (said.some((w) => !known.has(w) && w.length > 2 && !/\d/.test(w))) return chosen;
  const named = key(said.filter((w) => known.has(w)));
  if (!named || key(wordsOf(chosen)) === named) return chosen;
  const same = parts.filter((p) => key(wordsOf(p)) === named);
  return same.length === 1 ? same[0] : chosen;
}

/** The parts that carry the idea, for figures whose full set of labels is a lot to read. */
const MAIN_PARTS: Partial<Record<FigureName, string[]>> = {
  heart_parts: ["right_atrium", "left_atrium", "right_ventricle", "left_ventricle", "aorta"],
  supply_falls: ["demand", "old_supply", "new_supply", "old_price", "new_price"],
  demand_rises: ["supply", "old_demand", "new_demand", "old_price", "new_price"],
};
export const mainParts = (name: unknown): string[] | null => (typeof name === "string" && MAIN_PARTS[name as FigureName]) || null;

export function figureFor(name: unknown): Figure | null {
  return typeof name === "string" && Object.hasOwn(FIGURES, name) ? FIGURES[name as FigureName] : null;
}
