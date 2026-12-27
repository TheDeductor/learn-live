/** "Show me on the board": finds which part of a drawing the student ringed, tapped or drew an arrow to. */

export type Box = [x1: number, y1: number, x2: number, y2: number];
/** One named thing on the board, and the places where a mark counts as meaning it. */
export type Spot = { id: string; label: string; boxes: Box[] };
export type Dot = [x: number, y: number];

export type PointQuestion = { question: string; /** Id of the right part. */ answer: string; why: string };

export type Mark = { hit: Spot } | { hit: null; why: "nothing" | "many" };

/** A finger is wide, so near misses count. In drawing units: the board is 300 high. */
const REACH = 22;

const area = ([x1, y1, x2, y2]: Box) => Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
const shared = (a: Box, b: Box) =>
  Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
const away = ([x, y]: Dot, [x1, y1, x2, y2]: Box) => Math.hypot(Math.max(x1 - x, 0, x - x2), Math.max(y1 - y, 0, y - y2));
const step = (a: Dot, b: Dot) => Math.hypot(b[0] - a[0], b[1] - a[1]);

function nearest(p: Dot, spots: Spot[]): Mark {
  let best: { spot: Spot; far: number; size: number } | null = null;
  for (const spot of spots)
    for (const box of spot.boxes) {
      const far = away(p, box);
      const size = area(box);
      // Inside two at once: the smaller one was meant.
      if (far <= REACH && (!best || far < best.far || (far === best.far && size < best.size))) best = { spot, far, size };
    }
  return best ? { hit: best.spot } : { hit: null, why: "nothing" };
}

/** Reads one pen stroke. */
export function readMark(dots: Dot[], spots: Spot[]): Mark {
  if (!dots.length || !spots.length) return { hit: null, why: "nothing" };
  const xs = dots.map((d) => d[0]);
  const ys = dots.map((d) => d[1]);
  const ring: Box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const middle: Dot = [(ring[0] + ring[2]) / 2, (ring[1] + ring[3]) / 2];
  const length = dots.reduce((sum, d, i) => (i ? sum + step(dots[i - 1], d) : 0), 0);
  if (length < 14) return nearest(middle, spots);

  const last = dots[dots.length - 1];
  const flat = Math.min(ring[2] - ring[0], ring[3] - ring[1]) < 10;
  if (flat || step(dots[0], last) > length * 0.4) {
    // An arrow means the thing at its tip. A line drawn through or under a word means that word.
    const tip = nearest(last, spots);
    return tip.hit ? tip : nearest(middle, spots);
  }

  const inside = spots
    .map((spot) => {
      const scores = spot.boxes.map((box) => {
        const both = shared(ring, box);
        return { held: both / (area(box) || 1), fit: both / (area(ring) + area(box) - both || 1), part: both / (Math.min(area(ring), area(box)) || 1) };
      });
      return { spot, ...scores.reduce((a, b) => (b.fit > a.fit ? b : a)) };
    })
    .filter((s) => s.part > 0.45)
    .sort((a, b) => b.fit - a.fit);
  if (!inside.length) return nearest(middle, spots);
  if (inside.filter((s) => s.held > 0.75).length > 1 && inside[0].fit < 0.5) return { hit: null, why: "many" };
  return { hit: inside[0].spot };
}
