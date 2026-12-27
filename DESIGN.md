# Design language: "Real whiteboard"

## Idea
A framed whiteboard on a classroom wall. **The teacher writes on the board. The student answers
beside it.** This rule decides where everything goes:

- Teacher's question, waiting messages, drawing and captions: on the board, in marker handwriting.
- Controls for the board: in the pen tray under it.
- Student's answer, the check question and results: in the side panel, in clear interface type.
- Sarvam product status: on the painted band at the foot of the wall.

The board and its tray are the one memorable element. Everything around them stays plain.

## Colour (tokens in `app/globals.css`)
| Token | Value | Role |
|---|---|---|
| `--wall` | `#dbe8ed` | Page background |
| `--wall-band` | `#2c6379` | Painted band (footer) |
| `--board` | `#ffffff` | Board, inputs, secondary buttons |
| `--frame`, `--tray` | `#b4c0c7`, `#cdd6db` | Aluminium frame and pen tray |
| `--ink`, `--ink-soft` | `#1c2733`, `#4d5c69` | Text, secondary text |
| `--line`, `--line-strong` | `#ccd6dc`, `#74848f` | Quiet lines, control borders |
| `--blue` | `#1a45b0` | Teacher's writing, main action, current step |
| `--red` | `#c02718` | The idea to fix, "Not quite", errors |
| `--green` | `#0c6b41` | Right answers only |

Each marker colour also has a pale `-wash` for backgrounds.

### Drawing colours
The model still draws with the fixed colours in `lib/prompts.ts`. `components/Board.module.css` maps
them to the marker colours. If a colour changes in the prompt, change the mapping too.

### Markers
| Marker | Stroke width | Use |
|---|---|---|
| Fine tip | 1.4 | Small details, helper lines |
| Bullet tip | 2.6 | Normal drawing |
| Chisel tip | 4 | The most important shape or arrow |
| Highlighter | 14 | The key word of the current step |

### The hand (`lib/wobble.ts`)
Nothing on the board is ruler-straight. `components/ink.ts` redraws every shape: lines drift and shake a little,
rings are slightly egg-shaped and overlap where they close, a stroke gets wider and darker where the hand
presses, and tints are scribbled in. Colours stay at full strength. Arrow heads and small marks stay crisp.
The same shape always gets the same wobble.

In drawings: blue is for objects, green for living things or results, orange for energy and movement,
purple for a second thing being compared, grey for notes, and red only for the idea to fix.

## The teacher
A doodle of a whiteboard marker, drawn in the same ink as everything on the board: white barrel, blue
cap coloured in with a scribble, dot eyes, a small nose, stick limbs, solid black shoes. It should look as if
the teacher drew it, so no gradients, no shine and no even outlines.

- idle: points at the board, blinks, taps a foot, fixes the cap
- talking: mouth moves, hands talk along or point at the label being said
- thinking: finger to the chin, one eyebrow up, ink dots rising
- listening: an ear pops out while the student records
- happy: jumps, cap flies off, dark glasses drop on

How it moves:
- `lib/rig.ts` gives every joint a spring, so poses flow into each other and the cap trails behind.
- It is redrawn 12 times a second, as in hand-drawn cartoons, and the line is traced in three versions that
  take turns. Do not raise the rate: smooth motion makes it look like a stock vector.
- Hands are three whole drawings (fist, pointing, open) that swap. The wrist follows the forearm.
- The lips follow the loudness of the real voice clip (`lib/mouth.ts`). The eyes follow the cursor, the
  typing, or the marker on the board. After 45 quiet seconds it nods off. A tap makes it wobble.

Funny in the face and hands, never in the lesson itself. What it says about its voice appears in a speech
bubble. Tap to hear the last line again.

