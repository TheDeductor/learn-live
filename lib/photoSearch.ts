import { strayEnglish, langInfo, type LangCode } from "./langs";
import { FIGURE_NAMES } from "./figures";
import { chatJson } from "./model";
import { libraryPhoto, PHOTO_LIBRARY } from "./photoLibrary";
import { photoHostAllowed, photoSrc, type Photo } from "./pinned";
import { parseJsonObject } from "./plan";
import { firstMessageContent, sarvamJson, type ChatCompletion } from "./sarvam";
import type { SubjectId } from "./subjects";

/**
 * Finds a real photo for a lesson in the open-licence libraries: the pictures of Wikipedia articles,
 * Wikimedia Commons, Openverse (Flickr, museums and more), NASA for space, and iNaturalist for animals and plants.
 *
 * 1. A model decides whether a photo helps at all, and writes the searches, tags and words to avoid.
 * 2. The results are ranked by those tags. Only free licences are kept.
 * 3. A model that can see picks the right one or none, and then finds each part on it.
 */

export const VISION_MODEL = "gemma4";
/** Wikimedia gives visitors who leave an address a higher limit. PHOTO_CONTACT is a web page or an email, and is optional. */
const AGENT = { "User-Agent": `classroom-whiteboard/1.0${process.env.PHOTO_CONTACT ? ` (${process.env.PHOTO_CONTACT})` : ""}` };
const MAX_BYTES = 4_000_000;

type Found = { address: string; small: string; width: number; height: number; title: string; tags: string; credit: string; licence: string; page: string; first: boolean };
type Hunt = { kind: "nature" | "space" | "other"; searches: string[]; articles: string[]; tags: string[]; avoid: string[]; shows: string; parts: { name: string; label: string }[] };

const list = (v: unknown, count: number, max: number) =>
  (Array.isArray(v) ? v : []).filter((s): s is string => typeof s === "string").map((s) => s.replace(/\s+/g, " ").trim().slice(0, max)).filter(Boolean).slice(0, count);
const strip = (html: unknown) => (typeof html === "string" ? html.replace(/<[^>]*>/g, " ").replace(/&\w+;/g, " ").replace(/\s+/g, " ").trim() : "");

/** "Asha Rao from Pune, India" is credited as Asha Rao. */
const nameOf = (s: string) => strip(s).replace(/ from [A-Z].*$/, "").slice(0, 40).trim();

const text = { type: "string" } as const;
const texts = (minItems: number, maxItems: number) => ({ type: "array", items: text, minItems, maxItems }) as const;
const HUNT_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: ["reason", "useful", "ready", "shows", "kind", "articles", "searches", "tags", "avoid", "parts"],
  properties: {
    reason: text,
    useful: { type: "boolean" },
    ready: { type: "string", enum: ["none", ...Object.keys(PHOTO_LIBRARY)] },
    shows: text,
    kind: { type: "string", enum: ["nature", "space", "other"] },
    articles: texts(1, 3),
    searches: texts(1, 3),
    tags: texts(3, 8),
    avoid: texts(0, 6),
    parts: {
      type: "array",
      minItems: 2,
      maxItems: 6,
      items: { type: "object", additionalProperties: false, required: ["name", "label"], properties: { name: text, label: text } },
    },
  },
} as const;

