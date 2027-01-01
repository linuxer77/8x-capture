# 8x Capture: roadmap

Status: M0 to M3 work on a local machine, which completes the core product. The live deployment waits for the hosting accounts.
Related: [SPEC.md](SPEC.md), [ARCHITECTURE.md](ARCHITECTURE.md), [DESIGN.md](DESIGN.md)

## How to use this

- Each milestone ends with something that works and can be tested alone, on the **live site** once the hosting accounts exist.
- A milestone is finished only when every "Done when" line passes. Failing checks are written down, not skipped.
- Risky unknowns are tested **first** inside each milestone.
- A box is ticked only after seeing it work.

## Order and cut line

```
M0 Setup ─► M1 Accounts ─► M2 Record ─► M3 Share      ══ core product complete (P0), you test it
                                           │
                                           ▼
                                        M4 Edit ─► M5 After sharing ─► M6 Launch      ══ submit
```

M3 to M5 have several parts. **Each part is still built, tested and committed by itself**, in the order written.

**If time runs short, cut in this order**, all from M5: reactions, then password, then comments.

**Never cut:** M0 to M3, the editor, or the testing part of M6. A smaller product that always works is better than a large one that sometimes does.

**Size** is relative: S is small, L is about four times S.

| | Milestone | What it includes | Size | Risk |
|---|---|---|---|---|
| M0 | Setup | Project, checks, first deploy | M | medium: accounts and Rust deploy |
| M1 | Accounts | Sign up, sign in | M | low |
| M2 | Record | Record, save, recover | L | **high** |
| M3 | Share | Export, upload, watch, library | L | medium: main steps already tested |
| M4 | Edit | Trim, blur, highlight, bookmarks | L | **high** |
| M5 | After sharing | Transcript, dev handoff, expiry, password, comments | L | medium: quality of the plans |
| M6 | Launch | Landing page, demo, submission | M | low |

---

## M0. Setup and first deploy

**Needs:** your accounts (listed at the end). **Proves:** Rust on our own server works for us.

- [x] Git repository with `web/` and `api/`, and `.claude-logs/` committed
- [x] Rust API with health checks, settings and database migrations
- [x] Next.js site with fonts, colours and base components from DESIGN.md
- [x] TypeScript types generated from the API
- [ ] Private bucket with CORS for our address
- [ ] Vercel and Lightsail deploys, with `/api` forwarded
- [x] One command that runs every check

**Done when**
- [ ] the live site shows a value read from the live database through the Rust API
- [ ] a restart of the API loses nothing on the live site
- [ ] a file goes from the live site into storage through a signed link
- [x] no secrets in the repository or in the logs folder

**Checked locally on 30 December 2026** with PostgreSQL 18 and Garage, a real S3-compatible server standing in for R2:
- [x] the site shows a value read from the database through the Rust API
- [x] a restart of the API loses nothing
- [x] a page uploads straight to storage through a signed link
- [x] a signed link is refused for another file, and after it expires
- [x] an API, database or storage outage is reported in plain words

**Found and fixed:** allowing two addresses in one CORS rule made Garage send both in one header, which browsers reject. There is now one rule per address. Repeat this check on R2.


## M1. Accounts

**Needs:** M0. **Covers:** P0-1.

- [x] Email and password sign-up, sign-in and sign-out
- [ ] GitHub sign-in: built, and tested against a local stand-in. Needs the real GitHub app
- [x] Sessions, rate limits, `Origin` check
- [x] Return to where you were after signing in

**Done when**
- [ ] both methods work on the live site
- [x] a signed-out session cannot be reused
- [x] user B gets "not found" for everything belonging to user A
- [x] repeated wrong passwords are slowed down

**Rules chosen:** 10 tries per account and 50 per address in 15 minutes. Sessions last 30 days. An email that already has a password account is never joined to a GitHub account silently.

**Known limits:** passwords cannot be reset without an email provider, and email addresses are not verified. Someone who guesses at an account can make its owner wait up to 15 minutes to sign in again. The per-address limit trusts a header from Vercel, so it is only a second line of defence.

