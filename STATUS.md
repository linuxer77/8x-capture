# Status

What works, what doesn't yet, and what we're waiting for. Updated after every milestone.
The detailed plan is in [ROADMAP.md](ROADMAP.md).

**Last updated:** 1 January 2027

## At a glance

| | Milestone | What it includes | State |
|---|---|---|---|
| M0 | Setup | Project, design system, checks | Done on this computer. Not live yet |
| M1 | Accounts | Sign up, sign in | Done on this computer. GitHub sign-in needs its keys |
| M2 | Record | Record, save, recover after a crash | Built and tested here. Needs your try with a real mic, camera and screen |
| M3 | Share | Export, upload, watch, library | Built and tested here. Completes the core product |
| M4 | Edit | Trim, blur, highlight, bookmarks | Built and tested here. Needs your try |
| M5 | After sharing | Transcript, dev handoff, expiry, password, comments | Built and tested here, with the real Deepgram and DeepSeek. Needs your try |
| M6 | Launch | Landing page, demo, submission | Landing page, demo, README and note are done. Going online is next |

**Later, after submission:** AI summary, view counts, search, automatic hiding while recording.

## Done

- Website, API, database and file storage start together with `./dev`
- `./check` runs every check
- Sign up, sign in, sign out and the account page
- Design system: colours, type, buttons, fields, logo
- Home page with the headline and **Start recording**

## M2: Record

- [x] Choose a microphone and camera, and see that they work: a large preview, two buttons under it, and the rest behind Options
- [x] Record a tab, with pause
- [ ] Record a window and a whole screen (built, needs a person to choose one)
- [x] A one-line bar with the controls, at the bottom of the page. In Chrome it's also a small window above other apps. Firefox opens no window unless you ask
- [x] Draw while recording, on a frozen picture. Your voice goes on, and the shared video holds the picture until you're done
- [x] See what's being recorded, on our page. Hide and draw right on it, without another window. What's hidden is hidden from the first picture of the shared video
- [x] When the whole screen is recorded, our page stays out of the shared video while it shows that picture
- [ ] That picture tried by a person with a real whole screen
- [x] Private windows in Firefox and Zen can record but not keep files. The page says so before recording, and a recording made anyway can be saved
- [ ] Drawing tried by a person while recording the whole screen
- [x] A note on a bug, change or decision, right after marking it
- [x] The camera is a switch that's always off at first
- [x] Save to this computer every second
- [x] "Save a file when I stop", for people who don't want to depend on the browser's storage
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
- [x] Videos page: everything in one list, each saying where it is and who can see it. Manage access, rename, copy link, download, delete
- [x] Download a recording without sharing it and without an account. Nothing is sent
- [x] The owner decides whether viewers can download. Off at first
- [x] Shares from Chrome and Firefox, and plays in both
- [x] A 30-minute recording without a camera: ready in 54 seconds here
- [ ] Faster preparing with a camera. One minute can take 37 seconds on this laptop
- [ ] Watched on Safari or an iPhone

## M4: Edit

- [x] Trim the start and end. What's cut off isn't in the shared file, picture or sound
- [x] Hide parts with a blur or a black box, for as long as you choose. The hidden text can't be read in any frame of the shared file
- [x] Highlight a part by dimming the rest
- [x] Move, resize or turn off the camera after recording
- [x] Undo and redo, and edits are still there after closing the page
- [x] Bookmarks with a kind and a note, while recording or afterwards. On the watch page, the note opens on the timeline when its mark is pressed, and as the video reaches it
- [x] What you see in the editor is what's in the shared file
- [x] A 5-minute recording with a blur: ready in 2 min 59 s here
- [ ] Bookmark while working in another window (built, needs a person)

## M5: After sharing

- [x] "Share when I stop", on at first: Stop makes the link, transcript and handoff by itself, then opens the video. Turn it off to edit first
- [x] Transcript. The sound comes from the shared copy, and our copy of it is deleted afterwards
- [x] Click a line to jump there. Correct a line. Captions in the player
- [x] No speech in the video: it says so, and nothing is sent
- [x] Handoff: a plan with steps, checks and open questions. Every step links to its moment. You see what will be sent first
- [x] Edit the plan, or copy it as Markdown for an issue or a coding agent
- [x] Copy the transcript as Markdown, or download it as a .md file. Every line links to its moment
- [x] Ask about the video. Answers come only from what was said and marked, with buttons to those moments. Anyone signed in who can watch may ask, 40 times an hour. Answers aren't kept
- [x] A restart in the middle still finishes the job, once
- [x] Monthly limits: 60 minutes of transcripts, 10 plans. Failures don't count
- [x] Tried with the real Deepgram and DeepSeek. A 22-second recording is written down in about 2 seconds, with a line and a time for each sentence
- [ ] Tried with a real voice. So far with a computer voice, in English
- [x] Expiry: 1 hour, 24 hours, 7 days or a date. Then the page, the API and even a copied file link stop working, and everything is deleted
- [x] Password: until it's entered, the title and picture stay hidden. A new password locks everyone out. Guesses are limited
- [x] Comments and reactions at a moment, with an account or just a name. They mark the timeline and arrive by themselves within seconds. Authors delete their own, the owner deletes any or turns them off

