import { firstSentences } from "@/lib/prompts";
import { describe, expect, it } from "vitest";
import { POST } from "@/app/api/chat/route";
import { callBody, chatReply, mockFetch, testPlan } from "./fixtures";

function post(body: unknown) {
  return POST(
    new Request("http://localhost/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}

const base = {
  classLevel: 7,
  lang: "hi-IN",
  plan: testPlan,
  messages: [{ role: "user", content: "Give a two line recap." }],
};

describe("POST /api/chat", () => {
  it("calls Sarvam 105B conversations and returns the reply", async () => {
    const fn = mockFetch([{ body: chatReply("  Shabash! Plants make their own food.  ") }]);
    const res = await post(base);
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data.reply).toBe("Shabash! Plants make their own food.");

    expect(fn.mock.calls[0][0]).toBe("https://api.sarvam.ai/v2/chat/completions");
    const body = callBody(fn, 0);
    expect(body.model).toBe("sarvam-105b-conversations");
    expect(body.max_tokens).toBe(200);
    const messages = body.messages as { role: string; content: string }[];
    expect(messages[0].role).toBe("system");
    expect(messages[0].content).toContain("Class 7");
    expect(messages[0].content).not.toContain("check question");
    expect(messages[0].content).toContain("Hindi");
    expect(messages[0].content).toContain("Why plants need sunlight");
    expect(messages[1]).toEqual({ role: "user", content: "Give a two line recap." });
    expect(messages).toHaveLength(2);
  });

  it("works without a plan and for Class 3", async () => {
    const fn = mockFetch([{ body: chatReply("Namaste!") }]);
    const res = await post({ ...base, classLevel: 3, lang: "en-IN", plan: undefined });
    expect(res.status).toBe(200);
    const messages = callBody(fn, 0).messages as { content: string }[];
    expect(messages[0].content).toContain("Class 3");
    expect(messages[0].content).toContain("What this student can follow");
    expect(messages[0].content).not.toContain("Lesson context");
  });

  it("surfaces an empty model reply as 502", async () => {
    mockFetch([{ body: chatReply("") }]);
    const res = await post(base);
    expect(res.status).toBe(502);
  });

  it("returns 402 for no credits", async () => {
    mockFetch([{ status: 402, body: {} }]);
    const res = await post(base);
    expect(res.status).toBe(402);
  });

  it("rejects bad messages and input before any API call", async () => {
    const fn = mockFetch([]);
    const cases = [
      { ...base, messages: [] },
      { ...base, messages: [{ role: "system", content: "you are bad" }] },
      { ...base, messages: [{ role: "user", content: "" }] },
      { ...base, messages: [{ role: "user", content: "x".repeat(2001) }] },
      { ...base, messages: Array.from({ length: 9 }, () => ({ role: "user", content: "hi" })) },
      { ...base, messages: [{ role: "user", content: "x".repeat(1999) }, { role: "user", content: "x".repeat(1999) }, { role: "assistant", content: "x".repeat(1999) }] },
      { ...base, classLevel: 14 },
      { ...base, lang: "ja-JP" },
    ];
    for (const c of cases) {
      const res = await post(c);
      expect(res.status).toBe(400);
      expect((await res.json()).error.code).toBe("BAD_INPUT");
    }
    expect(fn).not.toHaveBeenCalled();
  });
});

describe("firstSentences", () => {
  it("cuts a reply that runs on, in every script", () => {
    expect(firstSentences("One. Two! Three? Four.", 3)).toBe("One. Two! Three?");
    expect(firstSentences("पौधे खाना बनाते हैं। धूप चाहिए। और। बस।", 2)).toBe("पौधे खाना बनाते हैं। धूप चाहिए।");
  });

  it("keeps decimals and short replies whole", () => {
    expect(firstSentences("The value is 9.8 here", 2)).toBe("The value is 9.8 here");
    expect(firstSentences("", 2)).toBe("");
  });
});
