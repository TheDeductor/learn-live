# AI Whiteboard Teacher — Detailed Plan

> **This is the first plan, from 26 December 2026, kept as a record.** The app has changed since. For how it works now, read [README.md](README.md) and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

Team of 2 · Sarvam Year-End Hackathon · Track: Learn a New Skill
Checked against Sarvam docs on 26 December 2026.

---

## 1. Verdict in one page

**The idea is viable, but only if the demo path is narrow.**

What the judge must see in 3 minutes:
1. Student picks Class 7 and Hindi.
2. Student types or says a topic, e.g. "Why do plants need sunlight?"
3. Teacher asks: "What do you already know?"
4. Student explains in Hinglish by voice: "Plant ko soil se food milta hai."
5. Teacher finds the wrong idea, draws 4–5 steps on the board, and speaks each step.
6. If the answer was right, the teacher says so and does not invent a mistake.
7. Teacher asks one new question (MCQ or voice). Student answers.
8. Teacher closes with a 2-line recap.

Every one of the six Sarvam products is used inside this loop:
uploads use Document AI, planning and drawing use DeepSeek V4.1 Flash,
spoken doubts and recap use Sarvam 105B, voice in uses Saaras, voice out uses Bulbul,
and judging uses Sarvam Prism.

**Main risk is not "can it work". It is time and credits.**
- 2 people × 4 h × 4 days = 32 person-hours.
- Free credits are ₹100. Keep speech short. See §9 for the cost.
- The plan below cuts features hard. Cut list is in §3.

---

## 2. Problem analysis

### What the problem really is
A student can repeat a textbook line in English and still hold a wrong picture in their head.
Chat text hides this, because a fluent reply looks like understanding.
A whiteboard helps because the teacher can point at a part and say "this is where your idea breaks".

### Narrow, testable problem statement
> School students (Class 1–12) in India explain a concept in mixed language and still carry a
> wrong mental model. Current AI chat replies do not show the teacher which model the student holds.

### Working assumptions to test with 3–5 students (or classmates)
- A1: Students give longer and more honest answers when they can use their own language by voice.
- A2: One probing question ("what do you already know?") surfaces a misconception in most cases.
- A3: A step-by-step drawing plus short speech corrects the idea better than a text reply.
- A4: Students accept a small board with big text and simple shapes.

If A1 or A2 fails in testing, the product is a "drawing explainer", not a misconception finder.
Say that honestly in the README.

### What we are NOT solving in v1
- No photorealistic images. Only diagrams, flows, cycles, labelled sketches.
- No full syllabus coverage. Test 5 subjects, a few topics each.
- No saved progress, no accounts, no teacher dashboard.

---

## 3. Scope: Must / Should / Cut

| Priority | Feature | Why |
|---|---|---|
| MUST | Typed topic or doubt → plan → ask what student knows | Core loop |
| MUST | Student explains by text or voice (mixed language) | Finds the misconception |
| MUST | Prism verdict: correct / partial / misconception / unsure | Core loop |
| MUST | SVG teacher drawing, cleaned, shown one step at a time | Core loop |
| MUST | Bulbul voice per step; next step starts when audio ends | Core wow |
| MUST | One fix step for the misconception; kind words | Core loop |
| MUST | One check question (MCQ first, open text if time) | Core loop |
| MUST | Class picker (1–12, default 7) and language picker (hi, te, ta, en) | Asked by team |
| MUST | Upload one page (PDF/photo) → Document AI → text used as lesson source | Needed for Document AI product point |
| MUST | "Used in this lesson" status strip (6 products, lit when called) | Makes product points visible |
| SHOULD | Tap a part of the drawing to ask about it (uses shape `id`) | Story point |
| SHOULD | Spoken doubts with 105B + "explain again simpler" | Shows 105B clearly |
| SHOULD | Page highlight overlay from Document AI boxes | First to cut |
| CUT v1 | Student freehand drawing | Extra canvas work, no time |
| CUT v1 | Code-drawn function graphs | Only needed for maths graphs |
| CUT v1 | KaTeX formulas | SVG text with plain formulas is enough for v1 |
| CUT v1 | More than 4 languages | Add only after the 4 are checked by a native speaker |
| CUT v1 | Login, progress saving | Team already said no |

**Important:** Do not cut Document AI completely. Cut only the highlight overlay.
A working upload-to-text call keeps the Document AI point. Without it, 45 points lose that product.

---

## 4. Age and class range

**Class 1–12 (about age 6–18)**, default Class 7. The AI knows the content for all classes.
The class setting changes *how* the AI teaches, not *what* it knows.

| Band | Steps | Words and example | Board | Check question |
|---|---|---|---|---|
| Class 1–5 | 3–4 | Very simple words. One example from home, school or play. One idea per sentence. | Max 5 labels, big text (15–18), one object or 3 shapes. | 3 options, read aloud friendly |
| Class 6–8 | 4–5 | Simple words, link the idea to one daily example. | Max 8 labels, 12–18 text. | 3–4 options |
| Class 9–12 | 5–6 | Exact terms, one real or exam-style example, link to the formula or law if it helps. | Max 8 labels, 11–18 text. | 4 options, higher-order |