function huntPrompt(classLevel: number, lang: LangCode): string {
  return [
    `You help a school teacher in India choose ONE real photo to pin on the whiteboard for a Class ${classLevel} lesson. The teacher will write labels on it.`,
    "- useful: true whenever the lesson is about a real thing, place, living being, material, machine, monument, event or landform that a camera can show. Students remember what they have really seen.",
    "  It is also true when the lesson is about a process, if its result or one clear moment of it can be photographed: soil erosion (land cut by gullies), glaciers (a U-shaped valley), rust (a rusty nail), bees making honey (bees on a honeycomb), solar power (solar panels), the Dandi March (the photo of 1930). The teacher tells the rest in words.",
    "  false only for sums, grammar, programs, laws and rules, prices, atoms, forces, electric circuits, how a machine, device or instrument works (a bimetallic strip, a thermostat, an electric bell, a motor), the inside of a body, and life cycles or stages that need several pictures.",
    `  Also false when one of these ready drawings is exactly about the lesson: ${FIGURE_NAMES.join(", ")}. So how rain falls and where clouds come from is false (water_cycle), and so are the phases of the Moon, eclipses, day and night, photosynthesis and what is inside a volcano. It stays true when the question is what the real thing looks like.`,
    `- ready: the name of the photo below that shows exactly what this lesson is about, or none. A photo of a similar but different thing is not right: a tiger is not a lion, and the Taj Mahal is not the Red Fort. ${Object.entries(PHOTO_LIBRARY).map(([id, p]) => `${id}: ${p.shows}`).join("; ")}.`,
    "  Test it: would a child who has never seen the thing understand the photo at one glance, and does it show the very thing the lesson explains? If the lesson is about how or why something works and a simple drawing would explain it better, useful is false.",
    "- shows: what the photo must show, in at most 10 English words.",
    "- kind: nature for one animal or plant, space for things in space, otherwise other.",
    "- articles: the exact titles of 1 to 3 English Wikipedia articles that would have such a photo, the closest first.",
    "- searches: 2 or 3 short English searches, 2 to 4 words each, the most exact first. Name the thing itself, not the lesson. Never put a student's name or private details in them.",
    "- tags: 4 to 8 single English words or short names a good photo of it would be tagged with, with other names for the same thing.",
    "- avoid: words that mark a wrong result with a similar name, such as cocktail for rusty nail, or painting, logo, stamp, map.",
    `- parts: 3 to 5 things to point at. name: in English, something that can really be seen in such a photo, with a hint of how it looks. label: 1 to 3 words in ${langInfo(lang).name} for the board.`,
    "Return ONLY one JSON object that matches the schema.",
  ].join("\n");
}

const FREE = /^(cc0|cc[ -]by(-sa)?[ -]\d|public domain|pdm|no restrictions)/i;

/** A library that says "too many requests" is left alone for a minute. */
const restUntil = new Map<string, number>();
const REST_MS = 30_000;

async function getJson(url: string, timeoutMs: number, key?: string | null): Promise<Record<string, unknown> | null> {
  const { host } = new URL(url);
  // The libraries sometimes answer "too busy". One more try is usually enough.
  for (let attempt = 0; attempt < 2; attempt++) {
    if ((restUntil.get(host) ?? 0) > Date.now()) return null;
    if (attempt) await new Promise((done) => setTimeout(done, 300));
    try {
      const res = await fetch(url, { headers: key ? { ...AGENT, Authorization: `Bearer ${key}` } : AGENT, signal: AbortSignal.timeout(timeoutMs) });
      if (res.ok) {
        const data = (await res.json()) as Record<string, unknown>;
        if (!data.error) return data;
      } else if (res.status === 429) {
        restUntil.set(host, Date.now() + Math.max(REST_MS, (Number(res.headers.get("retry-after")) || 0) * 1000));
        return null;
      }
    } catch {
      // Tried again below.
    }
  }
  return null;
}

const wiki = (host: string, params: Record<string, string>) =>
  getJson(`https://${host}/w/api.php?${new URLSearchParams({ action: "query", format: "json", formatversion: "2", ...params })}`, 3_500);
const INFO = { prop: "imageinfo", iiprop: "url|size|mime|extmetadata", iiurlwidth: "960", iiextmetadatafilter: "LicenseShortName|Artist|Categories|ImageDescription|Assessments" };

