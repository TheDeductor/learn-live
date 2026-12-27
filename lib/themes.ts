/** Everyday worlds the teacher can explain an idea through. */
export const THEMES = {
  cricket: "a cricket match: batter, bowler, ball, pitch, runs, overs, fielders",
  kitchen: "cooking in an Indian kitchen: tawa, dough, pressure cooker, spices, water, gas flame",
  train: "a train journey in India: engine, coaches, tracks, stations, tickets, passengers, luggage",
} as const;
export type Theme = keyof typeof THEMES;
export const THEME_IDS = Object.keys(THEMES) as Theme[];
export const isTheme = (v: unknown): v is Theme => typeof v === "string" && v in THEMES;