- Work out the band from the class number in code. Put the band rule in the prompt. No separate engine.
- A Class 11 student can still pick a simple topic, and a Class 4 student can ask a big question.
  The band sets the starting level; the student's first answer can move it up or down.
- Class 1–2: keep the mic as the main input, because young children cannot type well. Keep the
  30 s limit, and always show the transcript.
- Do not ask for exact age, name, school or photo. Class is enough.
- Safety for lower classes: if the topic is not for children (violence, adult topics), the teacher says
  kindly that this is not a school topic for this class.
- Drawing stays visual for all classes: flows, cycles, trees, comparisons, graphs, formulas, timelines,
  labelled sketches. A Class 12 topic may need a graph or formula; a Class 2 topic needs one picture.

Why the earlier Class 6–8 limit was wrong: it saved nothing in code or cost, and it cut out
classes that already use mixed-language voice and whiteboard teaching.

---

## 5. User flow (states)

```
START
  pick Class + Language
  enter input: topic | spoken doubt | pasted text | uploaded page
    │
    ▼
PLAN  (DeepSeek 1214, text only, fast)
  teacher says: "What do you already know about <topic>?"
    │  (and asks for a parent-consent tick before any voice recording)
    ▼
COLLECT  student explains: text | voice (Saaras) | MCQ guess
    │  transcript shown, student can edit before sending
    ▼
JUDGE  (Prism, one call: verdict + misconception id + probabilities)
    ├── correct        → "Yes, that's right." → DRAW confirmation → CHECK
    ├── misconception  → "You said X. Let me show why it is Y." → DRAW with fix step → CHECK
    ├── partial        → teach the missing point → DRAW → CHECK
    └── unsure         → ask one probe question → COLLECT again
                          (current implementation uses 1 probe, then teaches gently without naming a misconception)
    │
    ▼
DRAW  (DeepSeek 1214, structured JSON with SVG)
  board appears; for each step: caption + Bulbul audio; next step on audio 'ended'
  on fix step: highlight part + accent colour + caption "You said ... Actually ..."
    │
    ▼
CHECK
  MCQ: tap option → compare index. Open answer: Prism verdict again.
    ├── correct → praise + 105B 2-line recap + TTS
    └── wrong   → one short spoken correction + show same fix step
    │
    ▼
DONE  recap visible; "Try another topic" resets state (no data saved)
```

Every screen has a text label, so a silent failure never blocks the lesson.
If TTS fails, the player uses a timer to move steps. If STT fails, the student types.

---

## 6. UI design

Single page, two columns on a laptop; whiteboard on top on a phone.

```
┌──────────────────────────────────────────────────────────────────────┐
│  Whiteboard Teacher      Class [7 ▾]  Language [हिंदी ▾]  [New]      │
│  [✓ Document AI] [✓ DeepSeek] [✓ 105B] [✓ Saaras] [✓ Bulbul] [✓ Prism]│
├───────────────────────────────────┬──────────────────────────────────┤
│                                   │  TEACHER                         │
│      WHITEBOARD  (cream paper)    │  "What do you already know       │
│      big text, 3–5 shapes,        │   about why plants need          │
│      accent red for the fix step  │   sunlight?"  🔊                 │
│                                   │                                  │
│  ┌─────────────────────────────┐  │  STUDENT                         │
│  │  caption strip (one line)   │  │  ┌────────────────────────────┐  │
│  └─────────────────────────────┘  │  │  Plant ko soil se food     │  │
│  ‹ 2 / 5 ›   [Replay]  [🔊]       │  │  milta hai...              │  │
│  Small tag: "Rough sketch"        │  └────────────────────────────┘  │
│                                   │  [🎤 Hold to speak] [Send]       │
│                                   │                                  │
│                                   │  MCQ cards when a check comes    │
└───────────────────────────────────┴──────────────────────────────────┘
```

### Look and feel
- Board: cream `#fbf8f2`, ink `#1a1a19`, grey `#5b574f`, rule `#d8d2c6`, accent `#c2412d`, wash `#f5dcd4`.
- Title font: serif (Newsreader or Georgia). UI font: Instrument Sans or system sans.
- Text in the board gets a paper-coloured outline so labels stay readable over lines:
  `.board text { paint-order: stroke; stroke: #fbf8f2; stroke-width: 4px; stroke-linejoin: round; }`
- One big microphone button. Recording limit 30 s with a visible counter.
- Board takes about 60% of the width. It is the star, not the chat.
- Tapping a shape with `id` opens a small "What is this?" button; answer comes from 105B and is spoken.
- Kind wording only: "Good start", "Let's fix one idea", never "Wrong".

### SVG canvas rule
- `viewBox="0 0 320 300"` (or 320×240 for simple flows). 320 units wide.
- On a 640px card this is 2× scale, so 14-unit text looks like 28px. Crisp because it is vector.
- Max 8 labels per step; font size 12–18; title at top in its own first step or outside groups.
- Each main part has `id` (e.g. `leaf`, `sun`, `x-axis`).

