import { describe, expect, it } from "vitest";
import { MAX_SCENE_TEXTS, WIDE_W } from "@/lib/ink";
import { isValidGraphSpec, renderGraphSpec as render, type GraphSpec } from "@/lib/senior/plot";
import { validateSvg } from "@/lib/svg";

/** The teacher's words are the same in every test. */
type Bare = Omit<GraphSpec, "axesSay" | "readSay" | "curves"> & { curves: Omit<GraphSpec["curves"][number], "say">[] };
const full = (spec: Bare): GraphSpec => ({ axesSay: "Here are the axes.", readSay: "This is what it shows.", ...spec, curves: spec.curves.map((c) => ({ say: "This is the curve.", ...c })) });
const renderGraphSpec = (spec: Bare, width?: number) => render(full(spec), width);

function assertValid(svg: string, width = 320) {
  const res = validateSvg(svg, { fixExpected: false, maxTexts: MAX_SCENE_TEXTS, width });
  if (!res.ok) {
    throw new Error(`validateSvg failed (w=${width}): ${res.errors.join("; ")}`);
  }
  return res;
}

describe("exact graphs", () => {
  it("plots a parabola with negative quadrant crosshair and marked vertex", () => {
    const plot = renderGraphSpec({
      title: "y = x² - 4x + 3",
      curves: [{ expr: "x^2 - 4*x + 3", label: "y = x² - 4x + 3", color: "blue" }],
      x: [-1, 5],
      xLabel: "x",
      yLabel: "y",
      mark: [{ x: 2, label: "Vertex (2, -1)" }],
    });
    expect(plot).not.toBeNull();
    expect(plot!.svg).toContain('class="exact"');
    assertValid(plot!.svg, 320);
    const wide = renderGraphSpec(
      {
        title: "y = x² - 4x + 3",
        curves: [{ expr: "x^2 - 4*x + 3", label: "y = x² - 4x + 3", color: "blue" }],
        x: [-1, 5],
        xLabel: "x",
        yLabel: "y",
        mark: [{ x: 2, label: "Vertex (2, -1)" }],
      },
      WIDE_W,
    );
    expect(wide).not.toBeNull();
    assertValid(wide!.svg, WIDE_W);
  });

  it("plots sin(x) cleanly across [-2*pi, 2*pi]", () => {
    const plot = renderGraphSpec({
      title: "y = sin(x)",
      curves: [{ expr: "sin(x)", label: "sin(x)", color: "orange" }],
      x: [-6.3, 6.3],
      xLabel: "x",
      yLabel: "y",
    });
    expect(plot).not.toBeNull();
    assertValid(plot!.svg, 320);
  });

  it("breaks 1/x cleanly at x = 0 with dashed asymptote and never connects across the pole", () => {
    const plot = renderGraphSpec({
      title: "y = 1/x",
      curves: [{ expr: "1/x", label: "y = 1/x", color: "blue" }],
      x: [-5, 5],
      xLabel: "x",
      yLabel: "y",
    });
    expect(plot).not.toBeNull();
    assertValid(plot!.svg, 320);
    // Step 2 must contain at least TWO separate 'M' subpaths (left branch & right branch)
    const step2Match = plot!.svg.match(/<g data-step="2"[^>]*>([\s\S]*?)<\/g>/);
    const curveD = step2Match?.[1].match(/d="([^"]+)"/)?.[1] ?? "";
    const moveCount = (curveD.match(/M /g) ?? []).length;
    expect(moveCount).toBeGreaterThanOrEqual(2);
    // Dashed vertical asymptote should appear in step 1
    expect(plot!.svg).toContain('stroke-dasharray="4 4"');
  });

  it("leaves sqrt(x) blank for negative x and draws smoothly for x >= 0", () => {
    const plot = renderGraphSpec({
      curves: [{ expr: "sqrt(x)", label: "y = √x", color: "green" }],
      x: [-4, 9],
      xLabel: "x",
      yLabel: "y",
    });
    expect(plot).not.toBeNull();
    assertValid(plot!.svg, 320);
  });

  it("shades the area between y = x^2 and y = x on [0, 1] (Test #4)", () => {
    const plot = renderGraphSpec({
      title: "Area between y = x² and y = x",
      curves: [
        { expr: "x^2", label: "y = x²", color: "blue" },
        { expr: "x", label: "y = x", color: "orange" },
      ],
      x: [-0.5, 1.5],
      xLabel: "x",
      yLabel: "y",
      shade: [0, 1],
      mark: [{ x: 1, label: "(1, 1)" }],
    });
    expect(plot).not.toBeNull();
    expect(plot!.svg).toContain('fill-opacity="0.22"');
    assertValid(plot!.svg, 320);
  });

  it("returns null on unsafe or malformed expressions so callers fall back safely", () => {
    expect(
      renderGraphSpec({
        curves: [{ expr: "import('fs')", label: "bad" }],
        x: [-5, 5],
        xLabel: "x",
        yLabel: "y",
      }),
    ).toBeNull();
    expect(
      renderGraphSpec({
        curves: [{ expr: "x +++", label: "bad" }],
        x: [-5, 5],
        xLabel: "x",
        yLabel: "y",
      }),
    ).toBeNull();
    expect(
      renderGraphSpec({
        curves: [{ expr: "sqrt(-10 - x^2)", label: "empty" }],
        x: [-5, 5],
        xLabel: "x",
        yLabel: "y",
      }),
    ).toBeNull();
  });

  it("gives each curve its own step, and the area the last one", () => {
    const spec: Bare = { curves: [{ expr: "x^2", label: "y = x^2" }, { expr: "x", label: "y = x" }], x: [-0.5, 1.5], xLabel: "x", yLabel: "y", shade: [0, 1] };
    expect(renderGraphSpec(spec)!.steps).toHaveLength(4);
    expect(renderGraphSpec({ ...spec, shade: undefined })!.steps.at(-1)!.caption).toBe("This is the curve. This is what it shows.");
    expect(renderGraphSpec({ ...spec, shade: undefined, curves: spec.curves.slice(0, 1) })!.steps).toHaveLength(3);
  });

  it("refuses a graph with broken numbers or no words", () => {
    const spec = full({ curves: [{ expr: "x", label: "y = x" }], x: [0, 1], xLabel: "x", yLabel: "y" });
    expect(isValidGraphSpec(spec)).toBe(true);
    expect(isValidGraphSpec({ ...spec, shade: ["a", 1] })).toBe(false);
    expect(isValidGraphSpec({ ...spec, readSay: "" })).toBe(false);
    expect(isValidGraphSpec({ ...spec, mark: [{ label: "top" }] })).toBe(false);
  });

  it("never joins the branches of tan x", () => {
    const plot = renderGraphSpec({
      title: "t", x: [-6.283, 6.283], xLabel: "x", yLabel: "y", axesSay: "a", readSay: "b",
      curves: [{ expr: "tan(x)", label: "y = tan x", say: "s" }],
    } as unknown as Parameters<typeof renderGraphSpec>[0]);
    const curve = [...plot!.svg.matchAll(/<path d="([^"]*)"[^>]*stroke-width="2.4"/g)].map((m) => m[1]).join(" ");
    expect(curve.match(/M/g)).toHaveLength(5);
  });
});
