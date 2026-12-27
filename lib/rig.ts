/**
 * The marker character's skeleton. Every joint is a spring that chases a target, so poses flow into
 * each other, and loose parts (cap, hands) trail behind the body. No drawing code lives here except
 * `attrsFor`, which turns the joints into SVG attributes.
 */

export type TeacherMood = "idle" | "talking" | "thinking" | "happy" | "listening";
export type Vec = [number, number];

/** What the character can sense this frame. */
export type Senses = {
  /** Direction of the thing worth looking at, each -1 to 1, or null to look around. */
  look: Vec | null;
  /** Angle in degrees from the hand to what is being explained (0 is up, negative is left), or null. */
  point: number | null;
  mouth: { open: number; wide: number } | null;
  /** Seconds since the student last did anything. */
  quiet: number;
};

const REST = {
  y: 0, lean: 0, squash: 0,
  capA: -4, capY: 0,
  lx: 33, ly: 134, la: -30, lMid: 1, lSide: 0,
  rx: 160, ry: 196, ra: 180, rMid: 0, rSide: 0,
  browL: 0, browLA: 0, browR: 0, browRA: 0,
  lidL: 0, lidR: 0, px: 0, py: 1,
  open: 0, wide: 0.5, smile: 1, mouthX: 0,
  ear: 0, shades: -90, shadesOn: 0, dots: 0, sleep: 0, foot: 0,
};
export type Joint = keyof typeof REST;
export type Pose = Record<Joint, number>;

/** [stiffness, damping]. Low damping overshoots, which reads as bouncy. */
const FEEL: Partial<Record<Joint, Vec>> = {
  lean: [70, 9], squash: [320, 15], capA: [170, 9], capY: [190, 10],
  lx: [110, 13], ly: [110, 13], la: [130, 12], rx: [110, 13], ry: [110, 13], ra: [130, 12],
  px: [520, 40], py: [520, 40], lidL: [1500, 72], lidR: [1500, 72],
  open: [1100, 52], wide: [420, 36], shades: [150, 13], ear: [260, 13], foot: [420, 22], sleep: [12, 7], dots: [90, 16],
};
const USUAL: Vec = [150, 17];

export type Rig = {
  now: Pose;
  speed: Pose;
  mood: TeacherMood;
  /** Seconds in this mood. */
  since: number;
  clock: number;
  blinkAt: number;
  glanceAt: number;
  glance: Vec;
  /** A small bit of business while waiting: tap a foot, fix the cap, or wave. */
  act: "none" | "tap" | "cap" | "wave";
  actAt: number;
  jumps: number;
  landedAt: number;
  random: () => number;
};

export function makeRig(random: () => number = Math.random): Rig {
  const speed = Object.fromEntries(Object.keys(REST).map((k) => [k, 0])) as Pose;
  return { now: { ...REST }, speed, mood: "idle", since: 0, clock: 0, blinkAt: 2, glanceAt: 1, glance: [0, 0], act: "none", actAt: 6, jumps: 0, landedAt: 0, random };
}

export function setMood(rig: Rig, mood: TeacherMood) {
  if (rig.mood === mood) return;
  rig.mood = mood;
  rig.since = 0;
  rig.act = "none";
  rig.actAt = rig.clock + 5 + rig.random() * 4;
  rig.jumps = mood === "happy" ? 3 : 0;
  if (mood === "happy") {
    rig.speed.capY -= 620;
    rig.speed.capA -= 420;
  } else rig.speed.squash += 1.1;
}

/** A tap from the student: he wobbles and squeezes his eyes shut. */
export function poke(rig: Rig) {
  rig.speed.squash += 4.5;
  rig.speed.lean += rig.random() < 0.5 ? -90 : 90;
  rig.speed.capY -= 260;
  rig.blinkAt = rig.clock;
}

