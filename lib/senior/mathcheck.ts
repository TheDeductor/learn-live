import { parse, type MathNode } from "mathjs";

/**
 * Safe expression parsing and math verification powered by mathjs (never eval / Function).
 * Strictly allow-lists arithmetic operators, constants, variables, and elementary math functions.
 */

export const ALLOWED_MATH_FUNCTIONS: Readonly<Record<string, (...args: number[]) => number>> = Object.freeze({
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  asin: Math.asin,
  acos: Math.acos,
  atan: Math.atan,
  sinh: Math.sinh,
  cosh: Math.cosh,
  tanh: Math.tanh,
  sqrt: Math.sqrt,
  cbrt: Math.cbrt,
  abs: Math.abs,
  exp: Math.exp,
  log: Math.log,
  ln: Math.log,
  log10: Math.log10,
  floor: Math.floor,
  ceil: Math.ceil,
  round: Math.round,
  pow: Math.pow,
  min: Math.min,
  max: Math.max,
});

export const ALLOWED_MATH_CONSTANTS: Readonly<Record<string, number>> = Object.freeze({
  pi: Math.PI,
  PI: Math.PI,
  e: Math.E,
  E: Math.E,
});

const ALLOWED_OPS = new Set(["add", "subtract", "multiply", "divide", "pow", "unaryMinus", "unaryPlus"]);
const FORBIDDEN_RE = /[;[\]{}"'`\\]|constructor|prototype|__proto__|import|evaluate|createUnit|process|global|window/i;
const MAX_EXPR_LEN = 200;

/** Clean common textbook Unicode math chars into ASCII before mathjs parsing. */
export function normalizeMathExpr(raw: string): string {
  return raw
    .trim()
    .replace(/\u2212|–|—/g, "-")
    .replace(/×|·/g, "*")
    .replace(/÷/g, "/")
    .replace(/π/g, "pi")
    .replace(/²/g, "^2")
    .replace(/³/g, "^3")
    .replace(/√\s*\(([^)]+)\)/g, "sqrt($1)")
    .replace(/√\s*([A-Za-z0-9.]+)/g, "sqrt($1)")
    .replace(/\+\s*[Cc]\s*$/g, "")
    .replace(/^\s*y\s*=\s*/i, "");
}

function isAllowedNode(node: MathNode, allowedVars: Set<string>): boolean {
  let ok = true;
  node.traverse((n, _path, parent) => {
    if (!ok) return;
    const type = n.type;
    if (
      type === "ConstantNode" ||
      type === "ParenthesisNode"
    ) {
      return;
    }
    if (type === "OperatorNode") {
      const op = n as MathNode & { fn?: string };
      if (!op.fn || !ALLOWED_OPS.has(op.fn)) ok = false;
      return;
    }
    if (type === "FunctionNode") {
      const fnNode = n as MathNode & { fn?: { name?: string } };
      const name = fnNode.fn?.name;
      if (!name || !(name in ALLOWED_MATH_FUNCTIONS)) ok = false;
      return;
    }
    if (type === "SymbolNode") {
      const sym = n as MathNode & { name: string };
      const isFnCallee = parent?.type === "FunctionNode" && (parent as MathNode & { fn?: unknown }).fn === n;
      if (isFnCallee) {
        if (!(sym.name in ALLOWED_MATH_FUNCTIONS)) ok = false;
        return;
      }
      if (!allowedVars.has(sym.name) && !(sym.name in ALLOWED_MATH_CONSTANTS)) ok = false;
      return;
    }
    // Reject assignments, accessors, arrays, objects, blocks, ranges, etc.
    ok = false;
  });
  return ok;
}

/**
 * Parses and validates an expression using an AST allow-list, returning a pure numeric evaluator
 * or null if unsafe/invalid. Never calls eval(), Function(), or unrestricted mathjs evaluate().
 */
