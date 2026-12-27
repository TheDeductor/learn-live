# AI Whiteboard Teacher

A classroom-whiteboard web app for Indian school students (Class 1–12) built with Next.js App Router and six Sarvam AI products. A student types, speaks, or uploads a textbook page with a doubt; the teacher asks what the student already knows, diagnoses the student's mental model for misconceptions, draws a step-by-step SVG whiteboard explanation with optional narration, and closes with a multiple-choice check question and two-line recap.

Built for the **Sarvam Year-End Hackathon** (*Learn a New Skill* track). See [DESIGN.md](DESIGN.md) for the visual system and [PLAN.md](PLAN.md) for the hackathon plan.

---

## Table of Contents

- [Core Loop](#core-loop)
- [Sarvam AI Product Map](#sarvam-ai-product-map)
- [Class Bands & Languages](#class-bands--languages)
- [Architecture & Flow](#architecture--flow)
- [API Routes Reference](#api-routes-reference)
- [SVG Safety & Validation Pipeline](#svg-safety--validation-pipeline)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Scripts & Testing](#scripts--testing)
- [Security, Privacy & Cost Controls](#security-privacy--cost-controls)
- [Deployment (Vercel)](#deployment-vercel)
- [Estimated Cost per Lesson](#estimated-cost-per-lesson)
- [Current Limitations & Known Notes](#current-limitations--known-notes)

---

## Core Loop

1. Student picks **Class 1–12** (default `7`) and **Language** (`hi-IN` default, `te-IN`, `ta-IN`, `en-IN`).
2. Student enters a topic or doubt by typing, speaking (**Saaras v4**), pasting text, or uploading a PDF/photo textbook page (**Document AI**).
3. **DeepSeek V4.1 Flash 1214** creates a fast structured lesson plan and asks *"What do you already know?"* (or kindly refuses non-school topics).
4. Student explains their current idea by text or voice (editable transcript before sending).
5. **Sarvam Prism** judges the explanation as `correct`, `partial`, `misconception`, or `unclear` using calibrated probability thresholds.
   - If `unclear`, **Sarvam 105B** asks **1** short probing question before teaching gently without inventing a mistake.
   - If `misconception`, the selected misconception ID is locked in for the correction step.
6. **DeepSeek V4.1 Flash 1214** describes the drawing as a scene (things, links, steps) and our layout code places it on the board. If the scene is unusable, the model draws raw SVG instead (1 automatic retry), then text captions.
7. The `<Board>` player steps through the drawing; **Bulbul v4-flash** speaks the question, every step, the check and the recap, and the spoken word is highlighted. The Voice switch turns it off.
8. The student can **ask the teacher** about any step, then learn the same topic **simpler or deeper** (3 classes down or up), and **print the notes**.
9. A check question tests understanding, and a **practice quiz** (`/api/quiz`) follows. The model solves every quiz question a second time without seeing the marked answer; questions where the two disagree are dropped.
   - Wrong answer: shows **"Not quite."** without revealing the explanation (`why`), letting the student revisit the board (jumping straight to the red fix step when present) and retry.
   - Correct answer: shows **"Yes, that's right!"**, reveals `why`, and requests a 2-line recap from **Sarvam 105B**.
10. The **Sarvam AI used in this lesson** strip at the foot of the page lights up each of the six Sarvam products only after a real reply is received (a degraded Prism fallback does **not** light the Prism tag).

---

## Sarvam AI Product Map

All upstream calls run **server-side only** via `https://api.sarvam.ai` using the `api-subscription-key` header.

| Product | Model / ID | Upstream Endpoint | Role in Lesson |
|---|---|---|---|
| **Document AI** | `sarvam-vision-v1` (default) | `POST /doc-ai/v1/job/parse`, `GET /doc-ai/v1/job/{id}/status`, `GET /doc-ai/v1/job/{id}/results` | Reads an uploaded PDF/image page into ordered text (in-memory only) |
| **DeepSeek V4.1 Flash 1214** | `deepseekv4.1-flash-1214` | `POST /v2/chat/completions` (`json_schema`) | Fast lesson planning (`reasoning_effort: "low"`, `max_tokens: 1500`) and SVG board drawing (`reasoning_effort: "none"`, `max_tokens: 6000`) |
| **Sarvam 105B** | `sarvam-105b-conversations` | `POST /v2/chat/completions` | One probing question on unclear answers and the 2-line closing recap (`max_tokens: 200`, `temperature: 0.4`) |
| **Saaras v4** | `saaras:v4` | `POST /speech-to-text` (multipart) | Voice input in `transcribe` mode with optional `language_code` and `keyterms` (up to 50 × 64 chars) |
| **Bulbul v4-flash** | `bulbul:v4-flash` | `POST /text-to-speech` | Teacher narration (`pace` `0.8` for Class 1-2, `0.88` for Class 3-5, else `0.95`, range `0.5–2.0`, max `300` chars) with WAV caching |
| **Sarvam Prism** | `sarvam-prism` | `POST /v2/systemone` | Calibrated verdict & misconception classification (`correct`, `partial`, `misconception`, `unclear`) |

### Prism Verdict Thresholds (`lib/judge.ts`)

| Rule (evaluated in order) | Result |
|---|---|
| `p.correct >= 0.70` | `correct` |
| `p.misconception >= 0.50` AND `choice !== "none"` AND valid plan ID AND `idProb >= 0.40` | `misconception` (`misconceptionId = choice`) |
| `p.misconception >= 0.50` (low ID confidence or `none`) | `unclear` (never accuses without confidence) |
| `p.partial >= 0.55` | `partial` |
| Otherwise / missing probabilities | `unclear` |

---

## Class Bands & Languages

### Class Bands (`lib/bands.ts`)

| Class Range | Band ID | Drawing Steps | Max Labels / Step | Check MCQ Options | Style |
|---|---|---|---|---|---|
| Class 1–5 | `primary` | 3–4 | 5 | 3 | Very simple words, home/school/play example, big text |
| Class 6–8 *(default: 7)* | `middle` | 4–5 | 8 | 3–4 | Simple words, one everyday example |
| Class 9–12 | `senior` | 5–6 | 8 | 4 | Exact terms, exam-style example, formula/law when useful |

### Supported Languages & Bulbul Personas (`lib/langs.ts`, `lib/speech.ts`)

| Code | Label | Script | Webfont Stack | Bulbul v4-flash Speaker |
|---|---|---|---|---|
| `hi-IN` *(default)* | हिंदी | Devanagari | `Kalam` | `ishita_hi_edtech` |
| `te-IN` | తెలుగు | Telugu | `Tenali Ramakrishna` | `kavitha_te_conversation` |
| `ta-IN` | தமிழ் | Tamil | `Kavivanar` | `meenakshi_ta_narration` |
| `en-IN` | English | Latin | `Kalam` | `aparna_en_edtech` |

UI chrome stays in simple classroom English; teacher plans, board captions, chat replies, and localized drawing-fallback headings follow the selected language.

---

## Architecture & Flow

```mermaid
flowchart TD
  Start["start: Class, Language, Topic / Voice / Page"] --> Planning["planning: POST /api/lesson (plan)"]
  Planning -->|"school_topic = false"| Notice["notice: Kind refusal + Change topic"]
  Planning -->|"school_topic = true"| Collect["collect: Ask what student knows"]
  Collect -->|"Just teach me"| Drawing["drawing: POST /api/lesson (draw)"]
  Collect -->|"Send answer"| Judging["judging: POST /api/judge (Prism)"]
  Judging -->|"unclear (probeCount < 1)"| Probe["POST /api/chat (105B probe)"]
  Probe --> Collect
  Judging -->|"correct / partial / misconception / unclear"| Drawing
  Drawing -->|"valid SVG or text fallback"| Board["board: Step player + optional Bulbul TTS"]
  Drawing -->|"upstream error"| DrawFailed["drawFailed: Draw again"]
  DrawFailed --> Drawing
  Board -->|"Last step -> Check question"| Check["check: MCQ"]
  Check -->|"wrong"| WrongDone["done: Not quite (why hidden, review or retry)"]
  WrongDone --> Board
  WrongDone --> Check
  Check -->|"correct"| RightDone["done: Yes + why + POST /api/chat (105B recap)"]
  Notice -->|"Change topic (keeps topic & page)"| Start
  RightDone -->|"Try another topic"| Start
```

- **No database**: Lesson state lives in React state and browser `sessionStorage` (`whiteboard-teacher:session:v1`), cleared on **New lesson** or **Try another topic**.
- **No disk persistence**: Uploaded pages and audio clips stay in request memory only and are forwarded directly to Sarvam.
- **No client-side secrets**: Only `app/api/*` reads `SARVAM_API_KEY`.

---

## API Routes Reference

All routes apply `guardRequest()` (`20 req/min` per IP+bucket, `90` for speech, `Origin` check on `POST`) and return errors as `{ error: { code, message } }`. Error codes: `BAD_INPUT` (400), `FORBIDDEN` (403), `NOT_FOUND` (404), `NO_CREDITS` (402), `RATE_LIMIT` (429), `MISSING_KEY` (500), `UPSTREAM` (502), `TIMEOUT` (504).

| Route | Method | `maxDuration` | Upstream Budget | Request | Response |
|---|---|---|---|---|---|
| `/api/lesson` | `POST` | `60s` | `deadlineAt +56s`; `retries: 1`, `timeoutMs: 14s` per outer attempt (max 2 attempts) | `{ mode: "plan", classLevel, lang, input }` (`2–4000` chars) or `{ mode: "draw", classLevel, lang, plan, verdict, misconceptionId, studentAnswer }` | `{ plan }` or `{ ok: true, fallback: false, svg, steps }` / `{ ok: false, fallback: true, captions }` (capped at 300 chars) |
| `/api/judge` | `POST` | `60s` | `deadlineAt +56s`; `retries: 2`, `timeoutMs: 17s` | `{ classLevel, lang, plan, studentAnswer }` (`1–2000` chars) | `{ verdict, misconceptionId, confidence, probabilities, degraded? }` (returns `unclear` + `degraded: true` on Prism outage; still surfaces `MISSING_KEY` / `NO_CREDITS`) |
| `/api/chat` | `POST` | `30s` | `deadlineAt +27s`; `retries: 1`, `timeoutMs: 12.5s` | `{ classLevel, lang, plan?, messages }` (`1–8` `user`/`assistant` msgs, max `2000` each / `4000` total) | `{ reply }` |
| `/api/quiz` | `POST` | `60s` | `deadlineAt +54s`; up to 2 rounds of write + blind solve | `{ classLevel, lang, plan, asked? }` | `{ questions }` (2 or 3) |
| `/api/speech/stt` | `POST` | `30s` | `deadlineAt +27s`; `retries: 1`, `timeoutMs: 12.5s` | `multipart/form-data`: `audio` (or `file`, max `10 MB`), optional `lang` (`auto` or supported code), `durationSeconds` (`<= 30`), `keyterms` (JSON array, repeated, or comma-separated) | `{ transcript, languageCode }` |
| `/api/speech/tts` | `POST` | `30s` | `deadlineAt +27s`; `retries: 1`, `timeoutMs: 12.5s` | `{ text, lang, speaker?, pace? }` (`text <= 300` chars after whitespace collapse; `speaker` must be one of the 4 verified personas; `pace` `0.5–2`) | `{ audioBase64, mime: "audio/wav", cached }` |
| `/api/document` | `POST` | `30s` | `retries: 0`, `timeoutMs: 25s` (no retry on billable job creation) | `multipart/form-data`: `file` (PDF/JPG/PNG/TIFF/WebP, max `10 MB`, magic-byte verified), optional `lang` (supported code or `indic`), `contentType` (`printed` / `handwritten` / `mixed`) | `{ jobId, status: "pending" }` |
| `/api/document` | `GET` | `30s` | `deadlineAt +27s`; status `retries: 1, 6s`; results `retries: 1, 7s` | `?jobId=<id>` (`^[A-Za-z0-9_-]{6,80}$`) | `{ jobId, status: "pending" }` / `{ jobId, status: "failed", message }` / `{ jobId, status: "completed", text, pageCount, truncated }` (`text <= 3000` chars) |

Note: `POST /api/document` requests `output_format: "md"` on parse, and `GET /api/document` reads `/doc-ai/v1/job/{jobId}/results` JSON directly (sorting blocks by `reading_order` and prefixing `# ` on heading/title `layout_tag` blocks) without downloading or unzipping an archive.

---

## SVG Safety & Validation Pipeline

### Scene first

`/api/lesson` (`draw`) first asks for a **scene**: JSON with a layout, items, links and steps, but no board coordinates.

- [lib/scene.ts](lib/scene.ts) checks it and repairs small slips, such as one bad sketch path.
- [lib/layout.ts](lib/layout.ts) places everything. Layouts: `flow`, `cycle`, `hub`, `compare`, `labelled`, `bars`, `graph`.
- The result still passes `validateSvg()` below.
- [lib/icons.ts](lib/icons.ts) holds ready pictures. The model names the real thing in English; code finds the picture. With no true match, the board uses the model's sketch or only the word.
- [lib/figures.ts](lib/figures.ts) holds textbook figures (plant cell, animal cell, flower, heart, eye, Earth's layers, volcano, solar and lunar eclipse) with fixed label points, so a label never points at the wrong part.
- `components/ink.ts` draws each step stroke by stroke in the browser.

If the scene fails, the raw SVG path below is used. Set `DRAW_ENGINE=svg` to use only that path.

### Checks on every drawing

Every drawing passes `validateSvg()` ([lib/svg.ts](lib/svg.ts)) before reaching the client:

1. **Pre-checks**: rejects strings outside `100..60,000` chars, forbidden tags (`script`, `foreignObject`, `iframe`, `object`, `embed`, `image`, `style`, `a`, `use`), raw event-handler attributes (`on*`), and attribute URI schemes (`javascript:`, `data:`). Attribute-context scanning avoids false positives on normal prose inside `data-caption` (e.g., `"Experiment data: 10 grams"` or `"Turn on one=1 switch"`).
2. **Sanitization**: `isomorphic-dompurify` + `jsdom` with an explicit allow-list (`svg, g, path, line, polyline, polygon, rect, circle, ellipse, text, tspan, title, desc, defs, marker`) and strict attribute allow-list (no `style`, `transform`, or `href`).
3. **Structural checks**:
   - Root `<svg>` with `viewBox="0 0 320 <240..360>"` and no stray text outside `<svg>`.
   - `3–7` direct child `<g data-step="N">` groups numbered contiguously from `1`.
   - Non-empty `data-caption` (`<= 180` chars) per step.
   - Unique valid `id` attributes; every `url(#id)` reference (via `matchAll`) must resolve internally.
   - Exactly **1** `data-fix="true"` step when `verdict === "misconception"`, and **0** otherwise.
4. **Geometry & layout checks**:
   - Frame bounds checked for `rect`, `line`, `circle`, `ellipse`, `polyline`, `polygon`, and `path` commands (`M/L/H/V/C/S/Q/T/A/Z`).
   - Up to `10` `<text>` elements per step, font sizes `10..26`, Grapheme-aware width estimation for Latin and Indic scripts, `<tspan>` coordinate/offset support, frame-bounds check, small-circle label overflow check, and intra-step text overlap check.
5. **Retry & fallback**: on failure, `/api/lesson` calls DeepSeek once more with the previous SVG and exact error list. On second failure, it returns `{ ok: false, fallback: true, captions }` with captions capped at `300` chars.
6. **Client rendering (`components/Board.tsx`)**: runs a `getBBox()` pass (re-run after `document.fonts.ready`) to auto-hide earlier steps whose text or boxes collide with a later visible step; displays localized text-fallback headings inside a scrollable `.pageText` container when needed.

---

## Project Structure

```text
app/
  api/
    chat/route.ts          # Sarvam 105B probe & recap endpoint
    document/route.ts      # Document AI upload (POST) & polling (GET)
    judge/route.ts         # Sarvam Prism verdict endpoint
    lesson/route.ts        # DeepSeek plan & SVG draw endpoint
    speech/
      stt/route.ts         # Saaras v4 transcription endpoint
      tts/route.ts         # Bulbul v4-flash synthesis & cache endpoint
  favicon.ico
  globals.css              # Design tokens ("Real whiteboard")
  layout.tsx               # next/font/google: Anek (UI), Kalam, Tenali Ramakrishna, Kavivanar
  page.tsx                 # Renders <LessonApp />
components/
  Board.tsx / .module.css      # SVG step player, collision auto-hide, text fallback
  LessonApp.tsx / .module.css  # Full lesson state machine, upload UI, sessionStorage, product strip
  MicButton.tsx / .module.css  # MediaRecorder (<= 30 s), MIME cleanup, consent guard
lib/
  bands.ts                 # Class 1–12 band mapping and prompt rules
  document.ts              # Doc AI validation, magic bytes, status & block extraction
  guard.ts                 # Per-IP rate limiting & same-Origin guard
  judge.ts                 # Prism request builder & threshold decision logic
  langs.ts                 # Supported languages (hi-IN, te-IN, ta-IN, en-IN)
  plan.ts                  # JSON extractor & runtime LessonPlan validator
  prompts.ts               # System/user prompts for plan, draw, and chat
  sarvam.ts                # Server-only fetch wrapper (key, retries, deadlines, error mapping)
  schemas.ts               # JSON schemas for DeepSeek structured output
  speech.ts                # STT MIME/WAV/keyterm helpers & TTS LRU cache
  scene.ts                 # Scene format and checks
  icons.ts                 # Ready pictures, found by English name
  figures.ts               # Textbook figures with fixed label points
  layout.ts                # Places a scene on the board as SVG
  svg.ts                   # DOMPurify + structural/geometry SVG validator
  types.ts                 # Shared TypeScript types
  voice.ts                 # Client recorder/timer/caption helpers
  subjects.ts              # Subjects per class, board ruling and teaching rules
  rig.ts                   # Spring skeleton of the marker character
  wobble.ts                # Makes clean shapes look hand-drawn
  strings.ts               # Every word the app shows, in four languages
  mouth.ts                 # Lip shapes read from the voice clip
  sounds.ts                # Short classroom sounds, made in the browser
  history.ts               # Past lessons kept on this device
  examples.ts              # Starter doubts per class band and language
scripts/
  smoke.mjs                # Live smoke test across all 6 Sarvam products
tests/
  bands.test.ts
  chat-route.test.ts
  document-route.test.ts
  fixtures.ts
  guard.test.ts
  judge.test.ts
  judge-route.test.ts
  lesson-route.test.ts
  plan.test.ts
  setup.ts
  stt-route.test.ts
  scene.test.ts
  svg.test.ts
  tts-route.test.ts
  voice.test.ts
DESIGN.md                  # Visual language, typography, contrast, copy rules
PLAN.md                    # Hackathon plan & scope notes
next.config.ts             # cacheComponents, partialPrefetching, serverExternalPackages
vitest.config.mts          # Vitest configuration (Node env, @/* alias)
```

---

## Getting Started

### Prerequisites

- Node.js 20+ (tested on Node 25) and npm
- A Sarvam AI API key

### Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and paste your key:
   ```bash
   SARVAM_API_KEY=your_sarvam_api_key_here
   ```
   Optional overrides used only by `scripts/smoke.mjs`:
   ```bash
   # BULBUL_MODEL=bulbul:v4-flash
   # BULBUL_SPEAKER=ishita_hi_edtech
   ```
   Keep `SARVAM_API_KEY` server-side only. Never add a `NEXT_PUBLIC_` prefix.
3. Start the dev server:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

---

## Scripts & Testing

| Command | Description |
|---|---|
| `npm run dev` | Starts Next.js development server (Turbopack) |
| `npm run build` | Builds the production bundle (`next build`) |
| `npm run start` | Serves the production build |
| `npm run lint` | Runs ESLint (`eslint-config-next`) |
| `npm run typecheck` | Runs `tsc --noEmit` |
| `npm test` | Runs Vitest unit tests (`tests/**/*.test.ts`, 122 tests across 12 files) |
| `npm run test:watch` | Runs Vitest in watch mode |
| `npm run smoke` | Live smoke test against all 6 Sarvam products (uses small billable calls) |
| `npm run smoke -- deepseek prism` | Run selected smoke checks (`docai`, `deepseek`, `sarvam105b`, `saaras`, `bulbul`, `prism`) |

---

## Security, Privacy & Cost Controls

- **Key isolation**: `SARVAM_API_KEY` is read exclusively in `lib/sarvam.ts` (and `scripts/smoke.mjs`). Never bundled into `.next/static`.
- **No accounts or data storage**: No database, no login, no name/age/photo collection. Uploaded pages and voice clips are processed strictly in memory and discarded after the request finishes.
- **Session-only client state**: Non-audio lesson state is stored in browser `sessionStorage` and cleared on **New lesson** or **Try another topic**.
- **Consent gate**: Voice recording requires checking the parent/guardian consent checkbox, shown on the first tap of the microphone, before the microphone opens.
- **Upload hardening**: `/api/document` validates extension/MIME type, `10 MB` cap, and actual file magic bytes (`%PDF-`, JPEG, PNG, TIFF, WebP) before calling Sarvam, and uses `retries: 0` on job creation.
- **Abuse guards**: All routes enforce per-IP in-memory rate limiting (`20 req/min` per route bucket, `90` for speech, HTTP `429`), and all `POST` routes reject cross-origin `Origin` headers (HTTP `403`).
- **Credit preservation**: Teacher voice defaults to **On** and has a switch in the header; Bulbul TTS normalizes whitespace and caches WAV responses (`100` entries server-side, `50` entries client-side); captions are kept short (`<= 180` chars on SVG, `<= 300` chars on TTS).

---

## Deployment (Vercel)

1. Import the repository into Vercel.
2. Add `SARVAM_API_KEY` in Project Settings → Environment Variables (Production and Preview).
3. Ensure the project runs on the Node.js runtime (`next.config.ts` enables `cacheComponents: true` and `partialPrefetching: true`, with `serverExternalPackages: ["isomorphic-dompurify", "jsdom"]`).
4. Route `maxDuration` exports are configured (`60s` on `/api/lesson`, `/api/quiz` and `/api/judge`; `30s` on `/api/chat`, `/api/document`, `/api/speech/stt`, and `/api/speech/tts`). Verify your Vercel plan supports `60s` serverless function timeouts.

---

## Estimated Cost per Lesson

Rough estimates from Sarvam pricing documented in [PLAN.md](PLAN.md) §9:

| Item | Typical Usage | Est. Cost |
|---|---|---|
| DeepSeek plan | ~700 in / 400 out tokens | ₹0.03 |
| DeepSeek draw | ~1,200 in / 4,000 out tokens | ₹0.24 |
| Sarvam 105B | ~3,000 in / 600 out tokens | ₹0.05 |
| Sarvam Prism | 2 calls × ~1,200 in tokens | ₹0.01 |
| Saaras v4 | ~30 s audio | ₹0.25 |
| Bulbul v4-flash | ~1,000 chars total *(none when Voice is off)* | ₹2.00 |
| Document AI *(optional)* | 1 page upload | ₹0.50 |
| **Total without upload** | | **≈ ₹2.6** |
| **Total with 1-page upload** | | **≈ ₹3.1** |

---

## Current Limitations & Known Notes

- **Serverless memory scope**: Rate limiting (`lib/guard.ts`) and server TTS caching (`lib/speech.ts`) are in-memory per Node process. On multi-instance serverless deployments, each instance maintains its own counts and cache.
- **Single probe turn**: The current flow runs **1** probing question on `unclear` verdicts before teaching gently (if 105B fails, it falls straight through to gentle teaching).
- **Compressed audio duration check**: `/api/speech/stt` parses RIFF/WAVE headers directly server-side; compressed formats (WebM, MP3, OGG, M4A) rely on the client-reported `durationSeconds` and the `10 MB` upload cap.
- **Planned / out-of-scope items**: Tap-to-ask on SVG parts, a spoken doubt drawer, DOCX upload parsing, and page highlight overlays from Document AI bounding boxes are not implemented in v1.
- **LLM output variability**: DeepSeek drawings and 105B replies occasionally show minor phrasing or label-spacing quirks (for example, echoing `"Let us fix one idea"` on an off-topic chat message, or placing a label snugly near a shape border).
- **Voice QA**: Native-speaker listening checks across all four languages (`hi-IN`, `te-IN`, `ta-IN`, `en-IN`) should be recorded before final submission.

## Credits

Many board pictures are adapted from [OpenMoji](https://openmoji.org) 15.1.0, the open-source emoji and icon project, licensed [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). We changed them: lines became marker strokes, and colours became light tints. The adapted pictures in `lib/pictures.json` are shared under the same licence. `scripts/build-pictures.mts` rebuilds the file.