### Clothes (`components/Outfit.tsx`)
- The subject picks the hat: set square and pencil, sun hat, goggles, hard hat, bucket hat, explorer's hat, visor, headphones, beret. No subject, no hat.
- The class picks what is at the neck: bow tie (1 to 5), scarf (6 to 8), tie (9 and 10), blazer (11 and 12).
- To change, the teacher turns on the spot and the new hat drops on. With reduced motion the clothes simply change.
- Hats sit inside the cap group, so they fly off with it. Keep them above y = 60, clear of the eyebrows.

## Reading settings
- **Larger text** raises the type tokens and **High contrast** darkens the colour tokens, both on `<html>` (`lib/view.ts`). Use tokens, and new parts follow by themselves.
- High contrast hides the classroom wall. Someone whose device asks for more contrast gets it from the first visit.

## Subjects
`lib/subjects.ts` holds the timetable of each class. Subject names are handwritten on the start screen and the
chosen one is ringed in red. A subject changes four things: the example doubts, the sketch, the ruling on the
board (squares, lines or dots) and the teaching rules in the prompts. With "Any subject" the plan names it.

## Notes, chat and quiz
- Example doubts are paper notes held by magnets. Only the start screen has them.
- Chat: the student's words sit right in blue; the teacher's reply sits left on white, in handwriting.
- Quiz: green marks the right answer, red the wrong pick, and the reason always follows. The teacher
  cheers only when more than half are right. No streaks, no points, no confetti.
- Score: one marker star per question. A missed one stays a dotted outline.
- Past lessons are paper notes too, up to six, kept only on this device. The student's answers are not kept.

## Type
- **Interface: Anek** (Latin, Devanagari, Telugu, Tamil). One family drawn for all four scripts.
- **Board handwriting: Kalam**, with Tenali Ramakrishna (Telugu) and Kavivanar (Tamil). Used for the
  teacher's words, the student's own words and drawing labels. Never for buttons, labels or hints.
- Sizes: 15, 17 (body), 20, 25, 32, and `--t-board` (28 to 46). Nothing in the interface is under 15px.

## Board surface
White enamel in a thin metal frame with dark corner caps, two bands of window shine and the faint smear of
rubbed-out ink. Ruling every 24px: dots, or squares and lines for some subjects. The top line reads Class,
Subject and Date, as on a school board, and stays when the board is rubbed clean. A diagram grows across the steps; it is never replaced by a new one.
The drawing is zoomed to fill the board. Each one has two arrangements: nearly square for phones and tablets, wide for laptops.

## The classroom (`components/Classroom.tsx`)
Cream wall above, washable blue-green paint below, light through a barred window that follows the time of day,
and a clock that shows the real time. The teacher stands on a low cupboard with a wooden top. Hand-drawn charts
hang beside the board on screens of 1660px and wider. Before a lesson, a barred window (sun, evening or moon, by the real
time) and a slate with the thought for the day hang above the teacher when the window is at least 1101 by 760px. A school bag
and a cricket bat stand in the side margins from 1500px. The brass bell by the clock rings when pressed and when class starts;
it is hidden at 1400px and narrower. High contrast hides all of these except the bell. The window and slate leave when the lesson begins.

## One steady frame
From 600px tall, on any width, the page fills the window and does not scroll. The board and the panel keep the same
two columns in every phase, and the header (76px, 64px on short screens) and tray (86px) have fixed heights, so the board
never changes size. Longer writing scrolls inside the board or the panel. Do not add anything that grows the frame.

Up to 900px wide the frame stacks: header, board and tray (60% of the rest, 62% on phones), then the student's side, which
scrolls. The cupboard is left out. On phones the board shows the caption only while the steps play; in every other phase the
words are in the panel, so the drawing gets the room. A phone on its side scrolls the whole page.

## The student's marks
The student draws in purple, the teacher rings the right part in green. A new stroke replaces the last one. A miss names what
was ringed and asks again; it never says only "wrong". "Choose by name instead" does the same without drawing.

## Talking freely
One switch with a dot: empty is off, green is on, red with a halo means "I hear you". The teacher stops at once when the
student speaks, and goes back to the same step after the answer.

