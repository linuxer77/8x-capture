# 8x Capture: architecture

Status: agreed on 30 December 2026. Prices and versions checked on 30 December 2026.
Related: [SPEC.md](SPEC.md), [DESIGN.md](DESIGN.md), [ROADMAP.md](ROADMAP.md)

## 1. Summary

| Part | Choice |
|---|---|
| Website | Next.js 16.5, TypeScript, Tailwind, on **Vercel** |
| Recording and editing | In the browser: MediaRecorder, IndexedDB, WebCodecs, Mediabunny |
| Backend | **Rust**: axum 0.8, sqlx 0.9, one program for the API and background jobs |
| Backend hosting | **AWS Lightsail**, one small server with a fixed address |
| Database | PostgreSQL on the same server |
| Video files | **Amazon S3**, private bucket. Any S3-compatible storage works |
| Speech to text | Nova-3 by Deepgram |
| Plans | DeepSeek V4.1 Flash, through OpenDesign |

```
 Your browser                                      Viewer's browser
 ┌───────────────────────────────┐                 ┌──────────────┐
 │ record → save locally → edit  │                 │  share page  │
 │        → export finished MP4  │                 └──┬────────┬──┘
 └───┬───────────────────────┬───┘                    │        │
     │ small JSON requests   │ video, in parts        │ JSON   │ video
     ▼                       ▼                        ▼        ▼
 ┌────────┐            ┌──────────┐              ┌────────┐ ┌──────┐
 │ Vercel │            │ S3       │              │ Vercel │ │  S3  │
 │ /api → │            │ private  │              │ /api → │ └──────┘
 └───┬────┘            └────▲─────┘              └───┬────┘
     ▼                      │ signs links, checks, deletes
 ┌──────────────────────────┴──────┐
 │ Rust API + job worker (server)  │──► Deepgram (audio)
 └───────────────┬─────────────────┘──► DeepSeek (text)
                 ▼
            PostgreSQL
```

Three rules shape everything:

1. **Video never passes through our server.** Browser to storage, storage to viewer.
2. **The original never leaves the user's computer.** Only the finished export is uploaded.
3. **The server decides who can watch**, by handing out short-lived video links.

## 2. Rust or not?

**Recommendation: yes, Rust. But not because it makes the product feel faster.**

What a user feels as "fast" here is how quickly the video is prepared (their browser), uploaded (their connection) and starts playing (S3). The backend only handles small JSON requests that mostly wait for the database. In TypeScript those would feel the same.

| Good reasons for Rust here | Real costs |
|---|---|
| Low memory use, so the smallest server is enough | Slower to change: compile times, more code per endpoint |
| Upload and access states can be types, so a missed case does not compile | Types are not shared with the website, so we have to generate them |
| One small program to deploy, for both API and jobs | Fewer official libraries for outside services |
| You prefer it, and you have to explain and maintain this code | Fewer ready-made parts, for example for sign-in |

**What I would pick with no preference from you:** TypeScript for everything, purely because of the deadline. It means one language, one repo and shared types.

**Why I still recommend Rust:** the backend is small, about 30 endpoints, and the hard work is in browser TypeScript either way. So the cost is limited.

**Safety check:** the first milestone puts a Rust API with a database live. If that is a struggle, we switch before any feature depends on it.

To keep the two sides in step, the Rust API publishes an OpenAPI description and TypeScript types are generated from it. A mismatch fails the build.

## 3. In the browser

### 3.1 Recording

```
screen + tab audio ┐
mic ───────────────┴► mixed audio ─► MediaRecorder A (screen) ─┐
camera ────────────────────────────► MediaRecorder B (camera) ─┴► IndexedDB, every second
```

**Format: WebM with H.264 video, not MP4.** I measured both in Chrome 157, asking for data every second:

| Format | How often data actually arrived | Lost in a crash |
|---|---|---|
| WebM + H.264 | every 1.0 s | about 1 s |
| MP4 | every 5 s | about 5 s |
| MP4, forced key frame every 2 s | every 2 s | about 2 s |

WebM is safest for saving. H.264 inside it means we can turn it into MP4 later without re-encoding.

**Firefox records VP8**, because it can't record H.264. Those recordings are repacked as WebM, and will be re-encoded to H.264 at export (Firefox 160 reports it can do that).

**Camera as a separate track.** Browsers slow down drawing in background tabs, so merging the camera live is risky. Kept separate, the bubble can also be moved or removed after recording. The cost: a recording with a camera has to be re-encoded at export.

