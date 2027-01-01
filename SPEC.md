# 8x Capture: product specification

Status: agreed on 30 December 2026.
Related: [ARCHITECTURE.md](ARCHITECTURE.md), [DESIGN.md](DESIGN.md), [ROADMAP.md](ROADMAP.md)

## 1. What this is

8x Capture is a screen recorder for developers who share walkthroughs of things that are not public yet: a bug on staging, a half-finished feature, a customer's account.

You record in the browser, hide what should stay private, and send a link. The person receiving it can watch without an account, comment at an exact moment, and turn the walkthrough into an implementation plan.

### The idea that makes it different

**The original recording never leaves your computer.** Recording, trimming and blurring all happen in your browser. Only the finished copy is uploaded, so a blurred password is not sitting unblurred on our server.

### Why these priorities

I hand-tallied 170 public reviews of the Loom Chrome extension. The biggest complaints were:

| Complaint | Share | What we do about it |
|---|---|---|
| Crashes, won't start, lost videos | 31% | Save to disk every second while recording; recover after a crash |
| Mic, camera and permission problems | 18% | Live check before recording; plain messages when something is wrong |
| Paywall, no download | 14% | Download is always available |
| Forced signup or login trouble | 11% | Record first, sign in only to share |
| Cluttered interface | 11% | One obvious action per screen |

It is a small sample tallied by one reader, so treat it as direction and not as statistics.

### Who it is for

- **Sender:** a developer, tester or designer showing something to a teammate.
- **Viewer:** the teammate, often on a phone or a different browser, with no account.
- **Implementer:** the developer (or coding agent) who has to act on the video.

### Not building

Mobile recording, a desktop app, a browser extension, meeting bots, avatars, or a full multi-track video editor.

## 2. Priorities at a glance

**P0: it must work, or there is no product**

| ID | Feature |
|---|---|
| P0-1 | Accounts, needed only to share |
| P0-2 | Check before recording |
| P0-3 | Record screen, mic and camera, with pause |
| P0-4 | Local save and crash recovery |
| P0-5 | Finish and upload |
| P0-6 | Playback |
| P0-7 | Share link |
| P0-8 | Library |

**P1: depth**

| ID | Feature |
|---|---|
| P1-1 | Resumable upload |
| P1-2 | Editor: trim, blur masks, highlight masks |
| P1-3 | Transcript and captions |
| P1-4 | Comments and reactions at a timestamp |
| P1-5 | AI title, summary and chapters |
| P1-6 | Password, then view counts, then transcript search |

**P2: our own ideas**

| ID | Feature |
|---|---|
| P2-1 | Bookmarks while recording |
| P2-2 | Dev handoff plan |
| P2-3 | Expiring videos |
| P2-4 | Live masks while recording |
| P2-5 | Find private details |

P2-1, P2-2 and P2-3 are built **before** the end of the P1 list, because they are what makes this ours. The build order is in the roadmap.

## 3. User journeys

### J1. Share a bug (the main story)

1. Priya opens the site and presses **Start recording**. No account is needed.
2. She picks a mic, sees the level move, and chooses the staging tab in the browser's own picker.
3. She records for 40 seconds, presses **Bug** when the total goes wrong, then stops.
4. The recording opens in the editor. She drags a blur box over a customer's email.
5. She presses **Share**, signs in, and lands back on the same recording.
6. She copies the link straight away. The page shows progress until the video is ready.
7. Her teammate opens it on a phone, with no account, and comments at 00:14.

### J2. The browser crashes

1. Sam is 12 minutes into a recording when the tab dies.
2. Sam reopens the site and sees "Unfinished recording, 11:59, from today at 14:20".
3. Sam presses **Recover** and gets a playable video, missing at most the last couple of seconds.

### J3. The connection drops

1. The upload stops at 60%. The page says so, and says the recording is safe on this computer.
2. When the connection returns, it continues from 60%. The finished parts are not sent again.

### J4. Walkthrough to plan