### Rough sketch label
If the plan returns `confidence: "rough"` (free sketch, unsure facts), show a small tag
"Rough sketch — not exact" under the board. Also show when the teacher is unsure in text:
"I am not fully sure I understood you. Can you say a little more?"

---

## 7. Architecture

```
Browser (Next.js client, React state + sessionStorage)
  │  fetch only to our own /api/* routes (no Sarvam key in the browser)
  ▼
Next.js API routes on Vercel (Node runtime, key in SARVAM_API_KEY)
  ├── /api/document   → Document AI (parse upload, poll, return text)
  ├── /api/lesson     → DeepSeek V4.1 Flash 1214 (plan, then draw)
  ├── /api/judge      → Sarvam Prism (verdict + misconception)
  ├── /api/chat       → Sarvam 105B conversations (doubt, probe, recap)
  ├── /api/speech/stt → Saaras v4 (audio → text)
  └── /api/speech/tts → Bulbul (text → base64 wav)
  │
  ▼
Validation layer: DOMPurify + structural checks + one retry for bad SVG
```

No database. Lesson state = small JSON object held in React state and `sessionStorage`.
Uploaded files are forwarded to Document AI and not written to disk (buffer in memory only).

### Auth headers (all Sarvam calls, server side only)
```
api-subscription-key: $SARVAM_API_KEY
Content-Type: application/json   (or multipart/form-data for STT)
```
Base URL: `https://api.sarvam.ai`.

---

## 8. Sarvam product map (checked facts and links)

| Product | Model ID | Endpoint | Used for | Key limits / notes |
|---|---|---|---|---|
| Document AI (Parse) | `sarvam-vision-v1` (default) | `POST /doc-ai/v1/job/parse` then poll `GET /doc-ai/v1/job/{id}/status`, `GET .../download-url` | Read uploaded textbook page | Async job. Up to 20 pages, 10 files, 100 MiB. PDF, JPEG, PNG, TIFF, DOCX, ZIP. `output_format=md` gives clean Markdown. ₹0.50/page. Set `language` (`en-IN`, `hi-IN`, …) and `content_type` (`printed`/`handwritten`/`mixed`). |
| DeepSeek V4.1 Flash 1214 | `deepseekv4.1-flash-1214` | `POST /v2/chat/completions` (OpenAI-compatible) | Lesson plan and SVG drawing steps | 1M context. `reasoning_effort: "low"` or `"none"` for speed. JSON schema structured output (`response_format`). Reads inline base64 images too. ₹14 in / ₹55 out per 1M tokens. |
| Sarvam 105B (conversations) | `sarvam-105b-conversations` | `POST /v2/chat/completions` | Spoken doubts, probe questions, simpler re-explain, recap | 32K context, no reasoning, fast for dialogue. ₹10 in / ₹25 out per 1M. Does not take a language code: ask it in the prompt to reply in the chosen language. |
| Saaras v4 | `saaras:v4` | `POST /speech-to-text` (multipart) | Student voice answer and spoken doubt | ≤30 s per REST request. WAV/MP3/M4A/OGG/WebM etc. `mode`: transcribe, translate, verbatim, translit, codemix. `keyterms` up to 50 for technical words. Returns `transcript`, detected `language_code`. ₹0.49/min. |
| Bulbul | `bulbul:v4-flash` (or `bulbul:v3`) | `POST /text-to-speech` | Teacher voice for captions, intro, recap | ≤2,500 chars/request. Returns base64 WAV in `audios[0]`. 11 languages: hi, te, ta, en, bn, gu, kn, ml, mr, od, pa. ₹2/1,000 chars (v4-flash) or ₹3 (v3). Code-mixed text works; write Indic words in native script. No SSML; use `pace` 0.9–1.0. |
| Sarvam Prism | `sarvam-prism` | `POST /v2/systemone` | Judge the explanation and pick the misconception | Returns calibrated probabilities, not text. Question types: `noul` (yes/no), `choice`, `score`. 32,768 tokens per question; 2–255 choice options; 60 s timeout; no streaming. ₹4 per 1M input tokens, output ₹0. |

Language intersection check (Speech + Text-to-Speech both support):
**Hindi `hi-IN`, Telugu `te-IN`, Tamil `ta-IN`, English `en-IN`** plus Bengali, Kannada, Malayalam, Marathi, Punjabi, Gujarati, Odia.
Saaras supports 22 Indian languages + English, so STT alone is wider than Bulbul.
-> We promise the 4 tested languages. Other 7 only after checking.

Voice pick (must be confirmed once, do not guess IDs):
- Safe first choice: `bulbul:v3` with `ishita` (female) or `shubh` (male). Docs show both read all 11 languages.
- Upgrade: `bulbul:v4-flash` with one persona per language copied from the Voices catalog page, e.g. `ishita_hi_ads` for Hindi. Test each in `/api/speech/tts` before the demo and keep them in a `VOICES` map. Wrong speaker name returns 400.

