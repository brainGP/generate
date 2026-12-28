# Contour

Insert any image and learn to draw exactly that image, step by step.

There is no external AI service. The app finds the lines, shapes and shadows in the picture itself, on your own server and in the browser.

## What it does

- **Any picture.** Choose, drop, paste or photograph it. Rotate, mirror, brighten, frame one part, and choose how much detail to draw.
- **Three ways to learn.** *Big to small* (shapes, outline, detail, shadow), *Square by square* (the grid method), or *Light and dark* (shadow shapes first). Each one teaches the same measured lines.
- **Every clear border.** A second pass looks for borders the first one missed, such as petals of nearly the same colour, and adds them to the lesson.
- **Part by part.** Every step is split into small areas with directions measured from your picture: where to put the pencil, which way to go, how the line bends.
- **The right pencil.** Each part says which grade to use (2H to 6B), how to hold it and how hard to press.
- **Help that fades.** *Trace* the line, then use only its *Marks*, then just *Look*.
- **Feedback.** Check compares your lines with the photo, shows what is missing, and the last page names what to practise.
- **Practice.** Seven short exercises at `/practice`, starting with your weakest step.
- **English and Mongolian.** Every text, including the measured directions.
- **Your lessons on every device.** A private code opens them elsewhere. No email, no password.
- **Gallery.** Lessons are private. Sharing is a choice, and shared pictures are checked first.

## Run it

Needs Node 22 or newer.

```bash
npm install
npm run dev
```

Open http://localhost:3000. Without a database, lessons are kept in `.data/`.

## Publish on Vercel

1. Import this repository. The defaults are right.
2. Add environment variables:

| Name | Needed | What it is |
| --- | --- | --- |
| `MONGODB_URI` or `DATABASE_URL` | yes | Your MongoDB address (`mongodb+srv://...`). Either name works. |
| `ADMIN_KEY` | for the gallery | A long random value, at least 16 characters. You sign in with it at `/review` to approve shared pictures. Without it, nothing shared becomes public. |
| `REVIEWERS` | no | More reviewers, as `Name:key, Name:key`. Every decision is logged with a name and can be undone. |
| `KEEP_DAYS` | no | Private lessons are deleted this many days after they were last opened. Default 90, four times as long with a private code, 0 keeps them for ever. |
| `MONGODB_DB` | no | Database name, if it is not in the address. |
| `RATE_SALT` | recommended | A long random value. Visitor addresses are turned into daily one-way codes with it for the limits. |
| `SITE_URL` | with a custom domain | The public address, such as `https://contour.example`. Share previews, the sitemap and robots.txt use it. Vercel's production domain is used when it is empty. |
| `CONTACT_EMAIL` | recommended | Shown on `/privacy` so visitors can ask about their data or a picture. |

3. In MongoDB Atlas, open **Network Access** and allow Vercel to connect. Vercel has no fixed addresses by default, so this usually means `0.0.0.0/0` with a strong password and a database user limited to this one database.

Without a database the app still works on Vercel, but a lesson only lives in the open tab. Collections and indexes are created on first use. Daily limits per visitor can be changed, see `.env.example`.

## Before going live

- **Checks on every change.** `.github/workflows/ci.yml` runs the typecheck, the tests and a production build on every pushed branch. In GitHub, *Settings, Branches*, you can require it to pass before merging.
- **Settings check.** When the server starts it writes a `[config]` warning to the logs for each missing or weak setting (no database, no `ADMIN_KEY`, no `RATE_SALT`, a limit that is not a number). Look for them in Vercel under *Logs*.
- **Errors.** Every server error is logged as one line of JSON with a `digest`. The same code is shown to the visitor on the error page, so a report can be matched to its log line.
- **Health check.** `GET /api/health` answers 200 when lessons can be saved and 503 when the database cannot be reached. Point an uptime monitor at it.
- **Search and sharing.** `robots.txt`, `sitemap.xml`, a web app manifest and a share picture are made by the app. Previews ask search engines to stay away; only the production deployment is open to them.
- **Privacy.** `/privacy` says what is kept and for how long, using the real `KEEP_DAYS`. It is linked from the footer. Change it together with the code.
- **Security headers.** A content policy, HTTPS only (HSTS), no framing, no cross-window access, and no camera data in uploads.

