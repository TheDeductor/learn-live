import { BOARDS, pinnedPhoto } from "./boards";
import {
  arrowHead, clamp, esc, estimateTextWidth, fit, H, HEX, inside, join, lineHeight, MARGIN, n, overlap, pad, pathSvg, placeLines,
  quad, RED, sketchSvg, TALL_W, textSvg, WIDTH, YELLOW, type Align, type Box, type Line, type Placed,
} from "./ink";
import type { Pt, Scene, SceneItem } from "./scene";
import type { Spot } from "./point";

export { MAX_SCENE_TEXTS, pictureSvg, TALL_W, WIDE_W } from "./ink";

/** Turns a scene into board SVG. All spacing, colours and arrows are decided here. */

/** `spots`, when given, is filled with where each named thing ended up. */
export function layoutScene(scene: Scene, W = TALL_W, spots?: Spot[]): string {
  const wide = W > TALL_W;
  const setLines = (fitted: { lines: string[]; size: number }, x: number, top: number, align: Align) =>
    placeLines(W, fitted, x, top, align);
  const groups = scene.steps.map(() => [] as string[]);
  const put = (step: number, svg: string) => groups[step - 1].push(svg);
  /** Everything already on the board, so later marks can avoid it. */
  const taken: Box[] = [];

  let top = MARGIN;
  if (scene.title) {
    const lines = setLines(fit(scene.title, W - 40, 18, 1), W / 2, 8, "middle");
    lines.forEach((l) => put(1, textSvg(l, HEX.blue)));
    taken.push(...lines.map((l) => l.box));
    top = 42;
  }
  // On a phone the names of a figure are small, so its board is only as high as they need. A lower board is shown larger.
  const names = Math.ceil((scene.items.length - 1) / 2);
  const low = scene.layout === "labelled" && !wide && !scene.photo ? top + Math.max(178, names * 50) : H;
  const bottom = Math.min(scene.wrong_idea ? 250 : H - MARGIN, low);
  const area: Box = { x1: MARGIN, y1: top, x2: W - MARGIN, y2: bottom };

  const placed = new Map<string, Placed>();
  const curves = new Map<string, Pt[]>();

  const drawSketch = (item: SceneItem, x: number, y: number, size: number) => {
    for (const line of sketchSvg(item.sketch, x, y, size)) put(item.step, line);
  };

  /** A sketch with its words under it, centred in a cell. */
  const drawItem = (item: SceneItem, cell: Box, textSize: number, tight = false, rowLines = 1) => {
    const width = cell.x2 - cell.x1;
    const cx = (cell.x1 + cell.x2) / 2;
    const label = fit(item.label, width, textSize, 2);
    // In a ring, or a crowded cell, the space goes to the sketch: the caption already gives the detail.
    let note = item.note && !(tight && item.sketch.length) ? fit(item.note, width, 12, 2) : null;
    const spare = cell.y2 - cell.y1 - label.lines.length * lineHeight(label.size) - 6;
    if (note && item.sketch.length && spare - note.lines.length * lineHeight(note.size) < 56) note = null;
    // Neighbours in a row keep the same room for words, so sketches and labels line up.
    const wordsHeight =
      Math.max(label.lines.length, rowLines) * lineHeight(label.size) + (note ? note.lines.length * lineHeight(note.size) + 2 : 0);
    const size = item.sketch.length ? clamp(Math.min(width, cell.y2 - cell.y1 - wordsHeight - 6), 0, 116) : 0;
    const height = wordsHeight + (size ? size + 4 : 0);
    let y = clamp((cell.y1 + cell.y2 - height) / 2, cell.y1, cell.y2);
    const boxes: Box[] = [];
    if (size) {
      drawSketch(item, cx - size / 2, y, size);
      boxes.push({ x1: cx - size / 2, y1: y, x2: cx + size / 2, y2: y + size });
      y += size + 4;
    }
    const labelLines = setLines(label, cx, y, "middle");
    labelLines.forEach((l) => put(item.step, textSvg(l, HEX.blue)));
    y += label.lines.length * lineHeight(label.size) + 2;
    const noteLines = note ? setLines(note, cx, y, "middle") : [];
    noteLines.forEach((l) => put(item.step, textSvg(l, HEX.grey)));
    boxes.push(...labelLines.map((l) => l.box), ...noteLines.map((l) => l.box));
    const box = join(boxes);
    taken.push(box);
    placed.set(item.id, { center: [(box.x1 + box.x2) / 2, (box.y1 + box.y2) / 2], box, label: labelLines });
  };

  const { items } = scene;
  const cellAt = (cx: number, cy: number, w: number, h: number): Box => {
    const x = clamp(cx, area.x1 + w / 2, area.x2 - w / 2);
    const y = clamp(cy, area.y1 + h / 2, area.y2 - h / 2);
    return { x1: x - w / 2, y1: y - h / 2, x2: x + w / 2, y2: y + h / 2 };
  };
  const midX = W / 2;
  const midY = (area.y1 + area.y2) / 2;
  const areaH = area.y2 - area.y1;

  const board = scene.photo ? pinnedPhoto : BOARDS[scene.layout];
  if (board) {
    board({ scene, items, W, wide, area, put, taken, placed, curves, setLines, drawItem, drawSketch });
  } else if (scene.layout === "flow" || scene.layout === "compare") {
    const sketched = items.some((it) => it.sketch.length);
    const cols = scene.layout === "compare" || items.length === 2 || items.length === 4 ? 2 : items.length === 3 || sketched ? 3 : 2;
    const rows = Math.ceil(items.length / cols);
    const cw = (area.x2 - area.x1) / cols;
    const ch = areaH / rows;
    const cellWidth = cw - 26;
    items.forEach((item, i) => {
      const row = Math.floor(i / cols);
      const rowLines = Math.max(
        ...items.slice(row * cols, (row + 1) * cols).map((it) => fit(it.label, cellWidth, 17, 2).lines.length),
      );
      const inRow = i % cols;
      // A flow turns back at the end of a row so neighbours stay side by side.
      const col = scene.layout === "flow" && row % 2 ? cols - 1 - inRow : inRow;
      const cx = area.x1 + cw * (col + 0.5);
      const cy = area.y1 + ch * (row + 0.5);
      drawItem(item, { x1: cx - cw / 2 + 13, y1: cy - ch / 2 + 11, x2: cx + cw / 2 - 13, y2: cy + ch / 2 - 11 }, 17, false, rowLines);
    });
    if (scene.layout === "compare") {
      put(1, pathSvg(`M ${midX} ${n(area.y1 + 6)} L ${midX} ${n(area.y2 - 6)}`, "#9aa3ab", 1.4));
    }
  } else if (scene.layout === "cycle" || scene.layout === "hub") {
    const ring = scene.layout === "hub" ? items.slice(1) : items;
    const w = wide ? 118 : 90;
    const h = Math.min(96, areaH * (scene.layout === "hub" ? 0.32 : 0.41));
    if (scene.layout === "hub" && wide) {
      // Wide board: the main thing stands tall in the middle, with the rest in a column on each side.
      drawItem(items[0], cellAt(midX, midY, 128, Math.min(areaH, 180)), 18, true);
      const left = Math.ceil(ring.length / 2);
      ring.forEach((item, i) => {
        const onLeft = i < left;
        const rows = onLeft ? left : ring.length - left;
        const slot = areaH / rows;
        const cy = area.y1 + slot * ((onLeft ? i : i - left) + 0.5);
        drawItem(item, cellAt(onLeft ? area.x1 + w / 2 : area.x2 - w / 2, cy, w, Math.min(slot - 10, 132)), 16, true);
      });
    } else if (scene.layout === "hub") {
      drawItem(items[0], cellAt(midX, midY, 92, areaH - 2 * h - 8), 17, true);
    }
    if (!(scene.layout === "hub" && wide)) ring.forEach((item, i) => {
      const angle = -Math.PI / 2 + (i / ring.length) * Math.PI * 2;
      const cell = cellAt(midX + Math.cos(angle) * W * 0.4375, midY + Math.sin(angle) * (areaH / 2), w, h);
      drawItem(item, cell, 15, true);
    });
  } else if (scene.layout === "labelled") {
    const [main, ...parts] = items;
    // The picture is what the student looks at, so it gets all the height there is.
    const side = wide ? 100 : 68;
    const size = Math.min(W - 2 * (side + 7), areaH - 2);
    const ox = midX - size / 2;
    const oy = midY - size / 2;
    drawSketch(main, ox, oy, size);
    const mainBox = { x1: ox, y1: oy, x2: ox + size, y2: oy + size };
    placed.set(main.id, { center: [midX, midY], box: mainBox, label: [] });
    // Half the labels go each side, by where they point, so leader lines never cross the sketch.
    const byX = [...parts].sort((a, b) => a.at![0] - b.at![0]);
    // Split at the middle of the sketch when that is close to even, otherwise half and half.
    const onLeft = byX.filter((it) => it.at![0] <= 50).length;
    const half = Math.abs(byX.length - 2 * onLeft) <= 1 ? onLeft : Math.ceil(byX.length / 2);
    for (const [column, align] of [[byX.slice(0, half), "start"], [byX.slice(half), "end"]] as const) {
      const sorted = [...column].sort((a, b) => a.at![1] - b.at![1]);
      const slot = areaH / Math.max(sorted.length, 1);
      sorted.forEach((item, i) => {
        const two = fit(item.label, side, wide ? 16 : 15, 2);
        // A long name gets a third line before any of it is cut.
        const label = two.lines.join(" ") === item.label.trim() || slot < 48 ? two : fit(item.label, side, 13, 3);
        const top = area.y1 + slot * (i + 0.5) - (label.lines.length * lineHeight(label.size)) / 2;
        const lines = setLines(label, align === "start" ? 8 : W - 8, top, align);
        const box = join(lines.map((l) => l.box));
        const target: Pt = [ox + (item.at![0] / 100) * size, oy + (item.at![1] / 100) * size];
        const from: Pt = [align === "start" ? box.x2 + 4 : box.x1 - 4, (box.y1 + box.y2) / 2];
        lines.forEach((l) => put(item.step, textSvg(l, HEX.blue)));
        put(item.step, pathSvg(`M ${n(from[0])} ${n(from[1])} L ${n(target[0])} ${n(target[1])}`, HEX.grey, 1.4));
        put(item.step, `<circle cx="${n(target[0])}" cy="${n(target[1])}" r="2.2" fill="${HEX[item.color]}"/>`);
        taken.push(box);
        placed.set(item.id, { center: target, box, label: lines });
      });
    }
  } else if (scene.layout === "bars") {
    const slot = areaH / items.length;
    const barH = Math.min(38, slot - 34);
    items.forEach((item, i) => {
      const y = area.y1 + slot * i + (slot - barH - 26) / 2;
      const x = 36;
      const w = W - 72;
      const label = setLines(fit(item.label, w, 17, 1), x, y, "start");
      label.forEach((l) => put(item.step, textSvg(l, HEX.blue)));
      const by = y + 26;
      const unit = w / item.parts;
      if (item.filled) {
        put(item.step, `<rect x="${x}" y="${n(by)}" width="${n(unit * item.filled)}" height="${n(barH)}" fill="${HEX[item.color]}" fill-opacity="0.25"/>`);
      }
      put(item.step, `<rect x="${x}" y="${n(by)}" width="${w}" height="${n(barH)}" stroke="${HEX[item.color]}" stroke-width="2.6"/>`);
      for (let k = 1; k < item.parts; k++) {
        const lx = n(x + unit * k);
        put(item.step, pathSvg(`M ${lx} ${n(by)} L ${lx} ${n(by + barH)}`, HEX[item.color], 1.4));
      }
      const box = join([...label.map((l) => l.box), { x1: x, y1: by, x2: x + w, y2: by + barH }]);
      taken.push(box);
      placed.set(item.id, { center: [midX, by + barH / 2], box, label });
    });
  } else {
    const plot: Box = { x1: 46, y1: area.y1 + 22, x2: W - 40, y2: area.y2 - 24 };
    const at = ([px, py]: Pt): Pt => [
      plot.x1 + (px / 100) * (plot.x2 - plot.x1 - 12),
      plot.y2 - (py / 100) * (plot.y2 - plot.y1 - 12),
    ];
    // With a formula the axes cross at zero, wherever that is. A sketch starts in the corner.
    const { axes } = scene;
    const zero: Pt = axes ? at(axes.cross) : [plot.x1, plot.y2];
    const origin: Pt = [plot.x1, zero[1]];
    const foot: Pt = [zero[0], plot.y2];
    const yEnd: Pt = [zero[0], plot.y1];
    const xEnd: Pt = [plot.x2, zero[1]];
    put(1, pathSvg(`M ${n(foot[0])} ${n(foot[1])} L ${n(yEnd[0])} ${n(yEnd[1])}${arrowHead(yEnd, foot, 7)}`, HEX.blue, 2.6));
    put(1, pathSvg(`M ${n(origin[0])} ${n(origin[1])} L ${n(xEnd[0])} ${n(xEnd[1])}${arrowHead(xEnd, origin, 7)}`, HEX.blue, 2.6));
    const axis = [
      ...(scene.y_label ? setLines(fit(scene.y_label, 150, 14, 1), axes ? Math.max(12, zero[0] - 30) : 12, area.y1, "start") : []),
      ...(scene.x_label ? setLines(fit(scene.x_label, 180, 14, 1), plot.x2 + 20, xEnd[1] + (axes && xEnd[1] < plot.y2 - 30 ? 16 : 5), "end") : []),
    ];
    axis.forEach((l) => put(1, textSvg(l, HEX.grey)));
    taken.push(...axis.map((l) => l.box));
    for (const [marks, along] of [[axes?.x ?? [], true], [axes?.y ?? [], false]] as const) {
      for (const { at: where, name } of marks) {
        const [x, y] = along ? [at([where, 0])[0], zero[1]] : [zero[0], at([0, where])[1]];
        put(1, pathSvg(along ? `M ${n(x)} ${n(y - 3)} L ${n(x)} ${n(y + 3)}` : `M ${n(x - 3)} ${n(y)} L ${n(x + 3)} ${n(y)}`, HEX.blue, 1.4));
        const mark = setLines({ lines: [name], size: 11 }, along ? x : x - 6, along ? y + 4 : y - 7, along ? "middle" : "end");
        if (mark.some((l) => taken.some((b) => overlap(l.box, b) > 1))) continue;
        mark.forEach((l) => put(1, textSvg(l, HEX.grey)));
        taken.push(...mark.map((l) => l.box));
      }
    }
    // Points all along every curve, so labels can keep off the lines.
    const dots: Pt[] = items.flatMap((it) => {
      if (it.runs) return it.runs.flatMap((run) => run.map(at));
      const pts = it.points.map(at);
      return pts.flatMap((p, i) => {
        const q = pts[i + 1];
        if (!q) return [p];
        return Array.from({ length: 12 }, (_, k): Pt => [p[0] + ((q[0] - p[0]) * k) / 12, p[1] + ((q[1] - p[1]) * k) / 12]);
      });
    });
    if (axes) {
      for (let k = 0; k <= 60; k++) {
        dots.push([plot.x1 + ((plot.x2 - plot.x1) * k) / 60, zero[1]], [zero[0], plot.y1 + ((plot.y2 - plot.y1) * k) / 60]);
      }
    }
    for (const item of items) {
      const pts = item.points.map(at);
      if (!pts.length) continue;
      curves.set(item.id, pts);
      let d = `M ${n(pts[0][0])} ${n(pts[0][1])}`;
      for (let i = 0; i < pts.length - 1; i++) {
        const [a, b, c, e] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
        d += ` C ${n(b[0] + (c[0] - a[0]) / 6)} ${n(b[1] + (c[1] - a[1]) / 6)} ${n(c[0] - (e[0] - b[0]) / 6)} ${n(c[1] - (e[1] - b[1]) / 6)} ${n(c[0])} ${n(c[1])}`;
      }
      if (item.runs) d = item.runs.map((run) => run.map((q, i) => `${i ? "L" : "M"} ${at(q).map(n).join(" ")}`).join(" ")).join(" ");
      // An upright line is a place the curve never reaches, or a marked x. Dashed, it is not taken for part of the curve.
      const guide = axes && !item.runs && pts.length > 1 && pts.every((p) => Math.abs(p[0] - pts[0][0]) < 0.5);
      if (guide) put(item.step, pathSvg(`M ${n(pts[0][0])} ${n(plot.y1)} L ${n(pts[0][0])} ${n(plot.y2)}`, HEX[item.color], 1.4, ' stroke-dasharray="5 5"'));
      else if (pts.length > 1) put(item.step, pathSvg(d, HEX[item.color], 2.6));
      else put(item.step, `<circle cx="${n(pts[0][0])}" cy="${n(pts[0][1])}" r="4" fill="${HEX[item.color]}"/>`);
      const end = pts[pts.length - 1];
      const label = fit(item.label, 110, 15, 2);
      const tall = label.lines.length * lineHeight(label.size);
      const options: Line[][] = [
        setLines(label, end[0] + 8, end[1] - tall / 2, "start"),
        setLines(label, end[0], end[1] - tall - 8, "middle"),
        setLines(label, end[0], end[1] + 6, "middle"),
        setLines(label, end[0] - 8, end[1] - tall - 4, "end"),
        setLines(label, pts[0][0] + 8, pts[0][1] - tall, "start"),
        setLines(label, end[0] + 4, end[1] - tall - 12, "start"),
        setLines(label, end[0] - 14, end[1] - 4, "end"),
        setLines(label, end[0] - 8, end[1] + 5, "end"),
        setLines(label, end[0] + 8, end[1] - tall - 16, "start"),
        setLines(label, end[0] - 6, end[1] + 16, "end"),
        // An exact curve may have several branches, and its name can stand beside any of them.
        ...(item.runs ?? []).flatMap((run) =>
          [0, 0.2, 0.4, 0.6, 0.8, 1].flatMap((t) => {
            const [x, y] = at(run[Math.round(t * (run.length - 1))]);
            return [-tall - 4, -tall / 2, 5].flatMap((dy) => [setLines(label, x + 10, y + dy, "start"), setLines(label, x - 10, y + dy, "end")]);
          }),
        ),
        // A long curve can also carry its name along the way.
        ...(pts.length > 1
          ? [0.35, 0.55, 0.75].flatMap((t) => {
              const i = Math.min(pts.length - 2, Math.floor(t * (pts.length - 1)));
              const f = t * (pts.length - 1) - i;
              const [x, y] = [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * f, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * f];
              return [setLines(label, x + 10, y - tall - 4, "start"), setLines(label, x - 10, y - tall - 4, "end")];
            })
          : []),
      ];
      const cost = (lines: Line[]) => {
        const box = pad(join(lines.map((l) => l.box)), 2);
        return (
          taken.reduce((sum, t) => sum + overlap(box, t), 0) +
          dots.filter((p) => inside(p, box)).length * 60 +
          Math.max(0, box.y2 - plot.y2) * 90 +
          Math.max(0, area.y1 - box.y1) * 90 +
          Math.max(0, plot.x1 + 5 - box.x1) * 90 +
          Math.max(0, box.x2 - (W - 6)) * 90
        );
      };
      // The name of a guide stands at the foot of its own line: beside another line it would name that one.
      const foot = guide ? [2, 15].map((dy) => setLines({ lines: [item.label], size: 11 }, pts[0][0], plot.y2 + dy, "middle")) : [];
      const free = foot.find((lines) => !lines.some((l) => taken.some((b) => overlap(l.box, b) > 1)));
      const best = free ?? options.reduce((a, b) => (cost(b) < cost(a) ? b : a));
      // Two names on top of each other cannot be read, so the later one is left to the caption.
      const names = axes ? taken : [...placed.values()].flatMap((p) => p.label.map((l) => l.box));
      const clash = best.some((l) => names.some((b) => overlap(l.box, b) > 6));
      const box = clash ? { x1: end[0] - 8, y1: end[1] - 8, x2: end[0] + 8, y2: end[1] + 8 } : join(best.map((l) => l.box));
      if (!clash) {
        best.forEach((l) => put(item.step, textSvg(l, HEX.blue)));
        taken.push(box);
      }
      placed.set(item.id, { center: end, box, label: clash ? [] : best });
    }
  }

  // Links. Each arrow tries a few bends and keeps the one that crosses the least.
  if (["flow", "cycle", "hub", "compare", "place"].includes(scene.layout)) {
    const arrows: { link: (typeof scene.links)[number]; start: Pt; control: Pt; end: Pt }[] = [];
    const tracks: Pt[] = [];
    for (const link of scene.links) {
      const a = placed.get(link.from)!;
      const b = placed.get(link.to)!;
      const length = Math.hypot(b.center[0] - a.center[0], b.center[1] - a.center[1]) || 1;
      const normal: Pt = [-(b.center[1] - a.center[1]) / length, (b.center[0] - a.center[0]) / length];
      // In a cycle the arrows bow outwards, away from the middle.
      const mid: Pt = [(a.center[0] + b.center[0]) / 2, (a.center[1] + b.center[1]) / 2];
      const out = (mid[0] - midX) * normal[0] + (mid[1] - midY) * normal[1] >= 0 ? 1 : -1;
      const twoWay = scene.links.some((l) => l.from === link.to && l.to === link.from);
      const bends = scene.layout === "cycle" ? [22 * out, 36 * out, 8 * out] : twoWay ? [16, 30] : [0, 18, -18, 40, -40, 66, -66, 92, -92];

      let best: { start: Pt; control: Pt; end: Pt; cost: number } | null = null;
      for (const bend of bends) {
        const control: Pt = [mid[0] + normal[0] * bend * 2, mid[1] + normal[1] * bend * 2];
        const samples = Array.from({ length: 61 }, (_, i) => quad(a.center, control, b.center, i / 60));
        const outA = pad(a.box, 5);
        const outB = pad(b.box, 6);
        const first = samples.findIndex((p) => !inside(p, outA));
        let last = samples.length - 1;
        while (last > 0 && inside(samples[last], outB)) last--;
        if (first < 0 || last - first < 4) continue;
        const run = samples.slice(first, last + 1);
        const others = [...placed.values()].filter((p) => p !== a && p !== b).map((p) => p.box);
        const cost =
          run.filter((p) => others.some((o) => inside(p, pad(o, 3)))).length * 10 +
          run.filter((p) => p[0] < 6 || p[0] > W - 6 || p[1] < area.y1 - 4 || p[1] > area.y2 + 4).length * 20 +
          Math.abs(bend) * 0.05;
        if (best && best.cost <= cost) continue;
        const m = run[Math.floor(run.length / 2)];
        const [s, e] = [run[0], run[run.length - 1]];
        best = { start: s, end: e, control: [clamp(2 * m[0] - (s[0] + e[0]) / 2, 6, W - 6), clamp(2 * m[1] - (s[1] + e[1]) / 2, 6, H - 6)], cost };
      }
      if (!best) continue;
      const { start, control, end } = best;
      const head = arrowHead(end, control, link.marker === "thick" ? 10 : 8);
      put(
        link.step,
        pathSvg(`M ${n(start[0])} ${n(start[1])} Q ${n(control[0])} ${n(control[1])} ${n(end[0])} ${n(end[1])}${head}`, HEX[link.color], WIDTH[link.marker]),
      );
      arrows.push({ link, start, control, end });
      tracks.push(...Array.from({ length: 25 }, (_, i) => quad(start, control, end, i / 24)));
    }
    // Labels go on after every arrow is known, so no arrow runs through one.
    for (const { link, start, control, end } of arrows) {
      if (link.label) {
        const m = quad(start, control, end, 0.5);
        const label = fit(link.label, 76, 13, 2);
        const tall = label.lines.length * lineHeight(label.size);
        const options = [
          setLines(label, m[0], m[1] - tall - 5, "middle"),
          setLines(label, m[0], m[1] + 3, "middle"),
          setLines(label, m[0] + 7, m[1] - tall / 2, "start"),
          setLines(label, m[0] - 7, m[1] - tall / 2, "end"),
          setLines(label, m[0] + 7, m[1] - tall - 3, "start"),
          setLines(label, m[0] - 7, m[1] + 3, "end"),
          setLines(label, m[0] + 7, m[1] + 3, "start"),
          setLines(label, m[0] - 7, m[1] - tall - 3, "end"),
        ];
        const cost = (lines: Line[]) => {
          const box = join(lines.map((l) => l.box));
          return taken.reduce((sum, t) => sum + overlap(box, t), 0) + tracks.filter((p) => inside(p, pad(box, 1))).length * 40 + Math.max(0, box.y2 - area.y2 - 4) * 100;
        };
        const lines = options.reduce((p, q) => (cost(q) < cost(p) ? q : p));
        // A label that would sit on other words is left out: the caption still says it.
        if (cost(lines) < 60) {
          lines.forEach((l) => put(link.step, textSvg(l, HEX.grey)));
          taken.push(...lines.map((l) => l.box));
        }
      }
    }
  }

  // The idea to fix gets its own strip, so it never lands on the drawing.
  const fixStep = scene.steps.findIndex((s) => s.fix) + 1;
  if (scene.wrong_idea && fixStep) {
    const room = W / 2 - 38;
    const strip = (text: string) => {
      const oneLine = fit(text, room, 15, 1);
      return estimateTextWidth(text, oneLine.size) <= room ? oneLine : fit(text, room, 13, 2);
    };
    const wrong = setLines(strip(scene.wrong_idea), W / 4 + 2, bottom + 8, "middle");
    const right = setLines(strip(scene.right_idea), (W * 3) / 4 - 2, bottom + 8, "middle");
    wrong.forEach((l) => put(fixStep, textSvg(l, RED)));
    for (const l of wrong) {
      const y = l.y - l.size * 0.32;
      put(fixStep, pathSvg(`M ${n(l.box.x1 - 3)} ${n(y + 3)} L ${n(l.box.x2 + 3)} ${n(y - 3)}`, RED, 2.6));
    }
    const y = wrong[0].y - 5;
    put(fixStep, pathSvg(`M ${midX - 10} ${n(y)} L ${midX + 8} ${n(y)}${arrowHead([midX + 8, y], [midX - 10, y], 7)}`, HEX.grey, 2.6));
    right.forEach((l) => put(fixStep, textSvg(l, HEX.green)));
  }

  scene.steps.forEach((step, i) => {
    const target = placed.get(step.highlight);
    const item = items.find((it) => it.id === step.highlight);
    if (!target || !item || item.step > i + 1) return;
    for (const l of target.label) {
      const y = l.y - l.size * 0.3;
      put(i + 1, pathSvg(`M ${n(l.box.x1 - 2)} ${n(y + 1)} L ${n(l.box.x2 + 2)} ${n(y - 1)}`, YELLOW, 14));
    }
  });

  for (const item of items) {
    const p = placed.get(item.id);
    if (!spots || !p || !item.label) continue;
    const around = ([x, y]: Pt, r: number): Box => ({ x1: x - r, y1: y - r, x2: x + r, y2: y + r });
    const boxes = [p.box];
    if (scene.layout === "labelled") boxes.push(around(p.center, scene.photo ? 18 : 11));
    const line = curves.get(item.id);
    boxes.push(...(line ?? []).map((pt) => around(pt, 9)));
    // On a shape, the space between the shape and its words is not part of it.
    if (line && scene.layout === "geometry") boxes.shift();
    if (line && scene.layout === "geometry") boxes.push(...p.label.map((l) => l.box));
    spots.push({
      id: item.id,
      label: item.label,
      boxes: boxes.map((b) => [Math.round(b.x1), Math.round(b.y1), Math.round(b.x2), Math.round(b.y2)]),
    });
  }

  const body = scene.steps
    .map(
      (s, i) =>
        `<g data-step="${i + 1}" data-caption="${esc(s.caption)}"${s.fix ? ' data-fix="true"' : ""}>${groups[i].join("")}</g>`,
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" fill="none" class="placed">${body}</svg>`;
}