### Proof links
- Chat V2: https://docs.sarvam.ai/api-reference/chat/chat-completions-v2
- DeepSeek 1214: https://docs.sarvam.ai/api/token-factory/models/deepseek-v4.1-flash-1214
- Sarvam 105B: https://docs.sarvam.ai/api/token-factory/chat-completions
- Prism: https://docs.sarvam.ai/api-reference/decisions/systemone
- Document AI Parse: https://docs.sarvam.ai/doc-ai/parse/overview
- Saaras REST: https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/rest-api
- Bulbul: https://docs.sarvam.ai/api/api-guides-tutorials/models/bulbul
- Languages: https://docs.sarvam.ai/api/getting-started/supported-languages
- Pricing: https://docs.sarvam.ai/api/getting-started/pricing

---

## 9. Cost per lesson (estimate)

| Item | Usage per lesson | Price | Cost |
|---|---|---|---|
| DeepSeek plan (~700 in / 400 out tokens) | small | ₹14 / ₹55 per 1M | ₹0.03 |
| DeepSeek draw (~1,200 in / 4,000 out tokens) | largest text cost | ₹14 / ₹55 per 1M | ₹0.24 |
| Sarvam 105B (~3,000 in / 600 out over 3 turns) | | ₹10 / ₹25 per 1M | ₹0.05 |
| Prism (2 calls × ~1,200 input tokens) | no output tokens | ₹4 per 1M | ₹0.01 |
| Saaras (2 clips × 15 s) | 30 s | ₹0.49/min | ₹0.25 |
| Bulbul v4-flash (~1,000 chars total) | keep captions short | ₹2 / 1,000 chars | ₹2.00 |
| Document AI (1 page, optional) | | ₹0.50/page | ₹0.50 |
| **Total with upload** | | | **≈ ₹3.1** |
| **Total without upload** | | | **≈ ₹2.6** |

With ₹100 free credits: about 30–35 demo lessons, fewer if tests are long.
Rules: use the Sarvam playground for voice previews, keep test clips under 5 s,
write short captions (60–110 characters), do not speak the title, cache TTS by text hash.

---

## 10. API routes (server side)

### `/api/lesson` — body `{ mode: "plan" | "draw", classLevel, lang, input }`
- `mode:"plan"`: input = topic/doubt text or page excerpt. Returns plan JSON (fast, no SVG).
- `mode:"draw"`: input = plan + verdict + misconception + student answer. Returns validated SVG + steps.

```ts
// plan
{
  "model": "deepseekv4.1-flash-1214",
  "reasoning_effort": "low",
  "response_format": { "type": "json_schema", "json_schema": { "name": "lesson_plan", "schema": PLAN_SCHEMA } },
  "messages": [{ "role": "system", "content": PLAN_SYSTEM }, { "role": "user", "content": JSON.stringify(input) }],
  "max_tokens": 1500
}
```

PLAN_SCHEMA output:
```json
{
  "topic": "Why plants need sunlight",
  "lang": "hi-IN",
  "key_points": ["Plants make their own food using sunlight, water and carbon dioxide",
                 "Oxygen is released", "Food is stored as glucose/starch"],
  "ask_first": "What do you already know about how plants get their food?",
  "common_misconceptions": [
    {"id": "soil_food", "desc": "Thinks plants take ready-made food from soil"},
    {"id": "sun_heat", "desc": "Thinks sunlight only keeps the plant warm"},
    {"id": "oxygen_food", "desc": "Thinks plants take food from air"}
  ],
  "check": {
    "question": "Which gas do plants take in during photosynthesis?",
    "options": ["Oxygen", "Carbon dioxide", "Nitrogen", "Hydrogen"],
    "correct_index": 1,
    "why": "Plants take in carbon dioxide and release oxygen."
  },
  "confidence": "solid"
}
```

`/api/judge` body:
```json
{
  "topic": "Why plants need sunlight",
  "classLevel": 7,
  "lang": "hi-IN",
  "key_points": ["..."],
  "misconceptions": [{"id": "soil_food", "desc": "..."}, {"id": "sun_heat", "desc": "..."}],
  "question": "What do you already know about how plants get their food?",
  "student_answer": "Plant ko soil se food milta hai, sunlight se warm hota hai"
}
```
Server calls `POST https://api.sarvam.ai/v2/systemone`:
```json
{
  "model": "sarvam-prism",
  "state": {
    "class": 7, "topic": "Why plants need sunlight",
    "key_points": ["..."],
    "misconceptions": {"soil_food": "...", "sun_heat": "..."},
    "question": "What do you already know about how plants get their food?",
    "student_answer": "Plant ko soil se food milta hai, sunlight se warm hota hai"
  },
  "questions": {
    "verdict": {
      "type": "choice",
      "instructions": "How well does the student's answer explain the topic? Judge the idea, not the grammar or language.",
      "criteria": {
        "correct": "Shows the right idea and includes at least 2 key points, with no wrong idea",
        "partial": "Partly right, only missing points; no wrong idea",
        "misconception": "Contains a physically/biologically wrong idea from the misconception list",
        "unclear": "Too short, off-topic, or cannot be judged"
      }
    },
    "misconception": {
      "type": "choice",
      "instructions": "Which wrong idea from the list does the student show, if any?",
      "criteria": {
        "soil_food": "Thinks plants take ready-made food from soil",
        "sun_heat": "Thinks sunlight only keeps the plant warm",
        "none": "No wrong idea; answer is correct, partial, or unclear"
      }
    }
  }
}
```
Response fields used: `answers.verdict.choice`, `answers.verdict.probabilities`, `answers.verdict.confidence`,
`answers.misconception.choice`, `answers.misconception.probabilities`.

