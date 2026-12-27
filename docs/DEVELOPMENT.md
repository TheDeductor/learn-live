# Development

- [Set up](#set-up)
- [Commands](#commands)
- [Settings](#settings)
- [Working together](#working-together)
- [Ready lessons](#ready-lessons)
- [Photos and pictures](#photos-and-pictures)
- [Putting it online](#putting-it-online)
- [When something does not work](#when-something-does-not-work)
- [What a lesson costs](#what-a-lesson-costs)
- [Known limits](#known-limits)

## Set up

You need Node.js 20.9 or newer, npm and a Sarvam AI key.

```bash
npm install
cp .env.example .env.local    # paste your key after SARVAM_API_KEY=
npm run dev                   # http://localhost:3000
```

This project uses Next.js 16, which differs from older versions. Read the guides in `node_modules/next/dist/docs/` before changing how pages or routes work.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Runs the app while you work on it |
| `npm test` | Runs the tests. They do not call paid services |
| `npm run typecheck` | Checks the types |
| `npm run lint` | Checks the code style |
| `npm run build`, then `npm run start` | Builds and runs the app as it runs online |
| `npm run smoke` | Calls all six Sarvam products once with tiny inputs. **Uses credits** |
| `npm run smoke -- prism bulbul` | The same, for only some: `docai`, `deepseek`, `sarvam105b`, `saaras`, `bulbul`, `prism` |

## Settings

They live in `.env.local`, which Git ignores. Only the first is needed.

| Name | What it does |
|---|---|
| `SARVAM_API_KEY` | The Sarvam key. Only the server reads it. Never give it a `NEXT_PUBLIC_` name |
| `DAILY_AI_CALLS` | Paid AI requests in one day, for all visitors. Default 2500 |
| `DAILY_VOICE_CLIPS` | New voice clips in one day, for all visitors. Default 4000 |
| `OPENVERSE_CLIENT_ID`, `OPENVERSE_CLIENT_SECRET` | Allow more photo searches |
| `PHOTO_CONTACT` | A web page or email that the photo libraries can use to reach you. It is sent with every search |
| `SENIOR_MODE=0` | Turns off lessons in parts for Classes 10 to 12, so every question gets one lesson |
| `DRAW_ENGINE=svg` | Makes the model draw raw SVG, for testing |
| `BULBUL_MODEL`, `BULBUL_SPEAKER` | Used only by the smoke test |

## Working together

1. Start from the latest `main`: `git switch main && git pull`.
2. Make a branch: `git switch -c short-name`. Do not push straight to `main`.
3. Before pushing, run `npm test`, `npm run typecheck`, `npm run lint` and `npm run build`.
4. Look at `git status`. `.env.local` must not be in the list: **this repository is public**.
5. Open a pull request. Say what works, what does not, and how to try it.
6. After merging, delete the branch.

If a key was ever pushed, make a new one and cancel the old one. Deleting the file is not enough, because it stays in the history.

`components/LessonApp.tsx` and `lib/prompts.ts` are large and shared. Agree on who is changing them, to avoid conflicts.

### Before you change the look or the words

- Read [DESIGN.md](../DESIGN.md).
- Put every word in `lib/strings.ts`, in all four languages.
- Check a laptop (1280 × 720) and a phone (360 × 640). Tamil has the longest words, so try it first.

## Ready lessons

Thirteen lessons are recorded with their drawings, questions and voice: four in English and three in each other language. They use no AI service, and every common wrong idea has its own drawing. A typed or spoken answer is still judged live, and so are questions to the teacher.

To record, the app must be running and `ffmpeg` must be installed. **This uses credits.**

```bash
npx tsx scripts/record-lessons.mts http://localhost:3000 en-bulb
```

| Add | To |
|---|---|
| nothing | Record only what is missing |
| `--redraw` | Keep the plan, quiz and recap, and make every drawing again |
| `--new` | Record the lesson again from the start |

Look at every recorded lesson before committing it, because the model makes mistakes. `npm run start` serves only the files that were in `public/` when it started, so restart it afterwards.

## Photos and pictures

| Command | What it does |
|---|---|
| `npx tsx scripts/build-photos.mts` | Finds the photos in `scripts/photo-list.txt` that are missing from the library |
| `npx tsx scripts/build-photos.mts moon frog` | Finds those photos again |
| `npx tsx scripts/build-pictures.mts <folder>` | Builds `lib/pictures.json` from OpenMoji |
| `npx tsx scripts/photo-key.mts "App name" you@example.com` | Asks Openverse for a key and saves it in `.env.local` |

Look at each new photo, and at where its labels point, before committing it.

## Putting it online

The live app runs on Vercel. **Merging does not update it:** someone has to deploy.

1. In the Vercel project, add `SARVAM_API_KEY`, and the Openverse settings if you use them.
2. Deploy from a clean copy of `main`, so that `.env.local` is never uploaded:
   ```bash
   npx vercel deploy --prod
   ```
3. Open the live app and take one ready lesson and one live lesson.

Keep these as they are:

- `jsdom` stays at 26.1.0. Newer versions fail on Vercel, and then every drawing fails.
- The lesson, judge and quiz routes may run for 60 seconds. Check that your Vercel plan allows it.

## When something does not work

| What you see | What to check |
|---|---|
| `MISSING_KEY` | `.env.local` has `SARVAM_API_KEY`. Restart the server after changing it |
| `NO_CREDITS` | The Sarvam account needs credits |
| `RATE_LIMIT` | Wait a minute. Do not start many lessons at once |
| The microphone does nothing | It needs `localhost` or `https`, and permission in the browser |
| The board shows only text | The drawing failed its checks twice. Ask again, or look at the server's log |
| A new file in `public/` is not found | Restart `npm run start` |
| An old version stays on screen | The installed app keeps a copy. Close every tab of it and open it again |

## What a lesson costs

About **₹2.6** for a typical lesson, or ₹3.1 with an uploaded page. About ₹2 of that is the teacher's voice. This is an estimate from the first plan ([PLAN.md](../PLAN.md), section 9), and it was not measured again after later features such as the quiz and photos. A ready lesson costs nothing until the student asks something live.

## Known limits

- **Facts:** the AI can be wrong, mostly in small details of a drawing or its labels.
- **Hard topics:** a question gets at most four parts, so a whole chapter does not fit in one lesson.
- **Worked solutions:** two solutions that agree can still both be wrong. Proofs are not solved a second time.
- **Graphs:** in lessons in parts they are plotted from equations. In a normal lesson the model gives the points, so the shape is close but not exact.
- **Languages:** native speakers have not yet checked all the Hindi, Telugu and Tamil.
- **Uploads:** Word files are not supported, and a long page is cut at 3000 characters.
- **Counts:** request limits and saved voice clips are separate on each server instance.