**Floating controls** use Document Picture-in-Picture. In Chrome and Edge one click opens both, and only in this order: controls first, then the screen picker. Afterwards the click is too old and the browser refuses. Firefox makes that window large and shows it empty first, so there it opens only with its own button. The same controls are always at the bottom of our page. They do appear in whole-screen recordings, and we say so.

**Drawings** are timed edits, like bookmarks, painted by the same code in the preview and the exported copy. While recording they're made on a still picture (`lib/recorder/board.ts`), and a `freeze` edit makes the shared copy hold that picture while the sound goes on. So a recording of the whole screen never shows the window someone draws in.

**Sound.** The tab and the mic are mixed into one track. That track exists even with neither, because without it a screen where nothing moves loses its last second. Tab sound has the browser's phone-call processing turned off: by default Chrome records a tab in mono with noise removal.

**Background tabs.** Timers there can stall, so the 30-minute limit, the free-space check and the clock follow the arriving data, not a timer.

### 3.2 Local storage

While recording, IndexedDB holds one row per second of data, plus a row describing the recording.

When it ends, or is recovered, the pieces are **repacked** into one file per track (MP4, or WebM from Firefox) in the browser's private file system. Picture and sound are copied, not re-encoded. In Chrome the sound is moved 50 ms earlier at this point, because passing through our mixer makes it arrive late. This is needed because the browser's raw file can't be seeked reliably. The pieces are deleted only after the new file is safe, so a crash during repacking loses nothing.

- When stopping, wait for every pending write before marking it finished.
- A tab holds a browser lock while it records. If the recording isn't finished and nobody holds the lock, it was cut off.
- Ask the browser for persistent storage so it is not cleared under disk pressure.
- On load, any recording not marked finished is offered for recovery.

I tested recovery by dropping the end of a recording: the remaining 12 seconds converted into a valid 12.1-second MP4. That simulates a crash. `web/tests/crash.spec.ts` kills the real browser: 10 of 10 came back, each missing under 1 second.

### 3.3 Export

Mediabunny 1.66.8 (MPL-2.0) runs in a worker and has two paths:

| Path | When | Video | 20 s test clip |
|---|---|---|---|
| **Fast** | no edits, no camera | copied as is | 0.6 s |
| **Full** | trim, mask or camera | every frame redrawn and re-encoded | 11.4 s |

Measured in the finished app, on this laptop, which has no hardware video encoding:

| Recording | Prepared in | Most memory in the tab |
|---|---|---|
| 30 minutes, no camera, 570 MB | 49 s | 470 MB |
| 1 minute, 1080p with a camera, every pixel moving | 37 s | 1.1 GB, the same at 2 minutes |

So a long recording with a camera takes a large part of its own length to prepare. Real screens are mostly still, and unchanged frames are skipped, so they should be faster.

**Audio must become AAC.** Safari does not reliably play Opus audio in MP4. Chrome on this machine cannot encode AAC by itself, so we use `@mediabunny/aac-encoder` as a fallback. It worked in my test. It adds a large download, so it loads only at export.

**One drawing function.** The editor's preview and the export call the same code (`web/src/lib/paint.ts`), so what someone sees is what gets shared. A test compares the two at three moments: they differ by less than 1 in 255.

**Edits are a list, not a new video.** Trim, masks, camera and bookmarks are saved with the recording on this computer, and applied only at export. The prepared copy remembers which edits it was made with. If they've changed since, it's thrown away and made again.

**Hiding throws the detail away.** A blurred area is shrunk to at most 12 patches a side and stretched back, so there is nothing left to sharpen. Text recognition finds none of it in any frame.

**Trimming must re-encode.** The library's default trim copies frames from the last key frame and hides the extra with an edit list. In my test, 59 frames from before the cut were still in the file and one was easily recovered. With copying turned off, a 7.4 s trim held 223 frames, which is what it should. **Any trim uses the full path, and a test enforces it.**

**Masks** are drawn into the pixels: the area is shrunk to a few pixels and stretched back, or filled solid. Shrinking throws the detail away, where a light blur can sometimes be reversed.

The export also produces the preview image and a small mono audio file for transcription, both taken from the **finished** video.

### 3.4 Upload

S3 multipart upload with signed links. Every part must be the same size except the last, so we cut the finished file into 8 MiB parts.

```
browser                         API                          S3
  │ create upload (size) ───────►│ check quota, start ────────►│
  │◄── upload id                 │                             │
  │ links for parts 1–4 ────────►│ sign                        │
  │ PUT parts ─────────────────────────────────────────────────►│
  │ (after a break) what's done?►│ ask S3 which parts exist ──►│
  │ complete ───────────────────►│ complete, check size+type ─►│
  │◄── ready                     │                             │
```