**Decision rule (server):**
```
p = answers.verdict.probabilities
if p.correct >= 0.70                      -> "correct"
else if p.misconception >= 0.50:
    m = answers.misconception.choice
    if m != "none" and answers.misconception.probabilities[m] >= 0.40 -> "misconception" (id = m)
    else                                   -> "unclear" (ask probe)
else if p.partial >= 0.55                  -> "partial"
else                                       -> "unclear"
```
If Prism returns 422/429/503: retry once with backoff; on failure treat as "unclear" and let the student answer again.

### `/api/chat` — body `{ messages, plan, classLevel, lang }`
- Calls `sarvam-105b-conversations` with `max_tokens: 200`.
- System prompt: "You are a kind school teacher for Class {n}. Reply in {language}, mix English technical words naturally. Maximum 2 short sentences. Never lecture more than 2 sentences. If the student asks about a part of the drawing, answer only about that part. If you are not sure, say so."
- Used for: reply to a spoken doubt, probe question, "explain again", tap-to-ask, final recap.

### `/api/speech/stt` — multipart `{ audio, lang?, keyterms? }`
```
POST https://api.sarvam.ai/speech-to-text
  file=@clip.webm  model=saaras:v4  mode=transcribe  language_code=hi-IN (omit for auto)  keyterms=[...]
```
Returns `{ transcript, languageCode }`. Client fills the text box; user can edit; then sends.

### `/api/speech/tts` — body `{ text, lang, speaker? }`
```
POST https://api.sarvam.ai/text-to-speech
{ "text": "...", "language_code": "hi-IN", "speaker": "ishita", "model": "bulbul:v3", "pace": 0.95 }
```
Reject text > 2,400 chars (split or trim). Return `{ audioBase64, mime: "audio/wav" }`.

### `/api/document` — multipart file (send) and `?jobId=` (poll)
1. `POST /doc-ai/v1/job/parse` with `file`, `language`, `output_format=md`, `content_type=printed|mixed`.
2. Poll status every 3 s (max 90 s): `GET /doc-ai/v1/job/{id}/status`.
3. On completed: `GET /doc-ai/v1/job/{id}/download-url` → fetch ZIP → unzip → take Markdown.
4. Return `{ text }` (trim to ~3,000 chars or the section nearest the chosen page).
If job fails or times out: return a clear error and let the user paste text.

---

## 11. Drawing: prompt, validation, player

### System prompt (draft, server-side constant)
```
You are a patient school teacher who draws on a whiteboard for Class {class} students.
Reply in the student's chosen language: {language}. Keep English technical words as they are.
Return ONLY the JSON object that matches the schema.

Band rule for Class {class}: {band_rule}

Rules for the lesson:
- Use the step count from the band rule. One idea per step. Captions are the exact words the teacher speaks.
- Each caption: short, kind, 2 sentences at most, in {language} script, words for the band.
- If a misconception is given, the step that fixes it must say "You said ... That is not how it works."
  and show the right idea. Mark that group with data-fix="true".
- If the student was correct, confirm with one step and add one extra insight.
- Use one clear example from daily life.
- End with a final step that sums up the idea in one sentence.

Rules for the SVG:
- One <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 300"> with style fill:none.
- Wrap each step in <g data-step="N" data-caption="..."> inside the same svg.
- Allowed tags only: svg,g,path,line,polyline,polygon,rect,circle,ellipse,text,tspan,title,desc,defs,marker,use.
- Colours only: ink #1a1a19, grey #5b574f, light #9a9488, rule #d8d2c6, accent #c2412d, wash #f5dcd4, paper #fbf8f2.
- Text sizes: title 17-18, labels 13-15, small notes 11-12. No text smaller than 11.
- Max 8 text labels per step. Keep x between 12 and 308, y between 18 and 292.
- Never let two text labels overlap. Leave 6 units of space between shapes and frame edge.
- Name the main parts with id="leaf", id="sun", etc. so the student can tap them.
- Arrows: define one <marker id="arrow" ...> in <defs> and use marker-end="url(#arrow)".
- No scripts, no external links, no images, no foreignObject, no style tags.
- For a formula use plain unicode text (H2O, CO2, O2, ->, x^2, 1/2). No LaTeX.
```
For the DRAW call the user message holds: plan fields, verdict, misconception text, student's exact words,
and the validator error list (only on the retry).

