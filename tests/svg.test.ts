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

  it("needs a caption on every step, max 180 chars", () => {
    expect(errorsOf(makeSvg().replace(' data-caption="Step 1: plants make food."', "")).join(" ")).toContain("data-caption");
    const long = "x".repeat(181);
    expect(errorsOf(makeSvg({ captions: [long, "Two.", "Three."] })).join(" ")).toContain("longer than 180");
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

  it("allows cross-step overlap because Board.tsx auto-hides covered earlier steps", () => {
    const overlapping = makeSvg().replace('<text x="30" y="118"', '<text x="30" y="78"');
    expect(errorsOf(overlapping)).toEqual([]);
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

describe("validateSvg: edge regressions", () => {
  it("allows normal prose containing data: and on*= inside data-caption", () => {
    const raw = makeSvg({
      captions: ["Experiment data: 10 grams.", "Turn on one=1 switch.", "Done."],
    });
    expect(errorsOf(raw)).toEqual([]);
  });

  it("rejects out-of-frame <path>, missing second url(#id), and dead <use>", () => {
    const badPath = makeSvg().replace(
      "</svg>",
      '<g data-step="4" data-caption="Path."><path d="M -40 10 L 400 20" stroke="#22303c"/></g></svg>',
    );
    expect(errorsOf(badPath).join(" ")).toContain("<path>");

    const badSecondRef = makeSvg().replace(
      "<rect ",
      '<rect marker-start="url(#arrow)" marker-end="url(#missing)" ',
    );
    expect(errorsOf(badSecondRef).join(" ")).toContain("missing");

    const badUse = makeSvg().replace("</svg>", '<g data-step="4" data-caption="Use."><use id="u1"/></g></svg>');
    expect(errorsOf(badUse).join(" ")).toContain("use");
  });

  it("handles stacked <tspan> lines without false width overflow", () => {
    const raw = makeSvg().replace(
      '<text x="30" y="78" font-size="14" fill="#1a1a19">Step 1</text>',
      '<text x="160" y="65" font-size="13" text-anchor="middle" fill="#22303c"><tspan x="160" y="65">Sunlight</tspan><tspan x="160" y="83">and water</tspan></text>',
    );
    expect(errorsOf(raw)).toEqual([]);
  });

  it("flags centered text that overflows a small circle", () => {
    const raw = makeSvg().replace(
      '<rect x="20" y="60" width="120" height="28" stroke="#1a1a19" stroke-width="2"/><text x="30" y="78" font-size="14" fill="#1a1a19">Step 1</text>',
      '<circle cx="160" cy="70" r="18" stroke="#22303c"/><text x="160" y="74" font-size="14" text-anchor="middle" fill="#22303c">Yellowed</text>',
    );
    expect(errorsOf(raw).join(" ")).toContain("overflows circle");
  });
});

it("answers with a result, not a crash, when text holds broken half-characters", () => {
  for (const half of ["\uDC00", "\uD800", "\uDC00\uD800", "\uD83D\uD83D\uDE00"]) {
    const svg = `<svg viewBox="0 0 320 300"><g data-step="1" data-caption="a"><text x="20" y="40" font-size="14">hi ${half}</text></g></svg>`.padEnd(200);
    expect(() => validateSvg(svg, { verdict: "correct" } as never)).not.toThrow();
  }
});
