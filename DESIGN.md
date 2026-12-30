# 8x Capture: design system

Status: agreed on 30 December 2026. This file wins over any installed skill.
Based on `design/PROMPT.md`, `design/brand/README.md`, and a visual review of every image in `design/`.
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

**Prism light belongs to the landing page.** Inside, the spectrum is only a thin edge on a few panels, and the light is only where someone starts: the first workspace, an invite, and connecting an agent. It never sits next to a picture as a wash, so that a recording keeps its own colours.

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

Taken from the logo, always in this order:

```css
--spectrum: linear-gradient(100deg,
  #fff 0%, #7deaff 16%, #9171ff 32%, #fff 50%, #ffb447 72%, #ff8cae 86%, #fff 100%);
```

**On the landing page**, in four places:
1. glass artwork
2. prism light: pictures of white light split by glass, traced ray by ray (`design/demo/light.py`), always behind the content
3. glass edges: pictures have a fine line that turns to colour at two corners
4. the outline of the header's button, a flat white box: Dashboard when signed in, Sign in when not. This one is also on shared videos

**Inside**, on the notes beside a video and on the team screens:
1. a glass edge around the panel or card
2. the line under the open tab
3. the outline of the one thing to do in a panel, on a dark button (`glass`)
4. prism light where someone starts something: the first workspace, an invite, and connecting an agent. Never in an empty list, tab or card. Those get an icon or a first letter on a glass tile

The logo keeps its colours everywhere. Progress and the played part of a video are white. On the other screens, glass artwork is grey.

Never on text, never as the fill of a button, and never as a flat gradient behind a page. Text over prism light has to stay as readable as on black.

Text selection is white at 24%. The text cursor, checkboxes and scrollbars use the neutrals above, never browser blue.

### Status

Always a colour **and** a word or icon.

| Token | Value | Use | Contrast on surface |
|---|---|---|---|
| `record` | `#FF5A52` | recording dot | 6.2 |
| `danger` | `#FF8A84` | error text, delete | 8.4 |
| `warning` | `#FFB447` | needs attention, expiring soon | 10.7 |
| `success` | `#3DD68C` | uploaded, copied | 10.1 |

White text on solid red was tested at 4.3:1, below the 4.5 minimum. So there are no solid red buttons: recording and delete use red on a dark surface.

**Bookmark labels** are told apart by shape first: Bug ●, Change ◆, Decision ■. All are drawn in white so they do not compete with the timeline.

## 3. Type

- **Instrument Sans** for everything readable.
- **Geist Mono** for timers, timestamps, shortcuts and file sizes, with fixed-width digits so timers do not jitter.