## Example lessons

`npm run examples` renders original still lifes (fruit, cups, bottles, books and more, in many arrangements, colours and lights) and turns each into a full lesson with the same code that handles an upload. They appear in the gallery with an **Example** tag and are never presented as something a visitor shared.

```bash
npm run examples -- --preview 12            # writes 12 pictures to .data/examples to look at first
npm run examples -- --count 240             # adds examples 1 to 240 to the local folder
MONGODB_URI=... npm run examples -- --count 240 --yes   # the same into the live database
npm run examples -- --remove --yes          # takes every example out again
```

The same number always gives the same picture and id, so running it twice adds nothing twice. Rendering is slow, from several seconds to about a minute per example depending on the computer, so 240 can take an hour or more. `--fast` makes smaller pictures quicker.

## Help, the helper and search engines

- `lib/help/data.ts` holds about 80 questions and answers in English and Mongolian. They are shown on `/help`, five of them on the home page, and in `/llms.txt`.
- The **Ask** button opens a small helper that searches those answers (BM25 ranking with typo tolerance, no AI model, nothing leaves the browser). It says when it is not sure.
- Pages carry schema.org data: the site and app on the home page, the questions on `/help` and the home page, and each built-in or example lesson as a how-to with its seven steps. Link previews show the lesson's own picture.
- Change an answer together with the code it describes. `tests/help.test.ts` checks that every entry has both languages and that common questions find the right answer.

## Who can see a picture

- Private by default. Only the browser that inserted it can open it.
- To be shared, a picture must pass an automatic check for nudity and faces. If the check cannot run, the picture stays private.
- Then a person approves it at `/review`. On Vercel this is always required.
- Three visitor reports take a picture out of the gallery and back to `/review`.
- Location and camera data are removed from every upload.
- A private code is shown once and only its hash is stored, so a lost code cannot be recovered.

Automatic checks make mistakes. That is why a person has the last word.

## Picture quality

The browser scales a picture to at most 1280 pixels and sends it without loss when it fits in one request (Vercel allows 4.5 MB). The lines are found in exactly those pixels. It is then stored without loss up to `LOSSLESS_KB` (700), and as high-quality WebP above that, because large photos would fill a small database quickly.

## How it works

| Folder | What is in it |
| --- | --- |
| `lib/engine` | Picture to lines: colour in Lab, flow-guided line drawing, joining, silhouettes, hatching, scoring. No dependencies, the same code runs on the server and in the browser preview. |
| `lib/coach` | Lines to words: measured directions, pencil advice, the three methods. |
| `lib/vision` | Small local models: main subject, faces, nudity. |
| `lib/store` | MongoDB, or files for local work. |
| `lib/i18n` | The two languages. English text is the key; a test fails when a translation is missing. |
| `lib/practice` | The exercises and how they are judged. |
| `components/insert`, `studio`, `practice`, `gallery` | The screens. |

```bash
npm test             # MONGO_TEST_URL=mongodb://... also tests the database
npm run typecheck
npm run build
npx tsx scripts/recall.ts photo.jpg   # how many strong borders have a line
```

Sources behind the method: Kang, Lee and Chui, *Coherent Line Drawing* (2007); Iarussi, Bousseau and Tsandilas, [*The Drawing Assistant*](https://hal.archives-ouvertes.fr/hal-00840853) (2013); Hennessey et al., [*How2Sketch*](https://arxiv.org/abs/1607.07980).

## Credits

Models in `models/`, with licences in `models/licenses/`: U²-Net small (Apache-2.0), BlazeFace (via @vladmandic/human, MIT), NSFWJS MobileNet (MIT). The example still lifes were rendered for this project by `scripts/render-samples.mjs`.
