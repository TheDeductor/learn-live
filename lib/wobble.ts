/**
 * Redraws a clean path the way a hand would: the line drifts slowly off course, shakes a little, and corners
 * are not quite where they should be. The same path always gets the same wobble, so nothing jumps between visits.
 */

type Point = [number, number];
type Curve = { from: Point; to: Point; length: number; at: (t: number) => Point };

const ARGS: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, Q: 4, A: 7, Z: 0 };
const f = (n: number) => String(Math.round(n * 100) / 100);
const gap = (a: Point, b: Point) => Math.hypot(b[0] - a[0], b[1] - a[1]);

/** Repeatable numbers from -1 to 1. */
function noiseFrom(text: string) {
  let s = 7;
  for (let i = 0; i < text.length; i++) s = (s * 31 + text.charCodeAt(i)) % 2147483647;
  s = (s % 2147483646) + 1;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s / 2147483647) * 2 - 1;
  };
}

function curve(from: Point, to: Point, at: (t: number) => Point): Curve {
  let length = 0;
  let last = from;
  for (let i = 1; i <= 12; i++) {
    const p = at(i / 12);
    length += gap(last, p);
    last = p;
  }
  return { from, to, length, at };
}

const bezier = (pts: Point[]) => (t: number): Point => {
  let row = pts;
  while (row.length > 1) row = row.slice(1).map((p, i) => [row[i][0] + (p[0] - row[i][0]) * t, row[i][1] + (p[1] - row[i][1]) * t]);
  return row[0];
};

/** SVG arc to a function of t (the conversion from the SVG specification, F.6.5). */
function arc(from: Point, [rx0, ry0, turn, large, sweep]: number[], to: Point): (t: number) => Point {
  let [rx, ry] = [Math.abs(rx0), Math.abs(ry0)];
  if (!rx || !ry || gap(from, to) === 0) return bezier([from, to]);
  const phi = (turn * Math.PI) / 180;
  const [cos, sin] = [Math.cos(phi), Math.sin(phi)];
  const [hx, hy] = [(from[0] - to[0]) / 2, (from[1] - to[1]) / 2];
  const [x, y] = [cos * hx + sin * hy, cos * hy - sin * hx];
  const grow = Math.sqrt(Math.max(1, (x * x) / (rx * rx) + (y * y) / (ry * ry)));
  rx *= grow;
  ry *= grow;
  const under = rx * rx * y * y + ry * ry * x * x;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, (rx * rx * ry * ry - under) / under));
  const [cx, cy] = [(k * rx * y) / ry, (-k * ry * x) / rx];
  const start = Math.atan2((y - cy) / ry, (x - cx) / rx);
  let span = Math.atan2((-y - cy) / ry, (-x - cx) / rx) - start;
  if (sweep && span < 0) span += Math.PI * 2;
  if (!sweep && span > 0) span -= Math.PI * 2;
  const mid: Point = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2];
  return (t) => {
    const a = start + span * t;
    const [px, py] = [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
    return [cos * px - sin * py + mid[0], sin * px + cos * py + mid[1]];
  };
}

