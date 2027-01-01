# 8x Capture: design system

Status: agreed on 30 December 2026. This file wins over any installed skill.
Based on a brief, the brand's own notes, and a visual review of every reference image. Those sources, in `design/`, are kept on our computer and aren't in the repository.
Where those two disagree, the brand README wins: the symbol is **two opposing triangles forming an X**, not a single prism.

## 1. The idea

**Light through glass.** The interface is black, white and quiet. Light appears only where something is being captured or played.

> Two play triangles meet. The bright point where they cross is the moment worth sharing.

### What I took from each reference

| Reference | What works | What we use | What we leave |
|---|---|---|---|
| **Screen Studio** | Product appears first; big rounded video rising into the first view; one label, one headline, one demo per section | Pacing, centred layout, white-and-grey sentences, large media stage | Purple button, gradient headline |
| **Raycast** | One pool of light behind the product; floating glass bar; small keycaps; mono labels | Light framing the product, keycaps, compact bar | Dense feature grids |
| **Vercel** | Total black, thin lines, big tight type, huge empty space | Geometry, hairlines, generous spacing | Blue accents, left-aligned first section |
| **prism.png** | Dark clear faces, razor-bright edges, small amber edge, violet on the table | The material for all glass | |
| **cube.png** | One compact object in a lot of grainy black | Restraint; slight colour split on one large mark | The word on it, the rainbow strip |
| **hero.webp** | Two glass triangles meeting at a white star, space above for text | Demo poster and social image | Text placed over the glass |

### The balance

**One set of colours, everywhere.** Blue, violet, magenta and coral: the light of the glass X. The landing page shows it at full strength. Inside, it's an edge, a line or a switch, and pictures of light are only where someone starts something. It never sits next to a recording as a wash, so that the recording keeps its own colours.

### Never

Gradient headlines, rainbow buttons, purple fog, cards inside cards, icon-and-text feature grids, made-up logos or testimonials, or a claim the product cannot meet yet.

## 2. Colour

### Neutrals

| Token | Value | Use | Contrast |
|---|---|---|---|
| `canvas` | `#050505` | page background | |
| `surface` | `#101012` | panels, player controls | |
| `raised` | `#18181B` | menus, dialogs, hover | |
| `text` | `#F5F5F5` | main text | 18.7 on canvas |
| `text-2` | `#A5A5AB` | details, descriptions | 8.3 on canvas, 7.8 on surface |
| `text-3` | `#85858C` | hints and placeholders | 5.2 on surface |
| `line` | white at 8% | dividers | decoration only |
| `line-strong` | white at 16% | panel edges, hover | decoration only |
| `control-line` | `#77777F` | borders of inputs and checkboxes | 4.6 on canvas |
| `action` | `#FFFFFF` with `#050505` text | the main button | 20.4 |

### Spectrum

The light of the glass X, always in this order. The logo and the tab icon use the same four:

```css
--spectrum: linear-gradient(100deg,
  #3f9dff, #8b5cff 34%, #e03cf2 68%, #ff5f7e);  /* blue, violet, magenta, coral */
```

**On the landing page:**
1. the glass X at the top, with its beam
2. the prism, once, at the end, where scrolling sends a white beam through it (`spectrum.tsx`). It's dark until the beam arrives, and the glass stays clear: all the colour is in the light. People can turn it (`prism.tsx`). Without a graphics chip it's a picture (`design/demo/art.py`) and the light is flat shapes
   - The light is our own spectrum in seven shades, one for each step: coral at the top to blue at the bottom, the same as the glass X. The light is drawn as light: dense at the glass, thinner with distance, with shafts, haze and soft sides. Never flat bands. Each step's name is white, inside its colour. This is the one place where words stand on the spectrum
   - Pointing at a colour widens and lights it, and shows its step. A click scrolls there
   - It takes about two screens of scrolling. One small recording beside it goes through the same seven steps. At the end all seven are bright, and the white button is below the prism
3. the outline of the header's button, a flat white box: Dashboard when signed in, Sign in when not
4. the edge around the editor people can try