### Validator (server, before returning)
1. Parse with DOMPurify (`isomorphic-dompurify` + jsdom in the route) with an allow-list equal to the prompt list.
2. Reject the string if it contains `<script`, `on*=` attributes, `javascript:`, `data:`, `http`, or `url(http`.
3. Structural checks:
   - root is `svg`, has `viewBox="0 0 320 300"` (allow 240-360 height, width 320);
   - at least 3 `g[data-step]`, numbers contiguous from 1;
   - every group has a non-empty caption (≤ 220 chars);
   - ≤ 10 `<text>` per group; each text has non-empty content;
   - coordinates inside the frame (estimate text width as 0.6 × font-size × chars, check x + width ≤ 316);
   - exactly one `data-fix="true"` when a misconception is being fixed.
4. On failure: call DeepSeek once more with `"YOUR PREVIOUS SVG FAILED: <errors>. Return the full corrected JSON."`
5. On second failure: do not show a broken board. Tell the student "My sketch failed. Here is the idea in words." and show the step captions as text. Log the error for the team.

### Player (client component)
- Render the sanitized SVG inside a `.board` div once.
- On step change: for each `g[data-step]`, set `opacity` 1 if step == current, 0 if step > current,
  and respect `data-dim` (0.25) and `data-hide` (0). CSS: `transition: opacity .3s`.
- Caption strip shows the current caption.
- Controls: Back, Next, Replay, Mute, step counter.
- Audio: on step enter, get audio (from prefetch cache or `/api/speech/tts`), play; `audio.onended` → next step.
  Prefetch the next step's audio as soon as the current step starts.
  If audio fails: advance after `600 + 55 × caption.length` ms.
  Mute: always use the timer.
- Fix step: add class `.fix` to groups with `data-fix="true"` → accent colour emphasis on the caption bar and a
  red left border; highlight the referenced part `#id` with a pulsing outline.
- Tap part: click handler on `[id]` inside `.board` → send popover question to `/api/chat` with part label text.
- Rough tag: show if `confidence == "rough"`.

---

## 12. Privacy, safety, secrets

- No login, no name, no phone, no email. State in `sessionStorage` only, cleared on "New lesson".
- Parent consent: first screen has a tick "For a student under 18: my parent/guardian knows and agrees."
  For the live venue test, collect paper consent from parents before recording any child's voice.
  Do not keep audio: forward to Saaras, drop the buffer. Do not save transcripts to a DB.
- Keys: only `SARVAM_API_KEY` in Vercel env and `.env.local` (gitignored). Never `NEXT_PUBLIC_`.
  Check `git log -p` for leaks before making the repo public.
- Rate limits on our routes: per IP, e.g. 20 calls/min; max upload 10 MB; max text 4,000 chars;
  audio ≤ 30 s (enforce on client and reject bigger files on server).
- Out-of-scope or unsafe requests: prompt says "If the topic is not a school subject, reply kindly that
  you can only help with school topics." Validator caps drawing size.

---

## 13. Linear phase plan (26 Dec 15:30 → 29 Dec 9 PM)

Start: 26 Dec, 15:30 IST. Hard deadline: 29 Dec, 9 PM. Team of 2, 4 h per person per day.
One phase at a time, in this order. Do not start a phase until the gate of the last one passes.
Times are wall-clock hours with both people working in parallel.

| Phase | What | When | Time | Person-hours | Gate (must pass to move on) |
|---|---|---|---|---|---|
| P0 | Setup + smoke call per Sarvam product | 26 Dec, 15:30–16:00 | 0.5 h | 1 | App runs locally; all 6 products answer on the key |
| P1 | Typed core loop + SVG draw, clean, validate, board player | 26 Dec, 16:00–19:30 | 3.5 h | 7 | Typed lesson: topic → board → judge → fix step → MCQ |
| P2 | Voice in (Saaras) + voice out (Bulbul) | 27 Dec, 12:00–15:00 | 3 h | 6 | One full spoken lesson; correct answer gets praise, no fake mistake |
| P3 | Class bands 1–12, 4 languages, 105B dialogue | 27 Dec, 15:00–16:00 | 1 h | 2 | Class 4 and Class 10 topics give different depth; probe path works |
| P4 | Document AI upload | 28 Dec, 12:00–13:30 | 1.5 h | 3 | One page photo/PDF becomes the lesson source; paste fallback works |
| P5 | Deploy to Vercel | 28 Dec, 13:30–14:30 | 1 h | 2 | Public link runs typed and uploaded-page lessons on laptop + phone |
| P6 | Test, tune, fix | 28 Dec, 14:30–16:00 | 1.5 h | 3 | ≥27/30 Prism agrees; 0 fake misconceptions on correct answers |
| P7 | README, demo video, submit | 29 Dec, 10:00–13:00 | 3 h | 6 | Repo public, README, video, form submitted |
| Buffer | Fixes, rehearsal, wait for the form | 29 Dec, 13:00–21:00 | — | — | Submit before 9 PM |

**Total: 15 wall-clock hours, about 30 person-hours.**
Critical path: P0 → P1 → P2 → P4 → P5 → P6 → P7. P3 sits on P2 and can move to 28 Dec
morning if P2 runs late, but P4 and P5 must not move.

