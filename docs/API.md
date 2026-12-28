# API

Every route is a file in `app/api`. They exist for this app's own pages, not as a public API.

## Rules for all routes

- **Errors** look like `{ "error": { "code", "message" } }`.
- **Other sites are refused:** a `POST` from another origin gets `403`.
- **Requests per minute, for each address and route:** 60. Voice clips allow 400, reading an upload's status 300, and photo files 120, because a whole class can share one address.
- **Requests per day, for all visitors together:** `DAILY_AI_CALLS` (2500) and `DAILY_VOICE_CLIPS` (4000). After that the reply is `DAY_LIMIT`, and the app points to the ready lessons.
- **The counts live in memory.** On Vercel each server instance has its own, so they slow down misuse but are not an exact limit on the bill.

| Code | Status | Meaning |
|---|---|---|
| `BAD_INPUT` | 400 | Something in the request is missing or wrong |
| `NO_CREDITS` | 402 | The Sarvam account is out of credits |
| `FORBIDDEN` | 403 | The request came from another site |
| `NOT_FOUND` | 404 | There is no such upload |
| `RATE_LIMIT`, `DAY_LIMIT` | 429 | Too many requests |
| `MISSING_KEY` | 500 | `SARVAM_API_KEY` is not set |
| `UPSTREAM` | 502 | Sarvam returned an error |
| `TIMEOUT` | 504 | Sarvam took too long |

In the tables below, `classLevel` is 1 to 12 and `lang` is `hi-IN`, `te-IN`, `ta-IN` or `en-IN`.

## The lesson

| Route | Send | Get back | Time limit |
|---|---|---|---|
| `POST /api/opener` | `{ classLevel, lang, subject?, input }` | `{ topic, school_topic, ask_first, picture }` | 20 s |
| `POST /api/lesson`, plan | `{ mode: "plan", classLevel, lang, input }`, input 2 to 4000 characters | `{ plan }` | 60 s |
| `POST /api/judge` | `{ classLevel, lang, plan, studentAnswer }`, answer up to 2000 characters | `{ verdict, misconceptionId, confidence, probabilities, degraded? }` | 60 s |
| `POST /api/lesson`, draw | `{ mode: "draw", classLevel, lang, plan, verdict, misconceptionId, studentAnswer, confusing? }`, `confusing` is the list of captions of a drawing the student wants drawn more simply | `{ ok: true, svg, steps, ... }`, or `{ ok: false, fallback: true, captions }` | 60 s |
| `POST /api/chat` | `{ classLevel, lang, plan?, messages }`, 1 to 8 messages | `{ reply }` | 30 s |
| `POST /api/senior/outline` | `{ classLevel, lang, subject?, input, detail? }`, class 10 to 12, `detail` is `normal` or `more` | `{ outline }`, or `{ outline: null }` when one lesson is enough | 45 s |
| `POST /api/senior/part` | `{ classLevel, lang, subject?, part }`, class 10 to 12, for a graph or a worked solution | `{ drawing, checked }` | 60 s |

When Prism is down, `/api/judge` answers `unclear` with `degraded: true`, so the lesson goes on. A draw reply with `ok: false` is shown as text on the board.

The two `senior` routes make [lessons in parts](ARCHITECTURE.md#lessons-in-parts). `part` holds the question, the part to teach, its place, the titles of all parts and the shared symbols. `/api/lesson` takes the same `part` when it draws an ordinary part. `checked` is `true` when a second solution gave the same answer, `false` when it did not, and `null` when there was nothing to compare. With `drawing: null`, the app draws the part the usual way.

## Practice

| Route | Send | Get back | Time limit |
|---|---|---|---|
| `POST /api/point` | `{ classLevel, lang, plan, parts: [{ id, label }], captions }` | `{ questions: [{ question, why, answer }] }`, 0 to 2, where `answer` is a part id | 45 s |
| `POST /api/quiz` | `{ classLevel, lang, plan, asked? }` | `{ questions }`, 2 or 3 | 60 s |
| `POST /api/teachback` | `{ classLevel, lang, plan, explanation }`, up to 2000 characters | `{ points: [{ text, covered }], wrong_idea, reply }` | 45 s |
| `POST /api/exam`, ask | `{ mode: "ask", classLevel, lang, plan }`, Class 9 to 12 | `{ question, points, model }`, 3 points | 45 s |
| `POST /api/exam`, mark | `{ mode: "mark", classLevel, lang, plan, exam, answer }`, up to 2500 characters | `{ points: [{ text, got, note }], wrong_idea, tip }` | 45 s |

Quiz and point questions are answered a second time without the marked answer. A question is dropped when the two answers differ.

## Voice

| Route | Send | Get back | Time limit |
|---|---|---|---|
| `POST /api/speech/stt` | Form data: `audio` (up to 10 MB and 30 seconds), `lang?`, `durationSeconds?`, `keyterms?` | `{ transcript, languageCode }` | 30 s |
| `POST /api/speech/tts` | `{ text, lang, speaker?, pace? }` | `{ audioBase64, mime, cached }` | 30 s |

- Text for the voice may be up to 450 characters **after** maths has been turned into words.
- `pace` is 0.5 to 2. `speaker` must be one of the four voices in `lib/speech.ts`.
- The length of a WAV file is read from the file. Other formats rely on the length the browser reports.

## Pages and photos

| Route | Send | Get back | Time limit |
|---|---|---|---|
| `POST /api/document` | Form data: `file` (PDF, JPG, PNG, TIFF or WebP, up to 4 MB), `lang?`, `contentType?` | `{ jobId, status: "pending" }` | 30 s |
| `GET /api/document?jobId=` | | `{ jobId, status }`. When completed, also `text` (up to 3000 characters), `pageCount` and `truncated` | 30 s |
| `POST /api/photo` | `{ classLevel, lang, topic, subject?, start_from? }` | `{ photo }`, or `null` when a drawing is better | 30 s |
| `GET /api/photo/image?u=` | The address of a picture in one of the allowed libraries | The picture | |

An upload is checked by its first bytes, not only by its name. Creating a reading job is paid, so it is never retried.

## Sarvam services behind the routes

All calls go from the server to `https://api.sarvam.ai`.

| Product | Model | Used by |
|---|---|---|
| DeepSeek V4.1 Flash | `deepseekv4.1-flash-1214` | opener, lesson, point, quiz, teachback, exam, photo |
| Sarvam 105B | `sarvam-105b-conversations` | chat |
| Sarvam Prism | `sarvam-prism` | judge |
| Saaras v4 | `saaras:v4` | speech/stt |
| Bulbul v4 Flash | `bulbul:v4-flash` | speech/tts |
| Document AI | The service's default | document |
| Gemma 4 | `gemma4` | photo |
