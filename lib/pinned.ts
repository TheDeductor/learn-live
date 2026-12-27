/** A real photo pinned to the board. The teacher's labels point at parts of it. */
export type Photo = {
  /** Our own address for the picture, so a student's browser never calls another site. */
  src: string;
  width: number;
  height: number;
  /** What it shows, in a few English words. */
  shows: string;
  credit: string;
  licence: string;
  /** Where it comes from. Empty for the student's own photo. */
  page: string;
  /** `at` is a point on the photo, 0 to 100 from the left and from the top. */
  parts: { label: string; at: [number, number] }[];
};

/** The only places pictures are fetched from. */
export const PHOTO_HOSTS = ["upload.wikimedia.org", "thumb.wikimedia.org", "api.openverse.org", "images-assets.nasa.gov", "inaturalist-open-data.s3.amazonaws.com", "static.inaturalist.org"] as const;

export function photoHostAllowed(address: string): boolean {
  try {
    const u = new URL(address);
    return u.protocol === "https:" && !u.port && !u.username && (PHOTO_HOSTS as readonly string[]).includes(u.hostname);
  } catch {
    return false;
  }
}

export const photoSrc = (address: string) => `/api/photo/image?u=${encodeURIComponent(address)}`;

const READY = /^\/photos\/[a-z_]+\.jpg$/;
function srcAllowed(src: string): boolean {
  if (READY.test(src)) return true;
  const u = /^\/api\/photo\/image\?u=([^&]+)$/.exec(src)?.[1];
  try {
    return Boolean(u) && photoHostAllowed(decodeURIComponent(u!));
  } catch {
    return false;
  }
}

const words = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/[<>]/g, "").replace(/\s+/g, " ").trim().slice(0, max) : "");

/** Checks a photo that came back from the browser. */
export function readPhoto(value: unknown): Photo | null {
  if (!value || typeof value !== "object") return null;
  const v = value as Record<string, unknown>;
  const [width, height] = [Number(v.width), Number(v.height)];
  if (typeof v.src !== "string" || !srcAllowed(v.src) || !(width >= 100 && height >= 100 && width < 20_000 && height < 20_000)) return null;
  const parts = (Array.isArray(v.parts) ? v.parts : []).slice(0, 6).flatMap((p): Photo["parts"] => {
    const label = words(p?.label, 40);
    const at = Array.isArray(p?.at) ? p.at.map(Number) : [];
    return label && at.length === 2 && at.every((n: number) => n >= 0 && n <= 100) ? [{ label, at: [at[0], at[1]] }] : [];
  });
  if (parts.length < 2) return null;
  const page = words(v.page, 400);
  return {
    src: v.src, width, height, parts,
    shows: words(v.shows, 160),
    credit: words(v.credit, 80),
    licence: words(v.licence, 40),
    page: /^https:\/\/[\w.-]+\//.test(page) ? page : "",
  };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");

/**
 * The layout leaves an empty frame, which goes through the same checks as every drawing.
 * Only then does the photo take its place, so a model can never put a picture address on the board.
 */
export function hangPhoto(svg: string, photo: Photo): string {
  return svg.replace(/<rect\b[^>]*\bclass="photo y\w+"[^>]*?(?:\/>|><\/rect>)/, (frame) => {
    const n = (name: string) => Number(new RegExp(`\\b${name}="([\\d.]+)"`).exec(frame)?.[1] ?? 0);
    const [x, y, w, h] = [n("x"), n("y"), n("width"), n("height")];
    const m = 5;
    const side = /\by(Min|Mid|Max)\b/.exec(frame)?.[1] ?? "Mid";
    const cx = x + w / 2;
    return (
      `<g data-pin=""><g transform="rotate(-1.1 ${cx} ${y})">` +
      `<rect x="${x - m + 1.6}" y="${y - m + 2.4}" width="${w + 2 * m}" height="${h + 2 * m}" fill="#2b3540" fill-opacity="0.16"/>` +
      `<rect x="${x - m}" y="${y - m}" width="${w + 2 * m}" height="${h + 2 * m}" fill="#ffffff" stroke="#cdd4d8" stroke-width="0.7"/>` +
      `<image href="${esc(photo.src)}" x="${x}" y="${y}" width="${w}" height="${h}" preserveAspectRatio="xMidY${side} slice"/>` +
      `<path d="M ${cx} ${y + 3} l 4 6" stroke="#2b3540" stroke-opacity="0.35" stroke-width="2" stroke-linecap="round"/>` +
      `<circle cx="${cx}" cy="${y - 1}" r="5.6" fill="#c02718"/><circle cx="${cx}" cy="${y - 2}" r="3.5" fill="#e2503f"/><circle cx="${cx - 1.4}" cy="${y - 3.4}" r="1.2" fill="#ffffff" fill-opacity="0.85"/>` +
      `</g></g>`
    );
  });
}