## M2. Record and recover

**Needs:** M0. Can be built alongside M1. **Covers:** P0-2, P0-3, P0-4.

Test first:
- [x] recording for 10 minutes with our tab in the background
- [x] killing Chrome and reading the data back
- [x] opening the screen picker and floating controls from one click

Then build:
- [x] Setup panel: devices, mic meter, camera preview, permission messages
- [x] Record screen, mixed audio and camera, with pause and resume
- [x] Save every second, and check free space
- [x] Recording state, 25-minute warning, 30-minute limit
- [x] Firefox, as well as Chrome and Edge
- [x] Recovery on next visit

**Done when**
- [x] 10 out of 10 killed recordings recover, losing 3 seconds or less
- [x] sound and picture are within 100 ms after 10 minutes (Chrome: worst 28 ms. Not measured in Firefox)
- [x] a pause leaves no gap
- [x] "Stop sharing" in the browser keeps the recording
- [x] losing the mic mid-recording does not stop it
- [x] a refused permission gives the right message
- [ ] tried by hand with a real mic and camera

**Tested with stand-ins:** Chrome's fake mic and camera, an unplugged mic and a full disk that the test pretends, and closing the recorded tab in place of pressing "Stop sharing". Killed recordings lost under 1 second each.

**Firefox** records too, tested in the real browser with a stand-in for the screen. It shares a window or a screen, not a single tab.

**Not tested yet:** recording a window or a whole screen, a laptop going to sleep, and the real screen picker with the floating controls open.

## M3. Share

**Needs:** M1, M2. **Covers:** P0-5, P0-6, P0-7, P0-8, P1-1.

### Export, upload and watch

- [x] Export to MP4 with H.264 and AAC in a worker, with real progress
- [x] Preview image from the finished video
- [x] Upload in parts, with retry and resume
- [x] Server check of the finished file
- [x] Private and "anyone with the link", with 10-minute video links
- [x] Player: seek, speed, volume, full screen, keyboard, `?t=`
- [x] Share page, including "still uploading" and "unavailable"

**Done when**
- [x] a stranger can watch and seek in Chrome and Firefox
- [ ] **you have watched one on Safari or an iPhone**
- [x] an upload cut at 50% resumes without resending finished parts
- [x] the stored file has the same checksum as the local one
- [x] a copied video link stops working after 10 minutes (waited it out on Garage. Repeat on R2)
- [x] private, deleted and invented links look the same
- [x] a fake MP4 is refused
- [x] a 30-minute export finishes without crashing the tab

### Library

- [x] List with images, details and visibility
- [x] Rename, copy link, download, delete
- [x] Local recordings at the top
- [x] Download a recording without sharing it, or save a file on every Stop
- [x] The owner decides whether viewers can download
- [x] Empty, loading and failed states

**Done when**
- [x] deleting removes the file from storage, checked directly on Garage. Repeat on R2
- [x] long titles and a full account display properly. The limit is 25 videos, so that is what was checked
- [x] the player, share page and speed menu work by keyboard

**Limits chosen:** 25 videos, 2 GB in total and 30 minutes each, per account.

**Found and fixed while testing:** a `?t=` start was ignored when the video loaded before the page did. Cancelling left a second copy of the video on the disk. Default titles said "today", which stops being true tomorrow.

**Known limit:** preparing a video with a camera is slow without hardware encoding. On this laptop, one minute took 37 seconds at worst.

**Sound and picture** in the exported copy stay within 28 ms over 10 minutes, the same as the original, and within 17 ms with a camera (40 seconds measured).

**Not tested yet:** Safari, iPhone and R2 itself.

### ✅ P0 gate

- [ ] steps 1, 2, 4, 5 and 6 of the release test in SPEC.md pass on the live site

---

## M4. Edit

**Needs:** M2, M3. **Covers:** P1-2, P2-1.

### Editor

