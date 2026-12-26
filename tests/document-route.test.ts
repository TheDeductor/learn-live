import { describe, expect, it } from "vitest";
import { GET, POST } from "@/app/api/document/route";
import {
  cleanDocumentMime,
  DOC_MAX_BYTES,
  DOC_MAX_CHARS,
  extractJobId,
  extractJobStatus,
  extractTextFromResults,
  hasValidDocumentMagicBytes,
} from "@/lib/document";
import { mockFetch } from "./fixtures";

function postFile(form: FormData) {
  return POST(new Request("http://localhost/api/document", { method: "POST", body: form }));
}

function getStatus(jobId: string) {
  return GET(new Request(`http://localhost/api/document?jobId=${encodeURIComponent(jobId)}`));
}

describe("lib/document helpers", () => {
  it("normalizes document MIME types", () => {
    expect(cleanDocumentMime(new File(["x"], "a.jpg", { type: "image/jpg" }))).toBe("image/jpeg");
    expect(cleanDocumentMime(new File(["x"], "a.png", { type: "application/octet-stream" }))).toBe(
      "image/png",
    );
    expect(cleanDocumentMime(new File(["x"], "a.pdf", { type: "" }))).toBe("application/pdf");
  });

  it("extracts valid job IDs and rejects unsafe IDs", () => {
    expect(extractJobId({ job_id: "job_123456" })).toBe("job_123456");
    expect(extractJobId({ job: { job_id: "abc-def-789" } })).toBe("abc-def-789");
    expect(extractJobId({ job_id: "../evil" })).toBeNull();
    expect(extractJobId({})).toBeNull();
  });

  it("maps status strings cleanly", () => {
    expect(extractJobStatus({ status: "pending" })).toBe("pending");
    expect(extractJobStatus({ status: "processing" })).toBe("pending");
    expect(extractJobStatus({ status: "completed" })).toBe("completed");
    expect(extractJobStatus({ status: "partially_completed" })).toBe("completed");
    expect(extractJobStatus({ status: "failed" })).toBe("failed");
    expect(extractJobStatus({ status: "rejected" })).toBe("failed");
    expect(extractJobStatus({ status: "expired" })).toBe("failed");
    expect(extractJobStatus({ status: "invalid_file" })).toBe("failed");
  });

  it("validates magic bytes for supported document types", () => {
    expect(hasValidDocumentMagicBytes(new TextEncoder().encode("%PDF-1.4"), "application/pdf")).toBe(true);
    expect(hasValidDocumentMagicBytes(new TextEncoder().encode("not a pdf"), "application/pdf")).toBe(false);
    expect(hasValidDocumentMagicBytes(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]), "image/jpeg")).toBe(true);
    expect(
      hasValidDocumentMagicBytes(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), "image/png"),
    ).toBe(true);
    expect(hasValidDocumentMagicBytes(new Uint8Array([0x49, 0x49, 0x2a, 0x00]), "image/tiff")).toBe(true);
    expect(
      hasValidDocumentMagicBytes(
        new TextEncoder().encode("RIFF1234WEBP"),
        "image/webp",
      ),
    ).toBe(true);
    expect(hasValidDocumentMagicBytes(new Uint8Array([0x01, 0x02, 0x03]), "image/png")).toBe(false);
  });

  it("extracts blocks sorted by reading_order, preserves headings, and flags truncation", () => {
    const result = extractTextFromResults({
      documents: [
        {
          pages: [
            {
              page_num: 1,
              blocks: [
                { text: "Second line.", reading_order: 2 },
                { text: "First line.", reading_order: 1, layout_tag: "section_heading" },
                { text: "   ", reading_order: 3 },
              ],
            },
            {
              page_num: 2,
              blocks: [{ text: "Page two.", reading_order: 0 }],
            },
          ],
        },
      ],
    });
    expect(result).toEqual({
      text: "# First line.\nSecond line.\n\nPage two.",
      pageCount: 2,
      truncated: false,
    });

    const long = extractTextFromResults({
      documents: [{ pages: [{ blocks: [{ text: "a".repeat(DOC_MAX_CHARS + 500) }] }] }],
    });
    expect(long.text.length).toBe(DOC_MAX_CHARS);
    expect(long.truncated).toBe(true);
  });
});

