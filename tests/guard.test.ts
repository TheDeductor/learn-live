import { describe, expect, it, vi } from "vitest";
import { checkRateLimit, checkSameOrigin, guardRequest, resetRateLimits, spendOne } from "@/lib/guard";

describe("lib/guard", () => {
  it("allows up to max requests per IP+bucket and returns 429 with Retry-After after", async () => {
    for (let i = 0; i < 3; i++) {
      const res = checkRateLimit(
        new Request("http://localhost:3000/api/chat", {
          headers: { "x-forwarded-for": "1.2.3.4" },
        }),
        "chat",
        { max: 3, windowMs: 60_000 },
      );
      expect(res).toBeNull();
    }

    const blocked = checkRateLimit(
      new Request("http://localhost:3000/api/chat", {
        headers: { "x-forwarded-for": "1.2.3.4" },
      }),
      "chat",
      { max: 3, windowMs: 60_000 },
    );
    expect(blocked?.status).toBe(429);
    expect(Number(blocked?.headers.get("Retry-After"))).toBeGreaterThanOrEqual(1);
    expect((await blocked?.json()).error.code).toBe("RATE_LIMIT");

    // Different IP or bucket is independent.
    expect(
      checkRateLimit(
        new Request("http://localhost:3000/api/chat", {
          headers: { "x-forwarded-for": "5.6.7.8" },
        }),
        "chat",
        { max: 3, windowMs: 60_000 },
      ),
    ).toBeNull();
    expect(
      checkRateLimit(
        new Request("http://localhost:3000/api/judge", {
          headers: { "x-forwarded-for": "1.2.3.4" },
        }),
        "judge",
        { max: 3, windowMs: 60_000 },
      ),
    ).toBeNull();
  });

  it("allows missing or same-origin Origin header and rejects cross-origin", async () => {
    expect(checkSameOrigin(new Request("http://localhost:3000/api/chat"))).toBeNull();
    expect(
      checkSameOrigin(
        new Request("http://localhost:3000/api/chat", {
          headers: { origin: "http://localhost:3000", host: "localhost:3000" },
        }),
      ),
    ).toBeNull();
    expect(
      checkSameOrigin(
        new Request("https://app.example.com/api/chat", {
          headers: {
            origin: "https://app.example.com",
            "x-forwarded-host": "app.example.com",
          },
        }),
      ),
    ).toBeNull();

    const evil = checkSameOrigin(
      new Request("http://localhost:3000/api/chat", {
        headers: { origin: "https://evil.example", host: "localhost:3000" },
      }),
    );
    expect(evil?.status).toBe(403);
    expect((await evil?.json()).error.code).toBe("FORBIDDEN");

    const invalid = guardRequest(
      new Request("http://localhost:3000/api/chat", {
        headers: { origin: "not-a-url", host: "localhost:3000" },
      }),
      "chat",
      { checkOrigin: true },
    );
    expect(invalid?.status).toBe(403);
  });
});


it("stops paid calls for the day once the shared budget is used, and starts again the next day", async () => {
  resetRateLimits();
  vi.useFakeTimers({ now: new Date("2026-12-28T06:00:00Z") });
  let refused: Response | null = null;
  let calls = 0;
  while (!refused && calls < 5000) {
    refused = spendOne("ai");
    calls++;
  }
  expect(refused?.status).toBe(429);
  expect((await refused?.json()).error.code).toBe("DAY_LIMIT");
  expect(calls).toBe(2501);
  expect(spendOne("voice")).toBeNull();
  vi.setSystemTime(new Date("2026-12-28T18:31:00Z"));
  expect(spendOne("ai")).toBeNull();
  vi.useRealTimers();
});
