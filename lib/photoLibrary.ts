import type { LangCode } from "./langs";
import type { Photo } from "./pinned";
import data from "./photoLibrary.json";

/** Photos for the topics schools teach most, chosen and checked before (scripts/build-photos.mts). They need no search. */
type Entry = { shows: string; width: number; height: number; credit: string; licence: string; page: string; parts: { at: number[]; en: string; hi: string; te: string; ta: string }[] };
export const PHOTO_LIBRARY = data as Record<string, Entry>;

export function libraryPhoto(id: unknown, lang: LangCode): Photo | null {
  if (typeof id !== "string" || !Object.hasOwn(PHOTO_LIBRARY, id)) return null;
  const { shows, width, height, credit, licence, page, parts } = PHOTO_LIBRARY[id];
  const words = lang.slice(0, 2) as "en" | "hi" | "te" | "ta";
  return { src: `/photos/${id}.jpg`, width, height, shows, credit, licence, page, parts: parts.map((p) => ({ label: p[words], at: [p.at[0], p.at[1]] })) };
}