function fromCommons(data: Record<string, unknown> | null, first: boolean): Found[] {
  const pages = (data?.query as { pages?: Record<string, unknown>[] } | undefined)?.pages ?? [];
  return pages.flatMap((p): Found[] => {
    const info = (p.imageinfo as Record<string, unknown>[] | undefined)?.[0];
    const meta = (info?.extmetadata ?? {}) as Record<string, { value?: unknown } | undefined>;
    const licence = strip(meta.LicenseShortName?.value);
    const address = String(info?.thumburl ?? "").split("?")[0];
    if (!info || !FREE.test(licence) || !/^image\/(jpeg|png|webp)$/.test(String(info.mime)) || !photoHostAllowed(address)) return [];
    const title = String(p.title ?? "").replace(/^File:/, "").replace(/\.\w+$/, "").replace(/_/g, " ");
    return [{
      address,
      small: address.replace("/960px-", "/500px-"),
      width: Number(info.width),
      height: Number(info.height),
      title,
      tags: `${strip(meta.Categories?.value)} ${strip(meta.ImageDescription?.value).slice(0, 300)} ${strip(meta.Assessments?.value)}`,
      credit: nameOf(String(meta.Artist?.value ?? "")) || "Wikimedia Commons",
      licence,
      page: String(info.descriptionurl ?? ""),
      first,
    }];
  });
}

/** The pictures in the articles about the thing. Editors have already chosen these, and one request brings them with their licences. */
export async function wikipedia(articles: string[]): Promise<Found[]> {
  return fromCommons(await wiki("en.wikipedia.org", { generator: "images", titles: articles.join("|"), redirects: "1", gimlimit: "60", ...INFO }), true);
}

export const commons = async (search: string) =>
  fromCommons(await wiki("commons.wikimedia.org", { generator: "search", gsrsearch: `${search} filetype:bitmap`, gsrnamespace: "6", gsrlimit: "12", ...INFO }), false);

let pass: { token: string; until: number } | null = null;

/** With a registered key the searches are not held to the anonymous limit (scripts/photo-key.mts). */
async function openversePass(): Promise<string | null> {
  const [id, secret] = [process.env.OPENVERSE_CLIENT_ID, process.env.OPENVERSE_CLIENT_SECRET];
  if (!id || !secret) return null;
  if (pass && pass.until > Date.now()) return pass.token;
  try {
    const res = await fetch("https://api.openverse.org/v1/auth_tokens/token/", {
      method: "POST",
      headers: AGENT,
      body: new URLSearchParams({ grant_type: "client_credentials", client_id: id, client_secret: secret }),
      signal: AbortSignal.timeout(2_500),
    });
    const made = (await res.json()) as { access_token?: string; expires_in?: number };
    if (!res.ok || !made.access_token) return null;
    pass = { token: made.access_token, until: Date.now() + ((made.expires_in ?? 600) - 120) * 1000 };
    return pass.token;
  } catch {
    return null;
  }
}

/** NASA's pictures are free to use, with credit. */
async function nasa(search: string): Promise<Found[]> {
  const data = await getJson(`https://images-api.nasa.gov/search?${new URLSearchParams({ q: search, media_type: "image", page_size: "10" })}`, 3_000);
  const items = (data?.collection as { items?: { data?: Record<string, unknown>[]; links?: { href?: string; rel?: string; width?: number; height?: number }[] }[] } | undefined)?.items ?? [];
  return items.flatMap((it): Found[] => {
    const about = it.data?.[0];
    const sizes = (it.links ?? []).filter((l) => l.width && l.height && photoHostAllowed(l.href ?? "") && /\.(jpe?g|png)$/i.test(l.href ?? ""));
    const small = sizes.filter((l) => l.width! >= 400).sort((a, b) => a.width! - b.width!)[0];
    const large = sizes.filter((l) => l.width! <= 1400).sort((a, b) => b.width! - a.width!)[0];
    // Someone else's picture in the collection says so in its text.
    if (!about || !small || !large || /copyright|©/i.test(`${about.description} ${about.photographer}`)) return [];
    return [{
      address: large.href!, small: small.href!, width: large.width!, height: large.height!,
      title: strip(about.title),
      tags: `${list(about.keywords, 12, 40).join(" ")} ${strip(about.description).slice(0, 300)}`,
      credit: "NASA", licence: "Public domain",
      page: `https://images.nasa.gov/details/${encodeURIComponent(String(about.nasa_id ?? ""))}`,
      first: false,
    }];
  });
}

