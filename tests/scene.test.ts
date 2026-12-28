import { describe, expect, it } from "vitest";
import { layoutScene, MAX_SCENE_TEXTS, WIDE_W } from "@/lib/layout";
import { LAYOUTS, normalizeScene, placePath } from "@/lib/scene";
import { fit } from "@/lib/ink";
import { bestFigure, figureFits, figureSuits, FIGURES, mainParts, partNamed } from "@/lib/figures";
import { ICONS } from "@/lib/icons";
import { iconFor } from "@/lib/pictures";
import PICTURES from "@/lib/pictures.json";
import type { Spot } from "@/lib/point";
import { SCENE_SCHEMA } from "@/lib/schemas";
import { validateSvg } from "@/lib/svg";

const opts = { fixExpected: false, stepsMin: 3, stepsMax: 5 };
const sketch = [{ d: "M 10 50 A 40 40 0 1 0 90 50 A 40 40 0 1 0 10 50 Z", marker: "thick", color: "green" }];

function rawScene(layout: string, count: number, extra: Record<string, unknown> = {}) {
  const items = Array.from({ length: count }, (_, i) => ({
    id: `item_${i}`,
    label: ["सूरज की गर्मी", "Evaporation", "நீராவி", "మేఘాలు", "Rain", "Rivers and seas", "Soil", "Air", "Wall"][i],
    note: layout === "timeline" ? `${1857 + i * 15}` : i === 1 ? "water turns to vapour" : "",
    step: Math.min(3, i + 1),
    color: "blue",
    sketch: i % 2 === 0 ? sketch : [],
    at: [10 + i * 10, 90 - i * 9],
    parts: 4,
    filled: i,
    points: [[10, 90 - i * 12], [50, 50], [90, 12 + i * 12]],
    shape: ["polygon", "line", "arrow", "angle", "circle", "point"][i % 6],
    level: ["sky", "ground", "below"][i % 3],
    x: (i * 37) % 100,
    value: i - 3,
    count: [12, 100, 7][i % 3],
    across: [4, 10, 3][i % 3],
    parent: i ? `item_${Math.floor((i - 1) / 2)}` : "",
    cells: ["Word", "2 × 4 = 8", "நீராவி மேலே செல்கிறது"],
  }));
  return {
    layout,
    title: "Water cycle",
    x_label: "Quantity",
    y_label: "Price",
    range: [-10, 10],
    items,
    links: items.slice(1).map((it, i) => ({
      from: items[i].id,
      to: it.id,
      label: "then",
      step: 1,
      color: "orange",
      marker: "normal",
    })),
    steps: [{ caption: "One.", highlight: "item_0" }, { caption: 'Two "quoted" & more.' }, { caption: "Three." }],
    ...extra,
  };
}

describe("placePath", () => {
  it("moves absolute and relative paths onto the board", () => {
    expect(placePath("M 0 0 L 100 100", 0.5, 10, 20)).toBe("M 10 20 L 60 70");
    expect(placePath("m 10 10 l 20 0 h 10 v 10 z", 1, 0, 0)).toBe("M 10 10 L 30 10 L 40 10 L 40 20 Z");
    expect(placePath("M 10 50 A 40 40 0 1 0 90 50", 0.5, 0, 0)).toBe("M 5 25 A 20 20 0 1 0 45 25");
  });

  it("finds a picture only for a true match", () => {
    expect(iconFor("Tigers")).toBe(ICONS.tiger);
    expect(iconFor("water vapour")).toBe(ICONS.steam);
    expect(iconFor("the Sun")).toBe(ICONS.sun);
    expect(iconFor("Elephants")).not.toBeNull();
    expect(iconFor("kidneys")).toEqual(iconFor("kidney"));
    for (const none of ["wifi router", "", undefined, "constructor"]) expect(iconFor(none)).toBeNull();
  });

  it("accepts every icon path", () => {
    for (const [name, paths] of Object.entries(ICONS)) {
      for (const path of paths) expect(placePath(path.d, 1, 0, 0), `${name}: ${path.d}`).not.toBeNull();
    }
  });

  it("accepts every imported picture", () => {
    for (const [name, shapes] of Object.entries(PICTURES)) {
      for (const [, , d] of shapes) expect(placePath(d, 1, 0, 0), name).not.toBeNull();
    }
  });

  it("accepts every figure path and label point", () => {
    for (const [name, figure] of Object.entries(FIGURES)) {
      for (const path of figure.paths) expect(placePath(path.d, 1, 0, 0), `${name}: ${path.d}`).not.toBeNull();
      for (const [x, y] of Object.values(figure.parts)) expect(Math.min(x, y, 100 - x, 100 - y)).toBeGreaterThanOrEqual(0);
    }
  });

  it("refuses broken, unsafe or out of range paths", () => {
    for (const d of ["", "L 1 1", "M 1", "M 0 0 L 300 0", 'M 0 0" onload="x', "M 0 0 url(#a)"]) {
      expect(placePath(d, 1, 0, 0)).toBeNull();
    }
  });
});