**Inside**, only as a small accent:
1. the line under the open tab
2. switches that are on, the played part of a video, and progress

No pictures of light inside. The glass X is beside the sign-in form, and nowhere after it.

Never on text, never as the fill of a button, and never as a flat gradient behind a page. A person who opens a shared video sees a quiet **Sign in**, because they came to watch.

Text selection is white at 24%. The text cursor, checkboxes and scrollbars use the neutrals above, never browser blue.

### Status

Always a colour **and** a word or icon.

| Token | Value | Use | Contrast on surface |
|---|---|---|---|
| `record` | `#FF5A52` | recording dot | 6.2 |
| `danger` | `#FF8A84` | error text, delete | 8.4 |
| `warning` | `#FFB447` | needs attention, expiring soon | 10.7 |
| `success` | `#3DD68C` | uploaded, copied, an open issue | 10.1 |
| `done` | `#A98BFF` | the icon of a completed issue, nothing else | 7.3 |

White text on solid red was tested at 4.3:1, below the 4.5 minimum. So there are no solid red buttons: recording and delete use red on a dark surface.

**Notes on the timeline** open as a card above their mark when it's pressed or pointed at. A bookmark's card also opens for 4 seconds as the video reaches it. Comments wait to be asked. Bookmarks have their own tab beside the transcript.

**Bookmark labels** are told apart by shape first: a bug, two arrows that swap, and a tick in a circle. All are drawn in white so they do not compete with the timeline.

## 3. Type

- **Instrument Sans** for everything readable.
- **Geist Mono** for timers, timestamps, shortcuts and file sizes, with fixed-width digits so timers do not jitter.

| Style | Size / line | Weight | Letter spacing | Use |
|---|---|---|---|---|
| landing headline | clamp(40px, 5.4vw, 80px) / 1.05 | 600 | -0.02em | one line on a computer |
| landing sections | clamp(30px, 3.4vw, 48px) / 1.1 | 600 | -0.018em | one short line |
| `page-title` | 26px / 1.2 | 600 | -0.025em | page titles inside the app |
| `title-2` | 24 / 30 | 600 | -0.02em | section titles, sign-in and message pages |
| `title-3` | 17 / 24 | 600 | -0.01em | panels, dialogs |
| `body-lg` | 19 / 30 | 400 | 0 | landing text |
| `body` | 15 / 22 | 400 | 0 | the default |
| `small` | 13 / 18 | 500 | 0 | labels, details |
| `mono` | 13 / 18 | 500 | 0 | times |
| `timer` | 28 / 32 | 500 | -0.02em | recording timer |

- Paragraphs are at most 62 characters wide. Headlines are at most two lines on desktop.
- Sentence case everywhere. No all-caps labels.
- **Two-tone sentences** for section text: the key phrase white, the rest `text-2`.
- Phone inputs are 16px, so iPhones do not zoom in.

**Logo:** the current file uses live Arial text, which changes from computer to computer. Convert it to outlines before launch.

## 4. Space, shape and depth

**Spacing (4px base):** 4, 8, 12, 16, 24, 32, 48, 64, 96, 160.

| Where | Value |
|---|---|
| Between related things | 8–12 |
| Inside a panel | 16–24 |
| Between app sections | 32–48 |
| Between landing sections | 160 desktop, 96 phone |

**Corners:** 6 for small items, 10 for buttons and inputs, 14 for panels, 20 for video in the app, 28 for the landing video. A shape inside another uses a smaller radius.

**Depth** comes from lighter surfaces and hairlines, not shadows. Only floating things (menus, dialogs, recording controls) have one: `0 16px 48px rgb(0 0 0 / .6)`.

**Glass** (blurred, see-through) is only for the landing bar and controls that sit over video. A solid fallback is used where blur is unsupported.

**Widths:** landing text 720, landing video 1200, library 1200, share page 1440, forms 400.

**Breakpoints:** 640, 960, 1280.

## 5. Components

### Buttons

| Kind | Look | Rule |
|---|---|---|
| Primary | white, black text | one per screen |
| Secondary | `raised` with a hairline | |
| Quiet | text only, surface on hover | toolbars |
| Danger | `danger` text on `raised` | always followed by a confirmation |

