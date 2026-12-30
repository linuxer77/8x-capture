# 8x Capture: roadmap

Status: M0 and M1 work on a local machine. The live deployment waits for the hosting accounts.
Related: [SPEC.md](SPEC.md), [ARCHITECTURE.md](ARCHITECTURE.md), [DESIGN.md](DESIGN.md)

## How to use this

- Each milestone ends with something that works and can be tested alone, on the **live site** once the hosting accounts exist.
- A milestone is finished only when every "Done when" line passes. Failing checks are written down, not skipped.
- Risky unknowns are tested **first** inside each milestone.
- A box is ticked only after seeing it work.

## Order and cut line

```
M0 Setup ─► M1 Accounts ──────────┐
   └──────► M2 Record + recover ──┴► M3 Upload + watch ─► M4 Library    ══ P0 complete
                    │                        │
                    ├► M5 Editor ◄───────────┤
                    ├► M6 Bookmarks          ├► M8 Expiry + password
                    │                        ├► M9 Comments
                    │                        └► M7 Transcript + captions
                    │                                  │
                    └──────────► M10 Dev handoff ◄─────┘
                                       │
                             M11 Landing + submission                   ══ Submit
                                       │
                     M12 AI summary, views, search ─► M13 Live masks ─► M14 Auto-blur
```

**If time runs short, cut in this order:** M12–M14 (already after submission), then M9 reactions, then M8 password, then M9 completely.

**Never cut:** M0–M5, or the testing part of M11. A smaller product that always works is better than a large one that sometimes does.

**Size** is relative: S is small, L is about four times S.

| | Milestone | Size | Risk |
|---|---|---|---|
| M0 | Setup and first deploy | M | medium: accounts and Rust deploy |
| M1 | Accounts | M | low |
| M2 | Record and recover | L | **high** |
| M3 | Export, upload, watch | L | medium: main steps already tested |
| M4 | Library | S | low |
| M5 | Editor | L | **high** |
| M6 | Bookmarks | S | medium: floating controls |
| M7 | Transcript and captions | M | low |
| M8 | Expiry and password | S | low |
| M9 | Comments and reactions | M | low |
| M10 | Dev handoff | M | medium: output quality |
| M11 | Landing and submission | M | low |

---

## M0. Setup and first deploy

**Needs:** your accounts (listed at the end). **Proves:** Rust on Railway works for us.

- [x] Git repository with `web/` and `api/`, and `.claude-logs/` committed
- [x] Rust API with health checks, settings and database migrations
- [x] Next.js site with fonts, colours and base components from DESIGN.md
- [x] TypeScript types generated from the API
- [ ] Private R2 bucket with CORS for our address
- [ ] Vercel and Railway deploys, with `/api` forwarded
- [x] One command that runs every check

**Done when**
- [ ] the live site shows a value read from the live database through the Rust API
- [ ] a restart of the API loses nothing on the live site
- [ ] a file goes from the live site into R2 through a signed link
- [x] no secrets in the repository or in the logs folder

**Checked locally on 30 December 2026** with PostgreSQL 18 and Garage, a real S3-compatible server standing in for R2:
- [x] the site shows a value read from the database through the Rust API
- [x] a restart of the API loses nothing
- [x] a page uploads straight to storage through a signed link
- [x] a signed link is refused for another file, and after it expires
- [x] an API, database or storage outage is reported in plain words

**Found and fixed:** allowing two addresses in one CORS rule made Garage send both in one header, which browsers reject. There is now one rule per address. Repeat this check on R2.

**Decision point:** if Rust on Railway is fighting us here, switch to TypeScript now.

## M1. Accounts

**Needs:** M0. **Covers:** P0-1.

- [x] Email and password sign-up, sign-in and sign-out
- [ ] GitHub sign-in: built, and tested against a local stand-in. Needs the real GitHub app
- [x] Sessions, rate limits, `Origin` check
- [x] Return to where you were after signing in

