# Architecture

How one lesson is made, and where to find the code. For the routes, see [API.md](API.md).

- [The parts](#the-parts)
- [One lesson, state by state](#one-lesson-state-by-state)
- [Judging the student's idea](#judging-the-students-idea)
- [Making a drawing](#making-a-drawing)
- [Photos on the board](#photos-on-the-board)
- [Voice](#voice)
- [Classes, subjects and languages](#classes-subjects-and-languages)
- [What is stored, and where](#what-is-stored-and-where)
- [Where the code is](#where-the-code-is)

## The parts

The browser runs the lesson. The server holds the Sarvam key and checks everything the models return. There is no database.

| Part | Main files |
|---|---|
| The lesson, from the first screen to the notes | `components/LessonApp.tsx` |
| The board and its drawings | `components/Board.tsx`, `components/ink.ts` |
| Routes | `app/api/*/route.ts` |
| Calls to Sarvam: key, retries, time limits, errors | `lib/sarvam.ts`, `lib/model.ts` |
| Instructions for the models, and the shapes they must answer in | `lib/prompts.ts`, `lib/schemas.ts` |

## One lesson, state by state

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

1. **A fast start.** `/api/opener` puts the first question on the board while `/api/lesson` writes the full plan. An answer sent early waits for the plan.
2. **The plan** holds the key points, the common wrong ideas and the check question. A doubt that is not a school topic gets a kind refusal.
3. **The drawing** is made after the student's answer, so it can correct that exact idea.
4. **Show me on the board.** The student rings, taps or points at a part. Code knows where each part is, so no AI judges the mark (`lib/point.ts`). After two misses the teacher rings it.
5. **The check question.** A wrong answer never reveals the reason. The student can look at the board again and retry.

If a live lesson cannot start and the same doubt has been recorded, the recording opens by itself.

## Lessons in parts

A hard question in Classes 10 to 12 does not fit on one board. It becomes two to four parts, and each part is a normal lesson from board to check question. Doubts, voice, notes, the quiz and all four languages work as in any other lesson.

1. **How hard is it?** While the student answers the first question, `/api/senior/outline` ranks the question and splits it. A short or easy question, such as "What is torque?", stays one lesson. The ranking comes from the model, and a list of topics in `lib/senior/topics.ts` corrects it.
2. **Each part has one kind of board:**

| Kind | Made by | How it is checked |
|---|---|---|
| `drawing` | `/api/lesson`, with the plan of that part | The same checks as every drawing |
| `graph` | `/api/senior/part`. The model gives equations, and `lib/senior/plot.ts` plots them | Only safe maths is read, and nothing is run as code |
| `worked` | `/api/senior/part`, one line of working per step | Each line is recalculated where it can be, then the model solves the problem again without seeing the first answer |

3. **The check question** of a part comes from `/api/quiz`, which solves each question twice. After a wrong answer the teacher explains it another way and offers a new question.
4. **The next part** is drawn while the student is still on this one.
5. **After the last part** come the usual quiz, exam answer, teach-back and notes, about the whole question.

The notebook lists the parts and the symbols they share. It says when the two solutions of a working agree, and warns when they do not. A proof has no single answer to compare, so it shows neither message.

If the split fails, the student gets one normal lesson. The student can also choose "Teach it in one drawing", or "Teach it in more detail" after a normal lesson.

## Judging the student's idea

Sarvam Prism returns a probability for each verdict. `lib/judge.ts` applies these rules in order:

| Rule | Verdict |
|---|---|
| correct is 0.70 or more | `correct` |
| misconception is 0.50 or more, and one known wrong idea has 0.40 or more | `misconception`, with that idea |
| misconception is 0.50 or more, but no idea is certain | `unclear` |
| partial is 0.55 or more | `partial` |
| anything else | `unclear` |

On `unclear`, Sarvam 105B asks one more question. If it is still unclear, the lesson teaches gently and claims no mistake.

## Making a drawing

The model says **what** to draw. Our code decides **where** it goes.

1. The model returns a scene: a layout, items, links and steps, with no positions on the board. It first writes what the student must see (`must_see`), then picks a layout.
2. `lib/scene.ts` checks the scene and repairs small slips. A scene with mistakes goes back once with the reasons.
3. `lib/layout.ts` and `lib/boards.ts` place everything, once for phones and once for wide screens. `lib/ink.ts` writes the SVG.
4. `validateSvg()` checks the result.
5. The browser draws it stroke by stroke, with a small wobble so it looks hand-made (`lib/wobble.ts`).

If the scene still fails, the model draws raw SVG, which must pass the same checks. If that fails too, the lesson continues as text on the board. `DRAW_ENGINE=svg` skips the scene, for testing.

**The 15 layouts:** `labelled` (a ready figure or a sketch), `geometry`, `graph`, `numberline`, `bars`, `groups`, `place`, `timeline`, `table`, `tree`, `lines`, `compare`, `cycle`, `hub` and `flow`. Boxes joined by arrows come last, because they only show an order.

**Ready figures:** `lib/figures.ts` holds 27 textbook figures, from a plant cell to an eclipse. Their label points are fixed, so a label cannot point at the wrong part. `lib/icons.ts` finds smaller pictures by their English name.

**Maths:** `lib/mathtext.ts` turns `x^2`, `H2O` and `\frac{1}{2}` into real powers, formulas and fractions.

### Checks on every drawing

Every drawing passes `validateSvg()` ([lib/svg.ts](../lib/svg.ts)) before reaching the client:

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

## Photos on the board

For lessons about real things, a photo is pinned to the board and the teacher labels its parts.

1. While the student answers the first question, `/api/photo` asks the model whether a photo helps. It writes the searches, tags, words to avoid and the parts to point at.
2. If the ready library ([lib/photoLibrary.json](../lib/photoLibrary.json), `public/photos/`) has the right photo, it is used at once. `scripts/build-photos.mts` builds it from `scripts/photo-list.txt`.
3. If not, [lib/photoSearch.ts](../lib/photoSearch.ts) searches Wikipedia, Wikimedia Commons, Openverse, NASA (space) and iNaturalist (animals and plants). Only public domain, CC0, CC BY and CC BY-SA pictures are kept, ranked by their tags.
4. `gemma4` looks at the best five and picks one or none. Then it finds each part on the photo. A part that cannot be seen gets no label.
5. The scene may only point at those parts. The layout leaves an empty frame that passes the same checks as every drawing, and the server then hangs the photo in it. A model can never put a picture address on the board.

The credit is shown under the photo and on the saved notes.

## Voice

- **Speaking.** Bulbul reads the question, every step and the recap, and the word being said is highlighted. `lib/aloud.ts` first turns maths into everyday classroom words, such as "minus" and "square".
- **Listening.** The Speak button records up to 30 seconds. The student can correct the text before sending it.
- **Talk freely.** `lib/gate.ts` hears when the student starts and stops. The teacher stops, answers aloud and returns to the same step. Sound leaves the device only when someone is heard talking.

## Classes, subjects and languages

| Classes | Steps in a drawing | Style |
|---|---|---|
| 1 to 5 | 3 or 4 | Very simple words, with an example from home, school or play |
| 6 to 8 | 4 or 5 | Simple words, with one everyday example |
| 9 to 12 | 5 or 6 | Exact terms, with a formula or law when it helps |

`lib/bands.ts` also says what a student of each class can follow. `lib/subjects.ts` holds the subjects of each class and how each one is taught: maths starts from a problem, science from something to predict, history from an event.

| Language | Code | Board handwriting | Voice |
|---|---|---|---|
| हिंदी (default) | `hi-IN` | Kalam | `ishita_hi_edtech` |
| తెలుగు | `te-IN` | Tenali Ramakrishna | `kavitha_te_conversation` |
| தமிழ் | `ta-IN` | Kavivanar | `meenakshi_ta_narration` |
| English | `en-IN` | Kalam | `aparna_en_edtech` |

Every word on screen comes from `lib/strings.ts`. A student who mixes languages, as in *Bijli kaise banti hai?*, gets the lesson in the same style (`lib/mix.ts`).

## What is stored, and where

| What | Where | How long |
|---|---|---|
| The current lesson | The browser's session storage | Until **New lesson**, or the tab closes |
| Class, language and settings, and up to 6 past lessons without the student's answers | The browser's local storage | Until the student clears it |
| Opened lessons and the page, for use without internet | The browser's cache (`public/sw.js`) | Until the browser clears it |
| Uploaded pages and voice recordings | Server memory, only while they are sent to Sarvam | One request |
| The teacher's voice clips | Server memory | Up to 100 clips, until the server restarts |

Photo searches send a few English search words to the photo libraries, never the student's answer. The browser gets the pictures from our server, not from the libraries.

## Where the code is

```text
app/
  page.tsx, layout.tsx     The one page, and its fonts
  how-it-works/            The page that explains the app
  api/                     Routes, see API.md
components/
  LessonApp.tsx            The whole lesson
  Board.tsx                Plays a drawing step by step
  Classroom.tsx, StartWall.tsx   The room around the board
  Teacher.tsx, Outfit.tsx  The marker character and its clothes
  MicButton.tsx, useHandsFree.ts   Speaking and interrupting
  SketchPad, ExamSheet, NotesSheet   Draw from memory, exam answer, notes
lib/
  prompts.ts, schemas.ts   What the models are told, and how they must answer
  plan.ts, judge.ts        Checks a plan, decides a verdict
  scene.ts, layout.ts, boards.ts, ink.ts, svg.ts   From a scene to a safe drawing
  senior/                  Lessons in parts: ranking, parts, graphs, worked solutions
  drawing.ts               One drawing from a scene, with its checks
  figures.ts, icons.ts, pictures.json   Ready pictures
  photoSearch.ts, photoLibrary.ts, pinned.ts   Photos
  speech.ts, aloud.ts, gate.ts, mouth.ts   Voice
  bands.ts, subjects.ts, langs.ts, strings.ts   Classes, subjects, languages
  guard.ts                 Request limits
public/
  ready/                   Recorded lessons and their voice clips
  photos/                  The ready photo library
scripts/                   Recording and building tools, see DEVELOPMENT.md
tests/                     Vitest tests
```