Heights: 32 small, 40 normal, 48 landing. On touch screens everything can be tapped in at least 44×44. While working, the button keeps its width and says what it is doing: "Copying…".

**Focus:** 2px white ring with a 2px gap, on everything.

### Recording controls (floating)

```
┌────────────────────────────────────────┐
│ ● 02:14  │  ⏸  │  bug  ⇄  tick  │  (■)  │
└────────────────────────────────────────┘
```

- One line, 372 by 52, icons only, each with its name on hover. The white circle stops.
- The same bar sits at the bottom of our own page, on dark glass. In Chrome and Edge it is also a window above other apps. In Firefox that window only opens when asked for.
- Pressing a bookmark saves the moment and puts a note field in the bar. It closes by itself after 6 seconds if nobody types.
- A website can't make a window see-through or remove its title bar.
- Red, yellow and blue are ink, chosen to stand out on any page. They aren't used anywhere else in the interface.

- Paused: the dot becomes hollow and the time stands still.
- Mic problem: an amber crossed-out mic replaces the dot. The record page says it in words.
- Pressing a bookmark shows a tick and the saved time for a moment.

### Timeline

One shared component for the player and the editor. In the editor it's directly under the video, however long the list on the right gets.

```
 ●        ◆                   ■              bookmarks
 ▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬|────────────────────    played part in white
 ○     ○○        ○                           comments
 00:14                              01:32
```

- 4px tall, 8px on hover, with a 24px area that responds to the pointer.
- The playhead is a white line. Its light is the only glow in the app.
- Nearby markers merge into a number.
- Works as a keyboard slider and announces the time in words.

### Editor masks

- **Paused:** the text in the picture gets a thin outline and can be tapped. The picture stays as it is.
- **The recording page shows what's recorded**, as large as fits, with Hide and Draw under it (`H` and `P`). A tab or window is live. The whole screen has our page in it, so that shows how it looked just before they came back, and the shared video holds the same picture until they leave.
- **Draw while recording:** the pencil in the controls freezes the picture and the small window grows to show it, with pen, arrow, box, three colours, undo and Done. `Esc` is Done too. Where the desktop keeps that window small, the picture opens in our tab. The voice goes on, and the shared video holds the same picture meanwhile.
- **Copy text:** the picture goes dark except for its text, which gets a thin white outline. A bar at the bottom says what to do and what was copied. On a phone the bar is under the picture.
- **Hide:** the real blur or box in the preview, with a thin white outline while selected.
- **Highlight:** everything outside is dimmed by 60%.
- **Right-click or long press on the video** opens our own menu. On a hidden spot or the camera it's about that; anywhere else it hides, highlights, marks or trims right there, and copies the frame as it will be shared.
- Handles look 10px and respond at 24px. Arrow keys move by 1px, or 10px with Shift.
- Each mask has a named bar on the timeline: "Hide 1", "Highlight 1". Boxes that follow one thing share a row, and show their ends once selected.
- **Find private details:** the result is a list with a switch for each thing, on at first. Private text is shown in mono, so that it can be compared letter by letter.

### Top bar of the landing page

- On the landing page, and on a shared video for people who aren't signed in. No box around it, and it scrolls away with the page.
- **Left:** the logo. **Centre:** the landing page's own sections. **Right:** one button, the way into the app: **Sign in**, or **Dashboard** when signed in. On the landing page it's a flat white box outlined in the spectrum. On a shared video it's plain text.

### Size inside

From 1340 wide, everything inside and on a shared video grows with the window, up to a quarter larger at 1675. The landing page and sign-in don't. So sizes are in `rem`, never `px`, except hairlines and shadows.

### Notes beside a video

- From 1024 wide: a panel on the right, at least 320 or 400 wide, as tall as the window and always in view. It scrolls inside, so the video never leaves. Below that it's under the video.
- **Top:** search, then the tabs. **Bottom:** for the owner, reading the screen. The question and comment fields stay at the bottom of their tabs.

### Sidebar inside

Calm like Notion: one quiet surface, and colour only where it says which thing is which. Built from shadcn's Sidebar (`components/shell`).