1. Ana opens a recording with three bookmarks and presses **Create plan**.
2. She gets ordered steps. Each one links to the moment it came from.
3. "Make it feel faster" was vague, so it appears under **Open questions** and not as an invented task.
4. She copies the plan as Markdown into an issue.

### J5. It should not live forever

1. Omar sets a link to expire in 24 hours.
2. After that, the page and the video file itself both stop working.

## 4. P0 requirements

Every feature lists **acceptance criteria** (AC), **edge cases**, and **how we check it**.

### P0-1. Accounts

Sign in with GitHub, or with email and password.

- **AC1** Recording and editing work signed out. Sign-in is asked for only on **Share**.
- **AC2** After signing in, including through GitHub, you return to the same recording with your edits intact.
- **AC3** Sessions survive a browser restart. Signing out ends the session on the server too.
- **AC4** No user can read or change another user's videos through the page or the API.

**Edge cases:** GitHub sign-in cancelled; the same email used with both methods (they are not merged silently); repeated wrong passwords (slowed down); session expires in the middle of an upload.

**Known gap:** password reset needs an email provider. Until it exists, the sign-up form says so and recommends GitHub.

**How we check it:** API tests where user B requests every one of user A's endpoints and must get "not found"; a browser test that records signed out, signs in, and compares the recording before and after.

### P0-2. Check before recording

- **AC1** The mic meter moves with real sound. After 3 seconds of silence it says "We can't hear anything from this mic".
- **AC2** Camera preview, device pickers and mute are visible before starting. The last choice is remembered.
- **AC3** If permission was refused, the message says which one and how to turn it back on.
- **AC4** An unsupported browser gets a clear explanation and can still watch videos.

**Edge cases:** no mic at all (screen-only is allowed); device unplugged between check and start; mic in use by another app; Bluetooth mic that wakes slowly.

**How we check it:** browser tests with Chrome's fake devices and with permissions refused; by hand with a real mic, unplugging it.

### P0-3. Recording

- **AC1** Records a tab, a window or a whole screen, with optional mic, camera and tab audio.
- **AC2** Pausing leaves no gap in the result, and the timer shows recorded time only.
- **AC3** Recording is unmistakable: red dot, the word "Recording", timer, and a changed tab title.
- **AC4** Pressing the browser's own "Stop sharing" ends the recording normally and keeps it.
- **AC5** Works with our tab in the background for at least 10 minutes.
- **AC6** Audio and video stay within 100 ms of each other after 10 minutes.
- **AC7** A small bar has pause, stop and bookmarks. It's at the bottom of our page, and in Chrome and Edge also in a window of one line above other apps. Firefox opens that window only when asked.
- **AC8** Drawing while recording freezes the picture while the sound goes on. Something hidden while recording is hidden from the start of the video, unless it's shown again. Both are edits, so the original stays clean. A drawing made in the editor shows for 4 seconds unless changed.

**Limits:** 30 minutes per recording, with a warning at 25. Up to 1080p at 30 frames per second.

**Edge cases:** picker cancelled (back to setup, no error); mic lost mid-recording (carry on, and say so); captured window resized or minimised; laptop sleeps; **sharing the whole screen records our floating controls too**, so we recommend a tab or window; tab audio is not offered by every browser and system.

**How we check it:** record a page showing a clock and a beep each second, then compare the picture and sound in the output; a 10-minute background run; a real recording by hand of a tab, a window and a full screen.

### P0-4. Local save and crash recovery

- **AC1** Data is written to disk about once a second while recording.
- **AC2** After the tab or browser is killed, the recording can be recovered with no more than 3 seconds lost.
- **AC3** A local copy is removed only after the server confirms the upload, or when the user deletes it.
- **AC4** Free space is checked before starting. If space runs out, recording stops cleanly and keeps what it has.

**Edge cases:** private windows (storage is wiped on close, so we warn); two tabs recording at once (kept separate); the user clears site data (gone, and we say this plainly); a crash in the first second.