- [x] Trim by dragging and by typing
- [x] Hide masks: strong blur and solid box
- [x] Highlight masks
- [x] Several masks, each with its own time bar
- [x] Camera bubble position, size and on/off
- [x] Undo, redo, and saving edits locally
- [x] Full export path

**Done when**
- [x] text recognition finds none of the fake secrets in any masked frame
- [x] a trimmed file contains no frames from outside the trim, even when its edit list is ignored
- [x] the preview and the exported frame match at three checked moments
- [x] the network log shows the original was never sent
- [x] edits survive a reload and signing in
- [x] export time for a real 5-minute recording is measured and written down: ready to watch in 2 min 59 s (1080p with a blur, no graphics help). The limit in SPEC.md is 4 minutes

### Bookmarks

- [x] Floating controls with Bug, Change and Decision
- [x] Edit, add a note, move and delete afterwards
- [x] Markers on the shared timeline
- [x] Fallback where floating controls are not available
- [x] Draw on any frame in the editor: pen, arrow and box
- [x] Firefox opens no window by itself: the controls are at the bottom of the page, with a button that moves them into one

**Done when**
- [x] bookmarks land within half a second, across a pause and a trim
- [ ] they can be added while working in another window (built and tested in the floating window; needs a person to try it over another app)

**Checked in a real browser on 30 December 2026:**
- [x] text recognition reads the fake password in the original, and nothing in any of the 150 shared frames, with both blur and solid box
- [x] the cut parts were red with a high beep. No red frame and no beep is left, even ignoring the edit list
- [x] preview and shared file differ by less than 1 in 255 at three moments
- [x] bookmarks land within 0.2 seconds, after a pause and a trim
- [x] only one file is ever sent, and it's the edited one
- [x] the same editing and sharing works in Firefox
- [x] 40 bookmarks, 6 masks, a tall video, a one-second recording and a phone-width window

**Known limit:** boxes don't follow things that move. The editor says so.

## M5. After sharing

**Needs:** M3, M4. **Covers:** P1-3, P1-4, P2-2, P2-3, part of P1-6.

### Text on screen

- [x] Read in the owner's browser, from the shared copy
- [x] Search across what was said and shown, opening at the right moment
- [x] Pause to copy: the text in the picture is outlined, and a tap copies it
- [x] A screen full of code is read whole (99% of the words in a test, was 50%)
- [x] Icons and unreadable text are left out
- [x] Used by Ask AI and the handoff, so a silent recording works
- [x] Hidden text can't be in it, because only the finished copy is read

### Transcript and captions

- [x] Background jobs with retry
- [x] Audio from the finished video, sent only on request, then deleted
- [x] Transcript panel that follows playback
- [x] Captions, and text correction
- [x] Monthly limit

**Done when**
- [x] a known script comes back with times within half a second (within 0.1 s)
- [x] silence gives "No speech found"
- [x] restarting the API mid-job still finishes the job once
- [x] words that were trimmed out are not in the transcript

### Dev handoff

- [x] Write five test walkthroughs **before** the prompt
- [x] Structured plan with checked citations
- [x] Shows what will be sent, then asks
- [x] Edit, and copy as Markdown
- [x] Monthly limit, refusals and failures handled
- [x] Transcript as Markdown, copied or as a file
- [x] Ask about the video, answered with its moments

**Done when**
- [x] every citation in all five plans names the right moment, and clicking one goes there
- [x] the vague walkthrough produces open questions, not invented steps
- [x] planted instructions have no effect
- [x] the real cost per plan is measured and written down (about $0.0004)

### Expiry and password

- [x] Expiry choices, extend and remove
- [x] Clean-up of files and data, every 30 seconds
- [x] Password with limited attempts

**Done when**
- [x] with an expiry about a minute away, the page, the API and a copied file link all stop on time
- [x] the file is gone from storage after clean-up
- [x] title and image stay hidden before the password is entered

### Comments and reactions

- [x] Comment at the current time, signed in or with a name
- [x] Timeline markers and jumping
- [x] Reactions
- [x] Delete, turn off, rate limits

