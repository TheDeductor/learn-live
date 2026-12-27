/**
 * Written maths, set the way a teacher writes it: fractions with a bar, raised powers, small numbers in
 * H2O, a roof over a root. The lessons keep plain text, so the voice and the checks read the same words.
 */
export type MathPart =
  | { kind: "text"; text: string }
  | { kind: "sup"; text: string }
  | { kind: "sub"; text: string }
  | { kind: "root"; inner: MathPart[] }
  | { kind: "frac"; top: MathPart[]; bottom: MathPart[] };

const RAISED = "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿ";
const RAISED_PLAIN = "0123456789+−n";
const LOWERED = "₀₁₂₃₄₅₆₇₈₉";

const SYMBOLS: Record<string, string> = {
  times: "×", cdot: "·", div: "÷", pm: "±", le: "≤", leq: "≤", ge: "≥", geq: "≥", ne: "≠", neq: "≠", approx: "≈", infty: "∞",
  pi: "π", theta: "θ", alpha: "α", beta: "β", gamma: "γ", delta: "δ", Delta: "Δ", lambda: "λ", mu: "μ", rho: "ρ", sigma: "σ",
  omega: "ω", Omega: "Ω", phi: "φ", rightarrow: "→", to: "→", Rightarrow: "⇒", degree: "°", circ: "°", angle: "∠", triangle: "△",
  sum: "Σ", int: "∫", partial: "∂", therefore: "∴", quad: " ", sin: "sin", cos: "cos", tan: "tan", log: "log", ln: "ln",
};

