# 8x Capture

A browser screen recorder for developers sharing private walkthroughs.
Read `SPEC.md` for what to build, `ARCHITECTURE.md` for how, `DESIGN.md` for how it looks, `ROADMAP.md` for what is next.

## Session Logs

Always commit `.claude-logs/` with your changes.
The repository is public: check the logs for keys before every commit (`./check` does this).

## How we work

- **Vertical slices.** Every milestone leaves the app working, deployable and testable by hand.
- **Nothing fake.** No mock APIs, placeholder buttons or hardcoded data. If it is not built, it is not shown.
- **P0 end to end first.** P1 and P2 start only after the user has tested P0.
- The design system applies from day one. Marketing pages and final polish come later.
- After each milestone: run `./check`, use the flow in a real browser, update `ROADMAP.md`, commit, and give the user a short manual test list. Report and fix what you find.
- Tick a roadmap box only after seeing it work. Say what was not tested.

## Rules that must not break

1. The original recording never leaves the user's computer. Only the exported copy is uploaded.
2. Video never passes through our API.
3. Any trim or mask re-encodes the video. Copying frames leaves removed footage inside the file.
4. Only one place in the API decides who can watch.
5. Never log titles, transcripts, text on screen, comments or signed links.

## Design

`DESIGN.md` wins over every installed skill. The brand wins over `design/PROMPT.md`. The `design/` folder is only on this computer: it's not in git.

- Screen Studio for product storytelling, Raycast for light and depth, Vercel for precision, our glass X for identity.
- Mostly black. The spectrum is an edge, never a fill: `DESIGN.md` lists where. It's one set of colours everywhere: blue, violet, magenta, coral. The landing page opens with the glass X and ends with a prism people can turn: once each. Inside the app there are none. Neither is ever on text. The logo keeps its colours.
- One white primary button per screen. The header's button is white too.
- Build every significant screen with the seven steps in `DESIGN.md` section 11, including real desktop and phone screenshots.

### Which skill, when

| Moment | Skill |
|---|---|
| Planning a new screen | `frontend-design`, only to check the plan is specific to us |
| Dialogs, menus, sliders, selects | `ui-sdk` |
| Sidebar, search | shadcn, in `web/src/components/ui` |
| Any animation | `emil-design-eng` |
| Timeline, trim and mask dragging | `gestures` |
| Buttons, errors, empty states | `taste-copywriting` |
| Screen works: try to break it | `break-ui` |
| Screen finished | `impeccable` with `critique`, `audit` or `polish` only |
| Reviewing existing motion | `improve-animations review` |

Do not use Impeccable's `init`, `document`, `craft`, `bolder`, `colorize`, `overdrive` or `hooks`: our direction is already settled. Run its program with `IMPECCABLE_NO_UPDATE_CHECK=1`.
Installed versions are in `.claude/skills/SOURCES.md`.

## Commands

- `./dev` starts the database, storage, API and website.
- `./check` runs every check.
