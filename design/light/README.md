# Light: page and film

Follows `../PROMPT.md`, `../brand/README.md` and `DESIGN.md`. The idea: the two glass triangles are doors.
Where they meet there is light, and the light opens into the recording.

- `preview.html`: open it directly in Chrome or Edge. The demo, your own screen recording, covers and saving all work, on this computer only.
- `film.mp4`: 14 seconds, silent.
- `glass.js`: the glass, ray traced. Each colour bends by its own amount, so the spectrum is real dispersion, not a gradient.
- `demo.js`: the invented app in the demo, and the function that paints covers into the picture.

## Rendering the film

    OUT=/tmp/light node film/render.mjs film

It needs Chrome, FFmpeg and `web/` installed. It uses the processor on purpose. Rendering 32 passes in one go on the
graphics chip froze the desktop on 30 December 2026, so the script refuses to run there. The page draws one or two small passes per
frame, and shows `poster.webp` if the graphics chip stops.

Fonts: Instrument Sans and Geist Mono, SIL Open Font License (`fonts/`).