describe("normalizeScene and layoutScene", () => {
  const sizes: Record<string, number[]> = {
    flow: [2, 3, 4, 5, 6],
    cycle: [3, 4, 5, 6],
    hub: [2, 4, 6, 7],
    compare: [2, 4, 6],
    labelled: [3, 6, 9],
    bars: [1, 3, 4],
    graph: [1, 2],
    place: [2, 5, 8],
    geometry: [1, 5, 9],
    numberline: [1, 6],
    groups: [1, 3],
    lines: [2, 6],
    timeline: [2, 6],
    table: [2, 7],
    tree: [3, 9],
  };

  for (const layout of LAYOUTS) {
    for (const count of sizes[layout]) {
      it(`lays out ${layout} with ${count} items without breaking a drawing rule`, () => {
        const { scene, errors } = normalizeScene(rawScene(layout, count), opts);
        expect(errors).toEqual([]);
        const wide = validateSvg(layoutScene(scene!, WIDE_W), { fixExpected: false, maxTexts: MAX_SCENE_TEXTS, width: WIDE_W });
        expect(wide.ok ? [] : wide.errors).toEqual([]);
        const result = validateSvg(layoutScene(scene!), { fixExpected: false, maxTexts: MAX_SCENE_TEXTS });
        expect(result.ok ? [] : result.errors).toEqual([]);
      });
    }
  }

  it("crosses out the wrong idea in the fix step only", () => {
    const raw = rawScene("cycle", 5, {
      wrong_idea: "Clouds are water bags",
      right_idea: "Clouds are tiny drops",
      steps: [{ caption: "One." }, { caption: "Two.", fix: true }, { caption: "Three." }],
    });
    const { scene } = normalizeScene(raw, { ...opts, fixExpected: true });
    const result = validateSvg(layoutScene(scene!), { fixExpected: true });
    expect(result.ok && result.drawing.steps.map((s) => s.fix)).toEqual([false, true, false]);
  });

  it("needs one fix step, but not the wrong and right idea pair", () => {
    const strict = { ...opts, fixExpected: true };
    expect(normalizeScene(rawScene("flow", 3), strict).errors.join(" ")).toContain("fix");
    const raw = rawScene("flow", 3, {
      wrong_idea: "Only one",
      steps: [{ caption: "One." }, { caption: "Two.", fix: true }, { caption: "Three." }],
    });
    expect(normalizeScene(raw, strict).scene).toMatchObject({ wrong_idea: "", right_idea: "" });
  });

  it("drops bad sketch paths and links instead of failing", () => {
    const raw = rawScene("flow", 2, { links: [{ from: "item_0", to: "nope", step: 1 }] });
    raw.items[0].sketch = [{ d: "M 0 0 L 999 0", marker: "thick", color: "green" }];
    const { scene } = normalizeScene(raw, opts);
    expect(scene?.links).toEqual([]);
    expect(scene?.items[0].sketch).toEqual([]);
  });

  it("never draws a link before both of its items", () => {
    const { scene } = normalizeScene(rawScene("flow", 3), opts);
    expect(scene?.links.map((l) => l.step)).toEqual([2, 3]);
  });

  it("puts a thing with many arrows in the middle", () => {
    const raw = rawScene("flow", 5, {
      links: [0, 1, 3, 4].map((i) => ({ from: `item_${i}`, to: "item_2", step: 1, color: "blue", marker: "normal" })),
    });
    const { scene } = normalizeScene(raw, opts);
    expect(scene).toMatchObject({ layout: "hub" });
    expect(scene!.items[0].id).toBe("item_2");
    expect(normalizeScene(rawScene("flow", 5), opts).scene!.layout).toBe("flow");
  });

  it("escapes model text", () => {
    const raw = rawScene("flow", 2);
    raw.items[0].label = '<script>x</script>"&';
    const svg = layoutScene(normalizeScene(raw, opts).scene!);
    expect(svg).not.toContain("<script");
    expect(svg).toContain("&amp;");
  });

  for (const [name, figure] of Object.entries(FIGURES)) {
    it(`labels the ready figure ${name}`, () => {
      const items = Object.keys(figure.parts).map((part, i) => ({
        id: `p${i}`, label: part.replace("_", " "), part, step: 1 + (i % 3), color: "blue", at: [1, 1],
      }));
      items.push({ id: "extra", label: "Not a part", part: "engine", step: 1, color: "blue", at: [50, 50] });
      const raw = { layout: "flow", figure: name, title: "Parts", items, links: [], steps: [{ caption: "One." }, { caption: "Two." }, { caption: "Three." }] };
      const { scene, errors } = normalizeScene(raw, opts);
      expect(errors).toEqual([]);
      expect(scene!.items.slice(1).map((it) => it.at)).toEqual(Object.values(figure.parts));
      const result = validateSvg(layoutScene(scene!), { fixExpected: false, maxTexts: MAX_SCENE_TEXTS });
      expect(result.ok ? [] : result.errors).toEqual([]);
    });
  }
});

