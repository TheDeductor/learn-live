/** The first class whose hard questions are taught in parts. */
export const SENIOR_FIRST_CLASS = 10;

/** On unless SENIOR_MODE=0. Off, every question gets one drawing. */
export function isSeniorModeEnabled(): boolean {
  return process.env.SENIOR_MODE !== "0";
}
