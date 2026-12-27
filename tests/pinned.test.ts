import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { layoutScene, WIDE_W } from "@/lib/layout";
import { hangPhoto, photoHostAllowed, photoSrc, readPhoto, type Photo } from "@/lib/pinned";
import { libraryPhoto, PHOTO_LIBRARY } from "@/lib/photoLibrary";
import { rankPhotos } from "@/lib/photoSearch";
import { normalizeScene } from "@/lib/scene";
import { validateSvg } from "@/lib/svg";

const photo: Photo = {
  src: photoSrc("https://upload.wikimedia.org/wikipedia/commons/thumb/a/ab/Bath.jpg/960px-Bath.jpg"),
  width: 1600, height: 1067, shows: "a brick bath", credit: "Soban", licence: "CC BY-SA 3.0", page: "https://commons.wikimedia.org/wiki/File:Bath.jpg",
  parts: [{ label: "bath tank", at: [40, 75] }, { label: "steps", at: [50, 38] }, { label: "brick walls", at: [33, 40] }, { label: "ruins", at: [50, 15] }],
};
const raw = {
  layout: "figure", figure: "pinned_photo", title: "The Great Bath",
  items: photo.parts.map((p, i) => ({ id: `p${i}`, part: p.label, label: "something else", step: i + 1, color: "blue" })).concat({ id: "extra", part: "a shark", label: "shark", step: 1, color: "blue" }),
  steps: [1, 2, 3, 4].map((i) => ({ caption: `Look at part ${i}.`, highlight: `p${i - 1}`, fix: false })),
};

describe("a photo pinned to the board", () => {
  it("passes the drawing checks at every shape and size, and points only at parts that were found", () => {
    for (const [width, height] of [[1600, 1067], [900, 1400], [2000, 900]]) {
      const { scene, errors } = normalizeScene(raw, { fixExpected: false, stepsMin: 4, stepsMax: 6, photo: { ...photo, width, height } });
      expect(errors).toEqual([]);
      expect(scene!.items.map((it) => it.label)).toEqual(["", "bath tank", "steps", "brick walls", "ruins"]);
      for (const W of [320, WIDE_W]) {
        const check = validateSvg(layoutScene(scene!, W), { fixExpected: false, maxTexts: 30, width: W });
        expect(check.ok ? [] : check.errors).toEqual([]);
        const hung = check.ok ? hangPhoto(check.drawing.svg, photo) : "";
        expect(hung.match(/<image /g)).toHaveLength(1);
        expect(hung).not.toContain('class="photo');
      }
    }
  });

  it("shows pictures only from the open libraries", () => {
    expect(readPhoto(JSON.parse(JSON.stringify(photo)))).toEqual(photo);
    for (const src of ["https://evil.example/a.jpg", "javascript:alert(1)", photoSrc("https://evil.example/a.jpg"), photoSrc("http://upload.wikimedia.org/a.jpg"), photoSrc("https://upload.wikimedia.org.evil.example/a.jpg"), `${photo.src}&u=x`, "/api/photo/image?u=%"]) {
      expect(readPhoto({ ...photo, src })).toBeNull();
    }
    expect(photoHostAllowed("https://user@upload.wikimedia.org/a.jpg")).toBe(false);
    expect(readPhoto({ ...photo, page: "javascript:alert(1)" })?.page).toBe("");
    expect(readPhoto({ ...photo, parts: photo.parts.slice(0, 1) })).toBeNull();
    expect(hangPhoto('<rect class="photo yMid" x="1" y="1" width="9" height="9"/>', { ...photo, src: '"><script>' })).not.toContain("<script>");
  });

  it("puts the picture with the right tags first, and drops wrong namesakes and tiny files", () => {
    const base = { width: 1600, height: 1000, first: false, tags: "" };
    const ranked = rankPhotos(
      [
        { ...base, address: "1", title: "Rusty Nail cocktail" },
        { ...base, address: "2", title: "Old garden" },
        { ...base, address: "3", title: "Rusted nails", tags: "iron rust corrosion" },
        { ...base, address: "4", title: "Rust on iron nail", tags: "iron", width: 200, height: 150 },
        { ...base, address: "3", title: "Rusted nails" },
      ],
      { searches: ["rusty iron nail"], tags: ["rust", "corrosion"], avoid: ["cocktail"] },
    );
    expect(ranked.map((r) => r.address)).toEqual(["3", "2"]);
  });
});

describe("the ready photo library", () => {
  const SCRIPT = { "hi-IN": /\p{Script=Devanagari}/u, "te-IN": /\p{Script=Telugu}/u, "ta-IN": /\p{Script=Tamil}/u };
  it("has a file, a free licence, a source and labels in all four languages for each photo", () => {
    for (const id of Object.keys(PHOTO_LIBRARY)) {
      expect(existsSync(`public/photos/${id}.jpg`), id).toBe(true);
      const { licence, page, credit } = PHOTO_LIBRARY[id];
      expect(licence, id).toMatch(/^(CC0|CC BY(-SA)? \d|Public domain|No restrictions)/i);
      expect(page, id).toMatch(/^https:\/\/commons\.wikimedia\.org\//);
      expect(credit, id).not.toBe("");
      for (const lang of ["en-IN", "hi-IN", "te-IN", "ta-IN"] as const) {
        const photo = libraryPhoto(id, lang);
        expect(readPhoto(JSON.parse(JSON.stringify(photo))), `${id} ${lang}`).toEqual(photo);
        expect(new Set(photo!.parts.map((p) => p.label)).size, `${id} ${lang}`).toBe(photo!.parts.length);
        if (lang !== "en-IN") for (const p of photo!.parts) expect(p.label, `${id} ${lang}`).toMatch(SCRIPT[lang]);
      }
    }
  });
});