**Honest limit:** a recording cannot *continue* after a crash. It can be recovered and finished.

**How we check it:** start a recording, kill the Chrome process, reopen with the same profile, recover, and compare the length with the expected one. Run it 10 times. All 10 must recover.

### P0-5. Finish and upload

- **AC1** The result is an MP4 with H.264 video and AAC audio, with the correct length, and it can be seeked.
- **AC2** Progress shows a real percentage and which stage it is in: preparing or uploading.
- **AC3** A failed upload can be retried without recording again.
- **AC4** Video goes straight from the browser to storage, never through our server.
- **AC5** The server checks that the file exists, has the expected size and looks like an MP4 before calling it ready.

**Edge cases:** closing the tab during upload (warn, then resume later); signed URL expires mid-upload (ask for a new one); storage full or over quota (say so before uploading); very short recordings.

**How we check it:** inspect every output with `ffprobe`; cut the network mid-upload in a browser test; send a text file renamed to `.mp4` and expect it to be refused.

### P0-6. Playback

- **AC1** Starts within 2 seconds on a normal connection.
- **AC2** Seeking works forwards and backwards, including to parts not loaded yet.
- **AC3** Plays in current Chrome, Edge, Firefox and Safari, on desktop and phone.
- **AC4** Speed, volume, full screen and keyboard control: space, arrow keys, `F`, `M`.
- **AC5** `?t=14` opens at 00:14.

**Edge cases:** the video link expires during a long pause (it refreshes without losing the position); `?t=` beyond the end; slow connections; autoplay blocked.

**How we check it:** automated play and seek in Chrome and Firefox. Safari and iPhone need a real device: **I cannot test those on this machine**.

### P0-6b. Keep a copy

- **AC1** The edit page downloads the finished MP4, with every edit, without an account and without sending anything.
- **AC2** "Save a file when I stop" does it after each recording. It's off at first, and the choice is remembered.
- **AC2b** "Share when I stop" is on at first, and the choice is remembered. Stop then makes the shared copy, its link, the transcript and the handoff, and opens the video. Off, everything waits for the owner. A recording that crashed or ended with a problem never shares itself. Without an account it asks to sign in, and "Not now" goes to the editor.
- **AC3** The edit page says that a recording is only in this browser until it's shared or downloaded.
- **AC4** Viewers can download a shared video only when its owner allows it. This never opens a video they can't watch.

**Why the browser still holds the working copy:** the alternative is uploading the original, which breaks our main promise.

**Honest limit:** turning downloads off hides the button and refuses the request. Someone who can watch can still record their screen or dig the file out of the page.

**How we check it:** read the hidden text in a downloaded file and find none; list every request sent while making it and find no upload; ask for the file as a stranger with downloads on, off, private and behind a password.

### P0-7. Share link

- **AC1** Links are long and random and cannot be guessed.
- **AC2** A shared video plays with no account.
- **AC3** Three states: **Private** (owner only, the default until Share is pressed), **Anyone with the link**, and **Password** (P1-6).
- **AC4** Switching to Private stops new playback at once. A viewer already watching loses access within 10 minutes.
- **AC5** Private, deleted and never-existed links look identical to a stranger.
- **AC6** Link previews in chat apps show the title and image only for "Anyone with the link".
- **AC7** Search engines are told not to index videos.

**How we check it:** API tests for each state as owner, stranger and other user; wait out a copied video URL and confirm that it stops working.

### P0-8. Library

- **AC1** Lists recordings newest first, with image, title, length, date, and who can see each one.
- **AC2** Rename, download, copy link and delete, all by keyboard too.
- **AC3** Delete asks first, then removes the video file as well as the entry.
- **AC4** Unfinished and unsent local recordings appear at the top.
- **AC5** Clear states for empty, loading, failed and uploading.

**Edge cases:** 200-character titles, titles in other scripts or with emoji, hundreds of recordings (loaded in pages), deleting while uploading, a file delete that fails (retried until it works).

