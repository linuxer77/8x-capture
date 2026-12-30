# Flip-dot study

A second, independent direction for 8x Capture: a wall of mechanical flip-dots.
Hiding something turns the discs over, and nothing is left underneath.
It deliberately ignores `DESIGN.md` (yellow, no glass, no spectrum). It is a study, not the product.

- `preview.html`: open it directly, no server needed. Drag to hide, look underneath, write your own text, or show your own screen on the board.
- `film.mp4`: 15 seconds, 1920×1080, 60 fps, silent.
- `wall.js`: the board itself, drawn in WebGL2. The page and the film share it.
- `film/`: the timetable and camera.

Render the film again (needs Chrome, ffmpeg and `web/` installed):

    OUT=/tmp/flip node film/render.mjs film 24
    ffmpeg -i /tmp/flip/film-silent.mp4 -c:v libx264 -crf 23 -maxrate 14M -bufsize 28M -pix_fmt yuv420p -movflags +faststart film.mp4

Typeface: Overpass, SIL Open Font License (`fonts/OFL.txt`).