- The sidebar is on black, and the page is a sheet beside it, one step lighter (`#0E0E10`) with a hairline.
- **Top:** the logo, then **Search** (`Ctrl K`), which finds every video, project, issue and page by name.
- **Middle:** **Record** with a red dot (not on a phone), Videos, Projects and MCP, then every project under its organization.
- **Bottom:** the person, with Account, Organizations and Sign out. Guests see **Sign in** at the top right of the page.
- The button at the top left, or `Ctrl B`, hides it, and that's remembered. Beside a video it starts hidden, because the video needs the width. On a phone it slides over the page.
- A page is 76rem wide at most (`shell`). Only the page of a video is wider.

### Small colours

- A project has a tile with its first letter, a person has their initials, and an area is a tag. Each has one of our four colours, chosen by its name, so it's always the same one (`lib/tint.ts`).
- They're flat and quiet, with light letters. Never the gradient, and never on a whole card.

### Panels

One kind: near black, a hairline around it, 12 round (`card`). Inside are quiet lines with the name in grey on the left and its value in white on the right. Between rows there is a hairline or only space, never a second box.

### Nothing here yet

A marker on a recording's timeline, a heading, one sentence, and the page's white button. The button isn't at the top as well.

### Video row or card

As a gallery or as a list, whichever they chose last. Image, title, length, date, and a visibility label with icon: Private, Anyone with link, Password, or "Expires in 3h". Titles take up to two lines, then cut off, with the full title on hover and for screen readers.

### Everything else

- **Inputs:** 40 tall, `control-line` border, label always visible above.
- **Dialogs:** 440 wide, and a bottom sheet on phones. Escape closes them and focus returns.
- **Toasts:** bottom centre, one at a time, never the only place an error appears.
- **Tooltips:** only for icon buttons, with the shortcut as a keycap.
- **Loading:** still placeholders shaped like the content. A spinner only for waits under 2 seconds, otherwise real progress.
- **Behaviour** (focus, keyboard, dismissal) comes from UI SDK (`@ui-sdk/react`, exact version pinned because it is in beta). The sidebar and the search come from shadcn (`components/ui`), in our colours. Do not hand-build dialogs, menus, sliders or selects.
- **Icons:** Phosphor, 16 to 20px. Two-tone for places and states, filled for what's open and for play, plain lines inside buttons. No emoji as icons (reactions are the exception).

## 6. Motion

Before adding motion, answer two questions. If either answer is weak, do not animate.

1. **How often is it seen?** Keyboard actions and things done many times a day: no animation. Now and then: standard. Rare, or the first time: there is room for delight.
2. **What is it for?** Feedback, showing where something came from, showing a change of state, or avoiding a jump. "It looks nice" is not a reason inside the app.

| Token | Value | Use |
|---|---|---|
| `--dur-press` | 140ms | pressed state: scale to 0.97 |
| `--dur-fast` | 120ms | hover, colour |
| `--dur-base` | 200ms | menus, tooltips |
| `--dur-exit` | 150ms | anything leaving |
| `--dur-panel` | 280ms | dialogs, sheets |
| `--dur-reveal` | 700ms | landing page only |
| `--ease-out` | `cubic-bezier(.23, 1, .32, 1)` | entering and leaving |
| `--ease-in-out` | `cubic-bezier(.77, 0, .175, 1)` | moving across the screen |

- Animate position, scale and opacity only. Name each property, never `transition: all`.
- Nothing grows from zero. Start at 0.96 and transparent.
- Menus grow from the button that opened them. Dialogs grow from their centre.
- Leave the way it came, a little faster. Every transition can be interrupted.
- One entrance per container: if a panel slides in, its contents are already there.
- Dragging a mask or a trim handle follows the pointer exactly, with no easing.
- Hover movement only on devices that can really hover.

**The signature moment:** the landing page opens with the glass X closed. Within a second it opens by itself, and a film of the real app plays between its halves: a recording with its red dot and its time. Scrolling makes it bigger. Its four parts, Record, Hide, Assign and Fix, are buttons under it. With reduced motion it's simply open, and waits for Play.

