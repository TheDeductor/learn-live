import { bandForClass } from "./bands";
import { langInfo, strayEnglish, type LangCode } from "./langs";
import { layoutScene, MAX_SCENE_TEXTS, WIDE_W } from "./layout";
import { hangPhoto, type Photo } from "./pinned";
import { normalizeScene } from "./scene";
import { moveFor, type SubjectId } from "./subjects";
import { validateSvg } from "./svg";
import type { Drawing, Spots } from "./types";

/** Scene from the model, checked and laid out as a drawing. */
export function drawingFromScene(
  raw: Record<string, unknown> | null,
  classLevel: number,
  fixExpected: boolean,
  subject?: SubjectId,
  photo?: Photo | null,
  clearer = false,
): { drawing: Drawing; errors: [] } | { drawing: null; errors: string[] } {
  const band = bandForClass(classLevel);
  const { scene, errors } = normalizeScene(raw, { fixExpected, stepsMin: band.stepsMin, stepsMax: band.stepsMax, photo, clearer });
  if (!scene) return { drawing: null, errors };
  // The layout output still goes through the same safety checks as model SVG.
  const spots: Spots = { tall: [], wide: [] };
  const check = validateSvg(layoutScene(scene, undefined, spots.tall), { fixExpected, maxTexts: MAX_SCENE_TEXTS });
  if (!check.ok) return { drawing: null, errors: check.errors };
  const wide = validateSvg(layoutScene(scene, WIDE_W, spots.wide), { fixExpected, maxTexts: MAX_SCENE_TEXTS, width: WIDE_W });
  const steps = check.drawing.steps.map((s, i) => {
    const move = moveFor(subject, scene.steps[i]?.move, i === 0);
    return { ...s, ...(move && { move }) };
  });
  const hang = (svg: string) => (photo ? hangPhoto(svg, photo) : svg);
  const drawing: Drawing = { ...check.drawing, svg: hang(check.drawing.svg), steps, wide: wide.ok ? hang(wide.drawing.svg) : undefined, spots };
  if (photo) drawing.photo = { credit: photo.credit, licence: photo.licence, page: photo.page };
  return { drawing, errors: [] };
}

/** English and computer lessons need English words and code. */
export const keepsEnglish = (subject: SubjectId | undefined) => subject === "english" || subject === "computer";

export const strayInDrawing = (drawing: Drawing, lang: LangCode) =>
  strayEnglish([...[...drawing.svg.matchAll(/>([^<>]+)</g)].map((m) => m[1]), ...drawing.steps.map((s) => s.caption)], lang);

export const englishLeft = (words: string[], lang: LangCode) =>
  `These words are in English: ${words.slice(0, 12).join(", ")}. Write them in ${langInfo(lang).name}, in ${langInfo(lang).script} script`;
