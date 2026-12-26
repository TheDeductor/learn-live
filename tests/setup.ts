import { afterEach, vi } from "vitest";

process.env.SARVAM_API_KEY = "test-key";
process.env.SARVAM_RETRY_BASE_MS = "1";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  process.env.SARVAM_API_KEY = "test-key";
});
