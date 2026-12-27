import { FIGURE_NAMES } from "./figures";
import { BACKDROPS, LAYOUTS, LEVELS, SHAPES, type LayoutKind } from "./scene";
import { MOVES, SUBJECT_IDS } from "./subjects";

/** JSON schema for the fast plan call (DeepSeek V4.1 Flash). */
export const PLAN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "topic",
    "school_topic",
    "subject",
    "key_points",
    "start_from",
    "start_answer",
    "ask_first",
    "common_misconceptions",
    "check",
    "confidence",
  ],
  properties: {
    topic: { type: "string" },
    school_topic: { type: "boolean" },
    subject: { type: "string", enum: SUBJECT_IDS },
    key_points: { type: "array", items: { type: "string" }, minItems: 2, maxItems: 5 },
    start_from: { type: "string" },
    start_answer: { type: "string" },
    ask_first: { type: "string" },
    common_misconceptions: {
      type: "array",
      minItems: 2,
      maxItems: 5,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "desc"],
        properties: {
          id: { type: "string", pattern: "^[a-z][a-z0-9_]{2,30}$" },
          desc: { type: "string" },
        },
      },
    },
    check: {
      type: "object",
      additionalProperties: false,
      required: ["question", "options", "correct_index", "why"],
      properties: {
        question: { type: "string" },
        options: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 4 },
        correct_index: { type: "integer", minimum: 0, maximum: 3 },
        why: { type: "string" },
      },
    },
    confidence: { type: "string", enum: ["solid", "rough"] },
  },
} as const;

/** JSON schema for the draw call: the SVG string plus its captions. */
export const DRAW_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["svg", "captions"],
  properties: {
    svg: { type: "string" },
    captions: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 7 },
  },
} as const;

const color = { type: "string", enum: ["blue", "green", "orange", "purple", "grey"] } as const;
const marker = { type: "string", enum: ["fine", "normal", "thick"] } as const;
const point = { type: "array", items: { type: "number" }, minItems: 2, maxItems: 2 } as const;

const string = { type: "string" } as const;
const integer = { type: "integer" } as const;
const sketch = {
  type: "array",
  maxItems: 16,
  items: {
    type: "object",
    additionalProperties: false,
    required: ["d", "marker", "color"],
    properties: { d: string, marker, color, fill: { type: "boolean" } },
  },
} as const;
const links = {
  type: "array",
  maxItems: 8,
  items: {
    type: "object",
    additionalProperties: false,
    required: ["from", "to", "step", "color", "marker"],
    properties: { from: string, to: string, label: string, step: integer, color, marker },
  },
} as const;
const steps = {
  type: "array",
  minItems: 3,
  maxItems: 7,
  items: {
    type: "object",
    additionalProperties: false,
    required: ["move", "caption"],
    properties: { move: { type: "string", enum: [...MOVES] }, caption: string, highlight: string, fix: { type: "boolean" } },
  },
} as const;

type Fields = Record<string, object>;
type Form = {
  /** Fields of the whole scene that this layout needs. */
  scene?: Fields;
  /** Fields every item needs. The model leaves out what is not required, so these are required. */
  item?: Fields;
  /** Fields an item may have. */
  maybe?: Fields;
  links?: boolean;
  items: [number, number];
};

const picture: Fields = { icon: string, sketch };
const points = { type: "array", items: point, minItems: 1, maxItems: 12 } as const;

/** One strict form for each way of drawing, with only the fields that way uses. */
const FORMS: Record<LayoutKind, Form> = {
  labelled: { item: { at: point }, maybe: { sketch, note: string }, items: [2, 9] },
  geometry: { item: { shape: { type: "string", enum: [...SHAPES] }, points }, maybe: { icon: string }, items: [1, 9] },
  graph: { scene: { x_label: string, y_label: string, x_range: point }, item: { points: { ...points, minItems: 0 } }, maybe: { expr: string }, items: [1, 5] },
  numberline: { scene: { range: point }, item: { value: { type: "number" } }, maybe: { icon: string }, links: true, items: [1, 6] },
  bars: { item: { parts: integer, filled: integer }, items: [1, 4] },
  groups: { item: { count: integer, across: integer, filled: integer }, maybe: { icon: string, note: string }, items: [1, 3] },
  place: {
    scene: { backdrop: { type: "string", enum: [...BACKDROPS] } },
    item: { level: { type: "string", enum: [...LEVELS] }, x: { type: "number" } },
    maybe: { note: string, ...picture },
    links: true,
    items: [2, 8],
  },
  timeline: { item: { note: string }, maybe: { icon: string }, items: [3, 6] },
  table: { item: { cells: { type: "array", items: string, minItems: 2, maxItems: 4 } }, items: [2, 7] },
  tree: { item: { parent: string }, maybe: { icon: string }, items: [3, 9] },
  lines: { item: { note: string }, maybe: { icon: string }, items: [2, 6] },
  compare: { maybe: { note: string, ...picture }, links: true, items: [2, 6] },
  cycle: { maybe: { note: string, ...picture }, links: true, items: [3, 6] },
  hub: { maybe: { note: string, ...picture }, links: true, items: [2, 7] },
  flow: { maybe: { note: string, ...picture }, links: true, items: [2, 6] },
};

