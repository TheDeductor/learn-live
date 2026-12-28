/** School subjects. A subject changes the ideas on the start screen, the board's ruling and how the lesson is taught. */

export const SUBJECT_IDS = [
  "maths", "world", "science", "physics", "chemistry", "biology", "social", "economics", "computer", "english",
] as const;
export type SubjectId = (typeof SUBJECT_IDS)[number];

/** What a teacher does in one step of a lesson. The board shows it in words above the caption. */
export const MOVES = [
  "question", "plan", "work", "check", "see", "why", "inside", "symbols", "part",
  "happened", "cause", "effect", "today", "example", "numbers", "trace", "notice", "rule", "use",
] as const;
export type Move = (typeof MOVES)[number];

/**
 * How good teachers of the subject run a lesson: maths through one problem, physics by predicting an experiment,
 * chemistry from what we see to particles to symbols, grammar from example sentences to the rule.
 */
type Method = {
  /** The one concrete thing the whole lesson is taught through. */
  start: string;
  /** How the student gets to try it before being taught. */
  ask: string;
  /** The order of the lesson. */
  moves: readonly (readonly [Move, string])[];
  /** What the student does alone at the end. */
  turn: string;
};

type Subject = {
  label: string;
  /** Faint ruling printed on the board, like the notebook used for the subject. */
  sheet: "dots" | "squares" | "lines";
  /** Added to the prompts. */
  rule: string;
  method: Method;
};