export function safeCompile(
  rawExpr: string,
  allowedVars: readonly string[] = ["x"],
): ((vars: Record<string, number>) => number) | null {
  if (typeof rawExpr !== "string") return null;
  const expr = normalizeMathExpr(rawExpr);
  if (!expr || expr.length > MAX_EXPR_LEN || FORBIDDEN_RE.test(expr)) return null;
  if (expr.includes("=")) return null;

  let ast: MathNode;
  try {
    ast = parse(expr);
  } catch {
    return null;
  }

  const varSet = new Set(allowedVars);
  if (!isAllowedNode(ast, varSet)) return null;

  const evalNode = (n: MathNode, vars: Record<string, number>): number => {
    switch (n.type) {
      case "ConstantNode": {
        const val = Number((n as MathNode & { value: unknown }).value);
        return Number.isFinite(val) ? val : NaN;
      }
      case "ParenthesisNode":
        return evalNode((n as MathNode & { content: MathNode }).content, vars);
      case "SymbolNode": {
        const name = (n as MathNode & { name: string }).name;
        if (Object.prototype.hasOwnProperty.call(vars, name)) return vars[name];
        if (Object.prototype.hasOwnProperty.call(ALLOWED_MATH_CONSTANTS, name)) return ALLOWED_MATH_CONSTANTS[name];
        return NaN;
      }
      case "OperatorNode": {
        const op = n as MathNode & { fn: string; args: MathNode[] };
        const a = op.args[0] ? evalNode(op.args[0], vars) : NaN;
        if (op.args.length === 1) {
          if (op.fn === "unaryMinus") return -a;
          if (op.fn === "unaryPlus") return +a;
          return NaN;
        }
        const b = op.args[1] ? evalNode(op.args[1], vars) : NaN;
        switch (op.fn) {
          case "add": return a + b;
          case "subtract": return a - b;
          case "multiply": return a * b;
          case "divide": return b === 0 ? NaN : a / b;
          case "pow": return Math.pow(a, b);
          default: return NaN;
        }
      }
      case "FunctionNode": {
        const fnNode = n as MathNode & { fn: { name: string }; args: MathNode[] };
        const impl = ALLOWED_MATH_FUNCTIONS[fnNode.fn.name];
        if (!impl) return NaN;
        const args = fnNode.args.map((arg) => evalNode(arg, vars));
        if (args.some((v) => !Number.isFinite(v))) return NaN;
        return impl(...args);
      }
      default:
        return NaN;
    }
  };

  return (vars: Record<string, number>) => {
    const out = evalNode(ast, vars);
    return Number.isFinite(out) ? out : NaN;
  };
}

export function safeEvalNumber(rawExpr: string, vars: Record<string, number> = {}): number | null {
  const fn = safeCompile(rawExpr, Object.keys(vars));
  if (!fn) return null;
  const val = fn(vars);
  return Number.isFinite(val) ? val : null;
}

/** Checks a single arithmetic equality line like "(2 + 3) * 4 = 20". */
export function checkArithmeticEquation(
  equation: string,
  tol = 1e-3,
): { ok: boolean; lhs: number | null; rhs: number | null } {
  const clean = equation.replace(/\u2212|–|—/g, "-");
  const parts = clean.split("=");
  if (parts.length !== 2) return { ok: false, lhs: null, rhs: null };
  const lhs = safeEvalNumber(parts[0]);
  const rhs = safeEvalNumber(parts[1]);
  if (lhs === null || rhs === null) return { ok: false, lhs, rhs };
  const allowed = Math.max(tol, tol * Math.max(Math.abs(lhs), Math.abs(rhs)));
  return { ok: Math.abs(lhs - rhs) <= allowed, lhs, rhs };
}

/**
 * Verifies an indefinite integral candidate F(x) against integrand f(x)
 * by differentiating F(x) numerically via central differences at multiple points.
 */
export function checkAntiderivative(
  integrandExpr: string,
  candidateExpr: string,
  samplePoints: readonly number[] = [-1.4, -0.7, 0.35, 0.75, 1.25, 1.85, 2.4],
): { ok: boolean; tested: number; maxError: number } {
  const f = safeCompile(integrandExpr, ["x"]);
  const F = safeCompile(candidateExpr, ["x"]);
  if (!f || !F) return { ok: false, tested: 0, maxError: Infinity };

  const h = 1e-5;
  let tested = 0;
  let maxError = 0;
  let ok = true;

  for (const x of samplePoints) {
    const expected = f({ x });
    const fPlus = F({ x: x + h });
    const fMinus = F({ x: x - h });
    if (!Number.isFinite(expected) || !Number.isFinite(fPlus) || !Number.isFinite(fMinus)) continue;
    const approxDeriv = (fPlus - fMinus) / (2 * h);
    const err = Math.abs(approxDeriv - expected);
    const allowed = Math.max(1e-3, 2e-3 * Math.abs(expected));
    tested += 1;
    maxError = Math.max(maxError, err);
    if (err > allowed) ok = false;
  }

  return { ok: ok && tested >= 3, tested, maxError };
}

