import { describe, expect, it } from "vitest";
import { validateSvg } from "@/lib/svg";
import { makeSvg } from "./fixtures";

function errorsOf(raw: unknown, fixExpected = false): string[] {
  const result = validateSvg(raw, { fixExpected });
  return result.ok ? [] : result.errors;
}

describe("validateSvg: good drawings", () => {
  it("accepts a clean drawing and returns steps", () => {
    const result = validateSvg(makeSvg({ captions: ["One.", "Two.", "Three."] }), {
      fixExpected: false,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.drawing.steps).toEqual([
      { step: 1, caption: "One.", fix: false },
      { step: 2, caption: "Two.", fix: false },
      { step: 3, caption: "Three.", fix: false },
    ]);
    expect(result.drawing.svg).toContain("<svg");
    expect(result.drawing.svg).toContain('data-caption="One."');
  });

  it("accepts one fix step when a misconception must be fixed", () => {
    const result = validateSvg(makeSvg({ fix: true }), { fixExpected: true });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.drawing.steps.filter((s) => s.fix).map((s) => s.step)).toEqual([2]);
  });

  it("accepts an arrow marker reference inside the drawing", () => {
    const raw = makeSvg().replace(
      "</svg>",
      '<g data-step="4" data-caption="Arrow."><line x1="20" y1="250" x2="120" y2="250" stroke="#1a1a19" marker-end="url(#arrow)"/><text x="30" y="240" font-size="14">Flow</text></g></svg>',
    );
    expect(validateSvg(raw, { fixExpected: false }).ok).toBe(true);
  });

  it("accepts 240 to 360 height", () => {
    expect(validateSvg(makeSvg().replace("0 320 300", "0 320 240"), { fixExpected: false }).ok).toBe(true);
    expect(validateSvg(makeSvg().replace("0 320 300", "0 320 360"), { fixExpected: false }).ok).toBe(true);
  });
});

describe("validateSvg: unsafe input", () => {
  it("rejects a script tag", () => {
    expect(errorsOf(makeSvg().replace("</svg>", "<script>alert(1)</script></svg>"))).not.toEqual([]);
  });

  it("rejects event handler attributes", () => {
    expect(errorsOf(makeSvg().replace("<rect ", '<rect onclick="alert(1)" '))).not.toEqual([]);
  });

  it("rejects links and data urls", () => {
    expect(errorsOf(makeSvg().replace('fill="#1a1a19">Step 1', 'fill="url(http://evil.test/x)">Step 1'))).not.toEqual([]);
    expect(errorsOf(makeSvg().replace("</svg>", '<a href="javascript:alert(1)">x</a></svg>'))).not.toEqual([]);
  });

  it("rejects foreignObject, style, and image tags", () => {
    expect(errorsOf(makeSvg().replace("</svg>", "<foreignObject><div>x</div></foreignObject></svg>"))).not.toEqual([]);
    expect(errorsOf(makeSvg().replace("</svg>", "<style>text{fill:red}</style></svg>"))).not.toEqual([]);
    expect(errorsOf(makeSvg().replace("</svg>", '<image href="x.png"/></svg>'))).not.toEqual([]);
  });

  it("rejects attributes outside the allow list (style, transform, href)", () => {
    expect(errorsOf(makeSvg().replace("<rect ", '<rect style="fill:red" '))).not.toEqual([]);
    expect(errorsOf(makeSvg().replace("<rect ", '<rect transform="translate(10 10)" '))).not.toEqual([]);
    expect(errorsOf(makeSvg().replace("<rect ", '<rect href="x.svg" '))).not.toEqual([]);
  });

  it("rejects non-string and tiny input", () => {
    expect(validateSvg(null, { fixExpected: false }).ok).toBe(false);
    expect(validateSvg("<svg/>", { fixExpected: false }).ok).toBe(false);
  });
});