/** Where every joint wants to be. */
export function targetsFor(rig: Rig, senses: Senses): Pose {
  const t: Pose = { ...REST };
  const { clock, since, mood } = rig;
  const breath = Math.sin(clock * 1.9);
  t.squash = breath * 0.012;
  t.ly += breath * 1.5;
  t.lean = Math.sin(clock * 0.7) * 1.1;
  t.px = rig.glance[0] * 7;
  t.py = 1 + rig.glance[1] * 6;
  if (senses.look) {
    t.px = senses.look[0] * 9;
    t.py = 1 + senses.look[1] * 10;
  }

  if (mood === "idle") {
    if (rig.act === "tap") t.foot = Math.max(0, Math.sin(clock * 13)) * -13;
    if (rig.act === "cap") {
      Object.assign(t, { rx: 192, ry: 62, ra: -42, rSide: 1, rMid: 1, lean: -3, capA: 3 + Math.sin(clock * 9) * 4, py: -7, px: 4 });
    }
    if (rig.act === "wave") {
      Object.assign(t, { lx: 24, ly: 88, la: Math.sin(clock * 11) * 24, lSide: 1, lean: -3, px: 0, py: 1, open: 0.35 });
    }
    // Nods off when nobody has moved for a while.
    if (senses.quiet > 45) {
      Object.assign(t, { sleep: 1, lidL: 1, lidR: 1, lean: 6 + breath * 2, smile: 0.2, open: 0.12 + breath * 0.08, wide: 0, lx: 58, ly: 196, la: 190, lMid: 0, capA: 6, foot: 0 });
      t.squash = breath * 0.03;
    }
  } else if (mood === "talking") {
    const m = senses.mouth ?? { open: 0, wide: 0.4 };
    t.open = m.open * 0.95;
    t.wide = 0.25 + m.wide * 0.75;
    t.smile = 0.85;
    t.squash = -m.open * 0.035;
    t.capY = -m.open * 5;
    t.capA = -4 - m.open * 5;
    t.browL = -m.open * 5;
    t.browR = -m.open * 3;
    t.lean = Math.sin(clock * 1.7) * 2.6 + (senses.point === null ? 0 : -2.5);
    if (senses.point === null) {
      // No label to point at: hands talk along.
      t.lx = 34 + Math.sin(clock * 2.3) * 8;
      t.ly = 134 + Math.sin(clock * 3.1) * 12;
      t.la = -24 + Math.sin(clock * 2.7) * 20;
      t.lSide = 0.8;
      t.rx = 184 + Math.sin(clock * 1.9) * 5;
      t.ry = 150 + Math.sin(clock * 2.6) * 10;
      t.ra = 38 + Math.sin(clock * 2.2) * 16;
      t.rSide = 0.8;
      t.rMid = 0.8;
    } else {
      const angle = Math.max(-125, Math.min(20, senses.point));
      const rad = (angle * Math.PI) / 180;
      Object.assign(t, { lx: 50 + Math.sin(rad) * 22, ly: 146 - Math.cos(rad) * 24 + m.open * 3, la: angle, lMid: 1.25 });
    }
  } else if (mood === "thinking") {
    const side = Math.floor(since / 2.2) % 2 ? 1 : -1;
    Object.assign(t, {
      lean: 4 * side, lx: 84, ly: 192, la: 24 + Math.sin(clock * 5) * 7, lMid: 0.7, px: 6 * side, py: -9,
      browL: side < 0 ? -7 : 3, browLA: -8, browR: side < 0 ? 4 : -7, browRA: -9, lidL: side < 0 ? 0 : 0.28, lidR: side < 0 ? 0.28 : 0,
      open: 0, smile: -0.35, wide: -0.3, mouthX: 7 * side, dots: 1, capA: -4 + 5 * side,
    });
  } else if (mood === "listening") {
    Object.assign(t, {
      lean: -7 + Math.sin(clock * 2.4) * 1.4, lx: 22, ly: 108, la: 16, lSide: 1, lMid: 1, ear: 1, px: senses.look ? t.px : 0,
      browL: -6, browR: -6, open: 0.34 + Math.max(0, Math.sin(clock * 1.1)) * 0.08, wide: -2, smile: -0.1, capA: -7,
    });
  } else {
    const party = since < 2.6;
    Object.assign(t, { smile: 1, open: party ? 0.95 : 0.55, wide: 0.9, browL: -8, browR: -8, shades: 0, shadesOn: 1, capY: -27, capA: -17 });
    if (party) {
      const wave = Math.sin(clock * 13);
      Object.assign(t, { lx: 34 + wave * 5, ly: 82, la: -12 + wave * 14, lSide: 1, rx: 188 - wave * 5, ry: 82, ra: 12 - wave * 14, rMid: 1, rSide: 1 });
    } else {
      // Then he plays it cool.
      Object.assign(t, { lean: 3 + Math.sin(clock * 3) * 2.5, capA: -9, capY: -20 });
    }
  }

  const blink = rig.clock - rig.blinkAt;
  if (blink >= 0 && blink < 0.11) t.lidL = t.lidR = 1;
  return t;
}