describe("POST /api/document", () => {
  it("forwards a PDF upload to Document AI parse and returns jobId", async () => {
    const fn = mockFetch([{ body: { job_id: "doc_job_001", status: "pending" } }]);
    const form = new FormData();
    form.append("file", new File(["%PDF-1.4"], "page.pdf", { type: "application/pdf" }));
    form.append("lang", "hi-IN");
    form.append("contentType", "printed");

    const res = await postFile(form);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ jobId: "doc_job_001", status: "pending" });

    expect(fn.mock.calls[0][0]).toBe("https://api.sarvam.ai/doc-ai/v1/job/parse");
    const init = fn.mock.calls[0][1] as RequestInit;
    const headers = init.headers as Record<string, string>;
    expect(headers["api-subscription-key"]).toBe("test-key");
    expect(headers["Content-Type"]).toBeUndefined();

    const outbound = init.body as FormData;
    expect(outbound.get("language")).toBe("hi-IN");
    expect(outbound.get("output_format")).toBe("md");
    expect(outbound.get("content_type")).toBe("printed");
    expect(outbound.get("file")).toBeInstanceOf(Blob);
  });

  it("rejects bad uploads before calling Sarvam", async () => {
    const fn = mockFetch([]);

    expect((await postFile(new FormData())).status).toBe(400);

    const empty = new FormData();
    empty.append("file", new File([], "empty.pdf", { type: "application/pdf" }));
    expect((await postFile(empty)).status).toBe(400);

    const badType = new FormData();
    badType.append("file", new File(["hello"], "note.txt", { type: "text/plain" }));
    expect((await postFile(badType)).status).toBe(400);

    const badLang = new FormData();
    badLang.append("file", new File(["%PDF-1.4"], "a.pdf", { type: "application/pdf" }));
    badLang.append("lang", "fr-FR");
    expect((await postFile(badLang)).status).toBe(400);

    const badContent = new FormData();
    badContent.append("file", new File(["%PDF-1.4"], "a.pdf", { type: "application/pdf" }));
    badContent.append("contentType", "comic");
    expect((await postFile(badContent)).status).toBe(400);

    const spoofedPdf = new FormData();
    spoofedPdf.append("file", new File(["not really a pdf"], "fake.pdf", { type: "application/pdf" }));
    expect((await postFile(spoofedPdf)).status).toBe(400);

    const tooBig = new FormData();
    tooBig.append(
      "file",
      new File([new Uint8Array(DOC_MAX_BYTES + 1)], "huge.pdf", { type: "application/pdf" }),
    );
    expect((await postFile(tooBig)).status).toBe(400);

    expect(fn).not.toHaveBeenCalled();
  });

  it("does not retry POST /doc-ai/v1/job/parse on 503 to avoid duplicate billing", async () => {
    const fn = mockFetch([{ status: 503, body: {} }]);
    const form = new FormData();
    form.append("file", new File(["%PDF-1.4"], "a.pdf", { type: "application/pdf" }));
    expect((await postFile(form)).status).toBe(502);
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("returns 502 if Sarvam omits job_id", async () => {
    mockFetch([{ body: { status: "pending" } }]);
    const form = new FormData();
    form.append("file", new File(["%PDF-1.4"], "a.pdf", { type: "application/pdf" }));
    expect((await postFile(form)).status).toBe(502);
  });
});

describe("GET /api/document", () => {
  it("rejects missing or unsafe jobId values", async () => {
    const fn = mockFetch([]);
    expect((await getStatus("")).status).toBe(400);
    expect((await getStatus("../secret")).status).toBe(400);
    expect(fn).not.toHaveBeenCalled();
  });

  it("returns pending when job is still processing", async () => {
    const fn = mockFetch([{ body: { status: "processing" } }]);
    const res = await getStatus("doc_job_002");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ jobId: "doc_job_002", status: "pending" });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn.mock.calls[0][0]).toBe("https://api.sarvam.ai/doc-ai/v1/job/doc_job_002/status");
  });

  it("fetches /results JSON directly and returns extracted text on completed", async () => {
    const fn = mockFetch([
      { body: { status: "completed" } },
      {
        body: {
          documents: [
            {
              pages: [
                {
                  page_num: 1,
                  blocks: [
                    { text: "Water evaporates.", reading_order: 2 },
                    { text: "Water cycle", reading_order: 1 },
                  ],
                },
              ],
            },
          ],
        },
      },
    ]);

    const res = await getStatus("doc_job_003");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      jobId: "doc_job_003",
      status: "completed",
      text: "Water cycle\nWater evaporates.",
      pageCount: 1,
      truncated: false,
    });
    expect(fn.mock.calls[1][0]).toBe("https://api.sarvam.ai/doc-ai/v1/job/doc_job_003/results");
  });

  it("returns failed status when Sarvam job fails or returns empty text", async () => {
    mockFetch([{ body: { status: "failed" } }]);
    const failed = await getStatus("doc_job_004");
    expect(failed.status).toBe(200);
    expect((await failed.json()).status).toBe("failed");

    mockFetch([
      { body: { status: "completed" } },
      { body: { documents: [{ pages: [{ blocks: [] }] }] } },
    ]);
    const empty = await getStatus("doc_job_005");
    expect(empty.status).toBe(200);
    expect((await empty.json()).status).toBe("failed");
  });

  it("maps 402 credits error and 404 missing job", async () => {
    mockFetch([{ status: 402, body: {} }]);
    const res = await getStatus("doc_job_006");
    expect(res.status).toBe(402);

    mockFetch([{ status: 404, body: {} }]);
    const missing = await getStatus("doc_job_404");
    expect(missing.status).toBe(404);
    expect((await missing.json()).error.code).toBe("NOT_FOUND");
  });
});