describe("validateSvg: structure", () => {
  it("needs a 320 wide viewBox", () => {
    expect(errorsOf(makeSvg().replace("0 0 320 300", "0 0 200 200")).join(" ")).toContain("viewBox");
    expect(errorsOf(makeSvg().replace("0 0 320 300", "0 0 320 100")).join(" ")).toContain("height");
  });

  it("needs at least 3 step groups", () => {
    expect(errorsOf(makeSvg({ steps: 2 })).join(" ")).toContain("at least 3");
  });

  it("needs step numbers 1, 2, 3 with no gaps", () => {
    const raw = makeSvg().replace('data-step="2"', 'data-step="5"');
    expect(errorsOf(raw).join(" ")).toContain("data-step");
  });

  it("needs step groups as direct children of svg", () => {
    const inner = makeSvg().replace(/<\/?svg[^>]*>/g, "");
    const raw = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 300" fill="none"><g>${inner}</g></svg>`;
    expect(errorsOf(raw).join(" ")).toContain("direct child");
  });

  it("needs a caption on every step, max 160 chars", () => {
    expect(errorsOf(makeSvg().replace(' data-caption="Step 1: plants make food."', "")).join(" ")).toContain("data-caption");
    const long = "x".repeat(161);
    expect(errorsOf(makeSvg({ captions: [long, "Two.", "Three."] })).join(" ")).toContain("longer than 160");
  });

  it("limits text labels per step", () => {
    let extra = "";
    for (let i = 0; i < 11; i++) extra += `<text x="30" y="${30 + i * 12}" font-size="12">L${i}</text>`;
    const raw = makeSvg().replace("</g>", `${extra}</g>`);
    expect(errorsOf(raw).join(" ")).toContain("more than 10");
  });

  it("rejects empty text labels and missing coordinates", () => {
    expect(errorsOf(makeSvg().replace(">Step 1</text>", "></text>")).join(" ")).toContain("empty text");
    expect(errorsOf(makeSvg().replace('x="30" y="78"', "")).join(" ")).toContain("needs a number for x and y");
  });

  it("rejects text that runs outside the frame", () => {
    expect(errorsOf(makeSvg().replace('x="30" y="78"', 'x="290" y="78"')).join(" ")).toContain("outside the frame");
    expect(errorsOf(makeSvg().replace('x="30" y="78"', 'x="30" y="298"')).join(" ")).toContain("outside the frame");
  });

  it("rejects text smaller than 10 or bigger than 26", () => {
    expect(errorsOf(makeSvg().replace('font-size="14"', 'font-size="6"')).join(" ")).toContain("outside 10 to 26");
    expect(errorsOf(makeSvg().replace('font-size="14"', 'font-size="40"')).join(" ")).toContain("outside 10 to 26");
  });

  it("rejects shapes outside the frame", () => {
    expect(errorsOf(makeSvg().replace('width="120"', 'width="400"')).join(" ")).toContain("outside");
  });

  it("rejects duplicate or bad ids and missing references", () => {
    expect(errorsOf(makeSvg().replace("<rect ", '<rect id="arrow" ')).join(" ")).toContain("used twice");
    expect(errorsOf(makeSvg().replace("<rect ", '<rect id="9bad" ')).join(" ")).toContain("not valid");
    expect(errorsOf(makeSvg().replace("<rect ", '<rect marker-end="url(#nope)" ')).join(" ")).toContain("no matching id");
  });
});

describe("validateSvg: fix step rule", () => {
  it("requires exactly one fix step when a misconception is being fixed", () => {
    expect(errorsOf(makeSvg({ fix: false }), true).join(" ")).toContain("data-fix");
    expect(errorsOf(makeSvg({ fix: true }), true)).toEqual([]);
  });

  it("forbids a fix step when there is no misconception", () => {
    expect(errorsOf(makeSvg({ fix: true }), false).join(" ")).toContain("do not use data-fix");
  });
});

describe("validateSvg: overlap checks", () => {
  it("rejects overlapping text inside the same step", () => {
    const raw = makeSvg().replace(
      ">Step 1</text>",
      '>Step 1</text><text x="32" y="80" font-size="14" fill="#1a1a19">Overlap</text>',
    );
    expect(errorsOf(raw).join(" ")).toContain("overlaps");
  });

  it("rejects overlapping text across steps unless the earlier step uses data-hide", () => {
    const overlapping = makeSvg().replace(
      '<text x="30" y="118"',
      '<text x="30" y="78"',
    );
    expect(errorsOf(overlapping).join(" ")).toContain("overlaps step 2");

    const hidden = overlapping.replace(
      'data-step="1"',
      'data-step="1" data-hide="true"',
    );
    expect(errorsOf(hidden)).toEqual([]);
  });

  it("rejects a later step filled shape that covers an earlier step's text", () => {
    const raw = makeSvg().replace(
      '<rect x="20" y="100" width="120" height="28" stroke="#1a1a19" stroke-width="2"/>',
      '<rect x="20" y="62" width="160" height="40" fill="#f5dcd4" stroke="#c2412d" stroke-width="2"/>',
    );
    expect(errorsOf(raw).join(" ")).toContain("filled shape covers step 1 text");

    const hidden = raw.replace('data-step="1"', 'data-step="1" data-hide="true"');
    expect(errorsOf(hidden)).toEqual([]);
  });

  it("respects text-anchor middle for bounds checking", () => {
    const centered = makeSvg().replace(
      '<text x="30" y="78" font-size="14" fill="#1a1a19">Step 1</text>',
      '<text x="160" y="78" font-size="14" text-anchor="middle" fill="#1a1a19">Centered label</text>',
    );
    expect(errorsOf(centered)).toEqual([]);

    const overflowing = makeSvg().replace(
      '<text x="30" y="78" font-size="14" fill="#1a1a19">Step 1</text>',
      '<text x="305" y="78" font-size="14" text-anchor="middle" fill="#1a1a19">Way too wide</text>',
    );
    expect(errorsOf(overflowing).join(" ")).toContain("outside the frame");
  });
});