### P0 — Setup (0.5 h, 26 Dec 15:30–16:00)
- Both: create the Next.js app (TypeScript, App Router), `git init`, `.gitignore`, `.env.example`,
  `.env.local` with `SARVAM_API_KEY`.
- B: write `scripts/smoke.mjs` and call all 6 products with tiny inputs (1-line chat, 1 choice question,
  1 short TTS, 1 short STT clip, 1 small page for Document AI). Write the result in a small table.
- A: folder layout (`app/`, `app/api/`, `components/`, `lib/`), check that no key is in client code.
- **Done when:** `npm run dev` opens on 127.0.0.1 and the smoke table shows 6 results.
- **If a product fails on the key:** fix it now. Do not start P1 without Prism and Document AI working.

### P1 — Typed core loop + SVG board (3.5 h, 26 Dec 16:00–19:30)
The full SVG spec (prompt, allowed tags, validator rules, player behaviour) is in §11.
SVG work in this phase, in order:
- **SVG-1 · 16:00–16:40 · Spike (both).** Generate 10 drawings with the final prompt (§14 topics).
  Score each for readable, factually right, steps make sense. Gate: 8/10 pass.
- **SVG-2 · 16:40–17:30 · Draw pipeline (B).** In `/api/lesson` mode `draw`: call DeepSeek with the
  SVG JSON schema → take the `svg` string → clean with DOMPurify (allow-list from §11) → run the
  structural validator (size, step groups, caption length, text count, frame bounds, one fix step) →
  on failure call DeepSeek once more with the error list → on second failure return caption-only fallback.
  Return `{ svg, steps, captions, fallback }`.
- **SVG-3 · 16:40–18:10 · Board player (A).** `<Board>` renders the cleaned SVG once; on step change,
  set `opacity` 1 on `g[data-step]` up to the current step; caption strip; Back/Next; step counter;
  red accent on `data-fix="true"`; rough tag. No audio yet (P2 adds Bulbul sync).
- **SVG-4 · 18:10–19:30 · Join the loop (both).** `/api/lesson` mode `plan` (no SVG, fast); `/api/judge`
  (Prism) with thresholds; `/api/chat` (105B) for the recap; typed answer box; verdict banner;
  MCQ check cards; wire plan → judge → draw → check; fix step in red.
- **Done when:** typed topic → board with 4–5 steps → typed wrong answer → fix step shown → MCQ judged → recap.
- **If fewer than 8/10 spike drawings pass:** switch flows, trees and comparisons to fixed SVG templates;
  the model writes only the captions and keeps free SVG for the 2 demo topics. Write the decision in README.

### P2 — Voice in and out (3 h, 27 Dec 12:00–15:00)
- B: `/api/speech/stt` (Saaras v4) and `/api/speech/tts` (Bulbul `v3` + `ishita`/`shubh` first; switch
  to `v4-flash` personas only after a listening test). Cache TTS by text hash. Cap text at 2,400 chars.
- A: mic recorder (≤30 s, visible counter, webm), editable transcript, big mic button; audio per step,
  prefetch next step, next step on `ended`, mute/timer fallback (600 + 55 × chars ms).
- Both: one clip and one TTS in hi, te, ta, en; measure time.
- **Done when:** one full lesson runs by voice in Hinglish; a correct answer gets praise with no fake mistake.

### P3 — Class bands, languages, 105B dialogue (1 h, 27 Dec 15:00–16:00)
- A: class picker (1–12, default 7), language picker (hi, te, ta, en), consent tick.
- B: `/api/chat` with 105B: probe question after "unclear", "explain again simpler", spoken doubt,
  recap; band rules 1–5 / 6–8 / 9–12 in the prompt; kind refusal for topics not for children.
- **Done when:** the same topic gives a simpler lesson for Class 4 and a deeper one for Class 10.

### P4 — Document AI upload (1.5 h, 28 Dec 12:00–13:30)
- B: `/api/document`: parse → poll every 3 s → download-url → unzip → Markdown, trim to ~3,000 chars.
- A: upload UI with "Reading page…" progress, source excerpt preview, paste-text fallback.
- **Done when:** one photo or PDF page becomes the lesson source; a failed job shows a clear message and the paste box.

### P5 — Deploy (1 h, 28 Dec 13:30–14:30)
- Both: Vercel project, `SARVAM_API_KEY` env var, `maxDuration` on routes, retry/backoff for 429/502.
- **Done when:** the public link runs a typed lesson and an uploaded-page lesson on laptop and phone,
  and the browser bundle has no key.

### P6 — Test, tune, fix (1.5 h, 28 Dec 14:30–16:00)
- Both: 30 labelled answers vs Prism (§14), tune thresholds/prompts; voice spot check in 4 languages;
  run the failure cases in §14; fix the top 3 bugs. Tap-to-ask and highlight only if time is left.
- **Done when:** ≥27/30 agree, 0 fake misconceptions on the 10 correct answers, done-blocker bugs closed.

