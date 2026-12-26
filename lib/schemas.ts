/** JSON schema for the fast plan call (DeepSeek V4.1 Flash). */
export const PLAN_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "topic",
    "school_topic",
    "key_points",
    "ask_first",
    "common_misconceptions",
    "check",
    "confidence",
  ],
  properties: {
    topic: { type: "string" },
    school_topic: { type: "boolean" },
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
