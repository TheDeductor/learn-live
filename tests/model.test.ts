import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hedged } from "@/lib/model";

const after = <T,>(ms: number, value: T, fails = false) =>
  new Promise<T>((done, fail) => setTimeout(() => (fails ? fail(new Error(String(value))) : done(value)), ms));

describe("hedged", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  const run = async (...tries: (() => Promise<string>)[]) => {
    const ask = vi.fn(() => tries[Math.min(ask.mock.calls.length, tries.length) - 1]());
    const answer = hedged(ask, 1000).catch((err: Error) => `failed: ${err.message}`);
    await vi.runAllTimersAsync();
    return [await answer, ask.mock.calls.length];
  };

  it("asks once when the answer is quick, right or wrong", async () => {
    expect(await run(() => after(500, "a"))).toEqual(["a", 1]);
    expect(await run(() => after(500, "bad", true))).toEqual(["failed: bad", 1]);
  });

  it("asks again when the first hangs, and takes the first answer", async () => {
    expect(await run(() => after(60_000, "a"), () => after(500, "b"))).toEqual(["b", 2]);
    expect(await run(() => after(1200, "a"), () => after(5000, "b"))).toEqual(["a", 2]);
  });

  it("fails only when both fail", async () => {
    expect(await run(() => after(2000, "a", true), () => after(5000, "b"))).toEqual(["b", 2]);
    expect(await run(() => after(2000, "a", true), () => after(5000, "b", true))).toEqual(["failed: a", 2]);
  });
});