const formOf = (layout: LayoutKind | "figure", form: Form) => {
  const [minItems, maxItems] = form.items;
  const head: Fields = { must_see: string, layout: { type: "string", enum: [layout] }, ...form.scene, title: string };
  return {
    type: "object",
    additionalProperties: false,
    required: [...Object.keys(head), "items", ...(form.links ? ["links"] : []), "steps"],
    properties: {
      ...head,
      items: {
        type: "array",
        minItems,
        maxItems,
        items: {
          type: "object",
          additionalProperties: false,
          required: ["id", "label", "step", "color", ...Object.keys(form.item ?? {})],
          properties: { id: string, label: string, step: integer, color, ...form.item, ...form.maybe },
        },
      },
      ...(form.links ? { links } : {}),
      wrong_idea: string,
      right_idea: string,
      steps,
    },
  };
};

/** JSON schema for a scene: what to draw, without board coordinates (see lib/scene.ts). */
export const SCENE_SCHEMA = {
  anyOf: [
    formOf("figure", { scene: { figure: { type: "string", enum: FIGURE_NAMES } }, item: { english: string, part: string }, items: [1, 8] }),
    ...LAYOUTS.map((layout) => formOf(layout, FORMS[layout])),
  ],
};

/** The form for a lesson taught on a real photo: only the parts found on it can be pointed at. */
export const photoSchema = (labels: string[]) =>
  formOf("figure", { scene: { figure: { type: "string", enum: ["pinned_photo"] } }, item: { part: { type: "string", enum: labels } }, items: [2, 6] });

/** Practice questions. `why` comes before the answer, so the model reasons first. */
export const QUIZ_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["questions"],
  properties: {
    questions: {
      type: "array",
      minItems: 3,
      maxItems: 4,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["question", "options", "why", "correct_index"],
        properties: {
          question: { type: "string" },
          options: { type: "array", items: { type: "string" }, minItems: 3, maxItems: 4 },
          why: { type: "string" },
          correct_index: { type: "integer", minimum: 0, maximum: 3 },
        },
      },
    },
  },
} as const;

export const QUIZ_SOLVE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["answers"],
  properties: { answers: { type: "array", items: { type: "integer", minimum: -1, maximum: 8 }, minItems: 1, maxItems: 4 } },
} as const;

/** The first words of a lesson, while the full plan is still being written. */
export const OPENER_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["topic", "school_topic", "subject", "start_from", "start_answer", "ask_first", "picture"],
  properties: {
    topic: { type: "string" },
    school_topic: { type: "boolean" },
    subject: { type: "string", enum: SUBJECT_IDS },
    start_from: { type: "string" },
    start_answer: { type: "string" },
    ask_first: { type: "string" },
    picture: { type: "array", items: { type: "string" }, minItems: 1, maxItems: 4 },
  },
} as const;

/** "Show me on the board" questions. `why` comes first, so the model reasons before it picks. */
export const POINT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["questions"],
  properties: {
    questions: {
      type: "array",
      minItems: 2,
      maxItems: 3,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["question", "why", "part"],
        properties: { question: { type: "string" }, why: { type: "string" }, part: { type: "integer", minimum: 0, maximum: 8 } },
      },
    },
  },
} as const;

/** How well the student explained the idea back. One entry per key point, in order. */
export const TEACHBACK_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["points", "wrong_idea", "reply"],
  properties: {
    points: {
      type: "array",
      minItems: 1,
      maxItems: 5,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["student_words", "covered"],
        properties: { student_words: { type: "string" }, covered: { type: "boolean" } },
      },
    },
    wrong_idea: { type: "string" },
    reply: { type: "string" },
  },
} as const;

export const EXAM_ASK_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["question", "points", "model"],
  properties: {
    question: { type: "string" },
    points: { type: "array", minItems: 3, maxItems: 3, items: { type: "string" } },
    model: { type: "string" },
  },
} as const;

export const EXAM_MARK_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["points", "wrong_idea", "tip"],
  properties: {
    points: {
      type: "array",
      minItems: 3,
      maxItems: 3,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["student_words", "got", "note"],
        properties: { student_words: { type: "string" }, got: { type: "boolean" }, note: { type: "string" } },
      },
    },
    wrong_idea: { type: "string" },
    tip: { type: "string" },
  },
} as const;