- S3's own list of parts is the truth, not what the browser remembers.
- "Complete" can safely be sent twice.
- S3 removes abandoned uploads after 2 days, by a rule on the bucket.
- The local copy is deleted only after "ready".

**The link works immediately.** The share URL is created when the upload starts. Until the video is ready, the page shows "This video is still uploading".

## 4. Backend

One Rust program. The API and the job worker run together and can be split later.

```
api/src/
  main.rs        startup, settings, routes
  auth/          sessions, GitHub, passwords
  videos/        library, uploads, share page, clean-up
  notes/         transcripts, plans and the background jobs that make them
  workspaces.rs  teams and their invite links. On the website they're called organizations
  projects.rs    a team's products, their areas and people
  issues.rs      issues and what happened to them
  access.rs      the only place that decides who can watch a video or open a project
  storage.rs     S3-compatible storage
```

### Data

| Table | Holds |
|---|---|
| `users`, `sessions`, `oauth_accounts` | accounts; only a hash of each session token |
| `videos` | owner, share id, title, status, visibility, file size, length, dimensions, S3 upload id |
| `passes` | which browsers entered a video's password; only hashes |
| `file_deletions` | files waiting to be removed from storage |
| `bookmarks` | time, label, note |
| `comments` | time, text or one emoji, author or guest name; for guests, a hash of the cookie that lets them delete it |
| `screens`, `screen_lines` | text on screen: start, end, place, text, and where each word starts |
| `transcripts`, `transcript_lines` | state; start, end and text of each line |
| `plans` | structured result, model, tokens used |
| `jobs` | work that is waiting or being done |
| `workspaces`, `workspace_members` | an organization and who's in it |
| `projects`, `project_people`, `areas` | a product, who it's for when that isn't everyone, and its parts |
| `issues`, `issue_events` | number, title, area, assignee, video; then comments, completions and moves, in order |
| `usage` | minutes and plans used this month |
| `views` | daily view records |

`views` arrives with its feature.

Video status: `uploading → ready`, or `failed` if the upload is never finished. Deleting a video removes its row and queues its files in the same transaction, so a file is never forgotten.

### Main endpoints

```
POST   /v1/auth/signup | login | logout        GET  /v1/auth/github
GET    /v1/auth/me
POST   /v1/videos                              GET  /v1/videos?cursor=
PATCH  /v1/videos/:id                          DELETE /v1/videos/:id
GET    /v1/videos/:id/upload                   (what has already arrived)
POST   /v1/videos/:id/upload/links             POST /v1/videos/:id/upload/complete
GET    /v1/videos/:id/download                 PUT  /v1/videos/:id/expiry
GET    /v1/share/:shareId                      (includes a short-lived video link)
GET    /v1/share/:shareId/poster               POST /v1/share/:shareId/unlock
GET    /v1/share/:shareId/download             (only if the owner allows it)
GET/POST /v1/share/:shareId/comments            DELETE /v1/share/:shareId/comments/:id
POST   /v1/share/:shareId/unlock
GET    /v1/share/:shareId/notes                (transcript and plan)
POST   /v1/videos/:id/transcript               POST /v1/videos/:id/transcript/start
GET    /v1/share/:shareId/screen               PUT, DELETE /v1/videos/:id/screen
PATCH  /v1/videos/:id/transcript/:line         DELETE /v1/videos/:id/transcript
POST | PUT | DELETE /v1/videos/:id/plan
GET/POST /v1/projects                         GET/PUT/DELETE /v1/projects/:slug
GET/POST /v1/projects/:slug/issues             GET/PATCH/DELETE /v1/projects/:slug/issues/:number
PUT    /v1/projects/:slug/issues/:number/assignee
POST   /v1/projects/:slug/issues/:number/events (comment, complete or open again)
GET    /v1/issues                              (assigned to you)
GET    /healthz | /readyz
```

### Background jobs

Jobs live in PostgreSQL and are picked up with `FOR UPDATE SKIP LOCKED`. No Redis. Jobs retry with growing delays and survive restarts. The result is saved in the same transaction that removes the job, so each job finishes once. Kinds: transcript and plan. Deleting files works the same way, with its own table.

## 5. Who can watch

The bucket is private. To play a video, the page asks our API, which checks visibility, password and expiry, then returns a signed S3 link.