/** Animals and plants, named and checked by naturalists. */
async function nature(name: string): Promise<Found[]> {
  const params = new URLSearchParams({ taxon_name: name, photo_license: "cc0,cc-by,cc-by-sa", quality_grade: "research", order_by: "votes", per_page: "8" });
  const data = await getJson(`https://api.inaturalist.org/v1/observations?${params}`, 3_000);
  return ((data?.results as Record<string, unknown>[] | undefined) ?? []).flatMap((r): Found[] => {
    const photo = (r.photos as { url?: string; license_code?: string; original_dimensions?: { width?: number; height?: number } }[] | undefined)?.find((p) => /^cc(0|-by|-by-sa)$/.test(p.license_code ?? ""));
    const address = (photo?.url ?? "").replace("/square.", "/large.");
    if (!photo || !photoHostAllowed(address)) return [];
    const taxon = r.taxon as { name?: string; preferred_common_name?: string } | undefined;
    const user = r.user as { name?: string; login?: string } | undefined;
    return [{
      address, small: address.replace("/large.", "/medium."),
      width: photo.original_dimensions?.width ?? 1024, height: photo.original_dimensions?.height ?? 768,
      title: `${taxon?.preferred_common_name ?? ""} ${taxon?.name ?? ""} ${name}`.trim(),
      tags: "", credit: nameOf(user?.name || user?.login || "iNaturalist"),
      licence: photo.license_code === "cc0" ? "CC0" : `${photo.license_code!.replace("cc-", "CC ").toUpperCase()} 4.0`,
      page: `https://www.inaturalist.org/observations/${Number(r.id)}`,
      first: false,
    }];
  });
}

async function openverse(search: string): Promise<Found[]> {
  const params = new URLSearchParams({ q: search, page_size: "12", license: "cc0,pdm,by,by-sa", mature: "false" });
  const data = await getJson(`https://api.openverse.org/v1/images/?${params}`, 3_500, await openversePass());
  return ((data?.results as Record<string, unknown>[] | undefined) ?? []).flatMap((r): Found[] => {
    const address = String(r.thumbnail ?? "").split("?")[0];
    if (!photoHostAllowed(address) || r.mature) return [];
    const licence = String(r.license ?? "");
    return [{
      address: `${address}?full_size=true&compressed=true`,
      small: address,
      width: Number(r.width) || 0,
      height: Number(r.height) || 0,
      title: strip(r.title),
      tags: ((r.tags as { name?: string }[] | undefined) ?? []).map((t) => t.name).join(" ").slice(0, 600),
      credit: nameOf(String(r.creator ?? "")) || String(r.source ?? "Openverse"),
      licence: licence === "cc0" ? "CC0" : licence === "pdm" ? "Public domain" : `CC ${licence.toUpperCase()} ${r.license_version ?? ""}`.trim(),
      page: String(r.foreign_landing_url ?? ""),
      first: false,
    }];
  });
}

const stem = (w: string) => w.toLowerCase().replace(/(ies|es|s|ing|ed)$/, "");

/** Best first: words of the search and the tags found in the title and the picture's own tags. */
export function rankPhotos<T extends Pick<Found, "title" | "tags" | "width" | "height" | "first" | "address">>(found: T[], hunt: Pick<Hunt, "searches" | "tags" | "avoid">): T[] {
  const want = [...new Set([...hunt.searches.flatMap((s) => s.split(" ")), ...hunt.tags].map(stem).filter((w) => w.length > 2))];
  const avoid = hunt.avoid.map((w) => w.toLowerCase()).filter((w) => w.length > 2);
  const seen = new Set<string>();
  return found
    .filter((f) => !seen.has(f.address) && seen.add(f.address))
    .flatMap((f) => {
      const [title, tags] = [f.title.toLowerCase(), f.tags.toLowerCase()];
      const shape = f.width / f.height;
      if (f.width < 400 || f.height < 280 || !(shape > 0.55 && shape < 2.4)) return [];
      if (avoid.some((w) => title.includes(w))) return [];
      let score = f.first ? 4 : 0;
      for (const w of want) score += (title.includes(w) ? 2 : 0) + (tags.includes(w) ? 1 : 0);
      for (const w of avoid) if (tags.includes(w)) score -= 3;
      if (/\b(featured|quality|valued)\b/.test(tags)) score += 2;
      // Wide pictures leave room for the labels.
      if (shape >= 1.2 && shape <= 1.9) score += 1;
      return [{ f, score }];
    })
    .sort((a, b) => b.score - a.score)
    .map(({ f }) => f);
}

