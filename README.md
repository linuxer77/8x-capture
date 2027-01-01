# 8x Capture

A browser screen recorder for developers. Show the bug, hide what's private, send a link. The original recording never leaves your computer.

**Live:** https://8x-capture.vercel.app
**Why it's built this way:** [NOTE.md](NOTE.md)

## What it does

- **Record** a tab, window or screen with your microphone and camera, up to 30 minutes. Saved on your computer every second, and recovered after a crash
- **Mark** a bug, change or decision while recording, with a note if you like. In Chrome and Edge the controls also float above other apps
- **Projects and issues:** a project is one product, with areas like Frontend and Backend, for everyone in your organization or only some people. Record a bug in it and it becomes an issue: assign it, talk about it, and complete it with a video of the fix
- **Edit** in the browser: trim, blur or black out, highlight, draw, move the camera
- **Find private details:** one button looks for emails, keys, passwords and names on your own computer and hides them, also while the page scrolls. You then show what's fine
- **Keep a copy:** download the finished video without an account, or have it saved every time you press Stop
- **Press Stop and it's shared:** the link, transcript and handoff make themselves. Turn that off to edit first
- **Share** a link that anyone can watch without an account, with an optional password and expiry. You choose whether viewers can download it
- **Hear back:** comments and reactions at a moment in the video
- **Copy text from the video:** pause, and tap any line in the picture to copy it, or drag over a part. It's read on the viewer's own device
- **Read the screen:** search for any text that was shown and jump to it. A recording without a word still becomes a plan. It's read on your computer from the shared copy, so what you hid isn't in it
- **Hand over:** a transcript, and a plan with steps that link to their moments, ready to paste into an issue or a coding agent. Both can be copied as Markdown
- **Ask the video:** a question gets a short answer with the moments it comes from, or "the video doesn't say"

## Known limits

- A recording lives in the browser until you download or share it. Clearing the browser's data deletes it
- Recording needs Chrome, Edge or Firefox on a computer. Firefox can't record a single tab or the computer's sound
- Find private details can miss things, so watch the video before you share it. A busy recording takes about 1.5 times its length on a laptop
- Nobody gets an email yet when an issue is assigned. It's at the top of their Projects page
- A box you place yourself doesn't follow a page that scrolls, and nothing hides what you say
- Preparing a video with a camera is slow: one minute can take 37 seconds on a laptop
- Transcripts stop at 60 minutes of video a month per person, and plans at 10. Questions about a video stop at 40 an hour
- Not tried on Safari or an iPhone yet
- One small server, and no automatic database backups yet

## Run it

You need Docker, Rust 1.99 or newer, Node 24 or newer, and Chrome for the browser tests.

```bash
./dev      # database, storage, API and website at http://localhost:3000
./check    # every check: secrets, Rust, website and real-browser tests
./types    # after changing the API: regenerate the website's types
```

`./dev` creates local keys in `api/.env`. That file is never committed. Transcripts need `DEEPGRAM_KEY` there, and plans need `OPENDESIGN_API_KEY`. Without them, everything else works.

## Put it online

The website is on Vercel and deploys when `main` is pushed. The API, its database and Caddy run on one AWS Lightsail server:

```bash
infra/server/setup     # once: the server, a private bucket and a key limited to it
infra/server/deploy    # every time the API changes
```

## Read more

- [STATUS.md](STATUS.md): what works, and what hasn't been tested
- [SPEC.md](SPEC.md): what it does and why
- [ARCHITECTURE.md](ARCHITECTURE.md): how it is built, with the tradeoffs
- [DESIGN.md](DESIGN.md): how it looks and behaves
- [ROADMAP.md](ROADMAP.md): the order it was built in, with what each step had to prove
- [.claude-logs/](.claude-logs): the prompts behind it

## Thanks

Finding private details uses [Flinch](https://github.com/IshekKhal/flinch) by Abhishek Khanra, under the Apache 2.0 licence. Its licence and notice are in `web/public/flinch/`.
