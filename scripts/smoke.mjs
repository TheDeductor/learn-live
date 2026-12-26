#!/usr/bin/env node
// Smoke test for the six Sarvam products used by AI Whiteboard Teacher.
//
// Usage:
//   npm run smoke                 # run all six
//   npm run smoke -- prism tts    # run only some
//
// Names: docai, deepseek, sarvam105b, saaras, bulbul, prism
// Reads SARVAM_API_KEY from the environment or from .env.local.
// Uses tiny inputs only. No files are written to disk.

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = "https://api.sarvam.ai";
const TIMEOUT_MS = 120_000;

// ---------- env ----------

function loadEnvFile(file) {
  if (!fs.existsSync(file)) return;
  for (const raw of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq < 1) continue;
    const key = line.slice(0, eq).trim();
    let val = line.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

loadEnvFile(path.join(ROOT, ".env.local"));
loadEnvFile(path.join(ROOT, ".env"));

const KEY = process.env.SARVAM_API_KEY || "";

if (!KEY || KEY === "your_sarvam_api_key_here") {
  console.error("Missing SARVAM_API_KEY.");
  console.error("Open .env.local in this folder and paste your key after SARVAM_API_KEY=.");
  process.exit(1);
}

// ---------- helpers ----------

const short = (v, n = 300) => {
  const s = typeof v === "string" ? v : JSON.stringify(v);
  return s.length > n ? s.slice(0, n) + "…" : s;
};

async function api(name, method, urlPath, { json, form } = {}) {
  const headers = { "api-subscription-key": KEY };
  let body;
  if (json !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(json);
  } else if (form !== undefined) {
    body = form;
  }
  const res = await fetch(BASE + urlPath, {
    method,
    headers,
    body,
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  const text = await res.text();
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }
  if (!res.ok) {
    throw new Error(`${name}: HTTP ${res.status} ${short(data, 400)}`);
  }
  return data;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function firstText(choice) {
  const c = choice?.message?.content;
  if (typeof c === "string") return c;
  if (Array.isArray(c)) {
    return c
      .map((p) => (typeof p === "string" ? p : p?.text || ""))
      .join(" ")
      .trim();
  }
  return "";
}

// Minimal one-page PDF with one line of printed text.
function makePdf(text) {
  const esc = text.replace(/[\\()]/g, (c) => "\\" + c);
  const content = `BT /F1 18 Tf 20 100 Td (${esc}) Tj ET`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 144] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [];
  objs.forEach((o, i) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${i + 1} 0 obj\n${o}\nendobj\n`;
  });
  const xrefPos = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF\n`;
  return Buffer.from(pdf, "latin1");
}

// 1 second, 16 kHz, mono, 16-bit WAV. A tone is enough to check the pipe.
function makeWav({ seconds = 1, rate = 16000, freq = 220 } = {}) {
  const n = Math.floor(rate * seconds);
  const data = Buffer.alloc(n * 2);
  for (let i = 0; i < n; i++) {
    const fade = Math.min(1, i / 800, (n - i) / 800);
    const s = Math.sin((2 * Math.PI * freq * i) / rate) * 0.3 * fade;
    data.writeInt16LE(Math.round(s * 32767), i * 2);
  }
  const h = Buffer.alloc(44);
  h.write("RIFF", 0);
  h.writeUInt32LE(36 + data.length, 4);
  h.write("WAVE", 8);
  h.write("fmt ", 12);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24);
  h.writeUInt32LE(rate * 2, 28);
  h.writeUInt16LE(2, 32);
  h.writeUInt16LE(16, 34);
  h.write("data", 36);
  h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}

// ---------- the six products ----------

const tests = {
  // 1. Document AI (Parse): upload one small PDF, poll the job.
  docai: async () => {
    const form = new FormData();
    form.append(
      "file",
      new Blob([makePdf("Water cycle. Water evaporates, forms clouds, and falls as rain.")], {
        type: "application/pdf",
      }),
      "smoke.pdf",
    );
    form.append("language", "en-IN");
    form.append("output_format", "md");
    form.append("content_type", "printed");

    const created = await api("docai", "POST", "/doc-ai/v1/job/parse", { form });
    const jobId = created.job_id || created.jobId || created.id || created.job?.job_id;
    if (!jobId) {
      throw new Error(`docai: no job_id in response ${short(created)}`);
    }
    const started = Date.now();
    for (let i = 0; i < 30; i++) {
      await sleep(3000);
      const st = await api("docai", "GET", `/doc-ai/v1/job/${jobId}/status`);
      const state = String(st.status || st.job_status || st.state || "").toLowerCase();
      if (state.includes("complet") || state === "done" || state === "success") {
        const res = await api("docai", "GET", `/doc-ai/v1/job/${jobId}/results`);
        const pages = res.documents?.reduce((n, d) => n + (d.pages?.length || 0), 0) || 0;
        const firstText = res.documents?.[0]?.pages?.[0]?.blocks?.[0]?.text || "";
        return `job ${jobId} ${state || "completed"} in ${Math.round((Date.now() - started) / 1000)} s · ${pages}p · "${short(firstText, 40)}"`;
      }
      if (state.includes("fail") || state.includes("error")) {
        throw new Error(`docai: job failed ${short(st, 300)}`);
      }
    }
    throw new Error(`docai: job ${jobId} not done after 90 s`);
  },

  // 2. DeepSeek V4.1 Flash 1214: one tiny chat call.
  deepseek: async () => {
    const data = await api("deepseek", "POST", "/v2/chat/completions", {
      json: {
        model: "deepseekv4.1-flash-1214",
        messages: [{ role: "user", content: "Reply with one word: ok" }],
        max_tokens: 40,
        reasoning_effort: "none",
      },
    });
    const reply = firstText(data.choices?.[0]);
    return `model ${data.model || "?"} · reply "${short(reply, 40)}"`;
  },

  // 3. Sarvam 105B conversations: one tiny chat call.
  sarvam105b: async () => {
    const data = await api("sarvam105b", "POST", "/v2/chat/completions", {
      json: {
        model: "sarvam-105b-conversations",
        messages: [
          { role: "system", content: "You are a kind teacher. Answer in 6 words or less." },
          { role: "user", content: "Say hello to a Class 7 student." },
        ],
        max_tokens: 40,
      },
    });
    const reply = firstText(data.choices?.[0]);
    return `model ${data.model || "?"} · reply "${short(reply, 60)}"`;
  },

  // 4. Saaras v4: one 1-second WAV clip.
  saaras: async () => {
    const form = new FormData();
    form.append("file", new Blob([makeWav()], { type: "audio/wav" }), "smoke.wav");
    form.append("model", "saaras:v4");
    form.append("mode", "transcribe");
    const data = await api("saaras", "POST", "/speech-to-text", { form });
    return `lang ${data.language_code || "?"} · transcript "${short(data.transcript ?? "", 60)}"`;
  },

  // 5. Bulbul: one short Hindi line.
  bulbul: async () => {
    const model = process.env.BULBUL_MODEL || "bulbul:v4-flash";
    const speaker = process.env.BULBUL_SPEAKER || "ishita_hi_edtech";
    const data = await api("bulbul", "POST", "/text-to-speech", {
      json: {
        text: "नमस्ते, यह एक छोटा परीक्षण है।",
        language_code: "hi-IN",
        speaker,
        model,
        pace: 0.95,
      },
    });
    const b64 = data.audios?.[0];
    if (!b64) throw new Error(`bulbul: no audio in response ${short(data)}`);
    const bytes = Buffer.byteLength(b64, "base64");
    return `${model} / ${speaker} · wav ${bytes} bytes`;
  },

  // 6. Sarvam Prism: one tiny choice question.
  prism: async () => {
    const data = await api("prism", "POST", "/v2/systemone", {
      json: {
        model: "sarvam-prism",
        state: {
          topic: "Why plants need sunlight",
          student_answer: "Plants take ready-made food from the soil.",
        },
        questions: {
          verdict: {
            type: "choice",
            instructions: "Does the answer show the right idea or a wrong idea?",
            criteria: {
              correct: "Shows that plants make their own food using sunlight",
              misconception: "Thinks plants take ready-made food from the soil",
            },
          },
        },
      },
    });
    const a = data.answers?.verdict;
    if (!a) throw new Error(`prism: no answers.verdict in response ${short(data)}`);
    const p = a.probabilities || {};
    const probs = Object.entries(p)
      .map(([k, v]) => `${k}=${Number(v).toFixed(2)}`)
      .join(" ");
    return `choice ${a.choice} · ${probs || "no probabilities"}`;
  },
};

const aliases = {
  doc: "docai",
  document: "docai",
  "document-ai": "docai",
  "105b": "sarvam105b",
  sarvam: "sarvam105b",
  stt: "saaras",
  tts: "bulbul",
};

// ---------- run ----------

const args = process.argv.slice(2).map((a) => aliases[a.toLowerCase()] || a.toLowerCase());
const names = args.length ? args : Object.keys(tests);
const unknown = names.filter((n) => !(n in tests));
if (unknown.length) {
  console.error(`Unknown test(s): ${unknown.join(", ")}`);
  console.error(`Use: ${Object.keys(tests).join(", ")}`);
  process.exit(1);
}

console.log("Sarvam smoke test (base: api.sarvam.ai)\n");
const results = [];
for (const name of names) {
  const t0 = Date.now();
  try {
    const detail = await tests[name]();
    const ms = Date.now() - t0;
    console.log(`PASS  ${name.padEnd(11)} ${String(ms).padStart(7)} ms  ${detail}`);
    results.push({ name, ok: true });
  } catch (err) {
    const ms = Date.now() - t0;
    const msg = err?.name === "TimeoutError" ? `timeout after ${TIMEOUT_MS / 1000} s` : err?.message || String(err);
    console.log(`FAIL  ${name.padEnd(11)} ${String(ms).padStart(7)} ms  ${msg}`);
    results.push({ name, ok: false });
  }
}

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} passed.`);
if (failed.length) {
  console.log("Failed: " + failed.map((r) => r.name).join(", "));
  process.exitCode = 1;
}
