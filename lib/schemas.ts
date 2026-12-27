import { FIGURE_NAMES } from "./figures";
import { SUBJECT_IDS } from "./subjects";

/** JSON schema for the fast plan call (DeepSeek V4.1 Flash). */
export const PLAN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "topic",
    "school_topic",
    "subject",
    "key_points",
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

/** JSON schema for a scene: what to draw, without board coordinates (see lib/scene.ts). */
export const SCENE_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["layout", "title", "items", "links", "steps"],
  properties: {
    layout: { type: "string", enum: ["flow", "cycle", "hub", "compare", "labelled", "bars", "graph"] },
    figure: { type: "string", enum: FIGURE_NAMES },
    title: { type: "string" },
    x_label: { type: "string" },
    y_label: { type: "string" },
    items: {
      type: "array",
      minItems: 1,
      maxItems: 9,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["id", "label", "step", "color"],
        properties: {
          id: { type: "string" },
          label: { type: "string" },
          note: { type: "string" },
          step: { type: "integer" },
          color,
          icon: { type: "string" },
          sketch: {
            type: "array",
            maxItems: 16,
            items: {
              type: "object",
              additionalProperties: false,
              required: ["d", "marker", "color"],
              properties: { d: { type: "string" }, marker, color, fill: { type: "boolean" } },
            },
          },
          at: point,
          part: { type: "string" },
          parts: { type: "integer" },
          filled: { type: "integer" },
          points: { type: "array", items: point, maxItems: 12 },
        },
      },
    },
    links: {
      type: "array",
      maxItems: 8,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["from", "to", "step", "color", "marker"],
        properties: {
          from: { type: "string" },
          to: { type: "string" },
          label: { type: "string" },
          step: { type: "integer" },
          color,
          marker,
        },
      },
    },
    wrong_idea: { type: "string" },
    right_idea: { type: "string" },
    steps: {
      type: "array",
      minItems: 3,
      maxItems: 7,
      items: {
        type: "object",
        additionalProperties: false,
        required: ["caption"],
        properties: { caption: { type: "string" }, highlight: { type: "string" }, fix: { type: "boolean" } },
      },
    },
  },
} as const;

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
  required: ["topic", "school_topic", "ask_first", "picture"],
  properties: {
    topic: { type: "string" },
    school_topic: { type: "boolean" },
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
