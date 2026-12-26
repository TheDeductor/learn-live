# AI Whiteboard Teacher

A classroom notebook whiteboard app for Indian school students (Class 1–12). A student types, speaks, or uploads a textbook page with a doubt; the teacher asks what the student already knows, checks the mental model for misconceptions, draws a step-by-step SVG whiteboard explanation with optional voice playback, and finishes with a quick check question and two-line recap.

## Sarvam Product Map

| Product | Model / Endpoint | Role |
|---|---|---|
| Document AI | `POST /doc-ai/v1/job/parse`, `GET .../status`, `GET .../results` | Reads an uploaded PDF/image textbook page |
| DeepSeek V4.1 Flash 1214 | `deepseekv4.1-flash-1214` via `/v2/chat/completions` | Plans the lesson and generates SVG steps |
| Sarvam 105B | `sarvam-105b-conversations` via `/v2/chat/completions` | Probe questions and 2-line recap |
| Saaras v4 | `saaras:v4` via `/speech-to-text` | Student voice input (editable transcript) |
| Bulbul v4-flash | `bulbul:v4-flash` via `/text-to-speech` | Opt-in spoken narration per step (cached) |
| Sarvam Prism | `sarvam-prism` via `/v2/systemone` | Judges answers and selects matching misconception |

## Supported Languages

- Hindi (`hi-IN`, Devanagari) — default
- Telugu (`te-IN`, Telugu)
- Tamil (`ta-IN`, Tamil)
- English (`en-IN`, Latin)

All four are wired across planning, judging, chat, STT, and TTS (`ishita_hi_edtech`, `kavitha_te_conversation`, `meenakshi_ta_narration`, `aparna_en_edtech`).

## Setup

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and set your server-side key:
   ```bash
   SARVAM_API_KEY=your_key_here
   ```
   Never expose this key with a `NEXT_PUBLIC_` prefix.
3. Run the dev server:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

## Scripts

- `npm run dev` — start Next.js development server
- `npm run build` — production build
- `npm run start` — run production build
- `npm run lint` — run ESLint
- `npm run typecheck` — run TypeScript (`tsc --noEmit`)
- `npm test` — run Vitest unit tests
- `npm run smoke` — live smoke check across all 6 Sarvam products (uses small billable API calls)

## Privacy & Limits

- No accounts, database, or server-side audio/file storage. Uploaded files and audio clips stay in memory only for the duration of the upstream request.
- Active lesson state is stored only in browser `sessionStorage` and cleared on **New lesson** / **Try another topic**.
- A parent/guardian consent tick is required before voice recording.
- Per-IP in-memory rate limiting (`20 req/min` per route) and same-Origin checks on `POST` routes help guard API credits. On multi-instance serverless hosting, the limiter is per instance.
- Document uploads validate extension/MIME and magic bytes (PDF, JPEG, PNG, TIFF, WebP, max 10 MB) and truncate extracted text at 3,000 characters.
- Voice clips are limited to 30 seconds (server verifies WAV headers directly; compressed formats rely on client duration and the 10 MB upload cap).
- Teacher voice defaults to **Off** (`Voice: Off`) so credits are only used when the student turns narration on.