- A visitor who enters the right password gets a cookie that works for 7 days, for that video only. Changing the password makes all of them useless.
- An expired video is gone at once for everyone, its owner too. The next clean-up, within 30 seconds, deletes its row, files, transcript and plan.
- A video in an issue can be watched by everyone in its project, whatever its visibility. Two database views say who is in a project (`project_access`) and which videos are in it (`project_videos`), and only `access.rs` reads them to decide. Membership is never copied, so leaving the organization always ends it.
- A link lasts **10 minutes or until the video expires, whichever is sooner**.
- The player fetches a new one when needed and keeps its position.
- So making a video private takes full effect within 10 minutes. This is a known trade-off. Instant cut-off would mean checking every video request ourselves.

Signed links are not cached near the viewer. That is fine at this size. At larger scale, a small proxy in front of the storage would give caching and instant cut-off.

## 6. AI pipeline

```
finished video ─► mono audio (browser) ─► S3 ─► Deepgram ─► timed sentences
                                                              │
                     bookmarks + notes ───────────────────────┤
                                                              ▼
                                        DeepSeek ─► checked against segments ─► saved
```

"Share when I stop" is on at first. The browser makes the shared copy as always, uploads it, then reads its screen and sends its sound. From there the server works alone: the transcript's last database change also starts the plan (`then_plan`), so closing the tab or a restart loses nothing. With the switch off, nothing runs by itself: the owner presses a button for each, and sees what is sent.

### Speech to text

**Deepgram, `nova-3`,** at a list price of $0.0043 a minute, or about **$0.02 for 5 minutes**. It finds the language itself and returns sentences with their times, which captions and citations need.

We started with Whisper on Groq. It's about six times cheaper, but it invents words in silence and its sentence times can be a second early, so it needed corrections. Deepgram returned nothing for silence and for noise when we tried it. Speech to text sits behind one interface, so switching is easy.

The browser takes the sound from the shared copy, so nothing that was trimmed off is in it. If it is silent, nothing is sent. The audio file is deleted after transcription.

### Summaries and plans

**DeepSeek V4.1 Flash** (`deepseek-v4.1-flash-1214`), through OpenDesign's OpenAI-compatible API. List price: $0.15 per million tokens in and $0.60 out.

- **Structured output:** the reply must match a JSON schema made from a Rust type.
- **Text on screen** is read by Flinch, the same model as Find private details, in a worker: a look every half second (at most 600), and only when the picture changed. Lines the reader isn't sure of are dropped (`trust.ts`). Pausing or pressing Copy text uses the same reader on one picture, on the viewer's device, and sends nothing. The AI gets each text once, at most 24,000 letters. An ordinary screen must not become a step, and a test with the real model checks that.
- **Citations cannot be invented:** each transcript line, bookmark and group of text on screen gets an id. The model cites ids, and our server turns them into times. A plan with an unknown id is rejected and asked for once more.
- **Vague points** have their own field, `open_questions`, and the prompt prefers it to guessing.
- **Planted instructions:** the transcript is passed as marked data. The model has no tools and can only return the plan, which is shown as text.
- **Refusals and failures** are shown as such, and don't count towards the monthly limit.

Plan shape: `goal`, `steps[] {title, detail, evidence[]}`, `acceptance_checks[]`, `open_questions[]`.

**Measured on 30 December 2026** with five short walkthroughs: about 680 tokens in and 450 out, so about $0.0004 a plan at list price. Each took 2 to 10 seconds.

**Data note:** OpenDesign says it stores no prompts or answers. The interface says where the text goes before it's sent. Deepgram may keep some sound to improve its models unless each request says no (`mip_opt_out=true`). Ours do, and a test checks it. Then it keeps the sound only while it works on it.

**Later:** bookmark screenshots would help with "this button here". They would come only from the blurred copy.

### Find private details

Runs in the browser, in `web/src/lib/find/`. Our server would have to receive the screen before anything is hidden, so it never happens there.

- **Model:** Flinch 0.12 (Apache 2.0, 14.8 MB, in `web/public/flinch/` with its licence). One small network finds lines of text, one reads them, one decides which are private. ONNX Runtime runs them on the processor.
- **Rules** on the text it read: emails, common key formats, card numbers with a valid check digit, and the value next to a label such as "API key". The model alone missed a key in our demo.
- **Two workers** at most, each on one core. It looks every half second, and skips pictures that didn't change.
- **Between two looks** a detail is covered from the last look without it to the next one without it, along the way the page scrolled.
- **Result:** ordinary solid boxes in the edits, so the export needed no changes.

| Measured here | |
|---|---|
| Our 21-second demo, busy all the way | 31 s in Chrome. The key, 6 names and 6 emails found, and 2 things that aren't private |
| 8-second test page with scrolling | 10 to 14 s in Chrome, 10 s in Firefox. 7 of 7 found, no wrong ones |
| Memory in Chrome | 485 MB before, 1180 MB at most |

