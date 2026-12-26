# Design language — "Notebook and red pen"

## Purpose and feel
AI Whiteboard Teacher is a classroom notebook for Indian school students (Class 1–12).
A student says a doubt. The teacher answers by drawing on a page, step by step, and speaking
in the student's language. The product should feel like a kind teacher's notebook: warm paper,
soft blue-black pen ink, a red pen for one correction, and a yellow highlighter for the key line.
Not formal, not corporate, not "AI dashboard".

Visual direction: a calm sage desk, a cream notebook sheet, handwritten type, soft edges, one
gentle shadow under the sheet. Everything is drawn from the classroom setting.

## Type
All fonts load through `next/font/google` and are self-hosted at build time.

| Token | Font | Role | Notes |
|---|---|---|---|
| `--font-display` | Caveat (Latin) | Big headings, board empty states, "Yes, that's right!" | Falls back to Kalam for Devanagari. Used at 30px and up. Weight 600–700. |
| `--font-hand` | Kalam (Latin + Devanagari) | All UI text, captions, teacher speech, inputs, buttons | Weights 400 and 700. Size 15px minimum. |
| `--font-telugu` | Tenali Ramakrishna (Telugu + Latin) | Telugu glyph fallback | Handwriting feel, soft strokes. |
| `--font-tamil` | Kavivanar (Tamil) | Tamil glyph fallback | Handwriting feel. |

Stacks:
- `--font-display-stack: var(--font-display), var(--font-hand), var(--font-telugu), var(--font-tamil), cursive;`
- `--font-hand-stack: var(--font-hand), var(--font-telugu), var(--font-tamil), system-ui, sans-serif;`

The browser picks fonts by glyph, so Latin uses Caveat/Kalam, Hindi uses Kalam, Telugu uses
Tenali Ramakrishna, and Tamil uses Kavivanar. Inside the drawn SVG, CSS sets the text to the hand stack.

Rules: no italics, no all-caps body text, no letter-spacing on body text, line height 1.45–1.55.

## Colour (all tokens live in `app/globals.css`)

| Token | Value | Role |
|---|---|---|
| `--desk` | `#e5eae0` | Page background (classroom desk, sage) |
| `--desk-edge` | `#cfd9c7` | Desk depth for hovers on secondary controls only |
| `--paper` | `#fbf7ec` | Notebook sheets (board, teacher panel, inputs) |
| `--paper-deep` | `#f4ecd9` | Quiet fill: caption strip, disabled controls |
| `--ink` | `#22303c` | Primary text, primary button fill, strokes |
| `--ink-deep` | `#18242f` | Hover fill of the primary button only |
| `--ink-soft` | `#55616c` | Secondary text, labels, secondary borders |
| `--rule` | `#d8cfbb` | Borders, ruled lines on the board page |
| `--rule-soft` | `#ebe3d2` | Ruled lines inside the board SVG area |
| `--pen-red` | `#b8362a` | One fix step, wrong-answer heading, error text |
| `--pen-red-wash` | `#f8e3dc` | Background behind the misconception quote only |
| `--pen-green` | `#2c6e4a` | Correct-answer heading, used tag check mark |
| `--pen-green-wash` | `#e4f0e7` | Background of the recap strip |
| `--pen-blue` | `#2b5a8a` | Links (if any), secondary focus |
| `--highlighter` | `#f6dc76` | Marker highlight on the current step label or selected option |
| `--highlighter-soft` | `#fbf1cf` | Hover fill of MCQ options, current step tag |
| `--focus` | `#1f4f82` | 2px focus ring on everything interactive |

Contrast: ink on paper ≈ 12:1; ink-soft on paper ≈ 6.4:1; pen-red on paper ≈ 4.9:1; ink-soft on
desk ≈ 5.6:1. Never put body text on the highlighter without ink colour.

Documented deliberate choices (anti-slop review):
- **Cream paper (`--paper`)** is kept on purpose. The whole product is a notebook page and a
  whiteboard drawing. The palette is designed as a full system (sage desk, ink, red pen, highlighter),
  not a default beige page. The page background itself is sage, not cream.
- **Ruled lines** appear only inside the board canvas, as the surface where the drawing lives.
  They are not a decorative page background.
- **Two handwriting fonts** (Caveat + Kalam) are the product voice: a teacher writing on a board.
  Body text stays Kalam 17px or larger so it stays readable.