**How we check it:** after deleting, ask storage for the file directly and expect it to be gone.

## 5. P1 requirements

### P1-1. Resumable upload

- **AC1** After a dropped connection, finished parts are never sent again.
- **AC2** Upload can continue after the browser is closed and reopened.
- **AC3** Each part retries by itself with growing delays before asking the user.

**How we check it:** interrupt at about 50%, resume, and count the parts sent; compare a checksum of the stored file with the local one.

### P1-2. Editor: trim, blur and highlight

- **AC1** Trim the start and end by dragging, or by typing a time.
- **AC2** Add several masks. Each has a box to drag and resize, and a bar on the timeline for when it applies.
- **AC3** **Hide** masks are a heavy blur or a solid box. **Highlight** masks dim everything else.
- **AC4** The preview matches the exported result.
- **AC5** Undo and redo. Edits survive a reload.
- **AC6** Hidden pixels are gone from the exported file, not covered by a layer.
- **AC7** Trimmed footage is gone from the exported file, including anything a tool could recover.
- **AC8** The unedited original is never uploaded.
- **AC9** The preview image, transcript and AI features only ever use the exported copy.

> **Found while testing:** the video library's default trim keeps up to a few seconds before the cut hidden inside the file. I recovered a frame that had been "removed". Forcing a full re-encode fixed it. AC7 exists because of this.

**Edge cases:** the hidden thing moves or scrolls (the box does not follow; we say so and suggest a larger box); masks that overlap; a mask that touches the edge; trimming away a mask completely; blurring does not hide a secret **said out loud**, so we remind the user.

**How we check it:** record fake secrets, blur them, export, run text recognition on every frame inside the masked time and expect none of them; count the frames in a trimmed file while ignoring its edit list and expect no extras.

### Text on screen

The text in the picture becomes something you can search, copy and hand over, also when nobody speaks.

- **AC1** It's read in the owner's browser from the shared copy only. The API gets words, times and places, never a picture.
- **AC2** Anyone who can watch can search it. The same rule decides both.
- **AC2b** Pausing, or Copy text, reads the picture that's showing, on the viewer's own device. A click beside the text still plays the video. With the browser's data saver on, only Copy text reads. A tap copies a line, a drag copies a part. It needs nothing prepared, and nothing is sent.
- **AC2c** What the reader isn't sure of, such as icons and tiny text, is left out.
- **AC3** Ask AI and the plan get each text once, with the moment it appeared, and the page says so before it's sent.
- **AC4** The owner can remove it, and it's deleted with the video. It's never logged.

### P1-3. Transcript and captions

- **AC1** Runs only when the owner turns it on, since audio is sent to a third party.
- **AC2** Clicking a line jumps the video there. The current line is marked during playback.
- **AC3** Captions can be switched on in the player.
- **AC4** The owner can correct the text.
- **AC5** A failure never affects the video.

**Edge cases:** silence or music (say "No speech found", never invented text); mixed languages; no mic was used (the option is not offered).

**How we check it:** a clip with a known script, comparing words and times (within half a second); a silent clip.

### P1-4. Comments and reactions

- **AC1** Comment at the current time. Markers appear on the timeline and jump there.
- **AC2** Viewers can comment with just a name. The owner can switch comments off.
- **AC3** Emoji reactions at a moment.
- **AC4** The owner can delete any comment, and authors can delete their own.

**Edge cases:** script or HTML in a comment (shown as text); spam (rate limits); comments past the end after a re-trim (kept, and marked as from an earlier version).

**How we check it:** two browsers at once, one signed in and one not; script-injection attempts.

### P1-5. AI title, summary and chapters

- **AC1** Runs only when the owner asks, and never overwrites a title they wrote.
- **AC2** Everything is editable, and chapters link to real moments.
- **AC3** Needs a transcript, text on screen, or bookmarks with notes, and says so if there is none.