| Style | Size / line | Weight | Letter spacing | Use |
|---|---|---|---|---|
| `display` | clamp(44px, 6vw, 80px) / 1.0 | 600 | -0.04em | landing headline |
| `title-1` | clamp(32px, 4vw, 52px) / 1.05 | 600 | -0.03em | landing sections |
| `page-title` | clamp(28px, 3vw, 40px) / 1.1 | 600 | -0.03em | page titles inside the app |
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
│ ● 02:14 │ ⏸  ●  ◆  ■  ✎  ⊘ │ (■)       │
└────────────────────────────────────────┘
```

- One line, 366 by 52, icons only, each with its name on hover. The white circle stops.
- The same bar sits at the bottom of our own page, on dark glass. In Chrome and Edge it is also a window above other apps. In Firefox that window only opens when asked for.
- ✎ adds the tools to the same line, and the live picture above it: ✎ ↗ ▭, three colours, undo, clear and close. Closing clears the drawings and shrinks the window again.
- ⊘ hides: drag over the live picture. Closing keeps it hidden, and the button stays white while anything is.
- A website can't make a window see-through or remove its title bar.
- Red, yellow and blue are ink, chosen to stand out on any page. They aren't used anywhere else in the interface.

- Paused: the dot becomes hollow and the time stands still.
- Mic problem: an amber crossed-out mic replaces the dot. The record page says it in words.
- Pressing a bookmark shows a tick and the saved time for a moment.

### Timeline

One shared component for the player and the editor.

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
- **Copy text:** the picture goes dark except for its text, which gets a thin white outline. A bar at the bottom says what to do and what was copied. On a phone the bar is under the picture.
- **Hide:** the real blur or box in the preview, with a thin white outline while selected.
- **Highlight:** everything outside is dimmed by 60%.
- Handles look 10px and respond at 24px. Arrow keys move by 1px, or 10px with Shift.
- Each mask has a named bar on the timeline: "Hide 1", "Highlight 1". Boxes that follow one thing share a row, and show their ends once selected.
- **Find private details:** the result is a list with a switch for each thing, on at first. Private text is shown in mono, so that it can be compared letter by letter.

### Top bar

- Only on the landing page and on shared videos. No box around it, and it scrolls away with the page.
- **Left:** the logo. **Centre:** the landing page's own sections. **Right:** one button, the way into the app: **Sign in**, or **Dashboard** when signed in. It's a flat white box outlined in the spectrum, on both pages.

### Size inside

From 1340 wide, everything inside and on a shared video grows with the window, up to a quarter larger at 1675. The landing page and sign-in don't. So sizes are in `rem`, never `px`, except hairlines and shadows.

### Notes beside a video

- From 1024 wide: a panel on the right, at least 320 or 400 wide, as tall as the window and always in view. It scrolls inside, so the video never leaves. Below that it's under the video.
- **Top:** search, then the tabs. **Bottom:** for the owner, reading the screen. The question and comment fields stay at the bottom of their tabs.

### Sidebar

- On every page inside, from the left edge, always in view. It replaces the top bar.
- **Top:** the logo and the pages. **Bottom:** the person's name, which opens their account, and Sign out. Guests see Sign in and Sign up.
- 224 wide with names. Below 1024 it's 64 wide with icons only. On a phone it's a bar along the bottom with four places.
- Signing in from a page comes back to it. Sign-in pages have no sidebar.

### Video row or card

Image, title, length, date, and a visibility label with icon: Private, Anyone with link, Password, or "Expires in 3h". Titles take up to two lines, then cut off, with the full title on hover and for screen readers.

### Everything else

- **Inputs:** 40 tall, `control-line` border, label always visible above.
- **Dialogs:** 440 wide, and a bottom sheet on phones. Escape closes them and focus returns.
- **Toasts:** bottom centre, one at a time, never the only place an error appears.
- **Tooltips:** only for icon buttons, with the shortcut as a keycap.
- **Loading:** still placeholders shaped like the content. A spinner only for waits under 2 seconds, otherwise real progress.
- **Behaviour** (focus, keyboard, dismissal) comes from UI SDK (`@ui-sdk/react`, exact version pinned because it is in beta). We only write the styling. Do not hand-build dialogs, menus, sliders or selects.
- **Icons:** Lucide, 1.5px lines, 16 or 20px. No emoji as icons (reactions are the exception).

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

**The signature moment:** on the landing page, scrolling pulls the glass X apart. The real recording starts playing between the halves and grows until it fills the screen, then the page moves on. Scrolling back reverses it. With reduced motion it is simply open, and waits for Play.

**Recording dot:** a slow 2-second pulse. It stays solid when paused.

**Reduced motion:** movement goes, short fades stay. No pulse, no reveal, and the glass is a still image.

## 7. Pages

### Sign in and sign up

- **Desktop:** the form on the left, the glass X on the right. No text on the glass, and its reflection fades out.
- **Phone:** the form only.
- The form is placed from the top, so it stays still when errors appear.
- GitHub comes first, and only when it is set up. Errors sit under their field, and the first one gets focus.
- `loading.svg` appears only when a wait passes 300ms.
- `design/motion/prism.mp4` is saved for the landing page.

### Landing

```
┌───────────────────────────────────────────────────────────┐
│ 8X Capture                         Sign in  [Start rec.]  │
│                                                           │
│                   Show the bug.                           │
│              Keep the rest private.                       │
│    Record in your browser. Blur what's private.           │
│         The original never leaves your computer.          │
│                    [ Start recording ]                    │
│      Chrome, Edge and Firefox. No account to record.      │
│   ┌───────────────────────────────────────────────────┐   │
│   │             glass X, then the real demo           │   │
└───┴───────────────────────────────────────────────────┴───┘
```

Then one continuous story using the same recording, each step shown with the real interface:

1. **Catch the bug.** The recording controls, with Bug pressed at 00:14.
2. **Hide the email.** The editor, with a blur box over a customer's address.
3. **Send the link.** The share page on a phone.
4. **Hear back at 00:14.** A comment on that exact moment.
5. **Hand it over.** The plan, with a step linked to 00:14.

Headings are two short lines, and descriptions two lines at most on a computer.

Then: a short, plain explanation of what stays on your computer and what is sent; common questions with honest limits; one final button.

**Rule:** a section appears only when its feature is live. "Keep the rest private" can be used only once masks work. Until then the headline is **"Show the bug. Send the link."**

### Record

One centred panel, nothing else on the page.

```
        ┌───────────── camera preview ────────────┐
        └─────────────────────────────────────────┘
        Mic      [MacBook microphone      ▾]  ▮▮▮▮▯▯
        Camera   [Off                     ▾]
        Tab audio                             [ on ]

                 [ Choose what to record ]
        You'll pick a tab, window or screen next.
```

After stopping, it goes straight to the editor.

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

### Library

- Unfinished local recordings first, in their own row, with **Recover** or **Continue upload**.
- Then a grid: 3 columns, 2 on tablet, a simple list on phones.
- As wide as the share page: 1440 at most.
- The title and **Start recording** stay in the same place, with or without recordings.
- "On this computer" and "Uploaded" are separate lists. A private recording offers **Manage access** first, the others **Copy link**. The rest is in the menu.
- **Empty:** the glass X and what to expect. The one button is still at the top.

### Account

Name and email, then one row each for sign-in details, this browser and every device. Signing out everywhere asks first.

### Share page

```
┌───────────────────────────────────────┬──────────────────┐
│                                       │ Comments         │
│                video                  │ Transcript       │
│                                       │ Plan             │
├───────────────────────────────────────┤                  │
│ Checkout total is wrong               │ 00:14  Sam       │
│ Priya, 2 hours ago    Expires in 22h  │ Happens for me   │
│ 👍 👀 🎉                              │ too, on Firefox  │
│                                       │ [ Comment at… ]  │
└───────────────────────────────────────┴──────────────────┘
```

On phones the video stays at the top and the tabs go below it. Branding is limited to the small mark. No popup asking viewers to sign up.

Other states: still uploading, password needed, and unavailable. "Unavailable" uses the same words for private, expired, deleted and wrong links.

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
- `design/light/mark.svg`: tab icon and compact spaces. In a light theme the tab icon sits on a black tile, because the mark is white. The full logo is never narrower than 144px.
- `prism.png`, `cube.png` and the screenshots are **reference only** and never appear on the site.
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