const STEP = 1 / 120;

/** Moves time forward. */
export function advance(rig: Rig, seconds: number, senses: Senses) {
  let left = Math.min(seconds, 0.1);
  while (left > 0) {
    const dt = Math.min(STEP, left);
    left -= dt;
    rig.clock += dt;
    rig.since += dt;
    if (rig.clock > rig.blinkAt + 0.11) rig.blinkAt = rig.clock + (rig.random() < 0.18 ? 0.12 : 1.8 + rig.random() * 3.6);
    if (rig.clock > rig.glanceAt) {
      rig.glance = rig.random() < 0.55 ? [0, 0] : [rig.random() * 2 - 1, rig.random() * 1.2 - 0.6];
      rig.glanceAt = rig.clock + 0.7 + rig.random() * 2.4;
    }
    if (rig.mood === "idle" && rig.clock > rig.actAt) {
      const resting = rig.act !== "none" || senses.quiet > 45;
      rig.act = resting ? "none" : (["tap", "cap", "wave"] as const)[Math.floor(rig.random() * 3)];
      rig.actAt = rig.clock + (resting ? 6 + rig.random() * 7 : 1.9);
    }

    const { now, speed } = rig;
    // Jumping is thrown, not sprung: up fast, down with gravity, and a squash on landing.
    if (rig.jumps > 0 && now.y >= 0 && speed.y === 0 && rig.since > 0.1 && rig.clock - rig.landedAt > 0.13) {
      rig.jumps -= 1;
      speed.y = -330 - rig.jumps * 25;
    }
    if (speed.y !== 0 || now.y < 0) {
      speed.y += 1500 * dt;
      now.y += speed.y * dt;
      if (now.y >= 0) {
        now.y = 0;
        speed.squash += Math.min(3.4, speed.y / 110);
        speed.y = 0;
        rig.landedAt = rig.clock;
      }
    }

    const goal = targetsFor(rig, senses);
    // Loose parts trail behind the body.
    goal.capY += speed.y * 0.035;
    goal.capA -= speed.lean * 0.12;
    goal.lx -= speed.lean * 0.1;
    goal.ly += speed.y * 0.03;
    goal.ry += speed.y * 0.03;
    if (now.y < 0) goal.squash = -0.07;
    for (const joint of Object.keys(REST) as Joint[]) {
      if (joint === "y") continue;
      const [stiff, damp] = FEEL[joint] ?? USUAL;
      speed[joint] += (stiff * (goal[joint] - now[joint]) - damp * speed[joint]) * dt;
      now[joint] += speed[joint] * dt;
    }
  }
}

/** Jumps straight to the pose, for people who asked for less motion. */
export function settle(rig: Rig, senses: Senses) {
  rig.clock = 0;
  rig.since = rig.mood === "happy" ? 1 : 0.5;
  rig.blinkAt = 9;
  rig.glance = [0, 0];
  rig.now = targetsFor(rig, { ...senses, look: null, quiet: 0 });
}

const f = (n: number) => String(Math.round(n * 100) / 100);
const limit = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** A rubber arm and the hand at its end. The elbow falls down and outwards, more so when the hand comes close. */
function arm([sx, sy]: Vec, [hx, hy]: Vec, handAngle: number, outwards: -1 | 1) {
  const dx = hx - sx;
  const dy = hy - sy;
  const far = Math.hypot(dx, dy) || 1;
  // Eased through zero, so the elbow swings over instead of snapping.
  const side = limit(((-dy / far) * outwards + (dx / far) * 0.85) * 3, -1, 1);
  const bend = Math.sqrt(Math.max(140, 84 * 84 - far * far)) * 0.72 * side;
  const ex = sx + dx / 2 + (-dy / far) * bend;
  const ey = sy + dy / 2 + (dx / far) * bend;
  // A wrist only turns so far from the line of the forearm.
  const forearm = (Math.atan2(hx - ex, ey - hy) * 180) / Math.PI;
  const turn = ((((handAngle - forearm + 180) % 360) + 360) % 360) - 180;
  return {
    path: { d: `M ${f(sx)} ${f(sy)} Q ${f(ex)} ${f(ey)} ${f(hx)} ${f(hy)}` },
    hand: { transform: `translate(${f(hx)} ${f(hy)}) rotate(${f(forearm + limit(turn, -58, 58))})` },
  };
}

