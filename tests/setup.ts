import { afterEach, vi } from "vitest";
import { resetRateLimits } from "@/lib/guard";

process.env.SARVAM_API_KEY = "test-key";
process.env.SARVAM_RETRY_BASE_MS = "1";

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  resetRateLimits();
  process.env.SARVAM_API_KEY = "test-key";
});