/** LaTeX, as found on a scanned page or typed by a student, in the plain form the lessons use. */
export function fromLatex(source: string): string {
  // 19e-6, as a computer writes it.
  const text = source.replace(/(\d)\s?[eE]([-−+])0?(\d{1,2})(?![\w.])/g, (_, n: string, sign: string, power: string) => `${n} × 10^${sign === "+" ? "" : "-"}${power}`);
  if (!/\\[a-zA-Z(\[]|\$[^$]+\$/.test(text)) return text.replace(/(?<=[\p{L}\d)²³])\s*\*\s*(?=[\p{L}\d(√-])/gu, " × ");
  let s = text.replace(/\$\$?([^$]*[\\^_=][^$]*)\$\$?/g, "$1").replace(/\\[()[\]]/g, "").replace(/\\(?:left|right|displaystyle|,|;|!)(?![a-zA-Z])/g, "");
  s = s.replace(/\\(?:text|mathrm|mathbf|mathit)\s*\{([^{}]*)\}/g, "$1");
  const group = (inner: string) => (/^[\w.²³πθ]+$/.test(inner.trim()) ? inner.trim() : `(${inner.trim()})`);
  // From the inside out, so a root inside a fraction works.
  for (let i = 0; i < 6; i++) {
    const next = s
      .replace(/\\d?t?frac\s*\{([^{}]*)\}\s*\{([^{}]*)\}/g, (_, a: string, b: string) => `${group(a)}/${group(b)}`)
      .replace(/\\sqrt\s*\{([^{}]*)\}/g, (_, a: string) => `√${group(a)}`)
      .replace(/([\^_])\{([^{}]*)\}/g, (_, mark: string, a: string) => mark + (/^\w+$/.test(a) ? a : `(${a})`));
    if (next === s) break;
    s = next;
  }
  return s.replace(/\\([a-zA-Z]+)(\s?)/g, (all, name: string, gap: string) => (SYMBOLS[name] ? SYMBOLS[name] + (/[πθαβγδλμρσωφ]/.test(SYMBOLS[name]) ? "" : gap) : all)).replace(/\s+/g, " ").trim();
}

const ELEMENT =
  "(?:H|He|Li|Be|B|C|N|O|F|Ne|Na|Mg|Al|Si|P|S|Cl|Ar|K|Ca|Cr|Mn|Fe|Co|Ni|Cu|Zn|Br|Ag|Sn|I|Ba|Au|Hg|Pb|U)";
/** The end of the bracket that opens at `i`, or -1. */
function closing(s: string, i: number): number {
  let depth = 0;
  for (let k = i; k < s.length; k++) {
    if (s[k] === "(") depth++;
    else if (s[k] === ")" && --depth === 0) return k;
  }
  return -1;
}

const NUMBER = String.raw`\d+(?:\.\d+)?`;
/** One thing above or below a bar: 12, 3x, b², AB. */
const TERM = String.raw`(?:${NUMBER}[a-z]?|[A-Za-z]{1,3}\d?)[²³]?`;
const at = (re: string, flags = "uy") => new RegExp(re, flags);
const RE = {
  chem: at(String.raw`(\d*x?)((?:${ELEMENT}\d*|\((?:${ELEMENT}\d*)+\)\d*)+)(\d?[+\-−](?![\d\p{L}]))?(?!\p{L})`),
  electron: at(String.raw`e[-−](?=[\s.,;)]|$)`),
  variable: at(String.raw`([a-zA-Z])(\d)(?![\p{L}\p{M}\d/])`),
  product: at(String.raw`(?=[A-Z\d]*[VTRL]\d)(?:[A-Z][0-4]){2,}(?![\p{L}\p{M}\d])`),
  /** Cl^-, Mn^2+ and e^-, also with another plus right after them. */
  ion: at(String.raw`\^(\d?[+\-−])(?=[+\-−\s.,;:)\]]|$)`),
  bracketIon: at(String.raw`\](\d?[+\-−])(?=[\s.,;:)]|$)`),
  /** The d orbitals: dxy, dz2, dx2-y2, and the count of electrons in them, d5. */
  orbital: at(String.raw`d(?:_?(x2[-−]y2|x\^2[-−]y\^2|z\^?2|xy|yz|zx|xz)|([4-9]|10))(?![\p{L}\p{M}\d/^])`),
  lower: at(String.raw`_(?:\(([^()]*)\)|([A-Za-z]{5,14}(?![A-Za-z])|[A-Za-z0-9]{1,4}))`),
  /** e^-x^2: the last power belongs to the x. */
  power: at(String.raw`\^([-−]?[A-Za-z0-9]{1,4}(?:(?<=\^[-−]?\d?[a-z])\^[23](?!\d))?)`),
  /** The two parts of a velocity or a force. ax and bx stay as they are: they are products. */
  component: at(String.raw`([uvF])_?([xy])(?![\p{L}\p{M}\d^²³])`),
  simple: at(String.raw`(${TERM})/(${TERM})(?![\p{L}\p{M}\d/²³(])`),
};
/** km/h, m/s: a unit is written in one line. */
export const UNIT = /^(?:km|m|cm|mm|g|kg|J|N|C|W|V|Rs|mol|rad|L|ml|and|he|n|w)\/(?:h|hr|s|m|kg|g|K|L|min|mol|cm|C|s²|m²|m³|cm³|or|she|a|o)$/;

/** Reads one written term with an optional bracket: (4 - 1), 2a, √(b² - 4ac). */
function termAt(s: string, i: number): { text: string; end: number; bracket: boolean } | null {
  const start = i;
  if (s[i] === "√") i++;
  if (s[i] === "(") {
    const end = closing(s, i);
    if (end < 0) return null;
    return s[start] === "√" ? { text: s.slice(start, end + 1), end: end + 1, bracket: true } : { text: s.slice(i + 1, end), end: end + 1, bracket: true };
  }
  const re = at(TERM);
  re.lastIndex = i;
  const m = re.exec(s);
  return m ? { text: s.slice(start, re.lastIndex), end: re.lastIndex, bracket: s[start] === "√" } : null;
}

function fractionAt(s: string, i: number): { top: string; bottom: string; end: number } | null {
  const top = termAt(s, i);
  if (!top) return null;
  const bar = /^( ?)\/( ?)(?!\/)/.exec(s.slice(top.end, top.end + 4));
  if (!bar) return null;
  const bottom = termAt(s, top.end + bar[0].length);
  if (!bottom) return null;
  // Without a bracket this is only a fraction when it is written tight: 3/4, x/2.
  if (!top.bracket && !bottom.bracket) return null;
  if (!top.text.trim() || !bottom.text.trim() || /[\p{L}]{4,}/u.test(top.text + bottom.text) || /^\/|^[\p{L}\d]/u.test(s.slice(bottom.end))) return null;
  return { top: top.text, bottom: bottom.text, end: bottom.end };
}

export function mathParts(source: string, depth = 0): MathPart[] {
  const s = depth ? source : fromLatex(source);
  const out: MathPart[] = [];
  const push = (kind: "text" | "sup" | "sub", text: string) => {
    const last = out[out.length - 1];
    if (last?.kind === kind && kind === "text") last.text += text;
    else out.push({ kind, text });
  };
  const test = (re: RegExp, i: number) => {
    re.lastIndex = i;
    return re.exec(s);
  };
  for (let i = 0; i < s.length; ) {
    const c = s[i];
    const fresh = !i || !/[\p{L}\p{M}\d]/u.test(s[i - 1]);
    const raised = RAISED.indexOf(c);
    if (raised >= 0) {
      let text = "";
      for (; i < s.length && RAISED.includes(s[i]); i++) text += RAISED_PLAIN[RAISED.indexOf(s[i])];
      push("sup", text);
      continue;
    }
    if (LOWERED.includes(c)) {
      let text = "";
      for (; i < s.length && LOWERED.includes(s[i]); i++) text += LOWERED.indexOf(s[i]);
      push("sub", text);
      continue;
    }
    if (depth < 4 && fresh && s[i - 1] !== "/") {
      const f = fractionAt(s, i);
      if (f) {
        out.push({ kind: "frac", top: mathParts(f.top, depth + 1), bottom: mathParts(f.bottom, depth + 1) });
        i = f.end;
        continue;
      }
      const m = test(RE.simple, i);
      // A date or a unit is not a fraction. Two words are one only when they are single letters.
      if (m && !UNIT.test(m[0]) && (/\d/.test(m[1][0] + m[2][0]) || /^[A-Za-z][²³\d]?\/[A-Za-z][²³\d]?$/.test(m[0]))) {
        i += m[0].length;
        out.push({ kind: "frac", top: mathParts(m[1], depth + 1), bottom: mathParts(m[2], depth + 1) });
        continue;
      }
    }
    if (c === "√") {
      const t = termAt(s, i + 1);
      if (t) {
        out.push({ kind: "root", inner: mathParts(t.text, depth + 1) });
        i = t.end;
        continue;
      }
    }
    const ion = c === "^" && /(?:[A-Z][a-z]?\d*|[\])]|(?<![a-zA-Z])e)$/.test(s.slice(0, i)) ? test(RE.ion, i) : null;
    if (ion) {
      push("sup", ion[1].replace("-", "−"));
      i = RE.ion.lastIndex;
      continue;
    }
    const outside = c === "]" ? test(RE.bracketIon, i) : null;
    if (outside) {
      push("text", "]");
      push("sup", outside[1].replace("-", "−"));
      i = RE.bracketIon.lastIndex;
      continue;
    }
    if (c === "^" && i) {
      const end = s[i + 1] === "(" ? closing(s, i + 1) : -1;
      const m = end < 0 ? test(RE.power, i) : null;
      // x^2y is x² times y, but e^2x and 3^2x are a power of 2x.
      const own = m && /[a-df-zA-Z)]/.test(s[i - 1]) ? /^\^[-−]?\d+(?=[a-mo-z]$)/.exec(m[0])?.[0] : undefined;
      if (own) {
        push("sup", own.slice(1).replace("-", "−"));
        i += own.length;
        continue;
      }
      if (end > 0 || m) {
        push("sup", (m ? m[1] : s.slice(i + 2, end)).replace(/\^2(?!\d)/g, "²").replace(/\^3(?!\d)/g, "³").replace(/-/g, "−"));
        i = m ? RE.power.lastIndex : end + 1;
        continue;
      }
    }
    if (c === "_" && i && /[\p{L}∫∑\])|]/u.test(s[i - 1])) {
      const m = test(RE.lower, i);
      if (m) {
        const word = m[1] ?? m[2];
        push("sub", /^parallel$/i.test(word) ? "∥" : /^perp(?:endicular)?$/i.test(word) ? "⊥" : word);
        i = RE.lower.lastIndex;
        continue;
      }
    }
    if (fresh) {
      const d = c === "d" ? test(RE.orbital, i) : null;
      if (d) {
        push("text", "d");
        push(d[1] ? "sub" : "sup", d[2] ?? d[1].replace(/\^?2/g, "²").replace("-", "−"));
        i = RE.orbital.lastIndex;
        continue;
      }
      if (/^t_?2g(?![\p{L}\d])/u.test(s.slice(i)) || /^eg(?=\s?(?:[\^:=(,)]|$|orbital|level|set))/.test(s.slice(i))) {
        push("text", c);
        push("sub", c === "t" ? "2g" : "g");
        i += c === "t" ? (s[i + 1] === "_" ? 4 : 3) : 2;
        continue;
      }
      const e = test(RE.electron, i) ?? (/\d/.test(c) && s[i + 1] === "e" ? test(RE.electron, i + 1) : null);
      if (e) {
        push("text", s.slice(i, e.index + 1));
        push("sup", "−");
        i = RE.electron.lastIndex;
        continue;
      }
      const part = test(RE.component, i);
      if (part) {
        push("text", part[1]);
        push("sub", part[2]);
        i = RE.component.lastIndex;
        continue;
      }
      const m = test(RE.chem, i);
      if (m && (/[A-Za-z)]\d/.test(m[2]) || (m[3] && m[2].length < 9))) {
        push("text", m[1]);
        let [body, charge] = [m[2], m[3] ?? ""];
        // SO42-: the last number belongs to the charge. Fe2+: so does the only one.
        const tail = charge && /^[+\-−]$/.test(charge) ? /^(.*?)(\d)$/.exec(body) : null;
        if (tail) [body, charge] = [tail[1], tail[2] + charge];
        for (const piece of body.match(/\d+|\D+/g) ?? []) push(/\d/.test(piece) ? "sub" : "text", piece);
        if (charge) push("sup", charge.replace("-", "−"));
        i = RE.chem.lastIndex;
        continue;
      }
      // P1V1 = P2V2: two or more quantities side by side. Formulas such as C2H4 were read above.
      const run = test(RE.product, i);
      if (run) {
        for (const [letter, digit] of run[0].match(/../g)!) {
          push("text", letter);
          push("sub", digit);
        }
        i += run[0].length;
        continue;
      }
      const v = test(RE.variable, i);
      // y2, V0 and T1, but not a class or a paper size such as B2.
      if (v && (/[a-z]/.test(v[1]) || v[2] === "0" || (/[VTRI]/.test(v[1]) && /[1-4]/.test(v[2])))) {
        push("text", v[1]);
        push("sub", v[2]);
        i = RE.variable.lastIndex;
        continue;
      }
    }
    push("text", c);
    i++;
  }
  return out;
}