/** Fetches one picture. Only from the libraries above, and never a very large one. */
export async function fetchPicture(address: string, timeoutMs: number): Promise<{ type: string; body: Uint8Array<ArrayBuffer> } | null> {
  if (!photoHostAllowed(address)) return null;
  try {
    const res = await fetch(address, { headers: AGENT, redirect: "error", signal: AbortSignal.timeout(timeoutMs) });
    const type = res.headers.get("content-type")?.split(";")[0] ?? "";
    if (!res.ok || !/^image\/(jpeg|png|webp)$/.test(type) || Number(res.headers.get("content-length") ?? 0) > MAX_BYTES) return null;
    const body = new Uint8Array(await res.arrayBuffer());
    return body.byteLength <= MAX_BYTES ? { type, body } : null;
  } catch {
    return null;
  }
}

const dataUri = (p: { type: string; body: Uint8Array }) => `data:${p.type};base64,${Buffer.from(p.body).toString("base64")}`;

/** What has arrived once `enough` says so, or when the time is up. The slowest answer never holds up the lesson. */
export function gather<T>(work: Promise<T[]>[], enough: (all: T[], left: number) => boolean, ms: number): Promise<T[]> {
  return new Promise((done) => {
    const all: T[] = [];
    let left = work.length;
    const timer = setTimeout(() => done(all), ms);
    for (const w of work) {
      void w.catch(() => []).then((part) => {
        all.push(...part);
        left -= 1;
        if (!left || enough(all, left)) {
          clearTimeout(timer);
          done([...all]);
        }
      });
    }
  });
}

/** Asks the model that can see. */
async function look(uris: string[], question: string, deadlineAt: number) {
  const payload = await sarvamJson<ChatCompletion>("/v2/chat/completions", {
    json: {
      model: VISION_MODEL,
      max_tokens: 700,
      reasoning_effort: "none",
      messages: [{ role: "user", content: [...uris.map((url) => ({ type: "image_url", image_url: { url } })), { type: "text", text: question }] }],
    },
    timeoutMs: 7_000,
    retries: 1,
    deadlineAt,
  });
  return parseJsonObject(firstMessageContent(payload));
}

/** Finds the named parts on a picture. A part that cannot be seen is left out, never guessed. */
export async function findParts(uri: string, parts: Hunt["parts"], deadlineAt: number): Promise<Photo["parts"]> {
  const seen = await look(
    [uri],
    [
      "A teacher will draw arrows on this photo. For each numbered part, say if it can clearly be seen, and where.",
      ...parts.map((p, i) => `${i + 1}. ${p.name}`),
      'Reply with ONLY JSON: {"parts":[{"n":1,"visible":true,"point":[y,x],"box_2d":[ymin,xmin,ymax,xmax]}]} with coordinates from 0 to 1000.',
      "point is one spot right on the part itself, never on something else inside its box. Use visible false if you are not sure.",
    ].join("\n"),
    deadlineAt,
  );
  const out: Photo["parts"] = [];
  for (const p of (Array.isArray(seen?.parts) ? seen.parts : []) as Record<string, unknown>[]) {
    const part = parts[Number(p?.n) - 1];
    const box = Array.isArray(p?.box_2d) ? p.box_2d.map(Number) : [];
    const spot = Array.isArray(p?.point) ? p.point.map(Number) : [];
    if (!part || p.visible !== true || out.some((o) => o.label === part.label)) continue;
    const boxed = box.length === 4 && box.every((v) => v >= 0 && v <= 1000) && box[2] > box[0] && box[3] > box[1];
    const inside = spot.length === 2 && spot.every((v) => v >= 0 && v <= 1000) && (!boxed || (spot[0] >= box[0] && spot[0] <= box[2] && spot[1] >= box[1] && spot[1] <= box[3]));
    const [y, x] = inside ? spot : boxed ? [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2] : [NaN, NaN];
    // Two arrows on one spot would be a riddle.
    if (!Number.isFinite(x) || out.some((o) => Math.hypot(o.at[0] - x / 10, o.at[1] - y / 10) < 7)) continue;
    out.push({ label: part.label, at: [Math.round(x) / 10, Math.round(y) / 10] });
  }
  return out;
}

