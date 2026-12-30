# Status

What works, what doesn't yet, and what we're waiting for. Updated after every milestone.
The detailed plan is in [ROADMAP.md](ROADMAP.md).

**Last updated:** 30 December 2026, 19:10

## At a glance

| | Milestone | What it includes | State |
|---|---|---|---|
| M0 | Setup | Project, design system, checks | Done on this computer. Not live yet |
| M1 | Accounts | Sign up, sign in | Done on this computer. GitHub sign-in needs its keys |
| M2 | Record | Record, save, recover after a crash | Built and tested here. Needs your try with a real mic, camera and screen |
| M3 | Share | Export, upload, watch, library | Built and tested here. Completes the core product |
| | | **You test everything so far** | **Now** |
| M4 | Edit | Trim, blur, highlight, bookmarks | Next, after your test |
| M5 | After sharing | Transcript, dev handoff, expiry, password, comments | Pending |
| M6 | Launch | Landing page, demo, submission | Pending |

**Later, after submission:** AI summary, view counts, search, masks while recording, automatic blur.

## Done

- Website, API, database and file storage start together with `./dev`
- `./check` runs every check
- Sign up, sign in, sign out and the account page
- Design system: colours, type, buttons, fields, logo
- Home page with the headline and **Start recording**
- Design study in `design/light/`: a page and a 14-second film. Open `preview.html` in Chrome or Edge

## M2: Record

- [x] Choose a microphone and camera, and see that they work
- [x] Record a tab, with pause
- [ ] Record a window and a whole screen (built, needs a person to choose one)
- [x] Save to this computer every second
- [x] Recover a recording after the browser is killed: 10 of 10 in Chrome, and in Firefox
- [x] Play it back and delete it
- [x] Works in Chrome and Firefox. Edge uses the same engine as Chrome, but hasn't been tried
- [x] 10-minute recording with our tab in the background: full length, nothing missing. Sound stays within 28 ms of the picture in Chrome
- [x] Full test suite with the latest changes
- [ ] You try it with a real microphone, camera and screen

## M3: Share

- [x] Press **Share**: the video is prepared, uploaded and gets a link
- [x] Works signed out too: it asks you to sign in, and your recording waits
- [x] Close the tab half way, come back, and it carries on where it stopped
- [x] The uploaded file is identical to the prepared one
- [x] Anyone with the link, or only you. A private, deleted or wrong link all look the same
- [x] Player with speed, volume, full screen, keyboard and `?t=` links
- [x] Recordings page: rename, copy link, download, delete
- [x] Shares from Chrome and Firefox, and plays in both
- [x] A 30-minute recording without a camera: ready in 54 seconds here
- [ ] Faster preparing with a camera. One minute can take 37 seconds on this laptop
- [ ] Watched on Safari or an iPhone

## Waiting for you

| What | Needed for |
|---|---|
| Railway, Vercel and Cloudflare accounts | The live link |
| GitHub sign-in keys in `api/.env` | GitHub sign-in |
| Should your email be hidden in the session logs? | Making the repo public |

## Not tested yet

- Anything on the live internet
- Signing in with GitHub for real
- A real microphone, camera, window or whole screen
- Safari and iPhone, which need a real device
