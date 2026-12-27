/** Reading comfort: kept on the device and set on <html>, so every screen follows it. */
export type ViewPrefs = { large: boolean; contrast: boolean };
export const DEFAULT_VIEW: ViewPrefs = { large: false, contrast: false };
const KEY = "whiteboard-teacher:view";

export function applyView(view: ViewPrefs) {
  document.documentElement.toggleAttribute("data-large", view.large);
  document.documentElement.toggleAttribute("data-contrast", view.contrast);
}

export function loadView(): ViewPrefs {
  // Someone who asked their phone or computer for more contrast gets it here too.
  const system = { ...DEFAULT_VIEW, contrast: window.matchMedia("(prefers-contrast: more)").matches };
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Partial<ViewPrefs> | null;
    return { large: saved?.large === true, contrast: typeof saved?.contrast === "boolean" ? saved.contrast : system.contrast };
  } catch {
    return system;
  }
}

export function saveView(view: ViewPrefs) {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(view));
  } catch {
    // It then lasts for this visit.
  }
}