/** Checks whether two numeric or single-variable symbolic answers agree mathematically. */
export function answersAgree(a: string, b: string, tol = 1e-2): boolean {
  const numA = safeEvalNumber(a);
  const numB = safeEvalNumber(b);
  if (numA !== null && numB !== null) {
    const allowed = Math.max(tol, tol * Math.max(Math.abs(numA), Math.abs(numB)));
    return Math.abs(numA - numB) <= allowed;
  }

  const fnA = safeCompile(a, ["x"]);
  const fnB = safeCompile(b, ["x"]);
  if (!fnA || !fnB) return false;
  let compared = 0;
  for (const x of [0.35, 0.9, 1.45, 2.1]) {
    const va = fnA({ x });
    const vb = fnB({ x });
    if (!Number.isFinite(va) || !Number.isFinite(vb)) continue;
    const allowed = Math.max(tol, tol * Math.max(Math.abs(va), Math.abs(vb)));
    if (Math.abs(va - vb) > allowed) return false;
    compared += 1;
  }
  return compared >= 3;
}

export type WorkedCandidate = {
  hasSolution: boolean;
  checkKind?: "arithmetic" | "antiderivative" | "numeric" | "none";
  integrand?: string;
  candidateExpr?: string;
  lines: { stage: string; expr: string; why: string }[];
  finalExpr: string;
  finalValue: string;
  unit: string;
  similarProblem: string;
};

export type BlindNumericAnswer = {
  finalValue: string;
  finalExpr: string;
  confidence: "high" | "medium" | "low";
};

export function verifyWorkedSolution(
  primary: WorkedCandidate,
  blind: BlindNumericAnswer | null,
): { verified: boolean; reason: string } {
  if (!primary.hasSolution || !primary.lines.length) {
    return { verified: true, reason: "No calculation to verify." };
  }

  if (primary.checkKind === "antiderivative" && primary.integrand && primary.candidateExpr) {
    const derivCheck = checkAntiderivative(primary.integrand, primary.candidateExpr);
    if (!derivCheck.ok) {
      return { verified: false, reason: "Numerical derivative check did not match the integrand." };
    }
    if (blind?.finalExpr && !answersAgree(primary.candidateExpr, blind.finalExpr)) {
      return { verified: false, reason: "Independent second solve disagreed with the antiderivative." };
    }
    return { verified: true, reason: `Derivative verified at ${derivCheck.tested} points.` };
  }

  if (primary.checkKind === "arithmetic" || primary.checkKind === "numeric") {
    if (primary.finalValue) {
      const val = safeEvalNumber(primary.finalValue);
      if (val === null) return { verified: false, reason: "Final numeric value could not be parsed safely." };
      if (blind?.finalValue) {
        if (!answersAgree(primary.finalValue, blind.finalValue)) {
          return { verified: false, reason: "Independent second solve gave a different number." };
        }
        return { verified: true, reason: "Arithmetic check and independent solve agreed." };
      }
      if (blind?.finalExpr && !answersAgree(primary.finalValue, blind.finalExpr)) {
        return { verified: false, reason: "Independent solve disagreed with final value." };
      }
      return { verified: true, reason: "Final numeric value parsed safely." };
    }
  }

  // Fallback: check any pure arithmetic equation line found in Working / Result.
  for (const line of primary.lines) {
    if (line.expr.includes("=")) {
      const eq = checkArithmeticEquation(line.expr);
      if (eq.lhs !== null && eq.rhs !== null && !eq.ok) {
        return { verified: false, reason: `Line "${line.expr}" failed arithmetic check.` };
      }
    }
  }
  if (blind && primary.finalValue && blind.finalValue && !answersAgree(primary.finalValue, blind.finalValue)) {
    return { verified: false, reason: "Blind second solve disagreed." };
  }
  return { verified: true, reason: "No discrepancy detected." };
}

