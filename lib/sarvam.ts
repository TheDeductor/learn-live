export const SARVAM_BASE = "https://api.sarvam.ai";
export const DEEPSEEK_MODEL = "deepseekv4.1-flash-1214";
export const CHAT_MODEL = "sarvam-105b-conversations";
export const PRISM_MODEL = "sarvam-prism";
export const STT_MODEL = "saaras:v4";
export const TTS_MODEL = "bulbul:v4-flash";
export const DEFAULT_TTS_SPEAKER = "ishita_hi_edtech";

export type ErrorCode =
  | "MISSING_KEY"
  | "NO_CREDITS"
  | "RATE_LIMIT"
  | "TIMEOUT"
  | "UPSTREAM"
  | "BAD_INPUT"
  | "NOT_FOUND"
  | "FORBIDDEN";

export class SarvamError extends Error {
  status: number;
  code: ErrorCode;
  detail: string;

  constructor(code: ErrorCode, message: string, opts: { status?: number; detail?: string } = {}) {
    super(message);
    this.name = "SarvamError";
    this.code = code;
    this.status = opts.status ?? 502;
    this.detail = opts.detail ?? "";
  }
}

/** Key from the server env. Null when missing or still the placeholder. */
export function getApiKey(): string | null {
  const key = (process.env.SARVAM_API_KEY || "").trim();
  if (!key || key.startsWith("your_")) return null;
  return key;
}

const RETRY_STATUS = new Set([429, 502, 503, 504]);

function retryBaseMs(): number {
  const n = Number(process.env.SARVAM_RETRY_BASE_MS);
  return Number.isFinite(n) && n >= 0 ? n : 700;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export type SarvamRequestOptions = {
  method?: "GET" | "POST";
  timeoutMs?: number;
  /** Extra tries after the first call. Default 2. */
  retries?: number;
  /** Absolute epoch ms deadline so retries + timeouts fit inside route maxDuration. */
  deadlineAt?: number;
};

export type SarvamJsonOptions = SarvamRequestOptions & {
  json?: unknown;
};

async function sarvamRequest<T>(
  path: string,
  buildInit: (key: string) => RequestInit,
  options: SarvamRequestOptions = {},
): Promise<T> {
  const key = getApiKey();
  if (!key) {
    throw new SarvamError("MISSING_KEY", "The server has no Sarvam key. Add SARVAM_API_KEY to .env.local.", {
      status: 500,
    });
  }

  const retries = options.retries ?? 2;
  const timeoutMs = options.timeoutMs ?? 60_000;
  let lastError: SarvamError | null = null;

  for (let attempt = 0; attempt <= retries; attempt++) {
    if (attempt > 0) {
      const delay = retryBaseMs() * 2 ** (attempt - 1);
      if (options.deadlineAt !== undefined && options.deadlineAt - Date.now() <= delay + 2_000) {
        break;
      }
      await sleep(delay);
    }

    const remaining = options.deadlineAt === undefined ? timeoutMs : options.deadlineAt - Date.now();
    if (remaining <= 0) {
      lastError = new SarvamError("TIMEOUT", "Sarvam took too long to answer.", { status: 504 });
      break;
    }
    const callTimeout = Math.max(100, Math.min(timeoutMs, remaining));

    let res: Response;
    let text: string;
    try {
      res = await fetch(SARVAM_BASE + path, {
        ...buildInit(key),
        signal: AbortSignal.timeout(callTimeout),
      });
      // The time limit also covers the body: a reply can start and then stall.
      text = await res.text();
    } catch (err) {
      const isTimeout =
        err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
      lastError = new SarvamError(
        isTimeout ? "TIMEOUT" : "UPSTREAM",
        isTimeout ? "Sarvam took too long to answer." : "Could not reach Sarvam.",
        { status: isTimeout ? 504 : 502, detail: String(err).slice(0, 300) },
      );
      continue;
    }

    if (res.ok) {
      try {
        return JSON.parse(text) as T;
      } catch {
        throw new SarvamError("UPSTREAM", "Sarvam sent a reply we could not read.", {
          status: 502,
          detail: text.slice(0, 200),
        });
      }
    }

    const detail = text.slice(0, 400);
    if (res.status === 402) {
      throw new SarvamError("NO_CREDITS", "Sarvam credits are over. Please try again later.", {
        status: 402,
        detail,
      });
    }
    if (res.status === 401 || (res.status === 403 && detail.includes("invalid_api_key"))) {
      throw new SarvamError(
        "MISSING_KEY",
        "Sarvam did not accept the API key. Check SARVAM_API_KEY on the server, then restart it.",
        { status: 500, detail },
      );
    }
    if (res.status === 404) {
      throw new SarvamError("NOT_FOUND", "The requested item was not found.", {
        status: 404,
        detail,
      });
    }
    if (RETRY_STATUS.has(res.status)) {
      lastError = new SarvamError(
        res.status === 429 ? "RATE_LIMIT" : "UPSTREAM",
        res.status === 429
          ? "Too many requests. Please wait a minute and try again."
          : "Sarvam is busy. Please try again.",
        { status: res.status === 429 ? 429 : 502, detail },
      );
      continue;
    }
    throw new SarvamError("UPSTREAM", "Sarvam could not answer this request.", { status: 502, detail });
  }

  throw lastError ?? new SarvamError("UPSTREAM", "Sarvam could not answer this request.");
}

/**
 * Server-side JSON call to Sarvam with a timeout and retry on 429/502/503/504
 * and on network errors. Never call this from client code: the key stays on the server.
 */
export async function sarvamJson<T>(path: string, options: SarvamJsonOptions = {}): Promise<T> {
  return sarvamRequest<T>(
    path,
    (key) => ({
      method: options.method ?? "POST",
      headers: {
        "api-subscription-key": key,
        "Content-Type": "application/json",
      },
      body: options.json === undefined ? undefined : JSON.stringify(options.json),
    }),
    options,
  );
}

/**
 * Server-side multipart/form-data call to Sarvam. Leaves Content-Type unset so fetch
 * emits the multipart boundary automatically.
 */
export async function sarvamForm<T>(
  path: string,
  form: FormData,
  options: SarvamRequestOptions = {},
): Promise<T> {
  return sarvamRequest<T>(
    path,
    (key) => ({
      method: options.method ?? "POST",
      headers: {
        "api-subscription-key": key,
      },
      body: form,
    }),
    options,
  );
}

export function badInput(message: string): Response {
  return Response.json({ error: { code: "BAD_INPUT", message } }, { status: 400 });
}

export function apiErrorResponse(err: unknown): Response {
  if (err instanceof SarvamError) {
    if (err.code !== "MISSING_KEY" && err.code !== "NO_CREDITS") {
      console.error(`[sarvam] ${err.code}: ${err.detail || err.message}`);
    }
    return Response.json({ error: { code: err.code, message: err.message } }, { status: err.status });
  }
  console.error("[api] unexpected error", err);
  return Response.json(
    { error: { code: "UPSTREAM", message: "Something went wrong. Please try again." } },
    { status: 500 },
  );
}

export type ChatMessage = { role: "system" | "user" | "assistant"; content: string };

export type ChatCompletion = {
  choices?: { message?: { content?: string | { type?: string; text?: string }[] } }[];
};

/** Text from the first choice, for both string and content-part replies. */
export function firstMessageContent(payload: ChatCompletion | null | undefined): string {
  const content = payload?.choices?.[0]?.message?.content;
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => (typeof part === "string" ? part : part?.text ?? ""))
      .join(" ")
      .trim();
  }
  return "";
}
