import type { SubjectId } from "@/lib/subjects";

/** more: the student has had a short lesson and asked for a longer one. */
export type DetailMode = "normal" | "more";
export type SeniorLevel = 1 | 2 | 3;

export type HardTopic = {
  subject: SubjectId;
  chapter: string;
  keywords: readonly string[];
};

/**
 * High-difficulty chapters from the PCMB Difficulty and Teaching Guide (Classes 10-12).
 * Used only to nudge a borderline explain/derive/compare question from level 1 to level 2 —
 * short definition questions ("What is torque?", "What is a mole?") stay level 1.
 */
export const HARD_TOPICS: readonly HardTopic[] = [
  // Physics
  { subject: "physics", chapter: "System of Particles and Rotational Motion", keywords: ["rotational", "torque", "moment of inertia", "rolling", "ring", "disc", "angular momentum"] },
  { subject: "physics", chapter: "Thermodynamics", keywords: ["thermodynamics", "pv graph", "carnot", "adiabatic", "isothermal", "first law", "second law"] },
  { subject: "physics", chapter: "Electromagnetic Induction", keywords: ["lenz", "induced emf", "faraday", "inductance", "electromagnetic induction", "flux"] },
  { subject: "physics", chapter: "Electrostatic Potential and Capacitance", keywords: ["capacitance", "dielectric", "electrostatic potential", "equipotential"] },
  { subject: "physics", chapter: "Light / Ray Optics", keywords: ["ray diagram", "lens formula", "mirror formula", "refraction", "snell", "plane mirror", "sign convention"] },
  { subject: "physics", chapter: "Magnetic Effects of Current", keywords: ["fleming", "magnetic field", "solenoid", "hand rule", "force on conductor"] },
  // Chemistry
  { subject: "chemistry", chapter: "Equilibrium", keywords: ["equilibrium", "le chatelier", "buffer", "catalyst", "ionic equilibrium", "solubility product"] },
  { subject: "chemistry", chapter: "Organic Chemistry: Basic Principles", keywords: ["iupac", "inductive", "resonance", "isomerism", "carbocation", "electrophile", "nucleophile"] },
  { subject: "chemistry", chapter: "Thermodynamics", keywords: ["enthalpy", "entropy", "gibbs", "hess"] },
  { subject: "chemistry", chapter: "Aldehydes, Ketones and Carboxylic Acids", keywords: ["aldehyde", "ketone", "carboxylic", "aldol", "cannizzaro", "tollens", "fehling"] },
  { subject: "chemistry", chapter: "Electrochemistry", keywords: ["nernst", "cell potential", "electrochemical", "galvanic", "faraday law", "conductance"] },
  { subject: "chemistry", chapter: "Haloalkanes and Haloarenes", keywords: ["sn1", "sn2", "stereochemistry", "walden", "inversion", "racemic"] },
  { subject: "chemistry", chapter: "Carbon and its Compounds", keywords: ["homologous", "functional group", "esterification", "saponification", "isomer"] },
  // Mathematics
  { subject: "maths", chapter: "Integrals", keywords: ["integrate", "integral", "integration", "by parts", "definite integral", "antiderivative"] },
  { subject: "maths", chapter: "Application of Integrals", keywords: ["area between", "area under", "bounded by"] },
  { subject: "maths", chapter: "Application of Derivatives", keywords: ["maxima", "minima", "optimisation", "optimization", "monotonic", "increasing", "decreasing"] },
  { subject: "maths", chapter: "Probability", keywords: ["bayes", "conditional probability", "two bags", "total probability"] },
  { subject: "maths", chapter: "Permutations and Combinations", keywords: ["permutation", "combination", "ncr", "npr", "arrangements"] },
  { subject: "maths", chapter: "Trigonometric Functions", keywords: ["trig identity", "general solution", "unit circle", "trigonometric"] },
  { subject: "maths", chapter: "Triangles", keywords: ["basic proportionality", "bpt", "thales", "similarity proof", "similar triangles"] },
  { subject: "maths", chapter: "Applications of Trigonometry", keywords: ["heights and distances", "angle of elevation", "angle of depression"] },
  // Biology
  { subject: "biology", chapter: "Molecular Basis of Inheritance", keywords: ["transcription", "translation", "replication", "lac operon", "mrna", "rna polymerase"] },
  { subject: "biology", chapter: "Principles of Inheritance and Variation", keywords: ["pedigree", "linkage", "mendel", "punnett", "dihybrid"] },
  { subject: "biology", chapter: "Photosynthesis", keywords: ["light reaction", "light reactions", "calvin cycle", "c4", "photosystem", "photophosphorylation"] },
  { subject: "biology", chapter: "Respiration in Plants", keywords: ["glycolysis", "krebs", "electron transport", "ets"] },
  { subject: "biology", chapter: "Heredity", keywords: ["heredity", "mendel", "sex determination", "dominant", "recessive"] },
  { subject: "biology", chapter: "Life Processes", keywords: ["nephron", "double circulation", "photosynthesis", "respiration"] },
];

const SHORT_DEF_RE = /^(?:what\s+(?:is|are)|define|meaning\s+of|state\s+the\s+definition\s+of)\b/i;
const DEEP_VERB_RE = /\b(?:explain|derive|prove|compare|contrast|difference\s+between|why\b|how\s+does|how\s+do|calculate|solve|integrate|find\s+the\s+area|evaluate|mechanism|step\s+by\s+step)\b/i;

/** "What is torque?", but not "What is the EMF when 2 A flows...", which is a sum. */
export function isShortDefinition(question: string): boolean {
  const clean = question.trim();
  return SHORT_DEF_RE.test(clean) && !DEEP_VERB_RE.test(clean) && !/\d/.test(clean) && clean.split(/\s+/).length <= 7;
}

export function asksForDepth(question: string): boolean {
  return DEEP_VERB_RE.test(question);
}

/** Whole words only: "ring" must not be found in "during". */
const hasWord = (text: string, word: string) => new RegExp(`(?<![a-z0-9])${word.replace(/[^a-z0-9]+/g, "[^a-z0-9]+")}(?:s|es)?(?![a-z0-9])`).test(text);

export function matchesHardTopic(question: string, subject?: SubjectId | null): HardTopic | null {
  const lower = question.toLowerCase();
  return HARD_TOPICS.find((topic) => (!subject || topic.subject === subject) && topic.keywords.some((kw) => hasWord(lower, kw))) ?? null;
}

/**
 * Corrects the planner's level where it is often wrong:
 * a short definition stays one lesson, and an explain or derive question in a hard chapter gets two parts.
 * The words are English, so questions in other languages keep the planner's own level.
 */
export function nudgeLevel(question: string, rawLevel: SeniorLevel, subject?: SubjectId | null, detail: DetailMode = "normal"): SeniorLevel {
  if (detail === "more") return rawLevel === 1 ? 2 : rawLevel;
  if (isShortDefinition(question)) return 1;
  return rawLevel === 1 && asksForDepth(question) && matchesHardTopic(question, subject) ? 2 : rawLevel;
}