The tray is a metal ledge: pens and eraser lie on top, buttons sit on its front. The products are on a paper label on the
cupboard, with drawers only at its sides.

## Language
The tabs in the header set the language of the whole app. Every word on screen comes from `lib/strings.ts`, never from a
component. Errors are kept as keys, not sentences. Product names stay in Latin letters.

## Buttons
Three weights, in `LessonApp.module.css`. **Blue** with a 4px edge is the one thing to do next. **Paper** with a 2px edge is a
choice. **Underlined** words are a way out. Icons come from `components/Icon.tsx` and always sit beside words. After a lesson
the other things to do are equal tiles, two in a row. Ideas to pick have an empty ring, like an answer sheet.

Inked by hand: an ink outline with uneven corners and a solid edge below. They press down when clicked. Every hover is
the same yellow highlighter swipe. The main action is coloured in with the blue marker. Links have a marker
underline. A button that cannot be used has a dashed outline and no edge.

## Cursors (`app/cursors.css`)
Drawn in the board's ink, 32px, with the tip exactly where the click lands. Arrow for the page, the teacher's glove for anything
that can be pressed (it presses down too), a blue marker for writing, the purple marker for drawing on the board, a small clock
while the teacher thinks, a red ring for a control that is off. Use the `--cur-*` tokens, never a plain keyword. A mouse click
leaves four short ink ticks (`ClickInk`); none on touch, on the open board, or with reduced motion.

## Layout
- Start: one full-width board. It asks one question; class and language sit above it.
- Lesson: board on the left, 300 to 380px panel on the right. One column under 900px, board first.
- When the phase changes on a small screen, the part that changed scrolls into view.
- The panel is the student's notebook: ruled paper, red margin, punched edge. The teacher writes on the board, the student in
  the notebook. Everything in it starts at the margin. There is only one notebook; do not put cards inside it.

## Components
- **Tray**: slightly wider than the board. It is a thin ledge when there are no controls.
- **Steps**: numbered marker strokes. Blue is seen, grey is not yet, thick is current, red is the
  step that fixes an idea. Each one can be tapped.
- **Lesson progress**: Your doubt, Your idea, The drawing, Quick check.
- **Buttons**: 48px high, 8px radius. One blue button per view.
- **Voice consent**: appears when the student first taps the microphone.
- **Products**: a name gets a check mark only after that product returned a real reply.

## Motion
In a lesson the board is the only thing that moves by itself: a marker draws each step stroke by stroke, and the
teacher's words are written in. Other transitions are 200ms and answer a tap. When the board changes, an eraser rubs the old writing off. A label grows a little as the teacher says
it. A branch outside the window sways. Extra decoration makes lessons harder
to learn from, so nothing ambient runs once a lesson starts. With reduced motion,
drawings and words appear at once.

## Sound
Made in the browser (`lib/sounds.ts`): magnet, eraser, right answer, try again, finished quiz, school bell. All are
short and quiet, and each answers an action. No background music. The Sound menu holds the teacher's
voice, slower speech, playing all steps, and classroom sounds. By default the student moves to the next
step; the Next button nudges once the voice has finished.

## Light
The wall light follows the time of day: warm morning, white noon, amber evening, even tube light at night.

## Copy
Short, kind Indian classroom English. Say what happened and what to do next. Never write "Wrong".
No marketing words, emoji or em dashes.

## Known limits
- No dark mode: the board is white.
- The interface is in English. Lesson content follows the chosen language.

## Photos on the board
- A photo is a print: white border, soft shadow, a slight tilt and one red push pin. Its credit is always visible under it.
- Labels are strips of paper on the photo, each with one arrow. Two to four labels, never more.
- Use a photo only when a child understands it at one glance. How a thing works is always a drawing.

## Phones in a lesson
- One header row: dots for the steps of the lesson, with only the current one named.
- The board keeps one size. The drawing takes what the words leave, and a long explanation is written smaller so labels stay readable.
- On short phones the date row and side hints go first. The question and the drawing never do.