describe("fraction bars", () => {
  const bars = (label: string, parts: number, filled: number) => {
    const raw = rawScene("bars", 1) as { items: Record<string, unknown>[] };
    raw.items[0] = { ...raw.items[0], label, parts, filled };
    return normalizeScene(raw, opts).errors.join();
  };

  it("must match the fraction written beside them", () => {
    expect(bars("3/4", 4, 3)).toBe("");
    expect(bars("1/2", 4, 2)).toBe("");
    expect(bars("Pizza", 4, 3)).toBe("");
    expect(bars("6/4", 4, 6)).toContain("not 6/4");
    expect(bars("2/3", 4, 3)).toContain("not 2/3");
  });
});

it("draws a thing that appears twice only once, with the arrow coming back to it", () => {
  const item = (id: string, label: string, step: number) => ({ id, label, step, color: "blue" });
  const { scene } = normalizeScene(
    {
      layout: "cycle",
      title: "Loop",
      items: [item("body", "Body cells", 1), item("right", "Right heart", 1), item("lungs", "Lungs", 2), item("again", "body cells", 3)],
      links: [["body", "right"], ["right", "lungs"], ["lungs", "again"], ["again", "body"]].map(([from, to]) => ({ from, to, step: 1, color: "blue", marker: "normal" })),
      steps: [1, 2, 3].map((n) => ({ caption: `s${n}`, highlight: n === 3 ? "again" : "" })),
    },
    { fixExpected: false, stepsMin: 3, stepsMax: 6 },
  );
  expect(scene?.items.map((i) => i.id)).toEqual(["body", "right", "lungs"]);
  expect(scene?.links.map((l) => `${l.from}-${l.to}`)).toEqual(["body-right", "right-lungs", "lungs-body"]);
  expect(scene?.steps[2].highlight).toBe("body");
});

