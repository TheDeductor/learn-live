export const DOC_MAX_BYTES = 10 * 1024 * 1024;
export const DOC_MAX_CHARS = 3000;
export const DOC_POLL_INTERVAL_MS = 3000;
export const DOC_POLL_TIMEOUT_MS = 90_000;

export const DOC_ALLOWED_JOB_ID = /^[A-Za-z0-9_-]{6,80}$/;

const ALLOWED_DOC_MIMES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/tiff",
  "image/webp",
]);

const ALLOWED_DOC_EXT = /\.(pdf|jpe?g|png|tiff?|webp)$/i;

const EXT_TO_DOC_MIME: Record<string, string> = {
  pdf: "application/pdf",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  tif: "image/tiff",
  tiff: "image/tiff",
  webp: "image/webp",
};

export function isAllowedDocumentFile(file: File): boolean {
  const mime = (file.type || "").split(";")[0].trim().toLowerCase();
  if (ALLOWED_DOC_MIMES.has(mime)) return true;
  if (!mime || mime === "application/octet-stream") {
    return ALLOWED_DOC_EXT.test(file.name || "");
  }
  return false;
}

export function cleanDocumentMime(file: File): string {
  const mime = (file.type || "").split(";")[0].trim().toLowerCase();
  if (mime === "image/jpg") return "image/jpeg";
  if (ALLOWED_DOC_MIMES.has(mime)) return mime;
  const extMatch = /\.([a-z0-9]+)$/i.exec(file.name || "");
  if (extMatch) {
    const mapped = EXT_TO_DOC_MIME[extMatch[1].toLowerCase()];
    if (mapped) return mapped;
  }
  return "application/pdf";
}

/** Verifies file header signatures so spoofed files are rejected before calling Sarvam. */
export function hasValidDocumentMagicBytes(bytes: Uint8Array, mime: string): boolean {
  if (mime === "application/pdf") {
    return (
      bytes.byteLength >= 5 &&
      bytes[0] === 0x25 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x44 &&
      bytes[3] === 0x46 &&
      bytes[4] === 0x2d
    );
  }
  if (mime === "image/jpeg") {
    return bytes.byteLength >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  }
  if (mime === "image/png") {
    return (
      bytes.byteLength >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    );
  }
  if (mime === "image/tiff") {
    return (
      bytes.byteLength >= 4 &&
      ((bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) ||
        (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a))
    );
  }
  if (mime === "image/webp") {
    return (
      bytes.byteLength >= 12 &&
      bytes[0] === 0x52 &&
      bytes[1] === 0x49 &&
      bytes[2] === 0x46 &&
      bytes[3] === 0x46 &&
      bytes[8] === 0x57 &&
      bytes[9] === 0x45 &&
      bytes[10] === 0x42 &&
      bytes[11] === 0x50
    );
  }
  return false;
}

export function extractJobId(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as Record<string, unknown>;
  const nested = p.job && typeof p.job === "object" ? (p.job as Record<string, unknown>) : null;
  const candidate = p.job_id ?? p.jobId ?? p.id ?? nested?.job_id;
  if (typeof candidate !== "string") return null;
  const trimmed = candidate.trim();
  return DOC_ALLOWED_JOB_ID.test(trimmed) ? trimmed : null;
}

export type DocJobState = "pending" | "completed" | "failed";

export function extractJobStatus(payload: unknown): DocJobState {
  if (!payload || typeof payload !== "object") return "pending";
  const p = payload as Record<string, unknown>;
  const raw = String(p.status ?? p.job_status ?? p.state ?? "").trim().toLowerCase();
  if (
    raw === "completed" ||
    raw === "partially_completed" ||
    raw === "done" ||
    raw === "success"
  ) {
    return "completed";
  }
  if (/(fail|reject|error|cancel|expire|invalid)/.test(raw)) {
    return "failed";
  }
  return "pending";
}

function cleanText(raw: string, maxChars: number): { text: string; truncated: boolean } {
  const normalized = raw
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (normalized.length <= maxChars) return { text: normalized, truncated: false };
  const slice = normalized.slice(0, maxChars);
  const lastBreak = Math.max(slice.lastIndexOf("\n"), slice.lastIndexOf(" "));
  const text = (lastBreak >= Math.floor(maxChars * 0.8) ? slice.slice(0, lastBreak) : slice).trim();
  return { text, truncated: true };
}

/**
 * Extracts ordered text from GET /doc-ai/v1/job/{job_id}/results JSON
 * without downloading or unzipping any archive.
 */
export function extractTextFromResults(
  payload: unknown,
  maxChars = DOC_MAX_CHARS,
): { text: string; pageCount: number; truncated: boolean } {
  if (!payload || typeof payload !== "object") return { text: "", pageCount: 0, truncated: false };
  const p = payload as Record<string, unknown>;

  if (Array.isArray(p.documents)) {
    const pageTexts: string[] = [];
    let pageCount = 0;

    for (const doc of p.documents) {
      if (!doc || typeof doc !== "object") continue;
      const pages = (doc as Record<string, unknown>).pages;
      if (!Array.isArray(pages)) continue;

      for (const page of pages) {
        if (!page || typeof page !== "object") continue;
        pageCount += 1;
        const blocks = (page as Record<string, unknown>).blocks;
        if (!Array.isArray(blocks)) continue;

        const ordered = blocks
          .map((block, index) => {
            if (!block || typeof block !== "object") return null;
            const b = block as Record<string, unknown>;
            const rawText = typeof b.text === "string" ? b.text.trim() : "";
            if (!rawText) return null;
            const tag = typeof b.layout_tag === "string" ? b.layout_tag : "";
            const text =
              /(heading|title)/i.test(tag) && !rawText.startsWith("#") ? `# ${rawText}` : rawText;
            const order =
              typeof b.reading_order === "number" && Number.isFinite(b.reading_order)
                ? b.reading_order
                : index;
            return { order, index, text };
          })
          .filter((item): item is { order: number; index: number; text: string } => item !== null)
          .sort((a, b) => a.order - b.order || a.index - b.index);

        if (ordered.length > 0) {
          pageTexts.push(ordered.map((item) => item.text).join("\n"));
        }
      }
    }

    const cleaned = cleanText(pageTexts.join("\n\n"), maxChars);
    return { text: cleaned.text, pageCount, truncated: cleaned.truncated };
  }

  // Fallback for flat text/markdown shapes.
  const direct =
    typeof p.markdown === "string" ? p.markdown : typeof p.text === "string" ? p.text : "";
  const cleaned = cleanText(direct, maxChars);
  return { text: cleaned.text, pageCount: direct.trim() ? 1 : 0, truncated: cleaned.truncated };
}

