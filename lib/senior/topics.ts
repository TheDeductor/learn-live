import type { SubjectId } from "@/lib/subjects";

export type DetailMode = "shorter" | "normal" | "more";
export type SeniorLevel = 1 | 2 | 3;

export type HardTopic = {
  subject: SubjectId;
  classes: readonly number[];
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
  { subject: "physics", classes: [11], chapter: "System of Particles and Rotational Motion", keywords: ["rotational", "torque", "moment of inertia", "rolling", "ring", "disc", "angular momentum"] },
  { subject: "physics", classes: [11], chapter: "Thermodynamics", keywords: ["thermodynamics", "pv graph", "carnot", "adiabatic", "isothermal", "first law", "second law"] },
  { subject: "physics", classes: [12], chapter: "Electromagnetic Induction", keywords: ["lenz", "induced emf", "faraday", "inductance", "electromagnetic induction", "flux"] },
  { subject: "physics", classes: [12], chapter: "Electrostatic Potential and Capacitance", keywords: ["capacitance", "dielectric", "electrostatic potential", "equipotential"] },
  { subject: "physics", classes: [10, 12], chapter: "Light / Ray Optics", keywords: ["ray diagram", "lens formula", "mirror formula", "refraction", "snell", "plane mirror", "sign convention"] },
  { subject: "physics", classes: [10], chapter: "Magnetic Effects of Current", keywords: ["fleming", "magnetic field", "solenoid", "hand rule", "force on conductor"] },
  // Chemistry
  { subject: "chemistry", classes: [11], chapter: "Equilibrium", keywords: ["equilibrium", "le chatelier", "buffer", "catalyst", "ionic equilibrium", "solubility product"] },
  { subject: "chemistry", classes: [11], chapter: "Organic Chemistry: Basic Principles", keywords: ["iupac", "inductive", "resonance", "isomerism", "carbocation", "electrophile", "nucleophile"] },
  { subject: "chemistry", classes: [11], chapter: "Thermodynamics", keywords: ["enthalpy", "entropy", "gibbs", "hess"] },
  { subject: "chemistry", classes: [12], chapter: "Aldehydes, Ketones and Carboxylic Acids", keywords: ["aldehyde", "ketone", "carboxylic", "aldol", "cannizzaro", "tollens", "fehling"] },
  { subject: "chemistry", classes: [12], chapter: "Electrochemistry", keywords: ["nernst", "cell potential", "electrochemical", "galvanic", "faraday law", "conductance"] },
  { subject: "chemistry", classes: [12], chapter: "Haloalkanes and Haloarenes", keywords: ["sn1", "sn2", "stereochemistry", "walden", "inversion", "racemic"] },
  { subject: "chemistry", classes: [10], chapter: "Carbon and its Compounds", keywords: ["homologous", "functional group", "esterification", "saponification", "isomer"] },
  // Mathematics
  { subject: "maths", classes: [12], chapter: "Integrals", keywords: ["integrate", "integral", "integration", "by parts", "definite integral", "antiderivative"] },
  { subject: "maths", classes: [12], chapter: "Application of Integrals", keywords: ["area between", "area under", "bounded by"] },
  { subject: "maths", classes: [12], chapter: "Application of Derivatives", keywords: ["maxima", "minima", "optimisation", "optimization", "monotonic", "increasing", "decreasing"] },
  { subject: "maths", classes: [12], chapter: "Probability", keywords: ["bayes", "conditional probability", "two bags", "total probability"] },
  { subject: "maths", classes: [11], chapter: "Permutations and Combinations", keywords: ["permutation", "combination", "ncr", "npr", "arrangements"] },
  { subject: "maths", classes: [11], chapter: "Trigonometric Functions", keywords: ["trig identity", "general solution", "unit circle", "trigonometric"] },
  { subject: "maths", classes: [10], chapter: "Triangles", keywords: ["basic proportionality", "bpt", "thales", "similarity proof", "similar triangles"] },
  { subject: "maths", classes: [10], chapter: "Applications of Trigonometry", keywords: ["heights and distances", "angle of elevation", "angle of depression"] },
  // Biology
  { subject: "biology", classes: [12], chapter: "Molecular Basis of Inheritance", keywords: ["transcription", "translation", "replication", "lac operon", "mrna", "rna polymerase"] },
  { subject: "biology", classes: [12], chapter: "Principles of Inheritance and Variation", keywords: ["pedigree", "linkage", "mendel", "punnett", "dihybrid"] },
  { subject: "biology", classes: [11], chapter: "Photosynthesis", keywords: ["light reaction", "light reactions", "calvin cycle", "c4", "photosystem", "photophosphorylation"] },
  { subject: "biology", classes: [11], chapter: "Respiration in Plants", keywords: ["glycolysis", "krebs", "electron transport", "ets"] },
  { subject: "biology", classes: [10], chapter: "Heredity", keywords: ["heredity", "mendel", "sex determination", "dominant", "recessive"] },
  { subject: "biology", classes: [10], chapter: "Life Processes", keywords: ["nephron", "double circulation", "photosynthesis", "respiration"] },
];

const SHORT_DEF_RE = /^(?:what\s+(?:is|are)|define|meaning\s+of|state\s+the\s+definition\s+of)\b/i;
const DEEP_VERB_RE = /\b(?:explain|derive|prove|compare|contrast|difference\s+between|why\b|how\s+does|how\s+do|calculate|solve|integrate|find\s+the\s+area|evaluate|mechanism|step\s+by\s+step)\b/i;

export function isShortDefinition(question: string): boolean {
  const clean = question.trim();
  if (!clean || clean.length > 90) return false;
  return SHORT_DEF_RE.test(clean) && !DEEP_VERB_RE.test(clean);
}

export function asksForDepth(question: string): boolean {
  return DEEP_VERB_RE.test(question);
}

export function matchesHardTopic(
  question: string,
  classLevel: number,
  subject?: SubjectId | null,
): HardTopic | null {
  const lower = question.toLowerCase();
  for (const topic of HARD_TOPICS) {
    if (subject && topic.subject !== subject) continue;
    if (!topic.classes.includes(classLevel) && Math.abs(topic.classes[0] - classLevel) > 2) continue;
    if (topic.keywords.some((kw) => lower.includes(kw))) return topic;
  }
  return null;
}

/**
 * Adjusts the planner's question level:
 * - Short definition questions stay level 1 (even inside a hard chapter).
 * - Explain/derive/compare questions inside a hard chapter bump level 1 -> 2.
 * - Explicit student controls ("shorter" / "more") nudge by 1 step within 1..3.
 */
export function nudgeLevel(
  question: string,
  rawLevel: SeniorLevel,
  classLevel: number,
  subject?: SubjectId | null,
  detail: DetailMode = "normal",
): { level: SeniorLevel; nudgedReason?: string } {
  let level: SeniorLevel = rawLevel;
  let nudgedReason: string | undefined;

  if (isShortDefinition(question)) {
    level = 1;
    nudgedReason = "Short definition question, kept concise in one part.";
  } else if (level === 1 && asksForDepth(question)) {
    const hard = matchesHardTopic(question, classLevel, subject);
    if (hard) {
      level = 2;
      nudgedReason = `Raised to 2 parts because ${hard.chapter} benefits from step-by-step depth.`;
    }
  }

  if (detail === "shorter") level = Math.max(1, level - 1) as SeniorLevel;
  if (detail === "more") level = Math.min(3, level + 1) as SeniorLevel;

  return { level, nudgedReason };
}