export const isPlain = (parts: MathPart[]) => parts.every((p) => p.kind === "text");

/**
 * Words for writing one at a time. A sum with spaces inside a fraction or a root stays in one piece,
 * and says which of the spoken words it covers.
 */
export function mathWords(text: string): { parts: MathPart[]; from: number; to: number }[] {
  const plain = fromLatex(text);
  const words = plain.split(/\s+/).filter(Boolean);
  const out: { parts: MathPart[]; from: number; to: number }[] = [];
  for (let i = 0; i < words.length; i++) {
    let end = i;
    if (words[i].includes("(")) {
      let depth = 0;
      for (let k = i; k < Math.min(words.length, i + 14); k++) {
        depth += (words[k].match(/\(/g)?.length ?? 0) - (words[k].match(/\)/g)?.length ?? 0);
        const more = words[k + 1] === "/" || words[k] === "/" || words[k].endsWith("/");
        if (depth <= 0 && !more) {
          const whole = mathParts(words.slice(i, k + 1).join(" "));
          if (k > i && whole.some((p) => p.kind === "frac" || p.kind === "root" || p.kind === "sup")) end = k;
          break;
        }
      }
    }
    out.push({ parts: mathParts(words.slice(i, end + 1).join(" ")), from: i, to: end });
    i = end;
  }
  return out;
}

