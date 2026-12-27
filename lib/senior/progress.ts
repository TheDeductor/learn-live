import type { SeniorCheck, SeniorOutline } from "./outline";

export type SeniorPartStatus = "pending" | "active" | "done" | "revise";
export type SeniorCheckPhase = "studying" | "checking" | "reteaching" | "rechecking" | "finished";

export type ReteachPayload = {
  explanation: string;
  check: SeniorCheck;
};

export type SeniorSessionState = {
  outline: SeniorOutline;
  question: string;
  partIndex: number;
  statuses: SeniorPartStatus[];
  checkPhase: SeniorCheckPhase;
  wrongAttempts: number;
  revise: string[];
  reteach: ReteachPayload | null;
  lastFeedback: { ok: boolean; text: string } | null;
};

export function createSeniorSession(outline: SeniorOutline, question: string): SeniorSessionState {
  return {
    outline,
    question,
    partIndex: 0,
    statuses: outline.parts.map((_, i) => (i === 0 ? "active" : "pending")),
    checkPhase: "studying",
    wrongAttempts: 0,
    revise: [],
    reteach: null,
    lastFeedback: null,
  };
}

export function currentPart(state: SeniorSessionState) {
  return state.outline.parts[state.partIndex];
}

export function openPartCheck(state: SeniorSessionState): SeniorSessionState {
  if (state.checkPhase !== "studying") return state;
  return { ...state, checkPhase: "checking", lastFeedback: null };
}

function advancePart(state: SeniorSessionState, status: "done" | "revise", feedback: { ok: boolean; text: string }): SeniorSessionState {
  const statuses = [...state.statuses];
  statuses[state.partIndex] = status;
  const partTitle = state.outline.parts[state.partIndex].title;
  const revise = status === "revise" && !state.revise.includes(partTitle)
    ? [...state.revise, partTitle]
    : state.revise;

  const nextIndex = state.partIndex + 1;
  if (nextIndex >= state.outline.parts.length) {
    return {
      ...state,
      statuses,
      revise,
      checkPhase: "finished",
      wrongAttempts: 0,
      reteach: null,
      lastFeedback: feedback,
    };
  }
  statuses[nextIndex] = "active";
  return {
    ...state,
    partIndex: nextIndex,
    statuses,
    revise,
    checkPhase: "studying",
    wrongAttempts: 0,
    reteach: null,
    lastFeedback: feedback,
  };
}

/**
 * Resolves the student's answer for the current part check.
 * - Right answer -> mark part done and advance.
 * - First wrong answer -> trigger ONE reteach explanation + ONE new check question.
 * - Second wrong answer -> add part to Revise list and advance (never loops).
 */
export function submitPartCheck(
  state: SeniorSessionState,
  selectedIndex: number,
  reteach?: ReteachPayload | null,
): { state: SeniorSessionState; outcome: "correct" | "needs_reteach" | "revise_and_next" } {
  const part = state.outline.parts[state.partIndex];
  const activeCheck = state.checkPhase === "rechecking" && state.reteach ? state.reteach.check : part.check;
  const isCorrect = selectedIndex === activeCheck.answer;

  if (isCorrect) {
    return {
      outcome: "correct",
      state: advancePart(state, "done", { ok: true, text: activeCheck.why }),
    };
  }

  if (state.checkPhase === "checking" && state.wrongAttempts === 0) {
    if (reteach) {
      return {
        outcome: "needs_reteach",
        state: {
          ...state,
          checkPhase: "reteaching",
          wrongAttempts: 1,
          reteach,
          lastFeedback: { ok: false, text: activeCheck.why },
        },
      };
    }
    // If reteach is not ready/failed to load, still allow moving on without looping.
    return {
      outcome: "revise_and_next",
      state: advancePart(state, "revise", { ok: false, text: activeCheck.why }),
    };
  }

  // Already retaught once: never trap the student in a loop.
  return {
    outcome: "revise_and_next",
    state: advancePart(state, "revise", { ok: false, text: activeCheck.why }),
  };
}

export function startRecheck(state: SeniorSessionState): SeniorSessionState {
  if (state.checkPhase !== "reteaching" || !state.reteach) return state;
  return { ...state, checkPhase: "rechecking" };
}

export function matchSpokenOption(transcript: string, options: string[]): number | null {
  const clean = transcript.toLowerCase().trim();
  if (!clean) return null;

  // Match option letters/numbers ("option A", "first", "2", etc.)
  const letter = clean.match(/\b(?:option|choice|answer)?\s*([abcd1234])\b/i)?.[1]?.toLowerCase();
  if (letter) {
    const map: Record<string, number> = { a: 0, b: 1, c: 2, d: 3, "1": 0, "2": 1, "3": 2, "4": 3 };
    const idx = map[letter];
    if (idx !== undefined && idx < options.length) return idx;
  }

  // Direct text overlap fallback
  const words = clean.split(/\s+/).filter((w) => w.length > 2);
  let bestIdx = -1;
  let bestScore = 0;
  options.forEach((opt, idx) => {
    const lo = opt.toLowerCase();
    if (lo === clean || lo.includes(clean) || clean.includes(lo)) {
      bestIdx = idx;
      bestScore = 100;
      return;
    }
    const score = words.filter((w) => lo.includes(w)).length;
    if (score > bestScore) {
      bestScore = score;
      bestIdx = idx;
    }
  });
  return bestScore > 0 ? bestIdx : null;
}

export function jumpToVisitedPart(state: SeniorSessionState, index: number): SeniorSessionState {
  if (index < 0 || index >= state.outline.parts.length) return state;
  if (state.statuses[index] === "pending" && index !== state.partIndex) return state;
  return {
    ...state,
    partIndex: index,
    checkPhase: "studying",
    wrongAttempts: 0,
    reteach: null,
    lastFeedback: null,
  };
}