**Recording dot:** a slow 2-second pulse. It stays solid when paused.

**Reduced motion:** movement goes, short fades stay. No pulse, no reveal, and the glass is a still image.

## 7. Pages

### Sign in and sign up

- **Desktop:** the form on the left, the glass X on the right. No text on the glass, and its reflection fades out.
- **Phone:** the form only.
- The form is placed from the top, so it stays still when errors appear.
- GitHub comes first, and only when it is set up. Errors sit under their field, and the first one gets focus.
- `loading.svg` appears only when a wait passes 300ms.

### Landing

1. **Bug reports you can watch.** The glass X, which opens on a film of the whole flow without any scrolling.
2. **The story, one film for each step:** hide what's private, hand it to someone, watch the fix. Then two smaller films beside each other: copying text from the video, and asking about it. Each has one heading and one short description.
3. The real editor, on a ten-second sample, to try without an account. Nothing it does is saved or uploaded. Then the prism, the seven steps, and one last button where the light ends.

The films are the real app with an invented customer list (`design/demo/film.mjs`). `design/demo/cut.py` adds the pointer and the zooms, skips the waiting, and puts the controls where they are in a recording of a whole screen. Nobody's face is in them. Every film shows its first picture until it can play, and goes back to it if it can't.

Descriptions are two lines at most on a computer.

**Rule:** a section appears only when its feature is live, and every film is the real product.

### Record

A large preview, and one row under it: the microphone, the camera, **Options**, and the white **Choose what to record**. The preview shows the camera, or says that only the screen is recorded. The microphone and camera are one button each, and name the device while they're on. Options holds what most people set once: sound from the tab, sharing and saving a file on Stop. One line under the row says what happens on Stop.

### Editor

```
┌──────────────────────────────────────────────────────────┐
│ ← Library   Checkout total is wrong ✎        [ Share ]   │
├────────────────────────────────────────────┬─────────────┤
│                                            │ Trim        │
│                 video                      │ Hide        │
│              ┌─────────┐                   │ Highlight   │
│              │ blurred │                   │ Camera      │
│              └─────────┘                   │ ─────────── │
│                                            │ settings of │
│  ▶ 00:14 / 01:32                           │ selection   │
├────────────────────────────────────────────┴─────────────┤
│ ◀▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▬▶  trim            │
│       [ Hide 1 ]          [ Highlight 1 ]                │
└──────────────────────────────────────────────────────────┘
```

A permanent note by the title: "Only on this computer until you share."

### Videos

- Unfinished recordings first, with **Recover** or **Continue upload**.
- Then one grid, newest first: 3 columns, 2 on a tablet, 1 on a phone. Each video says under its title whether it's only on this computer, or who can see it. People look for a video, not for where it's stored.
- A link icon copies the link. Everything else is in the menu. A private video has no link icon.
- One line at the end says what would be lost by clearing the site's data.

### Account and organizations

- **Account:** lines of name and value, then signing out. Signing out everywhere asks first.
- **Organization:** its projects, videos and people, as tabs. **Copy invite link** is its white button.

### Share page

- **Comments first**, open, with one box that says which second it's for. Writing pauses the video. The name is asked for only once someone writes.
- **Transcript** beside it. Bookmarks come next when there are any. Handoff and Ask AI are under **More**.
- The owner has one white button, **Copy link**. Who can watch, expiry, downloads and comments are together under **Sharing**.
- Pausing never puts anything over the picture. **Copy text** does, because it was asked for.

On phones the video stays at the top and the tabs go below it. Branding is limited to the small mark. No popup asking viewers to sign up.

Other states: still uploading, password needed, and unavailable. "Unavailable" uses the same words for private, expired, deleted and wrong links.

### Projects and issues

Built like GitHub, because the people using it already know where things are there.

