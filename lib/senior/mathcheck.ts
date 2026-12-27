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
  e: Math.E,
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
    // 1.6 x 10^-19, as it is written by hand.
    .replace(/(\d)\s*x\s*10\s*\^/g, "$1*10^")
    .replace(/√\s*\(([^)]+)\)/g, "sqrt($1)")
    .replace(/√\s*([A-Za-z0-9.]+)/g, "sqrt($1)")
    .replace(/\b(ln|log|sqrt|exp)\s*\|([^|]+)\|/g, "$1(abs($2))")
    .replace(/\|([^|]+)\|/g, "abs($1)")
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

/** Close for their size, so that two tiny numbers such as 1.6e-19 and 9.1e-31 are not "the same". */
const near = (a: number, b: number, tol: number) => Math.abs(a - b) <= Math.max(1e-300, tol * Math.max(Math.abs(a), Math.abs(b)));

/** Checks one line such as "(2 + 3) * 4 = 20". Both sides are null when the line is not plain arithmetic. */
export function checkArithmeticEquation(equation: string, tol = 1e-3): { ok: boolean; lhs: number | null; rhs: number | null } {
  const parts = equation.split("=");
  if (parts.length !== 2) return { ok: false, lhs: null, rhs: null };
  const lhs = safeEvalNumber(parts[0]);
  const rhs = safeEvalNumber(parts[1]);
  return { ok: lhs !== null && rhs !== null && near(lhs, rhs, tol), lhs, rhs };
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

/** Whether two answers, numbers or expressions in x, are the same. */
export function answersAgree(a: string, b: string, tol = 0.02): boolean {
  const [numA, numB] = [safeEvalNumber(a), safeEvalNumber(b)];
  if (numA !== null && numB !== null) return near(numA, numB, tol);

  const [fnA, fnB] = [safeCompile(a, ["x"]), safeCompile(b, ["x"])];
  if (!fnA || !fnB) return false;
  let compared = 0;
  for (const x of [0.35, 0.9, 1.45, 2.1, -0.6, -1.3]) {
    const [va, vb] = [fnA({ x }), fnB({ x })];
    if (!Number.isFinite(va) || !Number.isFinite(vb)) continue;
    if (Math.abs(va - vb) > 1e-6 && !near(va, vb, 1e-3)) return false;
    compared += 1;
  }
  return compared >= 3;
}