const RINGS = { red: "#ff1f1f", yellow: "#ffe600", blue: "#1f5bff", green: "#00d43a", pink: "#ff3df2" };

/**
 * Checks every label before it goes on the board. Coloured rings are drawn on the found spots, and the model says what
 * each ring is on without being told what we think. Labels that do not come back the same are dropped.
 */
export async function checkParts(uri: string, found: Photo["parts"], wanted: Hunt["parts"], deadlineAt: number): Promise<Photo["parts"]> {
  const { default: sharp } = await import("sharp");
  const colours = Object.keys(RINGS) as (keyof typeof RINGS)[];
  const placed = found.slice(0, colours.length);
  const { data, info } = await sharp(Buffer.from(uri.slice(uri.indexOf(",") + 1), "base64")).rotate().resize({ width: 900, height: 900, fit: "inside" }).toBuffer({ resolveWithObject: true });
  const rings = placed.map((p, i) => {
    const at = `cx="${(p.at[0] / 100) * info.width}" cy="${(p.at[1] / 100) * info.height}" r="17" fill="none"`;
    return `<circle ${at} stroke="#000" stroke-width="9"/><circle ${at} stroke="${RINGS[colours[i]]}" stroke-width="5"/>`;
  });
  const overlay = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${info.width}" height="${info.height}">${rings.join("")}</svg>`);
  const marked = await sharp(data).composite([{ input: overlay }]).jpeg({ quality: 82 }).toBuffer();
  const seen = await look(
    [dataUri({ type: "image/jpeg", body: marked })],
    [
      `Small coloured rings were drawn on this photo: ${colours.slice(0, placed.length).join(", ")}. Look at what is in the middle of each ring.`,
      "Choose what it is from this list, or 0 if it is something else or you are not sure:",
      ...wanted.map((p, i) => `${i + 1}. ${p.name}`),
      'Reply with ONLY JSON: {"rings":[{"colour":"red","what":"what is in the ring, in 5 words","n":1}]}',
    ].join("\n"),
    deadlineAt,
  );
  const answers = (Array.isArray(seen?.rings) ? seen.rings : []) as { colour?: unknown; n?: unknown }[];
  return placed.filter((p, i) => wanted[Number(answers.find((a) => a?.colour === colours[i])?.n) - 1]?.label === p.label);
}

/** What the opening of a lesson already knows. The search does not wait for the full plan. */
export type PhotoTopic = { topic: string; subject?: SubjectId; start_from?: string };

/** Looks at a few pictures and picks the one that fits, or none. */
export async function choosePhoto(loaded: { f: Found; uri: string }[], shows: string, parts: Hunt["parts"], classLevel: number, deadlineAt: number) {
  const pick = await look(
    loaded.map((l) => l.uri),
    [
      `These are ${loaded.length} pictures, numbered 1 to ${loaded.length} in order. A teacher needs one that shows: ${shows}.`,
      `It is for Class ${classLevel} children. The teacher wants to point at: ${parts.map((p) => p.name).join("; ")}.`,
      "Prefer the one where the most of these can be seen clearly and large, in daylight colours, with no hand, ruler or person in the way.",
      "A child must understand it at one glance: one main thing, large and plain. Refuse the crowded inside of a device, a circuit board, and any picture with numbers, letters, arrows or labels printed on it.",
      "Refuse any picture that shows something else, is blurred or very dark, is covered with writing or a watermark, is a collage, a drawing or a logo, shows a person's face as the main thing, or has blood, wounds, nudity, weapons or anything unsuitable for children. Historic photographs of an event may show people.",
      'Reply with ONLY JSON: {"pictures":[{"n":1,"what":"what it shows in 6 words","good":true}],"best":1}. best is 0 if none is good.',
    ].join("\n"),
    deadlineAt,
  );
  const best = Number(pick?.best);
  const seen = (Array.isArray(pick?.pictures) ? pick.pictures : []) as { n?: unknown; good?: unknown }[];
  const good = seen.find((p) => Number(p?.n) === best)?.good === true;
  return { chosen: good ? (loaded[best - 1] ?? null) : null, seen: JSON.stringify(seen) };
}