/** Hands are whole drawings that get swapped, not fingers that stretch. */
const HANDS = ["fist", "point", "open"] as const;
function handShown(side: "L" | "R", middle: number, sides: number) {
  const now = sides > 0.45 ? "open" : middle > 0.45 ? "point" : "fist";
  return Object.fromEntries(HANDS.map((name) => [`${name}${side}`, { opacity: name === now ? "1" : "0" }]));
}

/** SVG attributes for each named part. The same function draws the first picture on the server. */
export function attrsFor(p: Pose): Record<string, Record<string, string>> {
  const sy = 1 - limit(p.squash, -0.2, 0.2);
  const sx = 1 + limit(p.squash, -0.2, 0.2) * 0.8;
  const air = Math.min(0, p.y);

  const open = limit(p.open, 0, 1.1);
  const half = 15 + p.wide * 4 - open * 2;
  const mx = 114 + p.mouthX;
  const corner = 148 - p.smile * 6;
  const top = 148 + p.smile * 8 - open * 5;
  const bottom = Math.max(top, 148 + p.smile * 10 + open * 25);
  const mouth = `M ${f(mx - half)} ${f(corner)} Q ${f(mx)} ${f(top)} ${f(mx + half)} ${f(corner)} C ${f(mx + half * 0.95)} ${f(bottom)} ${f(mx - half * 0.95)} ${f(bottom)} ${f(mx - half)} ${f(corner)} Z`;

  // A closed eye is a short dash.
  const eye = (closed: number) => ({ ry: f(1.3 + (1 - limit(closed, 0, 1)) * (6.4 + p.ear * 1.2)) });
  const left = arm([72, 160], [p.lx, p.ly], p.la, -1);
  const right = arm([152, 160], [p.rx, p.ry], p.ra, 1);
  const leg = (x: number) => `M ${x} ${f(210 + p.y)} Q ${f(x + p.lean * 0.6)} ${f(228 + p.y)} ${x} ${f(244 + air * 0.82)}`;
  const shadow = 1 + air / 90;

  return {
    shadow: { rx: f(56 * shadow), opacity: f(0.18 * shadow) },
    body: { transform: `translate(112 ${f(222 + p.y)}) rotate(${f(p.lean)}) scale(${f(sx)} ${f(sy)}) translate(-112 -222)` },
    legL: { d: leg(94) },
    legR: { d: leg(130) },
    shoeL: { transform: `translate(0 ${f(air * 0.82)})` },
    shoeR: { transform: `translate(0 ${f(air * 0.82)}) rotate(${f(p.foot)} 121 258)` },
    armL: left.path,
    armR: right.path,
    handL: left.hand,
    handR: right.hand,
    ...handShown("L", p.lMid, p.lSide),
    ...handShown("R", p.rMid, p.rSide),
    // The whole face slides a little with the eyes, as if the head turned.
    face: { transform: `translate(${f(p.px * 0.5)} ${f(p.py * 0.35)})` },
    eyes: { transform: `translate(${f(p.px * 0.8)} ${f(p.py * 0.75)})` },
    eyeL: eye(p.lidL),
    eyeR: eye(p.lidR),
    browL: { transform: `translate(0 ${f(p.browL)}) rotate(${f(p.browLA)} 97 90)` },
    browR: { transform: `translate(0 ${f(p.browR)}) rotate(${f(p.browRA)} 131 90)` },
    mouth: { d: mouth },
    mouthClip: { d: mouth },
    mouthLine: { d: mouth },
    tongue: { cx: f(mx + 1), cy: f(corner + (bottom - corner) * 0.75), rx: f(half * 0.72), ry: f(5 + open * 9) },
    ear: { transform: `translate(74 104) scale(${f(limit(p.ear, 0, 1.4))}) translate(-74 -104)` },
    shades: { transform: `translate(0 ${f(p.shades)}) rotate(${f(p.shades * 0.16)} 114 96)`, opacity: f(limit(p.shadesOn * 1.4, 0, 1)) },
    tip: { opacity: p.capY < -7 ? "1" : "0" },
    cap: { transform: `translate(0 ${f(p.capY)}) rotate(${f(p.capA)} 80 62)` },
    dots: { opacity: f(limit(p.dots, 0, 1)) },
    zzz: { opacity: f(limit(p.sleep * 2 - 1, 0, 1)) },
  };
}

export const REST_ATTRS = attrsFor(REST);
