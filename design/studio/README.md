# Landing preview

Open ../preview.html in desktop Chromium or serve the design folder on localhost. The preview runs independently of the application. The demo is a 14-second illustration with synthetic order data. Its chapters and timeline are seekable.

Use ../motion/studio/prism-loop.mp4 with poster.webp. This is a muted 8-second H.264 loop at 1440 × 810 and 30 fps. To rebuild run design/motion/studio/render.sh with Bash, GCC with OpenMP, and FFmpeg with libx264 and WebP. The previous design is in ../previous/index.html.

The recorder is for trying the layout. For the app, connect the buttons to the existing capture flow. This prototype records silent WebM in memory and paints fixed opaque rectangles before encoding. Keep the preview visible beside the shared window. Hidden tabs can stall canvas updates. There is no automatic detection, recovery or upload. Only use test data. Review the downloaded file before sharing.

The bundled Instrument Sans and Geist Mono subsets use the OFL licenses in fonts/.