- **Indic fallbacks** (Tenali Ramakrishna, Kavivanar) are not exact handwriting faces. They are the
  closest soft Google fonts for Telugu and Tamil and are declared here as a known limit.

## Type scale
| Token | Size | Use |
|---|---|---|
| `--t-xs` | 13px | Tags, step counter, helper labels |
| `--t-sm` | 15px | Secondary labels, hints |
| `--t-base` | 17px | Body, inputs, buttons, captions |
| `--t-lg` | 20px | Captions, teacher question, MCQ options |
| `--t-xl` | 24px | Panel headings |
| `--t-2xl` | 30px | Result headings |
| `--t-3xl` | 38px | Board empty-state display |
| `--t-4xl` | 46px | Brand / start display |

Caveat reads visually smaller, so display sizes are larger. Hierarchy uses size, weight and space.

## Space, radius, elevation
- Space scale: 4, 8, 12, 16, 24, 32, 48, 64 (`--space-1` … `--space-8`).
- Radius scale: `--r-sm: 8px` (inputs, buttons), `--r-md: 12px` (MCQ options), `--r-lg: 18px` (sheets),
  `--r-pill: 999px` (status tags only).
- Elevation: one level, `--shadow-sheet` (soft diffuse shadow under paper sheets). No hard offset
  shadows. Controls have no shadow; they use border or fill.
- Borders: 1px or 1.5px `--rule` / `--ink-soft`. No thick coloured side stripes.

## Layout
- Max width 1200px, page padding 24px (16px on small screens).
- Header: brand left, class and language selects right. Wraps on narrow screens.
- Product strip: one line of six small tags under the header. Scrolls sideways on narrow screens with
  inline padding on both ends.
- Main grid: 1.15fr board sheet / 0.85fr teacher sheet. One column under 900px, board first.
- Board sheet holds the notebook page, caption strip and step controls. The teacher sheet changes
  with the lesson phase.
- Breakpoints: 900px (two columns → one), 560px (compact header, full-width controls).

## Components
- **Sheet**: paper background, 1px rule border, 18px radius, one soft shadow. Two sheets max per view.
  No cards inside sheets; use spacing and dividers instead.
- **Buttons**: Kalam 700, 17px, min height 44px, radius 8px, padding 10px 18px.
  Primary: ink fill, paper text. Secondary: paper fill, 1.5px ink-soft border, ink text.
  Hover: darken fill or use `--paper-deep`. Disabled: 50% opacity, no pointer.
- **Inputs**: paper background, 1.5px rule border, radius 8px, 17px Kalam, padding 12px 14px.
  Focus ring 2px `--focus`, 2px offset.
- **MCQ options**: full-width buttons, paper background, 1.5px rule border, radius 12px, 20px Kalam.
  Hover: `--highlighter-soft`. Focus ring. No letter tiles.
- **Status tags** (products): small pill, 13px Kalam 700. Idle: paper-deep fill, ink-soft text,
  rule border. Used: pen-green-wash fill, pen-green text and a small check mark. The strip is a real
  status of the current lesson: a tag lights only after that Sarvam product returned a reply.
- **Board page**: paper sheet with faint horizontal rules (32px apart) inside the SVG area only.
  SVG text uses the hand stack. Current step is full ink; earlier steps stay unless `data-dim="true"`
  (25% opacity) or `data-hide="true"`; future steps are hidden until their turn.
- **Caption strip**: paper-deep rounded box under the board with "Teacher says" label (13px) and the
  current caption in 20px Kalam. `aria-live="polite"`.
- **Result heading**: display font 30–38px. Correct: pen-green. Wrong: pen-red. Never the word "Wrong"
  in a heading; use "Not quite." kind words only.

## Motion
- Step reveal and hover: 220ms, `cubic-bezier(.2, .6, .2, 1)`. No bounce, no loop, no pulsing dots.
- Loading text is static with `aria-live="polite"`. No spinners.
- `prefers-reduced-motion: reduce`: transitions become instant.

## Copy
Simple, kind, short sentences. Indian classroom English for UI; teacher speech follows the chosen
language. No marketing words, no em dashes, no emoji, no jokes at the student's cost.

## Known limits
- No dark mode. The product is a paper notebook; dark mode would break the metaphor.
- Handwriting fonts can be slower to read for long text. Body copy stays short and 17px or larger.