describe("boards that are not boxes and arrows", () => {
  const steps = [{ caption: "One." }, { caption: "Two." }, { caption: "Three." }];
  const make = (raw: Record<string, unknown>) => {
    const { scene, errors } = normalizeScene({ title: "T", links: [], steps, ...raw }, opts);
    expect(errors).toEqual([]);
    return scene!;
  };
  const base = { step: 1, color: "blue" };

  it("keeps things in the sky above things on the ground, and those above things below it", () => {
    const spots: Spot[] = [];
    layoutScene(
      make({
        layout: "place", backdrop: "land",
        items: [
          { ...base, id: "root", label: "Root", level: "below", x: 50, icon: "root" },
          { ...base, id: "sun", label: "Sun", level: "sky", x: 10, icon: "sun" },
          { ...base, id: "tree", label: "Tree", level: "ground", x: 50, icon: "tree" },
        ],
      }), WIDE_W, spots,
    );
    const y = Object.fromEntries(spots.map((s) => [s.id, s.boxes[0][1]]));
    expect(y.sun).toBeLessThan(y.tree);
    expect(y.tree).toBeLessThan(y.root);
  });

  it("draws a right angle as a square corner, at one scale both ways", () => {
    const svg = layoutScene(
      make({
        layout: "geometry",
        items: [
          { ...base, id: "a", label: "3 cm", shape: "line", points: [[0, 0], [30, 0]] },
          { ...base, id: "b", label: "4 cm", shape: "line", points: [[0, 0], [0, 40]] },
          { ...base, id: "Angle C", label: "90°", shape: "angle", points: [[30, 0], [0, 0], [0, 40]] },
        ],
      }),
    );
    const [first, second] = [...svg.matchAll(/d="M ([\d.]+) ([\d.]+) L ([\d.]+) ([\d.]+)"/g)].map((m) => Math.hypot(+m[3] - +m[1], +m[4] - +m[2]));
    expect(first / second).toBeCloseTo(0.75, 2);
    expect(svg).not.toMatch(/ A [\d.]/);
  });

  it("accepts powers, fractions and formulas in every size of label", () => {
    const labels = ["x^2 + 3x - 40 = 0", "x = (-b ± √(b^2 - 4ac))/(2a)", "4Fe + 3O2 + 6H2O → 4Fe(OH)3", "1/2 + 1/4 = 3/4"];
    const scene = make({ layout: "lines", title: "Area = a^2", items: labels.map((label, i) => ({ ...base, id: `l${i}`, label, note: "multiply by 1/2", step: 1 })) });
    for (const width of [320, WIDE_W]) {
      const check = validateSvg(layoutScene(scene, width), { fixExpected: false, maxTexts: 30, width });
      expect(check.ok ? [] : check.errors).toEqual([]);
    }
  });

  it("stretches a graph in real units to fill its axes", () => {
    const scene = make({ layout: "graph", x_label: "x", y_label: "y", items: [{ ...base, id: "l", label: "y = 2x", points: [[0, 0], [4, 8]] }] });
    expect(scene.items[0].points).toEqual([[0, 0], [90, 90]]);
  });

  it("shades the amount a grid says it shades", () => {
    const grid = { ...base, count: 100, across: 10, filled: 0 };
    const scene = make({ layout: "groups", items: [{ ...grid, id: "all", label: "100 squares" }, { ...grid, id: "part", label: "25 shaded" }] });
    expect(scene.items.map((i) => i.filled)).toEqual([0, 25]);
  });

  it("needs real dates on a timeline, and stands loose labels side by side", () => {
    const items = ["One", "Two", "Three"].map((label, i) => ({ ...base, id: `i${i}`, label, note: "exam pattern", icon: "sun" }));
    expect(normalizeScene({ layout: "timeline", title: "T", links: [], steps, items }, opts).errors.join()).toContain("timeline");
    expect(make({ layout: "labelled", items }).layout).toBe("place");
  });

  it("ends a long label at a whole word, and never shows half a correction", () => {
    const long = "प्रेरित धारा चुंबकीय फ्लक्स के परिवर्तन का विरोध करती है और उसे धीमा करती है";
    const raw = { ...rawScene("place", 3), wrong_idea: "चुंबक की मदद", right_idea: long, steps: steps.map((s, i) => ({ ...s, fix: i === 1 })) };
    const { scene } = normalizeScene(raw, { ...opts, fixExpected: true });
    expect([scene!.wrong_idea, scene!.right_idea]).toEqual(["", ""]);
    const items = ["One", "Two", "Three"].map((label, i) => ({ ...base, id: `i${i}`, label: i ? label : long, icon: "sun" }));
    const label = make({ layout: "place", items }).items[0].label;
    expect(long.split(" ")).toEqual(expect.arrayContaining(label.split(" ")));
  });

  it("writes the reasons beside the working on a wide board", () => {
    const labels = ["N = 100", "ΔΦ = 0.01 - 0.05", "ε = -N ΔΦ/Δt", "ε = 40 V", "ε > 0", "|ε| = 40 V"];
    const scene = make({ layout: "lines", items: labels.map((label, i) => ({ ...base, id: `l${i}`, label, note: "why", step: 1 })) });
    const sizes = (w?: number) => [...layoutScene(scene, w).matchAll(/font-size="([\d.]+)"[^>]*>(?:<tspan[^>]*>)?ε/g)].map((m) => Number(m[1]));
    expect(Math.min(...sizes(WIDE_W))).toBeGreaterThan(Math.max(...sizes()));
  });

  it("gives the model a form for every layout, with the fields that layout needs", () => {
    const forms = SCENE_SCHEMA.anyOf as unknown as { properties: { layout: { enum: string[] }; items: { items: { required: string[] } } } }[];
    expect(new Set(forms.map((f) => f.properties.layout.enum[0]))).toEqual(new Set(["figure", ...LAYOUTS]));
    expect(forms.find((f) => f.properties.layout.enum[0] === "geometry")!.properties.items.items.required).toContain("points");
  });

  it("works out a curve from its formula, with a gap at each asymptote", () => {
    const steps = ["One.", "Two.", "Three.", "Four."].map((caption) => ({ caption, highlight: "", fix: false }));
    const graph = (expr: string, x_range: number[], extra: object[] = []) =>
      normalizeScene(
        { layout: "graph", title: "t", x_label: "x", y_label: "y", x_range, items: [{ id: "c", label: "curve", step: 1, color: "blue", points: [], expr }, ...extra], links: [], steps },
        { fixExpected: false, stepsMin: 3, stepsMax: 6 },
      ).scene!;
    const poles = graph("1/(x^2 - 4)", [-5, 5], [{ id: "a", label: "x = 2", step: 2, color: "orange", points: [[2, -5], [2, 5]] }]);
    expect(poles.items[0].runs).toHaveLength(3);
    expect(poles.items[1].points).toEqual([[70, 0], [70, 100]]);
    expect(graph("tan(x)", [-6.283, 6.283]).items[0].runs).toHaveLength(5);
    const line = graph("2x + 1", [0, 5], [{ id: "p", label: "(2, 5)", step: 2, color: "orange", points: [[2, 5]] }]);
    const [px, py] = line.items[1].points[0];
    expect(line.items[0].runs![0].some(([x, y]) => Math.abs(x - px) < 0.5 && Math.abs(y - py) < 0.5)).toBe(true);
    for (const scene of [poles, line]) expect(validateSvg(layoutScene(scene), { fixExpected: false, maxTexts: MAX_SCENE_TEXTS }).ok).toBe(true);
  });

  it("draws the gaps of tan x dashed, each named at its own foot", () => {
    const steps = ["One.", "Two.", "Three."].map((caption) => ({ caption, highlight: "", fix: false }));
    const gap = (id: string, label: string, x: number) => ({ id, label, points: [[x, -5], [x, 5]], step: 2, color: "orange" });
    const raw = {
      layout: "graph", title: "t", x_label: "x", y_label: "y", x_range: [-6.283, 6.283], steps,
      items: [{ id: "t", label: "y = tan x", expr: "tan(x)", points: [], step: 1, color: "blue" }, gap("a", "x = A", -1.5708), gap("b", "x = B", 1.5708)],
    };
    const svg = layoutScene(normalizeScene(raw, { fixExpected: false, stepsMin: 3, stepsMax: 6 }).scene!, WIDE_W);
    const lines = [...svg.matchAll(/d="M ([\d.]+) [\d.]+ L [^"]*"[^>]*stroke-dasharray="5 5"/g)].map((m) => Number(m[1]));
    const names = [...svg.matchAll(/<text x="([\d.]+)"[^>]*>x = [AB]</g)].map((m) => Number(m[1]));
    expect(lines).toHaveLength(2);
    expect(names).toEqual(lines);
  });

  it("leaves out a number of degrees that the drawn angle does not have", () => {
    const steps = ["One.", "Two.", "Three."].map((caption) => ({ caption, highlight: "", fix: false }));
    const item = (id: string, label: string, shape: string, points: number[][]) => ({ id, label, shape, points, step: 1, color: "blue" });
    const items = [item("a", "Base", "line", [[10, 10], [90, 10]]), item("b", "Side", "line", [[10, 10], [10, 70]]), item("r", "90°", "angle", [[90, 10], [10, 10], [10, 70]])];
    const draw = (label: string) => layoutScene(normalizeScene({ layout: "geometry", title: "t", items: [items[0], items[1], { ...items[2], label }], steps }, { fixExpected: false, stepsMin: 3, stepsMax: 6 }).scene!, WIDE_W);
    expect(draw("90°")).toContain("90°");
    expect(draw("70°")).not.toContain("70°");
    expect(["Angle sum of a triangle", "Area of a triangle", "முக்கோணக் கோணங்களின் கூடுதல்"].map(bestFigure)).toEqual(["triangle_angles", null, "triangle_angles"]);
  });

  it("puts a name on the part it names", () => {
    const at = (figure: keyof typeof FIGURES, chosen: string, english: string) => partNamed(chosen, english, Object.keys(FIGURES[figure].parts));
    expect(at("incline_forces", "weight_into_slope", "Weight W = mg")).toBe("weight");
    expect(at("incline_forces", "weight_into_slope", "Weight into the slope")).toBe("weight_into_slope");
    expect(at("incline_forces", "angle", "Slope angle 30°")).toBe("angle");
    expect(at("glass_slab", "emergent_ray", "Refracted ray r")).toBe("refracted_ray");
    expect(at("glass_slab", "angle_of_incidence", "Angle i")).toBe("angle_of_incidence");
    expect(at("triangle_angles", "copy_of_a", "Torn copy of angle A")).toBe("copy_of_a");
    expect(at("galvanic_cell", "zinc_anode", "Negative electrode")).toBe("zinc_anode");
    // In another language the English name decides.
    const steps = ["एक।", "दो।", "तीन।"].map((caption) => ({ caption, highlight: "", fix: false }));
    const item = (id: string, label: string, english: string, part: string) => ({ id, label, english, part, step: 1, color: "blue" });
    const raw = { figure: "incline_forces", title: "बल", steps, items: [item("a", "भार", "Weight", "weight_into_slope"), item("b", "घर्षण", "Friction", "friction")] };
    const { scene } = normalizeScene(raw, { fixExpected: false, stepsMin: 3, stepsMax: 6 });
    expect(scene!.items[1].at).toEqual(FIGURES.incline_forces.parts.weight);
  });

  it("labels only the main parts when a drawing was confusing", () => {
    const parts = Object.keys(FIGURES.supply_falls.parts);
    const steps = ["One.", "Two.", "Three."].map((caption) => ({ caption, highlight: "", fix: false }));
    const items = parts.map((part) => ({ id: part, label: part.replace(/_/g, " "), english: part.replace(/_/g, " "), part, step: 1, color: "blue" }));
    const raw = { figure: "supply_falls", title: "Supply falls", steps, items };
    const names = (clearer: boolean) => normalizeScene(raw, { fixExpected: false, stepsMin: 3, stepsMax: 6, clearer }).scene!.items.slice(1).map((it) => it.id);
    expect(names(false)).toEqual(parts);
    expect(names(true)).toEqual(["demand", "old_supply", "new_supply", "old_price", "new_price"]);
    for (const name of ["supply_falls", "demand_rises", "heart_parts"] as const) expect(Object.keys(FIGURES[name].parts)).toEqual(expect.arrayContaining(mainParts(name)!));
  });

  it("never ends a cut name in half a bracket", () => {
    expect(fit("Image (real, inverted and larger than the object)", 60, 15, 2).lines.join(" ")).toBe("Image");
    expect(fit("Focus (F)", 90, 15, 2).lines.join(" ")).toBe("Focus (F)");
    expect(["గాజు దిమ్మ గుండా కాంతి ఎలా వెళ్తుంది?", "A ball is thrown straight up at 20 m/s", "Explain the photoelectric effect", "Compare SN1 and SN2", "SN2 வினை", "SN1: Carbocation"].map(bestFigure)).toEqual(["glass_slab", "ball_thrown_up", "photoelectric_effect", null, "sn2_attack", "sn1_steps"]);
    expect(["Why do onion prices rise when the crop fails?", "పంట దెబ్బతింటే ఉల్లి ధర ఎందుకు పెరుగుతుంది?", "Why does the price of umbrellas rise in the rainy season?", "Demand shifts right", "Law of demand", "பருவ காலங்கள் ஏன் மாறுகின்றன?", "Why do we have seasons?", "वर्षा ऋतु में छाते महँगे क्यों?"].map(bestFigure)).toEqual(["supply_falls", "supply_falls", null, "demand_rises", null, "seasons", "seasons", null]);
  });

  it("knows a lesson on summer and winter in every language", () => {
    expect(["सर्दी और गर्मी क्यों होती है?", "सर्दी-गर्मी का कारण", "వేసవి, చలికాలం ఎందుకు వస్తాయి?", "கோடை காலமும் குளிர்காலமும் ஏன் வருகின்றன?"].map(bestFigure)).toEqual(["seasons", "seasons", "seasons", "seasons"]);
    expect(["गर्मी से धातु क्यों फैलती है?", "सर्दी में साँस से भाप क्यों निकलती है?"].map(bestFigure)).not.toContain("seasons");
  });

  it("draws the water cycle for how rain comes, and only for that", () => {
    const rain = ["How does rain form?", "How rain is formed", "Why does it rain?", "The water cycle", "बारिश कैसे होती है?", "వర్షం ఎలా వస్తుంది?", "மழை எப்படி பெய்கிறது?", "நீர்ச்சுழற்சி"];
    expect(rain.map(bestFigure)).toEqual(rain.map(() => "water_cycle"));
    const other = ["How does acid rain form?", "How is a rainbow formed?", "Why does it rain more in Mumbai than in Pune?", "Why does the price of umbrellas rise in the rainy season?", "बारिश में बाढ़ क्यों आती है?", "How do trains stop?"];
    expect(other.map(bestFigure)).not.toContain("water_cycle");
  });

  it("refuses a market whose curves slope the wrong way", () => {
    const steps = ["One.", "Two.", "Three."].map((caption) => ({ caption, highlight: "", fix: false }));
    const line = (id: string, label: string, from: number[], to: number[]) => ({ id, label, points: [from, to], step: 1, color: "blue" });
    const errorsOf = (...items: object[]) => normalizeScene({ layout: "graph", title: "t", x_label: "Q", y_label: "P", items, steps }, { fixExpected: false, stepsMin: 3, stepsMax: 6 }).errors;
    expect(errorsOf(line("d", "D: demand", [10, 90], [90, 10]), line("s", "S: supply", [90, 90], [10, 10]))).toEqual([]);
    expect(errorsOf(line("d", "D డిమాండ్", [10, 10], [90, 90]), line("s", "S: supply", [10, 10], [90, 90]))).toHaveLength(1);
    expect(errorsOf(line("s", "New supply", [10, 90], [90, 10]), line("e", "Excess of demand over supply", [10, 10], [90, 90]))).toHaveLength(1);
  });

  it("moves a name off the lines, with a thin line to what it names", () => {
    const steps = ["One.", "Two.", "Three."].map((caption) => ({ caption, highlight: "", fix: false }));
    const item = (id: string, label: string, shape: string, points: number[][]) => ({ id, label, shape, points, step: 1, color: "blue" });
    const draw = (items: object[]) => layoutScene(normalizeScene({ layout: "geometry", title: "t", items, steps }, { fixExpected: false, stepsMin: 3, stepsMax: 6 }).scene!, WIDE_W);
    const cell = [
      item("cell", "Cell", "circle", [[50, 50], [85, 50]]), item("axis", "Spindle fibres", "line", [[15, 50], [85, 50]]),
      item("one", "Chromosome 1", "line", [[33, 37], [33, 63]]), item("two", "Chromosome 2", "line", [[67, 37], [67, 63]]),
      item("mid", "Centromere", "point", [[33, 50]]), item("mid2", "Centromere", "point", [[67, 50]]),
    ];
    expect((draw(cell).match(/r="2.2"/g) ?? []).length).toBeGreaterThan(1);
    // A plain triangle has room, so nothing moves.
    expect(draw([item("t", "Triangle", "polygon", [[10, 10], [90, 10], [10, 70]]), item("a", "4 cm", "line", [[10, 10], [90, 10]])])).not.toContain('r="2.2"');
  });

  it("keeps ln x readable beside e^x", () => {
    const steps = ["One.", "Two.", "Three."].map((caption) => ({ caption, highlight: "", fix: false }));
    const curve = (id: string, expr: string) => ({ id, label: id, step: 1, color: "blue", points: [], expr });
    const { scene } = normalizeScene(
      { layout: "graph", title: "t", x_label: "x", y_label: "y", x_range: [-3, 6], items: [curve("exp", "exp(x)"), curve("log", "ln(x)"), curve("line", "x")], steps },
      { fixExpected: false, stepsMin: 3, stepsMax: 6 },
    );
    expect(Math.max(...scene!.axes!.y.map((t) => Number(t.name.replace("−", "-"))))).toBeLessThan(20);
  });

  it("sends back a jump that lands on the wrong number", () => {
    const line = (label: string) =>
      normalizeScene(
        {
          layout: "numberline", title: "t", range: [-10, 30], steps: ["One.", "Two.", "Three."].map((caption) => ({ caption, highlight: "", fix: false })),
          items: [{ id: "zero", label: "0", step: 1, color: "blue", value: 0 }, { id: "nine", label: "9", step: 2, color: "blue", value: 9 }],
          links: [{ from: "zero", to: "nine", label, step: 2, color: "blue", marker: "normal" }],
        },
        { fixExpected: false, stepsMin: 3, stepsMax: 6 },
      ).errors;
    expect(line("(-3)²")).toEqual([]);
    expect(line("(-5)²").join()).toMatch(/is 25, but its arrow ends at 9/);
  });

  it("keeps a figure for its own topic", () => {
    expect(figureFits("galvanic_cell", "How does a nerve impulse jump across a synapse?")).toBe(false);
    expect(figureFits("galvanic_cell", "Nernst equation for a Daniell cell")).toBe(true);
    expect(figureFits("synapse", "तंत्रिका आवेग कैसे आगे बढ़ता है")).toBe(true);
    expect(figureFits("plant_cell", "anything")).toBe(true);
    expect(["A 5 kg block rests on a slope of 30 degrees. Show all the forces", "Slope of a straight line", "Refraction through a glass slab", "काँच के स्लैब से अपवर्तन"].map(bestFigure)).toEqual(["incline_forces", null, "glass_slab", "glass_slab"]);
    expect(["Mitosis: Equal Division", "Meiosis: Two Divisions"].map((t) => figureSuits("mitosis_stages", t))).toEqual([true, false]);
    expect(["Why does the Moon change shape?", "Mitosis: Equal Division", "Mitosis vs Meiosis", "Photosynthesis", "Meiosis II: Sister Chromatids Separate"].map(bestFigure)).toEqual(["moon_phases", "mitosis_stages", null, null, "meiosis_stages"]);
  });
});
