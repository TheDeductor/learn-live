# AI Whiteboard Teacher

A classroom-whiteboard web app for Indian school students (Class 1–12) built with Next.js App Router and six Sarvam AI products. A student types, speaks, or uploads a textbook page with a doubt; the teacher asks what the student already knows, diagnoses the student's mental model for misconceptions, draws a step-by-step SVG whiteboard explanation with optional narration, and closes with a multiple-choice check question and two-line recap.

**Live app:** https://learn-live-one.vercel.app. See [DEMO.md](DEMO.md) for a 3 minute walkthrough, and `/how-it-works` in the app for one page on the problem and the products.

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
- [Ready Lessons (demo backup)](#ready-lessons-demo-backup)
- [Security, Privacy & Cost Controls](#security-privacy--cost-controls)
- [Deployment (Vercel)](#deployment-vercel)
- [Estimated Cost per Lesson](#estimated-cost-per-lesson)
- [Current Limitations & Known Notes](#current-limitations--known-notes)

---

## Core Loop

1. Student picks **Class 1–12** (default `7`) and **Language** (`hi-IN` default, `te-IN`, `ta-IN`, `en-IN`).
2. Student enters a topic or doubt by typing, speaking (**Saaras v4**), pasting text, or uploading a PDF/photo textbook page (**Document AI**).
3. A small, quick call (`/api/opener`) puts the topic, a picture and the teacher's first question on the board in about 2 seconds. Meanwhile **DeepSeek V4.1 Flash 1214** writes the full lesson plan (or kindly refuses non-school topics). An answer sent early waits for the plan.
4. Student explains their current idea by text or voice (editable transcript before sending).
5. **Sarvam Prism** judges the explanation as `correct`, `partial`, `misconception`, or `unclear` using calibrated probability thresholds.
   - If `unclear`, **Sarvam 105B** asks **1** short probing question before teaching gently without inventing a mistake.
   - If `misconception`, the selected misconception ID is locked in for the correction step.
6. **DeepSeek V4.1 Flash 1214** describes the drawing as a scene (things, links, steps) and our layout code places it on the board. If the scene is unusable, the model draws raw SVG instead (1 automatic retry), then text captions.
7. The `<Board>` player steps through the drawing; **Bulbul v4-flash** speaks the question, every step, the check and the recap, and the spoken word is highlighted. The Voice switch turns it off.
8. The student can **ask the teacher** about any step, then learn the same topic **simpler or deeper** (3 classes down or up), and **print the notes**.
   With **Talk freely** on, they just speak: the teacher stops, answers aloud and goes back to the step (`lib/gate.ts`, `components/useHandsFree.ts`).
9. **Show me on the board** (`/api/point`): the student rings, taps or draws an arrow to a part of the drawing. Our code knows where each part is, so no AI judges the mark (`lib/point.ts`). After two misses the teacher rings it. Each question must pass a second, blind answer.
10. A check question tests understanding, and a **practice quiz** (`/api/quiz`) follows. The model solves every quiz question a second time without seeing the marked answer; questions where the two disagree are dropped.
   - Wrong answer: shows **"Not quite."** without revealing the explanation (`why`), letting the student revisit the board (jumping straight to the red fix step when present) and retry.
   - Correct answer: shows **"Yes, that's right!"**, reveals `why`, and requests a 2-line recap from **Sarvam 105B**.
11. **Now you teach me** (`/api/teachback`): the student explains the idea back. The teacher says which key points came through, what to add, and corrects a wrong idea.
12. More ways to practise: **draw it from memory** and slide between both drawings (`components/SketchPad.tsx`, nothing leaves the device), a **3-mark exam answer** marked point by point for Classes 9 to 12 (`/api/exam`), and the same idea **told through cricket, cooking or a train** (`lib/themes.ts`).
13. **Notes** become one picture with the drawing, the steps and what changed in the student's thinking, to share, save or print (`lib/notePage.ts`).
14. A student who writes **Hinglish, Tanglish or Tenglish** gets the lesson the same way (`lib/mix.ts`).
15. The **Sarvam AI used in this lesson** strip at the foot of the page lights up each of the six Sarvam products only after a real reply is received (a degraded Prism fallback does **not** light the Prism tag).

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

The whole app follows the chosen language: its own words (`lib/strings.ts`), errors, dates, and everything the AI writes.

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
  Board -->|"Last step"| Show["show: ring a part on the board"]
  Show --> Check["check: MCQ"]
  Board -->|"no pointing questions"| Check
  Check -->|"wrong"| WrongDone["done: Not quite (why hidden, review or retry)"]
  WrongDone --> Board
  WrongDone --> Check
  Check -->|"correct"| RightDone["done: Yes + why + POST /api/chat (105B recap)"]
  Notice -->|"Change topic (keeps topic & page)"| Start
  RightDone -->|"Now you teach me"| Teach["teach: POST /api/teachback"]
  RightDone -->|"Try another topic"| Start
```

- **No database**: Lesson state lives in React state and browser `sessionStorage` (`whiteboard-teacher:session:v1`), cleared on **New lesson** or **Try another topic**.
- **No disk persistence**: Uploaded pages and audio clips stay in request memory only and are forwarded directly to Sarvam.
- **No client-side secrets**: Only `app/api/*` reads `SARVAM_API_KEY`.

---

## API Routes Reference

All routes apply `guardRequest()` (`60 req/min` per IP+bucket, `400` for speech because a classroom shares one address, `Origin` check on `POST`, and a daily total for paid calls) and return errors as `{ error: { code, message } }`. Error codes: `BAD_INPUT` (400), `FORBIDDEN` (403), `NOT_FOUND` (404), `NO_CREDITS` (402), `RATE_LIMIT` (429), `MISSING_KEY` (500), `UPSTREAM` (502), `TIMEOUT` (504).

| Route | Method | `maxDuration` | Upstream Budget | Request | Response |
|---|---|---|---|---|---|
| `/api/lesson` | `POST` | `60s` | `deadlineAt +56s`; `retries: 1`, `timeoutMs: 14s` per outer attempt (max 2 attempts) | `{ mode: "plan", classLevel, lang, input }` (`2–4000` chars) or `{ mode: "draw", classLevel, lang, plan, verdict, misconceptionId, studentAnswer }` | `{ plan }` or `{ ok: true, fallback: false, svg, steps }` / `{ ok: false, fallback: true, captions }` (capped at 300 chars) |
| `/api/judge` | `POST` | `60s` | `deadlineAt +56s`; `retries: 2`, `timeoutMs: 17s` | `{ classLevel, lang, plan, studentAnswer }` (`1–2000` chars) | `{ verdict, misconceptionId, confidence, probabilities, degraded? }` (returns `unclear` + `degraded: true` on Prism outage; still surfaces `MISSING_KEY` / `NO_CREDITS`) |
| `/api/chat` | `POST` | `30s` | `deadlineAt +27s`; `retries: 1`, `timeoutMs: 12.5s` | `{ classLevel, lang, plan?, messages }` (`1–8` `user`/`assistant` msgs, max `2000` each / `4000` total) | `{ reply }` |
| `/api/quiz` | `POST` | `60s` | `deadlineAt +54s`; up to 2 rounds of write + blind solve | `{ classLevel, lang, plan, asked? }` | `{ questions }` (2 or 3) |
| `/api/opener` | `POST` | `20s` | `9s`, no second round: the plan has its own question | `{ classLevel, lang, subject?, input }` | `{ topic, school_topic, ask_first, picture }` |
| `/api/photo` | `POST` | `30s` | `22s` in all | `{ classLevel, lang, topic, subject?, start_from? }` | `{ photo }`, or `null` when a drawing is better or nothing fits |
| `/api/photo/image` | `GET` | default | `9s` | `?u=<picture address>` (only the libraries in `lib/pinned.ts`) | the picture, at most 4 MB |
| `/api/point` | `POST` | `45s` | `deadlineAt +40s`; write + blind answer | `{ classLevel, lang, plan, parts: [{ id, label }], captions }` | `{ questions: [{ question, why, answer }] }` (0 to 2; `answer` is a part id) |
| `/api/teachback` | `POST` | `45s` | `deadlineAt +42s`; up to 2 rounds | `{ classLevel, lang, plan, explanation }` (`1–2000` chars) | `{ points: [{ text, covered }], wrong_idea, reply }` |
| `/api/exam` | `POST` | `45s` | `deadlineAt +42s`; up to 2 rounds | `{ mode: "ask", classLevel (9 to 12), lang, plan }` or `{ mode: "mark", ..., exam, answer }` (`1–2500` chars) | `{ question, points[3], model }` or `{ points: [{ text, got, note }], wrong_idea, tip }` |
| `/api/speech/stt` | `POST` | `30s` | `deadlineAt +27s`; `retries: 1`, `timeoutMs: 12.5s` | `multipart/form-data`: `audio` (or `file`, max `10 MB`), optional `lang` (`auto` or supported code), `durationSeconds` (`<= 30`), `keyterms` (JSON array, repeated, or comma-separated) | `{ transcript, languageCode }` |
| `/api/speech/tts` | `POST` | `30s` | `deadlineAt +27s`; `retries: 1`, `timeoutMs: 12.5s` | `{ text, lang, speaker?, pace? }` (`text <= 300` chars after whitespace collapse; `speaker` must be one of the 4 verified personas; `pace` `0.5–2`) | `{ audioBase64, mime: "audio/wav", cached }` |
| `/api/document` | `POST` | `30s` | `retries: 0`, `timeoutMs: 25s` (no retry on billable job creation) | `multipart/form-data`: `file` (PDF/JPG/PNG/TIFF/WebP, max `4 MB`, magic-byte verified), optional `lang` (supported code or `indic`), `contentType` (`printed` / `handwritten` / `mixed`) | `{ jobId, status: "pending" }` |
| `/api/document` | `GET` | `30s` | `deadlineAt +27s`; status `retries: 1, 6s`; results `retries: 1, 7s` | `?jobId=<id>` (`^[A-Za-z0-9_-]{6,80}$`) | `{ jobId, status: "pending" }` / `{ jobId, status: "failed", message }` / `{ jobId, status: "completed", text, pageCount, truncated }` (`text <= 3000` chars) |

Note: `POST /api/document` requests `output_format: "md"` on parse, and `GET /api/document` reads `/doc-ai/v1/job/{jobId}/results` JSON directly (sorting blocks by `reading_order` and prefixing `# ` on heading/title `layout_tag` blocks) without downloading or unzipping an archive.

---

## SVG Safety & Validation Pipeline

### Scene first

`/api/lesson` (`draw`) first asks for a **scene**: JSON with a layout, items, links and steps, but no board coordinates.

- [lib/scene.ts](lib/scene.ts) checks it and repairs small slips, such as one bad sketch path.
- [lib/layout.ts](lib/layout.ts) places everything, with [lib/boards.ts](lib/boards.ts) and the pens in [lib/ink.ts](lib/ink.ts). There are 15 ways to draw: a ready or sketched figure (`labelled`), `geometry`, `graph`, `numberline`, `bars`, `groups`, `place`, `timeline`, `table`, `tree`, `lines`, `compare`, `cycle`, `hub`, `flow`.
- The model first writes what the student must **see** (`must_see`), then picks the first layout that can show it. Boxes joined by arrows come last. [lib/schemas.ts](lib/schemas.ts) gives each layout its own strict form with only the fields it needs: the model leaves out anything that is not required.
- The result still passes `validateSvg()` below.
- [lib/icons.ts](lib/icons.ts) holds ready pictures. The model names the real thing in English; code finds the picture. The prompt lists the names the library has. With no true match, the board uses the model's sketch or only the word.
- [lib/figures.ts](lib/figures.ts) holds textbook figures (25 of them: cells, flower, plant, fish, heart, lungs, digestion, eye, atom, bonds, circuit, magnet, water cycle, Moon, day and night, eclipses, Earth's layers, volcano, clock, Pythagoras, angles of a triangle) with fixed label points, so a label never points at the wrong part.
- `components/ink.ts` draws each step stroke by stroke in the browser.

If the scene fails, the raw SVG path below is used. Set `DRAW_ENGINE=svg` to use only that path.

### Taught the way teachers teach

[lib/subjects.ts](lib/subjects.ts) holds a method for each subject: what the lesson starts from, and the moves of its steps. Maths starts from one problem that the student tries, and works it out line by line. Science starts from something to observe and predict, history from an event, grammar from sentences to compare, programming from code to read. The opening question gives the example (`start_from`), and the board teaches through that same example. Each step shows its move above the caption.

### Maths writing

[lib/mathtext.ts](lib/mathtext.ts) turns simple LaTeX and plain text (`x^2`, `(a+b)/2`, `H2O`, `\frac{1}{2}`) into real powers, fractions, roots and formulas, in captions, questions and drawings. [lib/aloud.ts](lib/aloud.ts) says them in words.

### Photos on the board

For lessons about real things, a photo is pinned to the board and the teacher labels its parts.

1. While the student answers the first question, `/api/photo` asks the model whether a photo helps. It writes the searches, tags, words to avoid and the parts to point at.
2. If the ready library ([lib/photoLibrary.json](lib/photoLibrary.json), `public/photos/`) has the right photo, it is used at once. `scripts/build-photos.mts` builds it from `scripts/photo-list.txt`.
3. If not, [lib/photoSearch.ts](lib/photoSearch.ts) searches Wikipedia, Wikimedia Commons, Openverse, NASA (space) and iNaturalist (animals and plants). Only public domain, CC0, CC BY and CC BY-SA pictures are kept, ranked by their tags.
4. `gemma4` looks at the best five and picks one or none. Then it finds each part on the photo. A part that cannot be seen gets no label.
5. The scene may only point at those parts. The layout leaves an empty frame that passes the same checks as every drawing, and the server then hangs the photo in it. A model can never put a picture address on the board.

The photographer and licence are shown under the photo and on the notes picture. Openverse gives registered apps more searches: `npx tsx scripts/photo-key.mts "App name" you@example.com`.

### Checks on every drawing

Every drawing passes `validateSvg()` ([lib/svg.ts](lib/svg.ts)) before reaching the client:

1. **Pre-checks**: rejects strings outside `100..60,000` chars, forbidden tags (`script`, `foreignObject`, `iframe`, `object`, `embed`, `image`, `style`, `a`, `use`), raw event-handler attributes (`on*`), and attribute URI schemes (`javascript:`, `data:`). Attribute-context scanning avoids false positives on normal prose inside `data-caption` (e.g., `"Experiment data: 10 grams"` or `"Turn on one=1 switch"`).
2. **Sanitization**: `dompurify` + `jsdom` with an explicit allow-list (`svg, g, path, line, polyline, polygon, rect, circle, ellipse, text, tspan, title, desc, defs, marker`) and strict attribute allow-list (no `style`, `transform`, or `href`).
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
    opener/route.ts        # Quick first question and picture
    point/route.ts         # "Show me on the board" questions
    teachback/route.ts     # Checks the student's own explanation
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
  boards.ts                # Places, shapes, number lines, grids, timelines, tables, trees
  ink.ts                   # Words, lines, pictures and arrow heads as SVG
  aloud.ts                 # Maths in words for the voice: minus, squared, times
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
  point.ts                 # Reads a ring, tap or arrow on the board
  gate.ts                  # Hears when the student starts and stops talking
  ready.ts                 # Lessons recorded in advance
  body.ts                  # Shared request checks
public/ready/              # The recorded lessons and their voice clips
scripts/
  record-lessons.mts       # Records the ready lessons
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
| `npm test` | Runs Vitest unit tests (`tests/**/*.test.ts`) |
| `npm run test:watch` | Runs Vitest in watch mode |
| `npx tsx scripts/record-lessons.mts [server] [ids]` | Records the ready lessons again (needs the app running and `ffmpeg`; uses billable calls). Read them before committing, then restart `npm run start` |
| `npm run smoke` | Live smoke test against all 6 Sarvam products (uses small billable calls) |
| `npm run smoke -- deepseek prism` | Run selected smoke checks (`docai`, `deepseek`, `sarvam105b`, `saaras`, `bulbul`, `prism`) |

---

## Ready Lessons (demo backup)

Thirteen lessons are recorded with their drawings, questions and voice: three or four in each language, with maths in all of them. Open them from **Ready lessons** on the first screen.

- They need no AI service. The student picks the idea closest to theirs, and each common wrong idea has its own recorded drawing with a red correction step. A typed or spoken answer is still judged live.
- `npx tsx scripts/record-lessons.mts <server> [ids]` adds only what is missing. `--new` records a lesson again from the start. Read the result before committing it: the model does make mistakes.
- If a live lesson fails to start and the same doubt has been recorded, the recording opens by itself.
- Asking the teacher, talking freely and "Now you teach me" always need the live services.

---

## On a phone, and without internet

The app can be put on the home screen (`app/manifest.ts`, **Settings** in the header). `public/sw.js` keeps the page and any lesson that was opened. Once installed, all ready lessons in the student's language are kept too. New lessons need internet.

---

## Security, Privacy & Cost Controls

- **Key isolation**: `SARVAM_API_KEY` is read exclusively in `lib/sarvam.ts` (and `scripts/smoke.mjs`). Never bundled into `.next/static`.
- **No accounts or data storage**: No database, no login, no name/age/photo collection. Uploaded pages and voice clips are processed strictly in memory and discarded after the request finishes.
- **Photo search**: only a few English search words leave the server, never the student's answer. The browser gets pictures from this site, not from the libraries.
- **Session-only client state**: Non-audio lesson state is stored in browser `sessionStorage` and cleared on **New lesson** or **Try another topic**.
- **Consent gate**: Voice recording requires checking the parent/guardian consent checkbox, shown on the first tap of the microphone, before the microphone opens. With **Talk freely** on, the microphone stays open, but sound leaves the device only when someone is heard talking.
- **Upload hardening**: `/api/document` validates extension/MIME type, `4 MB` cap (the host refuses more than 4.5 MB; photos are made smaller in the browser first, `lib/photo.ts`), and actual file magic bytes (`%PDF-`, JPEG, PNG, TIFF, WebP) before calling Sarvam, and uses `retries: 0` on job creation.
- **Abuse guards**: All routes enforce per-IP in-memory rate limiting (`60 req/min` per route bucket, `400` for speech, HTTP `429`), and all `POST` routes reject cross-origin `Origin` headers (HTTP `403`).
- **Daily total**: all visitors together get `DAILY_AI_CALLS` (default `2500`) model calls and `DAILY_VOICE_CLIPS` (default `4000`) new voice clips a day, then a `DAY_LIMIT` reply that points to the ready lessons. The count lives in memory, so on Vercel it is per server instance: a brake, not an exact bill cap.
- **Credit preservation**: Teacher voice defaults to **On** and has a switch in the header; Bulbul TTS normalizes whitespace and caches WAV responses (`100` entries server-side, `50` entries client-side); captions are kept short (`<= 180` chars on SVG, `<= 300` chars on TTS).

---

## Deployment (Vercel)

1. Import the repository into Vercel.
2. Add `SARVAM_API_KEY` in Project Settings → Environment Variables (Production and Preview).
   `jsdom` is pinned to 26.1.0: version 29 needs `require()` of ES modules, which Vercel functions do not allow, and every drawing fails there.
3. Ensure the project runs on the Node.js runtime (`next.config.ts` enables `cacheComponents: true` and `partialPrefetching: true`, with `serverExternalPackages: ["jsdom"]`).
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
- **Planned / out-of-scope items**: DOCX upload parsing, and page highlight overlays from Document AI bounding boxes are not implemented in v1.
- **LLM output variability**: DeepSeek drawings and 105B replies occasionally show minor phrasing or label-spacing quirks (for example, echoing `"Let us fix one idea"` on an off-topic chat message, or placing a label snugly near a shape border).
- **Voice QA**: Native-speaker listening checks across all four languages (`hi-IN`, `te-IN`, `ta-IN`, `en-IN`) should be recorded before final submission.

## Senior Mode (Classes 10–12, behind feature flag)

Senior Mode sizes each Class 10–12 lesson to the student's specific question, teaches it in short checked parts, verifies worked maths solutions in code, and plots exact mathematical graphs. **Classes 1–9 and all 13 `public/ready/` lessons stay untouched.**

- **Feature flag**: Set `SENIOR_MODE=1` on the server (default off). When disabled or when any senior step fails, the app falls back to the standard lesson flow.
- **Stable rollback tag**: `stable-8a3b9fc` marks the pre-Senior-Mode build.
- **Routes**:
  - `GET /api/senior/status` — reports `{ enabled }` using `connection()` (never statically cached).
  - `POST /api/senior/outline` — ranks the question (`1 | 2 | 3` + 1-line reason; hard-topic nudge map in `lib/senior/topics.ts` keeps short definitions like *"What is torque?"* and *"What is a mole?"* at Level 1), locks symbols/units (`notation`), and blind-verifies every part check question.
  - `POST /api/senior/part` — `mode: "draw"` renders one part (exact `mathjs` plotting first for `visual: "graph"`, falling back to normal AI diagram on parse error; senior depth rules + `mathjs` / numerical derivative / blind second-solve checks for `visual: "worked"`, hiding the final answer if checks still disagree after 1 retry). `mode: "reteach"` returns one alternate explanation and one blind-verified replacement question.
- **UI (`components/SeniorLesson.tsx`)**: progress bar, `Shorter` / `More detail`, locked notation chips, prefetching **drawing only** for the next part (TTS runs strictly for the active line to protect daily voice caps), voice + typed answers, and a non-looping check flow that flags twice-missed parts under **Revise**.
- **Exact plotter (`lib/senior/plot.ts`)**: safe AST-validated `mathjs` parser (no `eval`/`Function`), Liang–Barsky geometric clipping (compatible with `validateSvg()` without `<clipPath>`), true `(0, 0)` origin cross-hair, pole/asymptote splitting with dashed asymptotes (e.g. `1/x`), shading under 1 curve or between 2 curves (e.g. `y = x^2` and `y = x`), and `class="exact"` to skip `inkify()` wobble on plotted curves.
- **14-question benchmark fixture**: `tests/fixtures/senior-questions.json` (offline checks in `tests/senior-benchmark.test.ts`). Before flipping `SENIOR_MODE=1` on in production, run all 14 live against a running server with Sarvam credits and record level, content, board readability, check questions, time to first step, and cost.

---

## Credits

Photos: every photo names its photographer, licence and source. For the ready ones, see [lib/photoLibrary.json](lib/photoLibrary.json). They were made smaller, and are cropped on the board.

Many board pictures are adapted from [OpenMoji](https://openmoji.org) 15.1.0, the open-source emoji and icon project, licensed [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). We changed them: lines became marker strokes, and colours became light tints. The adapted pictures in `lib/pictures.json` are shared under the same licence. `scripts/build-pictures.mts` rebuilds the file.