**Done when**
- [ ] both methods work on the live site
- [x] a signed-out session cannot be reused
- [ ] user B gets "not found" for everything belonging to user A (checked in M3, when there is something to own)
- [x] repeated wrong passwords are slowed down

**Rules chosen:** 10 tries per account and 50 per address in 15 minutes. Sessions last 30 days. An email that already has a password account is never joined to a GitHub account silently.

**Known limits:** passwords cannot be reset without an email provider, and email addresses are not verified. Someone who guesses at an account can make its owner wait up to 15 minutes to sign in again. The per-address limit trusts a header from Vercel, so it is only a second line of defence.

## M2. Record and recover

**Needs:** M0. Can be built alongside M1. **Covers:** P0-2, P0-3, P0-4.

Test first:
- [ ] recording for 10 minutes with our tab in the background
- [ ] killing Chrome and reading the data back
- [ ] opening the screen picker and floating controls from one click

Then build:
- [ ] Setup panel: devices, mic meter, camera preview, permission messages
- [ ] Record screen, mixed audio and camera, with pause and resume
- [ ] Save every second, and check free space
- [ ] Recording state, 25-minute warning, 30-minute limit
- [ ] Recovery on next visit

**Done when**
- [ ] 10 out of 10 killed recordings recover, losing 3 seconds or less
- [ ] sound and picture are within 100 ms after 10 minutes
- [ ] a pause leaves no gap
- [ ] "Stop sharing" in the browser keeps the recording
- [ ] losing the mic mid-recording does not stop it
- [ ] a refused permission gives the right message
- [ ] tried by hand with a real mic and camera

## M3. Export, upload and watch

**Needs:** M1, M2. **Covers:** P0-5, P0-6, P0-7, P1-1.

- [ ] Export to MP4 with H.264 and AAC in a worker, with real progress
- [ ] Preview image from the finished video
- [ ] Upload in parts, with retry and resume
- [ ] Server check of the finished file
- [ ] Private and "anyone with the link", with 10-minute video links
- [ ] Player: seek, speed, volume, full screen, keyboard, `?t=`
- [ ] Share page, including "still uploading" and "unavailable"

**Done when**
- [ ] a stranger can watch and seek in Chrome and Firefox
- [ ] **you have watched one on Safari or an iPhone**
- [ ] an upload cut at 50% resumes without resending finished parts
- [ ] the stored file has the same checksum as the local one
- [ ] a copied video link stops working after 10 minutes
- [ ] private, deleted and invented links look the same
- [ ] a fake MP4 is refused
- [ ] a 30-minute export finishes without crashing the tab

## M4. Library

**Needs:** M3. **Covers:** P0-8.

- [ ] List with images, details and visibility
- [ ] Rename, copy link, download, delete
- [ ] Local recordings at the top
- [ ] Empty, loading and failed states

**Done when**
- [ ] deleting removes the file from R2, checked directly
- [ ] long titles and 100 videos display properly
- [ ] everything works by keyboard

### ✅ P0 gate

- [ ] steps 1, 2, 4, 5 and 6 of the release test in SPEC.md pass on the live site

---

## M5. Editor

**Needs:** M2, M3. **Covers:** P1-2.

- [ ] Trim by dragging and by typing
- [ ] Hide masks: strong blur and solid box
- [ ] Highlight masks
- [ ] Several masks, each with its own time bar
- [ ] Camera bubble position, size and on/off
- [ ] Undo, redo, and saving edits locally
- [ ] Full export path

**Done when**
- [ ] text recognition finds none of the fake secrets in any masked frame
- [ ] a trimmed file contains no frames from outside the trim, even when its edit list is ignored
- [ ] the preview and the exported frame match at three checked moments
- [ ] the network log shows the original was never sent
- [ ] edits survive a reload and signing in
- [ ] export time for a real 5-minute recording is measured and written down

## M6. Bookmarks

**Needs:** M2, M5 (for trimming). **Covers:** P2-1.

- [ ] Floating controls with Bug, Change and Decision
- [ ] Edit, add a note, move and delete afterwards
- [ ] Markers on the shared timeline
- [ ] Fallback where floating controls are not available