export async function findPhoto(wanted: PhotoTopic, classLevel: number, lang: LangCode, deadlineAt: number): Promise<Photo | null> {
  const reply = await chatJson(
    [
      { role: "system", content: huntPrompt(classLevel, lang) },
      { role: "user", content: JSON.stringify({ topic: wanted.topic, subject: wanted.subject, example_of_the_lesson: wanted.start_from }) },
    ],
    "photo_hunt", HUNT_SCHEMA, 900, 7_000, "none", deadlineAt,
  );
  const raw = parseJsonObject(firstMessageContent(reply));
  const none = (why: string) => {
    console.info(`[photo] none for "${wanted.topic}": ${why}`);
    return null;
  };
  if (raw?.useful !== true) return none(`a drawing is better. ${String(raw?.reason ?? "")}`);
  const ready = libraryPhoto(raw.ready, lang);
  if (ready) return ready;
  const hunt: Hunt = {
    kind: raw.kind === "nature" || raw.kind === "space" ? raw.kind : "other",
    searches: list(raw.searches, 3, 60),
    articles: list(raw.articles, 3, 80).map((a) => a.replace(/\|/g, " ")),
    tags: list(raw.tags, 8, 30),
    avoid: list(raw.avoid, 6, 30),
    shows: list([raw.shows], 1, 160)[0] ?? "",
    parts: (Array.isArray(raw.parts) ? raw.parts : []).flatMap((p) => {
      const [name, label] = [list([p?.name], 1, 90)[0], list([p?.label], 1, 40)[0]];
      return name && label && (lang === "en-IN" || !strayEnglish([label], lang).length) ? [{ name, label }] : [];
    }),
  };
  if (!hunt.searches.length || hunt.parts.length < 2) return none("no searches or parts");

  const searches = [wikipedia(hunt.articles.length ? hunt.articles : [hunt.searches[0]]), openverse(hunt.searches[0]), commons(hunt.searches[0])];
  if (hunt.kind === "space") searches.push(nasa(hunt.searches[0]));
  if (hunt.kind === "nature") searches.push(nature(hunt.articles[0] ?? hunt.searches[0]));
  const found = await gather(searches, (all, left) => left <= 1 && all.length >= 8, 2_500);
  const top = rankPhotos(found, hunt).slice(0, 7);
  const downloads = top.map(async (f) => {
    const picture = await fetchPicture(f.small, 2_500);
    return picture ? [{ f, uri: dataUri(picture) }] : [];
  });
  const loaded = await gather(downloads, (all) => all.length >= 5, 2_500);
  if (!loaded.length) return none(`${found.length} found, none could be used`);

  const { chosen, seen } = await choosePhoto(loaded, hunt.shows, hunt.parts, classLevel, deadlineAt);
  if (!chosen) return none(`refused ${seen}`);

  const parts = await checkParts(chosen.uri, await findParts(chosen.uri, hunt.parts, deadlineAt), hunt.parts, deadlineAt);
  if (parts.length < 2) return none(`only ${parts.length} of ${hunt.parts.map((p) => p.name).join("; ")} can be seen`);
  const { f } = chosen;
  return { src: photoSrc(f.address), width: f.width, height: f.height, shows: hunt.shows, credit: f.credit, licence: f.licence, page: f.page, parts };
}
