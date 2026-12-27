import { describe, expect, it } from "vitest";
import { layoutScene, MAX_SCENE_TEXTS, WIDE_W } from "@/lib/layout";
import { LAYOUTS, normalizeScene, placePath } from "@/lib/scene";
import { FIGURES } from "@/lib/figures";
import { ICONS } from "@/lib/icons";
import { iconFor } from "@/lib/pictures";
import PICTURES from "@/lib/pictures.json";
import { validateSvg } from "@/lib/svg";

const opts = { fixExpected: false, stepsMin: 3, stepsMax: 5 };
const sketch = [{ d: "M 10 50 A 40 40 0 1 0 90 50 A 40 40 0 1 0 10 50 Z", marker: "thick", color: "green" }];

function rawScene(layout: string, count: number, extra: Record<string, unknown> = {}) {
  const items = Array.from({ length: count }, (_, i) => ({
    id: `item_${i}`,
    label: ["सूरज की गर्मी", "Evaporation", "நீராவி", "మేఘాలు", "Rain", "Rivers and seas", "Soil", "Air", "Wall"][i],
    note: i === 1 ? "water turns to vapour" : "",
    step: Math.min(3, i + 1),
    color: "blue",
    sketch: i % 2 === 0 ? sketch : [],
    at: [10 + i * 10, 90 - i * 9],
    parts: 4,
    filled: i,
    points: [[10, 90 - i * 12], [50, 50], [90, 12 + i * 12]],
  }));
  return {
    layout,
    title: "Water cycle",
    x_label: "Quantity",
    y_label: "Price",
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