export const SUBJECTS: Record<SubjectId, Subject> = {
  maths: {
    label: "Maths",
    sheet: "squares",
    rule:
      "Teach through one small worked example with real numbers, one line of working per step, and say why each line is allowed. " +
      "Check every calculation twice. Show the quantity itself: bars for fractions, geometry for shapes and areas, a number line, groups to count, a graph for functions, and lines for working out. Never put sums in boxes joined by arrows.",
    method: {
      start: "one small problem of exactly the kind the doubt is about, with easy numbers and a real person or thing in it",
      ask: "tell the problem, then ask for the answer or the first thing to do",
      moves: [
        ["question", "put the problem on the board and say what is given and what we want"],
        ["plan", "the one idea that opens the problem"],
        ["work", "one line of working, and why it is allowed; use as many work steps as needed"],
        ["check", "test the answer in the problem"], ["rule", "the method in one sentence that fits every problem of this kind"],
      ],
      turn: "a problem of the same kind with new numbers",
    },
  },
  world: {
    label: "World Around Us",
    sheet: "dots",
    rule: "Start from what the child sees at home, in the garden or on the way to school. Name real things and show real pictures.",
    method: {
      start: "one thing the child has seen at home, in the kitchen, in the garden or on the way to school",
      ask: "remind the child of it, then ask what they saw or what they think happens",
      moves: [
        ["see", "look closely at the thing and name its parts"],
        ["why", "one simple reason for what we see"],
        ["use", "where the child will meet it again today"],
      ],
      turn: "a new everyday thing where the same idea works",
    },
  },
  science: {
    label: "Science",
    sheet: "dots",
    rule: "Say what we can observe first, then the cause. Use correct units and formulas.",
    method: {
      start: "one simple thing to try or notice, done with things from home or the school lab",
      ask: "describe it up to the moment before the result, then ask what will happen",
      moves: [
        ["see", "the set-up, and what really happens"],
        ["why", "the cause, one link at a time"],
        ["rule", "the idea in the words of the textbook"],
        ["use", "one other place where the same idea works"],
      ],
      turn: "a new situation where the student must predict what happens",
    },
  },
  physics: {
    label: "Physics",
    sheet: "squares",
    rule:
      "Name the quantities with symbols and SI units, state the law, then use it once with simple numbers. " +
      "Show directions of forces, rays or current correctly. Use geometry with arrows for forces, rays and motion, and a graph when one quantity depends on another.",
    method: {
      start: "one simple experiment or everyday motion, with small numbers in SI units",
      ask: "describe it up to the moment before the result, then ask what will happen",
      moves: [
        ["see", "the set-up, and what really happens"],
        ["why", "the forces, energy, current or rays that make it happen"],
        ["rule", "the law, with its symbols and units"],
        ["work", "the law used once with the numbers of the experiment"],
      ],
      turn: "a new situation to predict, or a small numerical with new values",
    },
  },
  chemistry: {
    label: "Chemistry",
    sheet: "dots",
    rule: "Link what we see to what the particles do. Balance every equation and check the atoms on both sides. Give correct formulas and charges.",
    method: {
      start: "one change that can be seen in a test tube, in the kitchen or outdoors",
      ask: "describe what is mixed, heated or left out, then ask what we would see or why it happens",
      moves: [
        ["see", "what we can see, smell or measure"],
        ["inside", "what the atoms, ions or molecules are doing"],
        ["symbols", "the same thing as formulas or a balanced equation"],
        ["use", "one place where it matters"],
      ],
      turn: "a new substance or reaction where the same idea works",
    },
  },
  biology: {
    label: "Biology",
    sheet: "dots",
    rule: "Link each part to its job. Prefer a labelled figure, and show a process on the figure or in the place where it happens. Use the textbook name of every part.",
    method: {
      start: "one thing the student can feel, see or do with their own body, a plant or an animal",
      ask: "point at it, then ask what is going on or which part does the job",
      moves: [
        ["see", "the whole thing, and where it is"],
        ["part", "one part and how its shape fits its job; use a step for each main part"],
        ["inside", "the process, in the order it happens"],
        ["use", "what changes when a part does not work"],
      ],
      turn: "what happens when one part changes or stops working",
    },
  },
  social: {
    label: "Social Science",
    sheet: "lines",
    rule:
      "Give causes and effects in time order, with the place and year only when you are sure of them. Stay neutral and factual on politics, " +
      "religion and communities. Prefer Indian examples from the school syllabus. Never invent a quote, date or number. Prefer a timeline for history, a real place for geography and a tree for government.",
    method: {
      start: "one real event, place or person that opens the topic, told as a tiny story of at most two sentences, with only facts you are sure of",
      ask: "tell the story, then ask why it happened or what the student would have done",
      moves: [
        ["happened", "where and when we are, and what happened"],
        ["cause", "one cause, and how we know; use a step for each main cause"],
        ["effect", "what changed, and for whom"],
        ["today", "what is left of it, or where we see the same thing now"],
      ],
      turn: "a question about cause and effect, not about remembering a date",
    },
  },
  economics: {
    label: "Economics",
    sheet: "squares",
    rule: "Use one simple market or household example in rupees. Label both axes of any graph and say what moves and what stays the same.",
    method: {
      start: "one buyer, seller, family or shop with prices in rupees",
      ask: "tell the situation, then ask what the person will do",
      moves: [
        ["example", "the person, the choice and the prices"],
        ["numbers", "two or three prices or amounts side by side"],
        ["rule", "the pattern as a graph or a law, with what stays the same"],
        ["use", "one real market where it can be seen"],
      ],
      turn: "a new price or a new market, and what will change",
    },
  },
  computer: {
    label: "Computer Science",
    sheet: "squares",
    rule: "Trace one tiny example with real values, step by step. Prefer lines or a table for tracing code and numbers, and a flow only for a real sequence between machines.",
    method: {
      start: "one tiny program, input or number to follow, of at most four short lines",
      ask: "show it, then ask what the output or the next value will be",
      moves: [
        ["example", "read the program or the input from the top"],
        ["trace", "run it with real values, one line or one round per step"],
        ["rule", "the idea behind it, in one sentence"],
        ["use", "one small change and what it does"],
      ],
      turn: "the same program with one change, and what it gives now",
    },
  },
  english: {
    label: "English",
    sheet: "lines",
    rule:
      "Teach the English language point. Keep every English example word and sentence in English and explain it in the reply language. " +
      "Use two or three short example sentences, contrast right use with a common slip, and prefer lines for sentences that change, a table for forms and a tree for the parts of a sentence.",
    method: {
      start: "two short English sentences that differ in just the point being taught",
      ask: "give both sentences, then ask what is different or which one is right",
      moves: [
        ["example", "read the sentences aloud"],
        ["notice", "point at the word that changes and what it changes with"],
        ["rule", "the rule, in one short sentence"],
        ["use", "the rule in a new sentence, and the common slip"],
      ],
      turn: "a new sentence to complete or correct",
    },
  },
};