- **A project is like a repository:** `organization / project`, then Issues, Videos and Settings as tabs. The heading stays on every page of the project.
- **The list:** find, then open and completed on the left and the filters on the right. One line per issue: its state, title and area, then its number, when and who. An issue with a video has a small picture of it at the end of its line.
- **A new issue is one form:** title and details, what to record with, and the assignee and area at the side. It's sent with a recording, a video they have, or neither. On a phone the recording part isn't there.
- **An issue:** title, number and state, then the video, and everything that happened on one line under it, with the box for a comment at the end. Comments are panels, everything else is a small line. Assignee and area are at the side.
- **Complete** is the one white button. It asks how to show the fix: record it, use a video, or neither.
- Open is green and completed is violet, only in the icon and always with a word.
- Areas are tags in their own quiet colour.
- Projects are cards: the tile, the name, its areas, and how much is open.

## 8. Words

Short, plain and specific. Say what happened, whether the recording is safe, and what to do.

| Situation | Text |
|---|---|
| Upload failed | "Upload stopped at 60%. Your recording is safe on this computer." **Try again** |
| Recovered | "We found an unfinished recording from 14:20." **Recover** · Delete |
| Mic blocked | "Chrome is blocking the microphone. Click the icon in the address bar to allow it." |
| Silence | "We can't hear anything from this mic. Try speaking, or choose another." |
| Preparing | "Preparing your video. Keep this tab open." |
| Blur reminder | "Blur hides what's on screen. It doesn't hide what you say." |
| Unavailable | "This video isn't available. The link may be wrong, or the owner may have removed it." |
| Delete | "Delete uploaded copy? The link stops working. The original stays on this computer." |

**Buttons** name the action, and the result uses the same word: "Copy link" gives "Link copied". Two to four words. Loading text ends with "…".

Avoid: "Oops", "Something went wrong", exclamation marks, "seamless", "effortless", and any promise of complete privacy protection.

## 9. Image use

- `hero.webp` (75 KB): demo poster and social image. Keep `hero.png` as the master and do not ship it.
- `mark.svg`: tab icon and compact spaces. In a light theme the tab icon sits on a black tile, because the mark is white. The full logo is never narrower than 144px.
- `prism.png` ends the landing page, cut by `design/demo/art.py`. `cube.png` and the screenshots are **reference only**.
- The demo must be a real 8x Capture recording with invented data.

## 10. What each resource adds

| Resource | What we use it for | What we ignore |
|---|---|---|
| Emil Kowalski's skills | Whether and how things move, drag behaviour, worst-case data | Emoji and playful springs |
| Impeccable | Critique, audit and final polish of a finished screen | Its new-direction process, hooks and telemetry |
| Anthropic frontend-design | Checking a plan is specific to this product | Its warning about near-black: our brief asks for it |
| Taste copywriting | Clear labels, errors and product claims | |
| UI SDK | Accessible behaviour under our own styling | Its default look |
| ThinkUI | Real examples for one specific question | Anything that would replace our identity |

Common signs of a generated page that we ban, from these sources: small labels above headings, 01/02/03 numbering, one coloured word in a headline, three matching cards in a row, arrows added to button text, details joined with middle dots, coloured halos, and monospace used as decoration.

**Our deliberate exceptions:** the near-black canvas, mono for real times and shortcuts, and one soft light on the playhead.

## 11. How every screen is made

1. Look at the closest references in `design/`. Use ThinkUI only for a specific open question: the free plan has 12 calls in total.
2. Write down the composition, the one main action, and every state.
3. Build it with real data.
4. Open it in a real browser with Playwright, and use it.
5. Take desktop (1440) and phone (390) screenshots.
6. Compare them with the references, and list what is wrong, worst first.
7. Fix it, and repeat from step 4 until the list is empty.

## 12. Visual check before calling a page done

Screenshots at 390, 768 and 1440 wide, looked at one by one:

- [ ] the first screen makes it obvious what is recorded and where to start
- [ ] one white button, and it is the right one
- [ ] spectrum only where section 3 lists it, and never on text
- [ ] a very long title, and one with no spaces
- [ ] empty, loading, failed and offline states
- [ ] no sideways scrolling at 390, and nothing broken at 200% zoom
- [ ] whole page usable by keyboard, with visible focus
- [ ] reduced motion on
- [ ] controls readable over both a white and a black video
- [ ] every claim on the page is true today