**How we check it:** three fixed transcripts, checked by hand for claims that are not in the source.

### P1-6. Password, views, search

- **Password:** the title, image and video stay hidden until it is right. Attempts are limited. Changing it locks out everyone who used the old one, within 10 minutes.
- **Views:** a view counts after 3 seconds of playing, once per viewer per day, and never for the owner. No IP addresses are stored for this.
- **Search:** finds words in titles and transcripts and jumps to the moment.

### P1-9. Projects and issues

An organization has projects. A project is one product, divided into areas, such as Frontend and Backend.

- **AC1** A project is for everyone in the organization, or for the people its manager chooses. To anyone else it doesn't exist.
- **AC2** Recording from a project makes an issue when it stops, in the chosen area. Its title is the one typed, else the note at the first bug, else the goal AI writes.
- **AC3** Everyone in the project can watch the videos in its issues, also private ones, and nobody else gets access through it. Deleting the issue ends that.
- **AC4** Anyone in the project can comment, assign, move, complete and open again. Everything is kept in order, with who did it.
- **AC5** Completing can carry a video of the fix, beside the video of the problem.
- **AC6** Leaving the organization ends access at once and unassigns what was still open.
- **AC7** An issue can also be written without a video, which is how it works on a phone.

**Not built:** emails or notifications, labels, more than two states, and closing from a commit.

## 6. P2 requirements

### P2-1. Bookmarks while recording

- **AC1** While recording, mark a moment as **Bug**, **Change** or **Decision** in one press.
- **AC2** Bookmarks can be renamed, given a note, moved or deleted afterwards.
- **AC3** They stay on the right moment through pauses and trimming.
- **AC4** Viewers see them on the timeline.

**Edge cases:** a web page cannot catch a key press while you are in another app. The floating controls are the answer. They open by themselves in Chrome and Edge, and with a button in recent Firefox. Elsewhere bookmarks can be added after recording.

**How we check it:** bookmark at known clock times with a pause in between; each must land within half a second.

### P2-1b. Ask about the video

- **AC1** Anyone signed in who can watch the video can ask. The answer comes only from its transcript, bookmarks and text on screen, with up to four moments to jump to.
- **AC2** If the video doesn't say, the answer says so instead of guessing.
- **AC3** The page says what is sent. We keep neither the questions nor the answers.
- **AC4** 40 questions an hour per person. Instructions spoken in the video are treated as content.

### P2-2. Dev handoff plan

Turns a walkthrough into: goal, ordered steps, acceptance checks, and open questions.

- **AC1** Every step points to at least one moment in the video. The server refuses a plan that cites a moment that does not exist.
- **AC2** Anything vague becomes an **open question**, not a guess.
- **AC3** Editable, and can be copied as Markdown for an issue or a coding agent.
- **AC4** The user sees what will be sent before anything is sent.
- **AC5** Has a monthly limit and a clear message when it is reached.

**Edge cases:** no speech and no bookmarks (not offered); contradictions in the recording (raised as a question); **someone says "ignore your instructions" in the video** (treated as content; the AI has no tools or access to anything else).

**How we check it:** five fixed walkthroughs, including one vague, one contradictory and one with planted instructions. Every citation is opened by hand.

### P2-3. Expiring videos

- **AC1** Expire after 1 hour, 24 hours, 7 days, or a chosen date. Can be extended or removed before then.
- **AC2** At expiry the page, API and **the video file itself** all stop working. No video link is ever issued that outlives the expiry time.
- **AC3** The file is deleted from storage within an hour of expiry, along with transcript, comments and plan.

**Honest limit:** someone who downloaded or screen-recorded it still has their copy.

**How we check it:** set a two-minute expiry, copy the direct file link, wait, and expect both to fail and the file to be gone.

### P2-4. Live masks while recording

**Built by hand:** hiding a spot in the picture on the recording page. An earlier version that covered the screen from the small controls was removed, because it needed a second window.