/** The drawing checks (lib/svg.ts) refuse text that is smaller than this. */
const SMALLEST = 10;

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The same maths inside one line of an SVG drawing. A fraction is written with a slope there, so the line keeps its height. */
export function mathSvg(text: string, size: number): string {
  const parts = mathParts(text);
  if (isPlain(parts)) return esc(fromLatex(text));
  let shift = 0;
  let out = "";
  const write = (t: string, level: number, small: boolean) => {
    if (!t) return;
    const move = level - shift;
    shift = level;
    if (!move && !small) out += esc(t);
    else out += `<tspan${move ? ` dy="${Math.round(move * 10) / 10}"` : ""}${small ? ` font-size="${Math.max(SMALLEST, Math.round(size * 7) / 10)}"` : ""}>${esc(t)}</tspan>`;
  };
  const flat = (list: MathPart[]): string =>
    list.map((p) => (p.kind === "frac" ? `${flat(p.top)}/${flat(p.bottom)}` : p.kind === "root" ? `√(${flat(p.inner)})` : p.text)).join("");
  const each = (list: MathPart[]) => {
    for (const p of list) {
      if (p.kind === "text") write(p.text, 0, false);
      else if (p.kind === "sup") write(p.text, -size * 0.36, true);
      else if (p.kind === "sub") write(p.text, size * 0.2, true);
      else if (p.kind === "root") {
        // There is no roof here, so everything but one number or one letter needs its brackets: √(L/g) is not √L/g.
        const one = p.inner.length === 1 && p.inner[0].kind === "text" && /^(?:[\d.]+|\p{L})$/u.test(p.inner[0].text);
        write(one ? "√" : "√(", 0, false);
        each(p.inner);
        if (!one) write(")", 0, false);
      } else {
        const [a, b] = [flat(p.top), flat(p.bottom)];
        // f/(u - f) keeps its brackets. A minus in front, as in 1/-3, needs none.
        if (a.length < 4 && b.length < 4 && !/.[+−\-×*·/√]/.test(`${a} ${b}`.replace(/ -/, " "))) {
          write(a, -size * 0.3, true);
          write("/", 0, false);
          write(b, size * 0.14, true);
        } else {
          const side = (list: MathPart[], t: string, signs: RegExp) => {
            const wrap = signs.test(t);
            if (wrap) write("(", 0, false);
            each(list);
            if (wrap) write(")", 0, false);
          };
          side(p.top, a, /[\s+−-]/);
          write("/", 0, false);
          side(p.bottom, b, /[\s+−\-×*·√/]/);
        }
      }
    }
  };
  each(parts);
  return out;
}
