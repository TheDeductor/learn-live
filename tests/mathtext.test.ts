import { describe, expect, it } from "vitest";
import { fromLatex, mathParts, mathSvg, mathWords, type MathPart } from "@/lib/mathtext";

/** A short way to write the result: a/b in [ ], raised in ^{ }, lowered in _{ }, a root in √{ }. */
const show = (parts: MathPart[]): string =>
  parts.map((p) => (p.kind === "text" ? p.text : p.kind === "sup" ? `^{${p.text}}` : p.kind === "sub" ? `_{${p.text}}` : p.kind === "root" ? `√{${show(p.inner)}}` : `[${show(p.top)}|${show(p.bottom)}]`)).join("");
const set = (text: string) => show(mathParts(text));

describe("written maths", () => {
  it("writes charges, orbitals and limits as in a textbook", () => {
    const kinds = (text: string) => mathParts(text).flatMap((x) => (x.kind === "sup" || x.kind === "sub" ? [`${x.kind}:${"text" in x ? x.text : ""}`] : []));
    expect(kinds("MnO4^-+Cl^- → Mn^2++Cl2")).toEqual(["sub:4", "sup:−", "sup:−", "sup:2+", "sub:2"]);
    expect(kinds("[Fe(CN)6]3-")).toEqual(["sub:6", "sup:3−"]);
    expect(kinds("W_parallel = 25, W_perp, v_final, F_net")).toEqual(["sub:∥", "sub:⊥", "sub:final", "sub:net"]);
    expect(kinds("d5 and dz2")).toEqual(["sup:5", "sub:z²"]);
    expect(kinds("x^2+3 and x^2 + 3")).toEqual(["sup:2", "sup:2"]);
    expect(kinds("e^-x^2 and e^(-x^2) and x^2")).toEqual(["sup:−x²", "sup:−x²", "sup:2"]);
    expect(kinds("ux = u cos θ, Fy")).toEqual(["sub:x", "sub:y"]);
    expect(kinds("ax + b, uv, x^2y, e^2x")).toEqual(["sup:2", "sup:2x"]);
    expect(kinds("∫_a^b u dv")).toEqual(["sub:a", "sup:b"]);
    expect(fromLatex("2*350 + 2*(3)")).toBe("2 × 350 + 2 × (3)");
  });

  it.each([
    ["1/2 + 1/4 = 3/4", "[1|2] + [1|4] = [3|4]"],
    ["m = (8 - 2)/(4 - 1) = 6/3 = 2", "m = [8 - 2|4 - 1] = [6|3] = 2"],
    ["x = (-b ± √(b^2 - 4ac))/(2a)", "x = [-b ± √{b^{2} - 4ac}|2a]"],
    ["SI = (P × T × R) / 100", "SI = [P × T × R|100]"],
    ["x^2 + 3x - 40 = 0", "x^{2} + 3x - 40 = 0"],
    ["a² + b² = c²", "a^{2} + b^{2} = c^{2}"],
    ["10^-3 and 2^(n+1)", "10^{−3} and 2^{n+1}"],
    ["√16 = 4", "√{16} = 4"],
    ["y2 - y1", "y_{2} - y_{1}"],
    ["F_BA = -F_AB", "F_{BA} = -F_{AB}"],
    ["6CO2 + 6H2O → C6H12O6 + 6O2", "6CO_{2} + 6H_{2}O → C_{6}H_{12}O_{6} + 6O_{2}"],
    ["Ca(OH)2 and 2xH2O", "Ca(OH)_{2} and 2xH_{2}O"],
    ["Fe → Fe2+ + 2e-.", "Fe → Fe^{2+} + 2e^{−}."],
    ["Na+ and Cl- and SO42-", "Na^{+} and Cl^{−} and SO_{4}^{2−}"],
    ["V = I/R", "V = [I|R]"],
    ["V0 = I0 Z", "V_{0} = I_{0} Z"],
    ["P1V1 = P2V2", "P_{1}V_{1} = P_{2}V_{2}"],
    ["V1/T1 = V2/T2", "[V_{1}|T_{1}] = [V_{2}|T_{2}]"],
    ["C2H4 and Vitamin B2", "C_{2}H_{4} and Vitamin B_{2}"],
  ])("sets %s", (text, want) => expect(set(text)).toBe(want));

  it.each([
    "Born on 27/12/2026.", "The train moves at 60 km/h, or 5 m/s.", "Use and/or here.", "He/she reads.", "Class 10, Question 3", "I am in Class 7.",
    "A well-known fact.", "In 1914-1918", "10:30 to 11:15", "पौधा अपना भोजन बनाता है।", "He can go.", "range(1, 4)", "Is it on?", "Harappa (a city) grew.",
  ])("leaves %s as it is", (text) => expect(set(text)).toBe(text));

  it("reads LaTeX from a scanned page", () => {
    expect(set("$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$")).toBe("x = [-b ± √{b^{2} - 4ac}|2a]");
    expect(fromLatex("Area is \\pi r^{2}")).toBe("Area is πr^2");
    expect(fromLatex("It costs $5 or $6.")).toBe("It costs $5 or $6.");
    expect(fromLatex("alpha = 19e-6")).toBe("alpha = 19 × 10^-6");
  });

  it("keeps a sum in one piece and counts the spoken words it covers", () => {
    const words = mathWords("So m = (8 - 2)/(4 - 1) = 2");
    expect(words.map((w) => [show(w.parts), w.from, w.to])).toEqual([["So", 0, 0], ["m", 1, 1], ["=", 2, 2], ["[8 - 2|4 - 1]", 3, 7], ["=", 8, 8], ["2", 9, 9]]);
  });

  it("returns to the line after a raised number in a drawing, and escapes the rest", () => {
    expect(mathSvg("x^2 < 5", 10)).toBe('x<tspan dy="-3.6" font-size="10">2</tspan><tspan dy="3.6"> &lt; 5</tspan>');
    expect(mathSvg("Leaf & sun", 14)).toBe("Leaf &amp; sun");
    const bare = (text: string) => mathSvg(text, 14).replace(/<[^>]*>/g, "");
    expect(["T = 2π√(L/g)", "√16", "√x", "√(LC)", "f = 1/(2π√(LC))", "f/(u-f)", "3/4"].map(bare)).toEqual(["T = 2π√(L/g)", "√16", "√x", "√(LC)", "f = 1/(2π√(LC))", "f/(u-f)", "3/4"]);
  });
});