### P7 — README, demo video, submit (3 h, 29 Dec 10:00–13:00)
- A: demo video ≤ 3 min. One loop shows all 6 products. Record a backup.
- B: README (problem, product map, setup, tested languages, limits, privacy, cost), `.env.example`,
  `git log -p` secret check, repo public.
- Both: submission form, feedback form, leaderboard post, final rehearsal on the live link.
- **Done when:** repo public, README complete, video uploaded, form submitted. Target 13:00, deadline 9 PM.

### Cut order if a phase runs late
1. Tap-to-ask and page highlight overlay.
2. Spoken doubts and "explain simpler" (keep the probe and recap).
3. Extra test languages (keep hi, te, ta, en — or 1 main + en for the demo).
4. Never cut: Document AI upload, the 6-product status strip, Bulbul step sync, Prism judge.

---

## 14. Test plan

**Drawing spike (hour 1 on 26 Dec): 10 drawings**
1. Plant cell 2. Water cycle 3. Demand curve 4. Simple circuit 5. 1/2 + 1/4 on a bar
6. Food chain 7. Parts of a sentence (English) 8. States of matter / change of state
9. Fractions on a number line 10. A labelled heart or digestive system (hard).
Score each: readable (no overlap, inside frame), factually right, steps make sense, good first frame.
Pass mark: 8/10 readable and correct. If below 8: use fixed SVG templates for flow, tree, compare,
and let the model only write captions; keep SVG drawings for 1–2 topics.

**Prism judge check (each day + 29 Dec)**
- 30 real explanations: 10 correct, 10 with a known misconception, 10 partial or unclear, across maths,
  physics, biology, economics, English.
- Two people label them blind first. Compare with Prism verdict. Target: ≥ 27/30 agree; and 0 false
  misconceptions on the 10 correct answers.
- Always include correct answers. If Prism names a misconception on a correct answer, raise thresholds
  and simplify the misconception descriptions.

**Voice check**
- 5 clips per language (hi, te, ta, en), each 10–20 s, mixed with English words.
- Check transcript; edit flow; measure time. Ask one native speaker per language to listen to 2 Bulbul clips.
- Report in README which languages were checked by a native speaker and which were not.

**Failure cases to test**
- STT wrong: user edits text.
- No mic permission: type.
- TTS fetch fails: timer advance, captions still readable.
- DeepSeek bad SVG twice: show caption text only.
- Prism unsure: probe question; after 2 probes, teach without naming a misconception.
- Document AI timeout: paste text.
- Empty answer, 30 s limit, 5,000-char paste, off-topic question.
- Credits low (402) / rate limit (429): friendly message "Please try again in a minute."

**Demo topics (rehearse 2)**
1. Class 7 Science: "Why do plants need sunlight?" — student says plants get food from soil.
2. Class 8 Maths or Economics: "Why does demand fall when price rises?" or "Why is 1/4 bigger than 1/8?"
Pick one per demoer; keep a third as backup.

---

## 15. Risks and what to do

| Risk | Chance | Response |
|---|---|---|
| SVG layout errors (text overlaps, shapes outside frame) | High | Small 320-wide canvas, ≤8 labels, validator, one retry, 10-drawing spike, fallback to captions in text |
| Slow drawing call (8–15 s) | Medium | Split plan (fast) from draw; ask "what do you know?" first so the board is drawn after the answer; show "Teacher is drawing…" |
| Prism invents a misconception | Medium | Thresholds 0.70/0.50/0.40, test with correct answers, "unclear" → probe, never accuse on low confidence |
| TTS/STT voice quality or script mixing | Medium | Use `transcribe` mode, show transcript for editing, write Indic in native script, test 4 languages, choose voices by listening |
| ₹100 credits run out | Medium | Short captions, no TTS on titles, cache audio, short test clips, playground for previews, budget in §9 |
| Document AI job is slow or fails on an upload | Medium | Show progress, 90 s timeout, paste-text fallback; single page only |
| Scope too large for 32 hours | High | Follow cut list; finish each day's "done when" first; no new features |
| Keys leak in public repo | Low | Server-only env; check git history; rotate key if exposed |
| Child data consent at venue | Medium | Consent tick + paper consent; no names; do not store audio |

---

## 16. Open questions for the team

1. Class range: changed from Class 6–8 to **Class 1–12, default Class 7**, with three bands
   (1–5, 6–8, 9–12) in the prompt. Confirm the band table in §4.
2. Demo language pair: one main language for the live demo (Hindi + English mix or Telugu + English)?
   We still test all four.
3. Cut list: agree to cut freehand student drawing, graphs and KaTeX from v1? Keep tap-to-ask and
   page highlight only if Day 28 morning is on schedule.
4. Keys: does the Sarvam key already have access to Prism and Document AI? (All are serverless on any key
   per docs; credits are shared. Check on the dashboard and test each with tiny calls before Hour 1.)
5. Venue testing: are children present, and do we have a parent consent form? If not, test with classmates
   and state that in the README.
6. Repo: scaffold the Next.js app in this folder now?