## M6: Launch

- [x] Landing page that opens with the glass X, and a film of the whole story playing inside it: record, hide, assign, watch the fix. A film for each step is below
- [x] One set of colours everywhere, from the glass X: logo, tab icon, switches, progress and the open tab
- [x] The real editor on the landing page, on a ten-second sample: hide, highlight, trim, find private details and download, without an account
- [x] At the end of the landing page, scrolling sends a white beam through the glass prism. It splits into seven colours with a step in each, in about two screens of scrolling. Point at one to see it, click to go there. The button is below the prism. The prism still turns when it's dragged
- [x] Everything inside grows with the window, so it isn't tiny on a big monitor
- [x] The handoff, transcript, questions and comments sit on the right of the video, always in view, instead of under it
- [x] **Sign in** (or **Dashboard** when signed in) in the landing page's bar leads into the app, where one bar has Videos, Projects and the rest
- [x] Demo films made with the app itself
- [x] README and the submission note
- [ ] Online, and tested there

## Read the screen

- [x] Reads the text in the shared copy, in the owner's browser. By itself with "Share when I stop", or with a button under the video
- [x] Search what was said and shown, jump there, and see it outlined in the picture
- [x] **Pause to copy:** pausing outlines the text in the picture, and a tap copies a line. Drag for a part, or copy all. The Copy text button also darkens the picture. Anyone watching can do it. Checked in Chrome and Firefox. About 3 seconds the first time and 1.4 after that, here
- [x] Icons and text too small to read are left out, instead of turning into nonsense. Checked on six made-up desktops
- [x] Ask AI and the handoff get it too. With the real DeepSeek, a silent recording of a failed checkout became a plan naming `src/cart/total.ts:42:18`, and an ordinary screen became no steps
- [x] An 8-second recording took about 7 seconds here
- [ ] Brackets and quotes in small code are sometimes misread
- [ ] Tried on a long, busy recording, in Firefox, and on the live site

## Find private details

- [x] A button in the editor that hides emails, keys, passwords, names, card and phone numbers. It runs on your computer, in Chrome and Firefox
- [x] Everything found is hidden first. You switch off what's fine to show
- [x] Keeps hiding while the page scrolls: 7 of 7 invented details, in every frame of the test video
- [x] On our demo: the key, 6 names and 6 emails, plus 2 things that aren't private
- [ ] Faster. A busy recording takes about 1.5 times its own length here
- [ ] Tried on your own recordings. It will miss some things

## The dashboard

- [x] A sidebar with your projects, and a search that finds every video, project and issue (`Ctrl K`)
- [x] Videos as a gallery or a list, and it remembers which
- [x] New icons, and a colour for each project, person and area
- [x] Fits a phone and a tablet. Chrome and Firefox
- [ ] Search with hundreds of videos

## Projects and issues

- [x] Each project is laid out like a repository: Issues, Videos and Settings, with one form for a new issue
- [x] Create a project in an organization, choose its areas, and who can open it
- [x] Record from a project: an issue opens when you stop, in the area you chose
- [x] Comment, assign, move to another area, complete with a recorded fix, and open again. Two accounts, in Chrome
- [x] A private video in an issue can be watched by the project and nobody else
- [x] Fits a phone, where an issue can be written without a video
- [ ] Naming an untitled issue from what AI wrote, with the real DeepSeek
- [ ] Issues from Firefox, and on the live site
- [ ] Telling someone that an issue was assigned to them

## Waiting for you

| What | Needed for |
|---|---|
| GitHub sign-in keys in `api/.env` | GitHub sign-in |
| Should your email be hidden in the session logs? | Making the repo public |

## Not tested yet

- Recording a real screen on the live site. Signing up, uploading, watching as a stranger and deleting were tested there with a short test video
- The one-line window in a real Chrome on a desktop: how small it gets, and its title bar
- Signing in with GitHub for real
- A real microphone, camera, window or whole screen
- The small window in Zen, and on Hyprland, where it may tile instead of floating
- Safari and iPhone, which need a real device