/** Pieces of each stroke, or null for path data this does not read (relative commands). */
function read(d: string): { curves: Curve[]; closed: boolean }[] | null {
  const tokens = d.match(/[a-zA-Z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) ?? [];
  const strokes: { curves: Curve[]; closed: boolean }[] = [];
  let here: Point = [0, 0];
  let start: Point = [0, 0];
  let command = "";
  for (let i = 0; i < tokens.length; ) {
    if (/[a-zA-Z]/.test(tokens[i])) command = tokens[i++];
    else if (command === "M") command = "L";
    else if (command === "Z") return null;
    const count = ARGS[command];
    if (count === undefined) return null;
    const n = tokens.slice(i, i + count).map(Number);
    if (n.length < count || !n.every(Number.isFinite)) return null;
    i += count;
    if (command === "M") {
      here = start = [n[0], n[1]];
      strokes.push({ curves: [], closed: false });
      continue;
    }
    const stroke = strokes[strokes.length - 1];
    if (!stroke) return null;
    if (command === "Z") {
      if (gap(here, start) > 0.5) stroke.curves.push(curve(here, start, bezier([here, start])));
      stroke.closed = true;
      here = start;
      continue;
    }
    const to: Point = command === "H" ? [n[0], here[1]] : command === "V" ? [here[0], n[0]] : [n[count - 2], n[count - 1]];
    const at =
      command === "A" ? arc(here, n, to)
      : command === "C" ? bezier([here, [n[0], n[1]], [n[2], n[3]], to])
      : command === "Q" ? bezier([here, [n[0], n[1]], to])
      : bezier([here, to]);
    stroke.curves.push(curve(here, to, at));
    here = to;
  }
  return strokes;
}

/** `size` is how unsteady the hand is: 1 suits a board drawing about 300 units wide. */
export function wobble(d: string, size = 1): string {
  const strokes = read(d);
  if (!strokes) return d;
  const noise = noiseFrom(d);
  // Shapes that share a corner in the drawing still share it here, because the shift depends on the place.
  const corner = ([x, y]: Point): Point => {
    const n = noiseFrom(`${Math.round(x)},${Math.round(y)}`);
    return [x + n() * 0.7 * size, y + n() * 0.7 * size];
  };

  return strokes
    .map(({ curves, closed }) => {
      if (!curves.length) return "";
      const total = curves.reduce((sum, c) => sum + c.length, 0);
      // Small marks such as arrow heads and dots stay crisp.
      if (total < 20 * size) {
        const pts = curves.flatMap((c) => (c.length < 0.1 ? [] : [0.5, 1].map(c.at)));
        return `M ${curves[0].from.map(f).join(" ")} ${pts.map((p) => `L ${p.map(f).join(" ")}`).join(" ")}${closed ? " Z" : ""}`;
      }
      const drift = Math.min(1.9, 0.35 + total * 0.011) * size;
      // Where two pieces meet smoothly the hand does not stop, so the drift carries on through the join.
      const heading = (c: Curve, t: number) => {
        const [p, q] = [c.at(Math.max(0, t - 0.02)), c.at(Math.min(1, t + 0.02))];
        return Math.atan2(q[1] - p[1], q[0] - p[0]);
      };
      const smooth = (c: Curve | undefined, d2: Curve | undefined) => Boolean(c && d2 && Math.cos(heading(c, 1) - heading(d2, 0)) > 0.93);
      const loop = closed && smooth(curves[curves.length - 1], curves[0]);
      // Round shapes come out a little egg-shaped.
      const egg = loop ? Math.min(3.4 * size, total * 0.011) : 0;
      const phase = [noise() * 9, noise() * 9, noise() * 9];
      const wave = [27, 13.5, 6.1].map((w) => w * size * (1 + noise() * 0.18));
      let gone = 0;
      let out = "";
      // A hand-drawn ring runs past its own start instead of closing exactly.
      const past = loop ? Math.min(0.9, (total * 0.05 + 3 * size) / curves[0].length) : 0;
      const run = past ? [...curves, { ...curves[0], at: (t: number) => curves[0].at(t * past), to: curves[0].at(past), length: curves[0].length * past }] : curves;
      for (const [k, c] of run.entries()) {
        const joinedBefore = k > 0 ? smooth(run[k - 1], c) : loop;
        const joinedAfter = k < run.length - 1 ? smooth(c, run[k + 1]) : loop;
        const [a, b] = total > 40 * size ? [corner(c.from), corner(c.to)] : [c.from, c.to];
        const steps = Math.max(1, Math.round(c.length / (4.5 * size)));
        const pts: Point[] = [];
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const [x, y] = c.at(t);
          const [x0, y0] = c.at(Math.max(0, t - 0.01));
          const [x1, y1] = c.at(Math.min(1, t + 0.01));
          const far = Math.hypot(x1 - x0, y1 - y0) || 1;
          const s = gone + c.length * t;
          const free = Math.min(1, joinedBefore ? 1 : (t * c.length) / (9 * size), joinedAfter ? 1 : ((1 - t) * c.length) / (9 * size));
          const round = (s / total) * Math.PI * 2;
          const off =
            free * drift * (0.62 * Math.sin(s / wave[0] + phase[0]) + 0.3 * Math.sin(s / wave[1] + phase[1])) +
            free * 0.16 * size * Math.sin(s / (wave[2] / 2) + phase[2]) +
            egg * (0.7 * Math.sin(round * 1.9 + phase[1]) + 0.35 * Math.sin(round * 3.1 + phase[2]));
          pts.push([
            x - ((y1 - y0) / far) * off + (a[0] - c.from[0]) * (1 - t) + (b[0] - c.to[0]) * t,
            y + ((x1 - x0) / far) * off + (a[1] - c.from[1]) * (1 - t) + (b[1] - c.to[1]) * t,
          ]);
        }
        if (!out) out = `M ${pts[0].map(f).join(" ")}`;
        for (let i = 0; i < steps; i++) {
          const [p0, p1, p2, p3] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(steps, i + 2)]];
          out += ` C ${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
        }
        gone += c.length;
      }
      return closed && !loop ? `${out} Z` : out;
    })
    .join(" ")
    .trim();
}

/**
 * Colouring in: a zigzag of marker strokes that fills a closed shape. The gap changes as the hand moves, so some
 * places get more ink than others. Returns "" for shapes too small to scribble in.
 */
export function scribbleIn(d: string, gap: number, degrees: number): string {
  const strokes = read(d);
  if (!strokes) return "";
  const noise = noiseFrom(`${d}${degrees}`);
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  // Turned so that the marker strokes run level.
  const rings = strokes.map(({ curves }) =>
    curves.flatMap((c) => {
      const steps = Math.max(2, Math.round(c.length / 3));
      return Array.from({ length: steps }, (_, i): Point => {
        const [x, y] = c.at(i / steps);
        return [x * cos + y * sin, y * cos - x * sin];
      });
    }),
  );
  const all = rings.flat();
  if (all.length < 3) return "";
  const [top, foot] = [Math.min(...all.map((p) => p[1])), Math.max(...all.map((p) => p[1]))];
  const [left, right] = [Math.min(...all.map((p) => p[0])), Math.max(...all.map((p) => p[0]))];
  if (foot - top < gap * 2.4 || right - left < gap * 2) return "";

  const back = (x: number, y: number) => `${f(x * cos - y * sin)} ${f(x * sin + y * cos)}`;
  let out = "";
  let joined = false;
  let flip = false;
  for (let y = top + gap * 0.6; y < foot - gap * 0.3; y += gap * (1 + noise() * 0.32)) {
    const cuts: number[] = [];
    for (const ring of rings) {
      for (let i = 0; i < ring.length; i++) {
        const [a, b] = [ring[i], ring[(i + 1) % ring.length]];
        if (a[1] > y !== b[1] > y) cuts.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
      }
    }
    cuts.sort((a, b) => a - b);
    for (let i = 0; i + 1 < cuts.length; i += 2) {
      const inset = gap * 0.42;
      let from = cuts[i] + inset + Math.abs(noise()) * gap * 0.35;
      let to = cuts[i + 1] - inset - Math.abs(noise()) * gap * 0.35;
      if (to - from < 0.5) {
        joined = false;
        continue;
      }
      if (flip) [from, to] = [to, from];
      const tilt = noise() * gap * 0.2;
      out += `${joined && cuts.length === 2 ? " L" : " M"} ${back(from, y - tilt)} L ${back(to, y + tilt)}`;
      joined = cuts.length === 2;
      flip = !flip;
    }
    if (!cuts.length) joined = false;
  }
  return out.trim();
}

/**
 * Where the hand presses, a marker line gets wider. Returns the outline of that extra ink: a sliver along the
 * stroke that swells and fades to nothing, to be filled over a line of the given width.
 */
export function pressure(d: string, width: number): string {
  const strokes = read(d);
  if (!strokes) return "";
  const noise = noiseFrom(`${d}p`);
  return strokes
    .map(({ curves }) => {
      const total = curves.reduce((sum, c) => sum + c.length, 0);
      if (total < 12) return "";
      const [a, b] = [noise() * 9, noise() * 9];
      const long = 11 + noise() * 3;
      const one: Point[] = [];
      const other: Point[] = [];
      let gone = 0;
      for (const c of curves) {
        const steps = Math.max(1, Math.round(c.length / 2.5));
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          const s = gone + c.length * t;
          const [x, y] = c.at(t);
          const [x0, y0] = c.at(Math.max(0, t - 0.02));
          const [x1, y1] = c.at(Math.min(1, t + 0.02));
          const far = Math.hypot(x1 - x0, y1 - y0) || 1;
          const press = 0.42 + 0.45 * Math.sin(s / long + a) + 0.3 * Math.sin(s / (long * 0.43) + b);
          const half = Math.max(0, Math.min(1, press)) * Math.min(1, s / 5, (total - s) / 5) * width * 0.74;
          one.push([x - ((y1 - y0) / far) * half, y + ((x1 - x0) / far) * half]);
          other.push([x + ((y1 - y0) / far) * half, y - ((x1 - x0) / far) * half]);
        }
        gone += c.length;
      }
      return `M ${[...one, ...other.reverse()].map((p) => p.map(f).join(" ")).join(" L ")} Z`;
    })
    .join(" ")
    .trim();
}
