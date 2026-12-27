/**
 * Builds the ready photo library: public/photos/*.jpg and lib/photoLibrary.json.
 *   npx tsx scripts/build-photos.mts            only the entries that are missing
 *   npx tsx scripts/build-photos.mts moon frog  those entries again
 * Every photo comes from Wikipedia or Wikimedia Commons under a free licence, and is looked at by a person before it is committed.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import sharp from "sharp";

for (const line of readFileSync(".env.local", "utf8").split("\n")) {
  const m = /^(\w+)=(.*)$/.exec(line);
  if (m) process.env[m[1]] ??= m[2].replace(/^["']|["']$/g, "");
}
const { checkParts, choosePhoto, commons, fetchPicture, findParts, rankPhotos, wikipedia } = await import("../lib/photoSearch");
const { chatJson } = await import("../lib/model");
const { firstMessageContent } = await import("../lib/sarvam");
const { parseJsonObject } = await import("../lib/plan");

const OUT = "lib/photoLibrary.json";
const library = existsSync(OUT) ? JSON.parse(readFileSync(OUT, "utf8")) : {};
mkdirSync("public/photos", { recursive: true });
const again = process.argv.slice(2);
const pause = (ms: number) => new Promise((done) => setTimeout(done, ms));
const split = (s: string, by: string) => s.split(by).map((p) => p.trim()).filter(Boolean);

const LABELS = {
  type: "object", additionalProperties: false, required: ["labels"],
  properties: { labels: { type: "array", items: { type: "object", additionalProperties: false, required: ["en", "hi", "te", "ta"], properties: { en: { type: "string" }, hi: { type: "string" }, te: { type: "string" }, ta: { type: "string" } } } } },
};

for (const line of readFileSync("scripts/photo-list.txt", "utf8").split("\n")) {
  if (!line.trim() || line.startsWith("#")) continue;
  const [id, article, search, shows, partList, avoid = ""] = line.split("|").map((s) => s.trim());
  if (again.length ? !again.includes(id) : library[id]) continue;
  try {
    const hunt = { searches: [search], tags: split(shows, " "), avoid: split(avoid, ",") };
    let found = [...(await wikipedia([article])), ...(await commons(search))];
    // The libraries ask fast visitors to wait.
    for (let turn = 0; !found.length && turn < 6; turn++) {
      await pause(45_000);
      found = [...(await wikipedia([article])), ...(await commons(search))];
    }
    const top = rankPhotos(found, hunt).slice(0, 6);
    const loaded = [];
    for (const f of top) {
      const picture = await fetchPicture(f.small, 9_000);
      if (picture) loaded.push({ f, uri: `data:${picture.type};base64,${Buffer.from(picture.body).toString("base64")}` });
    }
    const names = split(partList, ";").map((name) => ({ name, label: name }));
    const end = Date.now() + 40_000;
    const { chosen } = loaded.length ? await choosePhoto(loaded, shows, names, 7, end) : { chosen: null };
    if (!chosen) throw new Error(`none good of ${loaded.length} (${found.length} found)`);
    const parts = await checkParts(chosen.uri, await findParts(chosen.uri, names, end), names, end);
    if (parts.length < 2) throw new Error(`only ${parts.length} parts in ${chosen.f.title}`);
    const reply = await chatJson(
      [
        { role: "system", content: "You write labels for a school whiteboard in India. For each part, give a label of 1 to 3 simple words in English (en), Hindi (hi), Telugu (te) and Tamil (ta), as a school textbook in that language writes it. Each language in its own script only. English in lower case unless it is a name. Return ONLY JSON, with the labels in the same order." },
        { role: "user", content: JSON.stringify({ photo: shows, parts: parts.map((p) => p.label) }) },
      ],
      "labels", LABELS, 1200, 20_000, "low", end,
    );
    const labels = (parseJsonObject(firstMessageContent(reply))?.labels ?? []) as Record<string, string>[];
    if (labels.length !== parts.length) throw new Error("labels do not match");
    const picture = await fetchPicture(chosen.f.address, 20_000);
    if (!picture) throw new Error("the photo did not load");
    const { width, height } = await sharp(picture.body).rotate().resize({ width: 900, height: 900, fit: "inside", withoutEnlargement: true }).jpeg({ quality: 78, mozjpeg: true }).toFile(`public/photos/${id}.jpg`);
    const { title, credit, licence, page } = chosen.f;
    library[id] = { shows, width, height, title, credit, licence, page, parts: parts.map((p, i) => ({ at: p.at, ...labels[i] })) };
    writeFileSync(OUT, `${JSON.stringify(library, null, 1)}\n`);
    console.log("ok", id, "|", title, "|", licence, "|", labels.map((l) => l.en).join(", "));
  } catch (err) {
    console.log("--", id, err instanceof Error ? err.message : err);
  }
  await pause(6_000);
}
console.log(Object.keys(library).length, "photos");