**Done when**
- [ ] bookmarks land within half a second, across a pause and a trim
- [ ] they can be added while working in another window

## M7. Transcript and captions

**Needs:** M3. **Covers:** P1-3.

- [ ] Background jobs with retry
- [ ] Audio from the finished video, sent only on request, then deleted
- [ ] Transcript panel that follows playback
- [ ] Captions, and text correction
- [ ] Monthly limit

**Done when**
- [ ] a known script comes back with times within half a second
- [ ] silence gives "No speech found"
- [ ] restarting the API mid-job still finishes the job once
- [ ] words that were trimmed out are not in the transcript

## M8. Expiry and password

**Needs:** M3. **Covers:** P2-3, part of P1-6.

- [ ] Expiry choices, extend and remove
- [ ] Hourly clean-up of files and data
- [ ] Password with limited attempts

**Done when**
- [ ] with a two-minute expiry, the page, the API and a copied file link all stop on time
- [ ] the file is gone from R2 after clean-up
- [ ] title and image stay hidden before the password is entered

## M9. Comments and reactions

**Needs:** M3. **Covers:** P1-4.

- [ ] Comment at the current time, signed in or with a name
- [ ] Timeline markers and jumping
- [ ] Reactions
- [ ] Delete, turn off, rate limits

**Done when**
- [ ] two browsers can hold a conversation at 00:14
- [ ] HTML and scripts appear as plain text
- [ ] a guest cannot delete someone else's comment

## M10. Dev handoff

**Needs:** M6, M7. **Covers:** P2-2.

- [ ] Write five test walkthroughs **before** the prompt
- [ ] Structured plan with checked citations
- [ ] Shows what will be sent, then asks
- [ ] Edit, and copy as Markdown
- [ ] Monthly limit, refusals and failures handled

**Done when**
- [ ] every citation in all five plans opens the right moment
- [ ] the vague walkthrough produces open questions, not invented steps
- [ ] planted instructions have no effect
- [ ] the real cost per plan is measured and written down

## M11. Landing and submission

**Needs:** everything that will be shown. **Covers:** the four deliverables.

- [ ] Landing page showing only features that are live
- [ ] Demo recorded with 8x Capture itself
- [ ] Every page checked against the list in DESIGN.md
- [ ] README: what it is, how to run it, known limits
- [ ] Short note: what was built and why
- [ ] `.claude-logs/` checked for secrets before anything is public

**Done when**
- [ ] the full release test passes on the live site from a clean browser
- [ ] someone who has never seen it records and shares without help
- [ ] live link, repository, demo video and note are all ready to send

---

## After submission

### M12. AI summary, views and search
**Needs:** M7. Covers P1-5 and the rest of P1-6.
- [ ] Title, summary and chapters on request, never replacing your own title
- [ ] View counts without storing addresses
- [ ] Search inside transcripts that opens at the right moment

### M13. Live masks
**Needs:** M5. Covers P2-4. Starts with an experiment.
- [ ] **Done when** 10 minutes of masked recording in a background tab drops under 2% of frames, and the hidden area is not in the local file either
- [ ] If the experiment fails, stop here and write down why

### M14. Auto-blur
**Needs:** M5. Covers P2-5.
- [ ] Fix the known failures: text while scrolling, missed emails, memory use
- [ ] **Done when** it finds every fake secret in the test recordings, including while scrolling, and the user reviews each suggestion before export
- [ ] It ships as "suggestions" and never as a guarantee

---

## What I need from you

| Needed for | What |
|---|---|
| M0 | GitHub repository: public or private? |
| M0 | Vercel account |
| M0 | Railway account, Hobby plan ($5 a month) |
| M0 | Cloudflare account with R2 switched on (may ask for a card) |
| M1 | A GitHub sign-in app (I will give the exact settings) |
| M3 | Safari or an iPhone for a two-minute check |
| M7 | Groq API key |
| M10 | Claude API key with a small spending limit |

Keys go straight into Railway or a local `.env` file. **Do not paste them into the chat:** this session is being logged for the repository.