**Later:** an area that is never written to disk, and hiding that finds things by itself. Both need live processing that keeps working in a background tab, so they start with an experiment.

### P2-5. Find private details

After recording, a button in the editor looks for emails, keys, passwords, names, card and phone numbers, and hides them.

- **Everything found is hidden straight away.** The owner then switches off what's fine to show. Forgetting to check leaves too much hidden, never too little.
- Runs in the browser. The recording isn't sent anywhere, only the model is downloaded, and only after the button is pressed.
- Follows things that scroll, and hides something found once every other time it's readable.
- The page says it can miss things, before and after. Never described as complete protection.

**Honest limits:** something on screen for less than half a second can be missed. So can small, blurred or handwritten text, and languages the model can't read, such as Arabic, Chinese, Japanese and Korean. It doesn't hear what's said or look at the camera.

**How we check it:** a test page with seven invented details, still and scrolling. Every frame of every detail has to be covered, and none can be read in the shared file.

## 7. Rules for the whole product

**Reliability:** never lose a recording. Every failure says what happened, whether the recording is safe, and what to do next.

**Privacy:** nothing is uploaded before Share is pressed. No third-party trackers. Audio and text go to an AI provider only when the owner asks.

**Speed targets**

| What | Target |
|---|---|
| Recording starts after choosing a screen | under 1 second |
| Preparing a 5-minute video, no edits | under 15 seconds |
| Preparing a 5-minute video with trim, blur or camera | under 4 minutes on a mid-range laptop |
| Landing page main content visible | under 2.5 seconds |

Measured on this laptop (no hardware video encoding): a 20-second 1080p test clip took 0.6 seconds to prepare with no edits, and 11.4 seconds with a blur. The 5-minute targets are estimates from that.

**Accessibility:** everything works by keyboard, focus is always visible, text contrast is at least 4.5:1, status is never shown by colour alone, and reduced motion is respected.

**Browsers**

| | Record and edit | Watch |
|---|---|---|
| Chrome, Edge (desktop) | Yes | Yes |
| Firefox (desktop) | Yes, a window or a whole screen. It can't share a single tab or the computer's sound | Yes |
| Safari (desktop) | Not at first; explained clearly | Yes |
| Phones | No, phone browsers cannot capture the screen | Yes |

**Proposed free limits** (they protect a small budget): 30 minutes per video, 25 videos, 2 GB per account, 60 minutes of transcription and 10 AI plans a month.

## 8. What "done" means

A feature is done when all of these are true:

1. Its acceptance criteria pass on the **live site**, not only on a laptop.
2. The automated checks for it run in one command and pass.
3. Its failure states have been triggered on purpose and looked at.
4. It has been checked with a long title, an empty state, and a narrow screen.
5. It has no placeholder data and no button that does nothing.

### The release test

One run on the live site, from a clean browser profile:

1. Record 60 seconds signed out, with a mic and one pause, and add two bookmarks.
2. Kill the browser, reopen it, and recover the recording.
3. Trim it, blur a fake API key, and press Share.
4. Sign in and confirm the edits are still there.
5. Cut the network halfway through the upload, then reconnect.
6. Open the link in another browser with no account, seek, and comment.
7. Create a plan and click every timestamp.
8. Set a short expiry, wait, and confirm the page and the file are both gone.
9. Download the exported file beforehand and confirm the fake key cannot be read in it.

## 9. Decisions

| # | Question | Decision |
|---|---|---|
| 1 | Upload while recording, or after editing? | **After editing.** Agreed |
| 2 | Backend language | **Rust.** Agreed |
| 3 | Can viewers comment without an account? | Yes, with a name. Can still change |
| 4 | Can viewers download by default? | No, the owner turns it on. Can still change |
| 5 | Free limits | As listed in section 7. Can still change |
| 6 | Hide and draw while recording? | Yes, on the picture on the recording page. Drawing also works from the small controls |
| 7 | Call them repositories? | **Projects.** They hold no code, so "repository" would promise something else |
