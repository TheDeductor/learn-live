/** Server-side feature flag for Senior Mode (Classes 10–12). Off unless SENIOR_MODE=1. */
export const SENIOR_FIRST_CLASS = 10;

export function isSeniorModeEnabled(): boolean {
  return process.env.SENIOR_MODE === "1";
}

export function isSeniorEligible(classLevel: number): boolean {
  return isSeniorModeEnabled() && classLevel >= SENIOR_FIRST_CLASS && classLevel <= 12;
}