By its author's own test Flinch still leaves about a third of private items open somewhere in a video. That's why the page tells people to check.

Rejected: Blink-4.3M scores higher, but its makers have to approve each download.

## 7. Deployment

| Option for the backend | Monthly | Verdict |
|---|---|---|
| **AWS Lightsail** | $7 for 1 GB of memory and 2 TB of traffic | **Chosen.** Always on, fixed address, on an account we already have. We look after the server ourselves |
| Railway Hobby | $5, includes $5 of usage | The first choice before we had AWS. Simplest deploys |
| Render | $7 API + $6 database | Good, costs more. Its free tier is not suited to a live demo |
| Fly.io | not compared | Strong for many regions, which we do not need. I could not confirm its current prices |
| Vercel Functions | | Poor fit: we want a constantly running worker |

**Address:** `sslip.io` turns the server's fixed address into a name, so Caddy can get a real certificate without buying a domain.

**One address for everything.** Vercel forwards `/api/*` to the server, so the browser sees one site. Sign-in cookies are first-party and there is no cross-site setup, except for storage.

**Storage needs CORS** for our site's address, with `ETag` exposed so uploads can be confirmed.

**Environments:** local (PostgreSQL and Garage, an S3-compatible server, both in Docker) and production.

**Release:** `./check`, push to `main` and Vercel deploys the site. `infra/server/deploy` sends the new API to the server and waits until it's healthy. Database changes only add things, so the previous version can always be restored.

**Vercel plan:** from memory, the free Hobby plan is for non-commercial use. Fine for this trial, but check before charging anyone.

### Cost when it grows

From the earlier estimate, at 20 five-minute videos per user each month and about 100 MB each. This covers storage and transcription only:

| Users | First month |
|---|---|
| 100 | about $9 |
| 1,000 | about $87 |
| 10,000 | about $870 |

Storage adds up every month, which is another argument for expiring videos. S3 also charges for downloads after the first 100 GB a month. R2 doesn't, so moving there is the first thing to do if this grows.

**What breaks first:** storage cost, then AI usage if there were no limits, then database size. Not the Rust API.

## 8. Security

| Risk | What we do |
|---|---|
| Guessing links | 128-bit random share ids; identical "not found" for private and missing |
| Reading another user's video | One access function, and a test per endpoint as another user |
| Stolen session | HttpOnly, Secure, SameSite cookies; hashed tokens; server-side sign-out |
| Cross-site requests | Check the `Origin` header on every change |
| Password guessing | Argon2id and rate limits by account and address |
| Script in titles or comments | Shown as text only; strict content security policy |
| Fake or huge uploads | Signed size and type, quota before upload, real check afterwards |
| Leaked keys | Storage, Deepgram and OpenDesign keys only on the backend |
| Private text in logs | Never log titles, transcripts, text on screen, comments or signed links |

## 9. Testing

| Level | Tool | Covers |
|---|---|---|
| Rust logic | `cargo test` | access rules, status steps, plan checking |
| API | `cargo test` with real PostgreSQL | every endpoint as owner, stranger and other user |
| Browser | Playwright with Chrome's fake camera and mic | record, crash, recover, edit, upload, watch |
| Video files | `ffprobe` and text recognition | format, length, sync, no recoverable secrets |
| AI | fixed walkthroughs | valid citations, vague points, planted instructions |
| Live site | short smoke test after each deploy | sign in, upload, watch |

## 10. Main trade-offs

| Choice | We gain | We give up |
|---|---|---|
| Upload after editing | The original stays private; simpler server | Link is ready later than with upload-while-recording |
| Edit in the browser | No video servers to pay for | Slower on weak laptops; the tab must stay open |
| Chrome, Edge and Firefox for recording | Covers most desktop browsers | Firefox recordings need a full re-encode at export; Safari users can only watch at first |
| Camera as a separate track | Reliable in background tabs; movable | Camera recordings always need the full export |
| Plain MP4, one quality | Simple, plays everywhere | No automatic lower quality on slow connections |
| Rust | Low memory, strict states, your preference | Slower first version |
| Jobs in PostgreSQL | One less service | Would need changing at very high volume |

## 11. Not proven yet

Each is tested in the milestone that needs it, before building on top.

| Unknown | Fallback |
|---|---|
| Recording 10+ minutes with our tab in the background | Shorter limit and a warning |
| Screen and camera staying in sync | Correct the offset at export |
| Memory use when exporting 30 minutes | Write the output to disk; lower the limit |
| Playback on Safari and iPhone | Needs a real device |
| Live masks in a background tab | Drop P2-4 |