**Done when**
- [x] two browsers can hold a conversation at 00:14
- [x] HTML and scripts appear as plain text
- [x] a guest cannot delete someone else's comment

### Recordings and account pages, after the UI review

- [x] One place for **Start recording**, whether or not there are recordings
- [x] Every video in one list, each saying where it is and who can see it
- [x] Private videos have no link to copy until access is changed
- [x] Account page with details, this browser and every device
- [x] The demo plays as soon as the page opens, and grows as you scroll
- [x] The landing page follows one bug: record, hide, assign, watch the fix
- [x] Record page: a large preview, microphone and camera buttons, and the rest behind Options
- [x] A small picture of the video on every issue that has one
- [x] Prism light on the landing page only. Plain panels inside
- [x] Notes beside the video instead of under it
- [x] A plain bar on the landing page with a way into the app, and one bar on every page inside
- [x] Recording controls on one line, and no extra window in Firefox
- [x] Landing page headings and descriptions of two lines at most
- [x] Tab icon for browsers that ask for `favicon.ico`

## M6. Launch

**Needs:** everything that will be shown. **Covers:** the four deliverables.

- [x] Landing page showing only features that are live
- [x] Demo recorded with 8x Capture itself
- [ ] Every page checked against the list in DESIGN.md
- [x] README: what it is, how to run it, known limits
- [x] Short note: what was built and why
- [ ] `.claude-logs/` checked for secrets before anything is public

**Done when**
- [ ] the full release test passes on the live site from a clean browser
- [ ] someone who has never seen it records and shares without help
- [ ] live link, repository, demo video and note are all ready to send

---

## Later, after submission

Not numbered, because none of it is needed to submit.

### AI summary, views and search
Covers P1-5 and the rest of P1-6.
- [ ] Title, summary and chapters on request, never replacing your own title
- [ ] View counts without storing addresses
- [x] Search inside transcripts that opens at the right moment

### Projects and issues
Covers P1-9.
- [x] Projects with areas, for everyone in an organization or chosen people
- [x] Recording from a project makes an issue, named after the bug's note
- [x] Comments, assigning, moving, completing with a video of the fix, and opening again
- [x] Open issues assigned to you, on top of your projects
- [x] **Done when** one person reports a bug by recording it, and another finds it, answers and completes it with a recorded fix. Tested in Chrome with two accounts
- [ ] Tried by two people on the live site
- [ ] Tell people when something is assigned to them

### Draw while recording
- [x] Freeze the picture from the controls, draw on it, and carry on. Tested in Chrome and Firefox
- [ ] Tried by a person on a recording of the whole screen

- [x] The recording page shows what's recorded, to hide and draw on. Tested in Chrome, and drawing in Firefox
- [ ] Tried with a real whole screen

An earlier version of hiding was removed on 1 January 2027 because it needed a second window. This one is on our own page.

### Live masks
Covers the rest of P2-4. Starts with an experiment. If it finds private details by itself, that has to happen on the user's computer: our server would need the screen before anything is hidden.
- [ ] **Done when** 10 minutes of masked recording in a background tab drops under 2% of frames, and the hidden area is not in the local file either
- [ ] If the experiment fails, stop here and write down why

### Find private details
Covers P2-5.
- [x] A search that runs on the user's computer, in Chrome and Firefox
- [x] Text that scrolls stays hidden
- [x] Memory: about 700 MB more while it runs, down from the prototype's 1.2 GB
- [x] **Done when** every invented detail in the test recording is hidden in every frame, and none can be read in the shared file
- [ ] Tried on real recordings by a person

---

## What I need from you

| Needed for | What |
|---|---|
| M6 | Should the repository be public with your email visible in it? |
| M1 | A GitHub sign-in app (I will give the exact settings) |
| M3 | Safari or an iPhone for a two-minute check |

Keys go straight into the server's settings or a local `.env` file. **Do not paste them into the chat:** this session is being logged for the repository.
