# 8x Capture privacy experiment

The closest live demo is [Blink, Dec 16](https://x.com/IgorBlinkk/status/2133234315475710438) from [Heka](https://useheka.com/blink). The founder's sub-30ms claim is unverified here. Compare [Screen Studio 4.1, Oct 22](https://x.com/screenstudio/status/2113309057679527997) and its [review workflow](https://screen.studio/changelog). [Stageglass, Nov 11](https://x.com/Trextxxy/status/2120381007656632642) separates the audience view. No confirmed November match.

## Early test

Run python design/research/ocr.py. results.txt columns are font size in pixels, background, milliseconds including native Tesseract process startup, then exact whitespace-normalized matches for email, phone and synthetic key. Six sparse synthetic 1080p images using Caskaydia Mono Nerd Font. One run per image during rendering. 10/18 strings matched, none at 12px. Recognition errors do not necessarily imply missed regions. This does not measure browser throughput or video detection accuracy.

## Suggested experiment for Claude

Keep raw capture local. Start with manual opaque masks composited into the recorded frames. For assisted review, scan changed regions locally, enlarge small text crops, match labels as well as values, pad boxes and extend across adjacent frames. Flag gaps for review. Mask before encoding the shared file. Generate previews only from that file. Review spoken audio and transcripts separately. Never promise full detection.

Test synthetic secrets appearing for 1, 3 and 30 frames, scrolling terminals, moved windows and harmless lookalikes. Inspect decoded export frames, count exposed frames and incorrectly hidden regions, and measure time to share. Treat any exposed test value as a failed case.