export function isSubject(value: unknown): value is SubjectId {
  return (SUBJECT_IDS as readonly unknown[]).includes(value);
}

/** The subjects on the timetable of each class. */
export function subjectsForClass(classLevel: number): SubjectId[] {
  if (classLevel <= 5) return ["maths", "world", "english"];
  if (classLevel <= 8) return ["maths", "science", "social", "english"];
  if (classLevel <= 10) return ["maths", "science", "social", "computer", "english"];
  return ["maths", "physics", "chemistry", "biology", "economics", "computer", "social", "english"];
}

const PARTS: Partial<Record<SubjectId, SubjectId[]>> = {
  science: ["physics", "chemistry", "biology", "world"],
  social: ["economics"],
  world: ["science", "physics", "chemistry", "biology", "social"],
};

/** Science in Class 9 covers physics, chemistry and biology. */
const covers = (subject: SubjectId, part: SubjectId): boolean =>
  subject === part || Boolean(PARTS[subject]?.includes(part));

/** The same subject under the name this class uses, or null when the class does not have it. */
export function fitSubject(subject: SubjectId | null | undefined, classLevel: number): SubjectId | null {
  if (!subject) return null;
  const list = subjectsForClass(classLevel);
  return list.includes(subject) ? subject : (list.find((s) => covers(s, subject)) ?? null);
}

export function subjectRule(subject: SubjectId | null | undefined): string[] {
  return subject ? [`Subject: ${SUBJECTS[subject].label}. ${SUBJECTS[subject].rule}`] : [];
}

/** The heading for a step: one of the subject's own moves, or none. */
export function moveFor(subject: SubjectId | null | undefined, move: Move | undefined, first: boolean): Move | undefined {
  if (!subject) return move;
  const own = SUBJECTS[subject].method.moves.map(([m]) => m);
  return move && own.includes(move) ? move : first ? own[0] : undefined;
}

export const isMove = (value: unknown): value is Move => (MOVES as readonly unknown[]).includes(value);

/** The opening question, every part and every problem of a lesson must tell the same story. */
export const SAME_FACTS =
  "- Keep to the conditions the student gave. Never add one: a surface is smooth or frictionless only when the question says so, and with friction in the lesson no line may call it smooth. Use g = 10 m/s^2 everywhere, unless the question gives another value.";

/** What to open the lesson with. With no subject yet, the model takes the line of the subject it finds. */
export function startRule(subject: SubjectId | null | undefined, classLevel: number): string[] {
  const list = subject ? [subject] : subjectsForClass(classLevel);
  return [
    "- start_from: the one concrete thing the whole lesson is taught through, chosen as a good teacher of the subject does. If the student's message holds a sum, an equation or a problem with its own numbers, it is that very one with the same numbers: a doubt about -3^2 is never taught with -5^2. Otherwise:",
    ...list.map((s) => `  ${SUBJECTS[s].label}: ${SUBJECTS[s].method.start}.`),
    "  At most 2 short sentences, complete in itself, with every number needed. It must be true and possible in real life. It does not give the answer.",
    "- ask_first: what the teacher says first. It tells start_from in a friendly way, then asks one question about it that a student can try before being taught:",
    ...list.map((s) => `  ${SUBJECTS[s].label}: ${SUBJECTS[s].method.ask}.`),
    "  At most 3 short sentences and 45 words. It never gives the answer or a hint, and never asks only \"what do you know about this?\".",
    "- start_answer: the right answer to ask_first in one short sentence. Work it out carefully.",
  ];
}

/** The order of the lesson on the board. */
export function moveRule(subject: SubjectId | null | undefined): string[] {
  if (!subject) return [];
  return [
    "HOW THIS SUBJECT IS TAUGHT",
    "- move: what the teacher does in that step. Go through these in order. Join or repeat moves to fit the number of steps, but never go back to an earlier one:",
    ...SUBJECTS[subject].method.moves.map(([move, what]) => `  ${move}: ${what}.`),
  ];
}

export const turnRule = (subject: SubjectId | null | undefined): string =>
  subject ? SUBJECTS[subject].method.turn : "a new example of the same kind";
