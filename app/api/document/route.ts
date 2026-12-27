import { isLangCode, LANG_CODES } from "@/lib/langs";
import { guardRequest } from "@/lib/guard";
import { apiErrorResponse, badInput, SarvamError, sarvamForm, sarvamJson } from "@/lib/sarvam";
import {
  cleanDocumentMime,
  DOC_ALLOWED_JOB_ID,
  DOC_MAX_BYTES,
  extractJobId,
  extractJobStatus,
  extractTextFromResults,
  hasValidDocumentMagicBytes,
  isAllowedDocumentFile,
} from "@/lib/document";

export const maxDuration = 30;

const ALLOWED_CONTENT_TYPES = new Set(["printed", "handwritten", "mixed"]);

export async function POST(req: Request) {
  const blocked = guardRequest(req, "document-post", { checkOrigin: true });
  if (blocked) return blocked;

  try {
    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      return badInput("Request body must be multipart form data.");
    }

    const file = form.get("file");
    if (!(file instanceof File)) {
      return badInput("Upload a PDF or photo in the 'file' field.");
    }
    if (file.size === 0) {
      return badInput("Uploaded file is empty.");
    }
    if (file.size > DOC_MAX_BYTES) {
      return badInput("File is too large (max 4 MB).");
    }
    if (!isAllowedDocumentFile(file)) {
      return badInput("Unsupported file type. Upload a PDF, JPG, PNG, TIFF, or WebP page.");
    }

    const rawLang = form.get("lang") ?? form.get("language");
    let language = "en-IN";
    if (rawLang !== null && rawLang !== "") {
      if (typeof rawLang !== "string") {
        return badInput("lang must be a string.");
      }
      const trimmed = rawLang.trim();
      if (trimmed.toLowerCase() === "indic") {
        language = "indic";
      } else if (isLangCode(trimmed)) {
        language = trimmed;
      } else {
        return badInput(`lang must be one of ${LANG_CODES.join(", ")} or indic.`);
      }
    }

    const rawContentType = form.get("contentType") ?? form.get("content_type");
    let contentType = "mixed";
    if (rawContentType !== null && rawContentType !== "") {
      if (typeof rawContentType !== "string" || !ALLOWED_CONTENT_TYPES.has(rawContentType.trim())) {
        return badInput("contentType must be printed, handwritten, or mixed.");
      }
      contentType = rawContentType.trim();
    }

    // Keep uploaded bytes in memory only; never write files to disk.
    const mime = cleanDocumentMime(file);
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (!hasValidDocumentMagicBytes(bytes, mime)) {
      return badInput("File contents do not match a valid PDF, JPG, PNG, TIFF, or WebP file.");
    }
    const outbound = new FormData();
    outbound.append("file", new Blob([bytes], { type: mime }), file.name || "page.pdf");
    outbound.append("language", language);
    // Request markdown on parse; GET /results returns structured blocks JSON with layout_tag.
    outbound.append("output_format", "md");
    outbound.append("content_type", contentType);

    const created = await sarvamForm<unknown>("/doc-ai/v1/job/parse", outbound, {
      timeoutMs: 25_000,
      retries: 0,
    });
    const jobId = extractJobId(created);
    if (!jobId) {
      throw new SarvamError("UPSTREAM", "Document AI did not return a job ID. Please try again.", {
        status: 502,
      });
    }

    return Response.json({ jobId, status: "pending" });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

export async function GET(req: Request) {
  const blocked = guardRequest(req, "document-get", { free: true, max: 300 });
  if (blocked) return blocked;

  try {
    const deadlineAt = Date.now() + 27_000;
    const url = new URL(req.url);
    const jobId = (url.searchParams.get("jobId") ?? "").trim();
    if (!DOC_ALLOWED_JOB_ID.test(jobId)) {
      return badInput("Invalid or missing jobId.");
    }

    const statusPayload = await sarvamJson<unknown>(`/doc-ai/v1/job/${jobId}/status`, {
      method: "GET",
      timeoutMs: 6_000,
      retries: 1,
      deadlineAt,
    });
    const status = extractJobStatus(statusPayload);

    if (status === "pending") {
      return Response.json({ jobId, status: "pending" });
    }
    if (status === "failed") {
      return Response.json({
        jobId,
        status: "failed",
        message: "Could not read this page. Try a clearer photo or paste the text instead.",
      });
    }

    const resultsPayload = await sarvamJson<unknown>(`/doc-ai/v1/job/${jobId}/results`, {
      method: "GET",
      timeoutMs: 7_000,
      retries: 1,
      deadlineAt,
    });
    const { text, pageCount, truncated } = extractTextFromResults(resultsPayload);

    if (!text) {
      return Response.json({
        jobId,
        status: "failed",
        message: "No readable text was found on this page. Try a clearer photo or paste the text.",
      });
    }

    return Response.json({ jobId, status: "completed", text, pageCount, truncated });
  } catch (err) {
    return apiErrorResponse(err);
  }
}

