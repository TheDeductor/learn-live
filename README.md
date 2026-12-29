# Cap Off

**A teacher who asks before explaining.** For Indian school students in Classes 1 to 12, in Hindi, Telugu, Tamil and English.

A stuck student usually has a wrong idea, and a longer explanation does not remove it. Cap Off asks what the student already thinks, finds the wrong idea, then draws and speaks the lesson that fixes it.

**[Open the live app](https://learn-live-one.vercel.app)** · [Demo script](DEMO.md) · [Video script](VIDEO.md) · [How it works, in one page](https://learn-live-one.vercel.app/how-it-works)

![A lesson on how a bulb lights up. The red line on the board corrects the student's idea, and the notebook shows a spoken question with the teacher's answer.](docs/images/lesson.jpg)

Built for the **Sarvam Year-End Hackathon**, track *Learn a New Skill*.

## Try it in one minute

1. Open the [live app](https://learn-live-one.vercel.app) and choose **English**.
2. Tap **Ready lessons**, then **How does a bulb light up?**
3. Pick a wrong idea: *The current gets used up by the bulb, so less current returns to the cell.*
4. Press **Next** through the drawing. The red step corrects that idea.
5. Ring the part the teacher asks for, then answer the check question.

Ready lessons are recorded, so this works even when the AI services are slow.

## What happens in a lesson

| Step | What the student does | What the teacher does |
|---|---|---|
| **Your doubt** | Types it, says it, or photographs a textbook page | Starts from a problem, an experiment or a story |
| **Your idea** | Says what they already think | Compares it with common wrong ideas. If unsure, asks once more instead of guessing |
| **The drawing** | Watches, can interrupt by speaking, and can ask for a clearer drawing | Draws and speaks each step. A red step fixes the wrong idea |
| **Quick check** | Rings a part on the board and answers a question | Says why the answer is right, or goes back to the board |

After the lesson, the student can take a quiz, teach the idea back, draw it from memory, hear it told through cricket, cooking or a train, or save the notes as a picture. Classes 9 to 12 can also write a 3-mark exam answer and have it marked.

**Hard questions in Classes 10 to 12** are taught in two to four parts, each with its own drawing and check question. Graphs are plotted from their equations, and a worked solution is solved a second time before the student is told that both answers agree. See [Lessons in parts](docs/ARCHITECTURE.md#lessons-in-parts).

| | |
|---|---|
| ![The first screen: a whiteboard asking "What do you want to understand?"](docs/images/start.jpg) | ![The same screen in Telugu](docs/images/telugu.jpg) |
| The first screen, in a classroom that follows the time of day | Every word follows the chosen language |

![A photo of the Great Bath of Mohenjo-daro pinned to the board, with its steps and sunken tank labelled](docs/images/photo.jpg)

Real things get a real photo from an open library, with its labels and credit on the board. How something works gets a drawing.

<sub>Photo in this picture: [Aakashaliraza, Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Great_Bath,_Mohenjo-daro_20160806_JYN-03.jpg), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), cropped, with labels added.</sub>

## Where each Sarvam product works

| Product | Its job in the lesson |
|---|---|
| **Document AI** | Reads a photo or PDF of a textbook page |
| **DeepSeek V4.1 Flash** | Writes the lesson, the drawing, the questions and the marking |
| **Sarvam Prism** | Decides whether the student is right, partly right, or holds a known wrong idea |
| **Sarvam 105B** | Talks with the student: answers doubts, asks one more question, writes the recap |
| **Saaras v4** | Turns the student's speech into text |
| **Bulbul v4 Flash** | Speaks as the teacher in four languages |

The label at the foot of the page ticks a product only after it has really replied. Photo checks also use `gemma4` through the same API.

## Why a student can trust it

- **It does not invent mistakes.** When Prism is unsure, the teacher asks instead of accusing.
- **The AI describes a drawing, and our code draws it.** Code places every part, checks for overlaps and removes anything unsafe.
- **Questions are solved twice.** A second pass answers each quiz question without seeing the marked answer. If the two disagree, the question is dropped.
- **Nothing personal is stored on a server.** There are no accounts and no database. Past lessons stay on the student's device.

The AI can still get a fact wrong. See [known limits](docs/DEVELOPMENT.md#known-limits).

## Run it on your computer

You need Node.js 20.9 or newer and a [Sarvam AI](https://www.sarvam.ai) API key.

```bash
git clone https://github.com/TheDeductor/learn-live.git
cd learn-live
npm install
cp .env.example .env.local    # then paste your key after SARVAM_API_KEY=
npm run dev
```

Open <http://localhost:3000>. Never commit `.env.local`, and never give the key a `NEXT_PUBLIC_` name.

## Documents

| Read this | To learn |
|---|---|
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | How a lesson, a drawing and a photo are made, and where the code is |
| [docs/API.md](docs/API.md) | Every route: what it takes, what it returns, its limits |
| [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md) | Commands, settings, recording lessons, deploying, working together |
| [DESIGN.md](DESIGN.md) | The look, the teacher character, and the writing rules |
| [DEMO.md](DEMO.md) | A 3 minute demo, and what to do if something fails |
| [PLAN.md](PLAN.md) | The first plan, kept as a record |

Built with Next.js 16, React 19 and TypeScript.

## Credits

- **Pictures:** many board pictures are adapted from [OpenMoji](https://openmoji.org) 15.1.0, licensed [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Lines became marker strokes and colours became light tints. The adapted pictures in `lib/pictures.json` are shared under the same licence.
- **Photos:** each photo in the app names its photographer, licence and source. The ready ones are listed in [lib/photoLibrary.json](lib/photoLibrary.json). They were made smaller, and are cropped on the board.
