# What I built, and why

Loom is good at "watch this". Developers often need a bit more: show the bug without showing the customer list behind it, and end up with something a person or a coding agent can work from. So 8x Capture is a screen recorder built around three things.

**Privacy you can check.** Loom uploads the original as you record. Here the recording stays on your computer. You trim and hide things in the browser, and only the finished copy is uploaded. Hidden parts are replaced in every frame, so there is nothing underneath to recover. That costs something: sharing isn't instant, because your computer has to prepare the video first. I think that's the right trade when a customer's email or an API key is on the screen.

**A recording that turns into work.** While you record, you can draw on the picture and mark a bug, change or decision. Afterwards you can ask for a transcript and a plan. Each step links to the moment it came from, and what you didn't say is listed as a question instead of being guessed. It copies as Markdown.

**A video you can read.** Most tools understand a recording from what was said. Developers often say nothing, and the error is right there on the screen. So the text in the picture is read too. Press Copy text and the text in the picture lights up, ready to tap. Search for `TypeError` and you land on the second it appeared. And a silent recording still becomes a plan that names the file and line. It's read in the owner's browser from the finished copy, so hidden text isn't in it and the video never goes to an AI. Words come out well. Brackets and quotes are sometimes misread, and the page says so.

## What I put the effort into

- **Not losing recordings.** Every second is saved as you record. I killed the browser ten times in the middle of recording: all ten came back, with 3 seconds missing at most. You can also have a file saved every time you press Stop, because browser data can be cleared.
- **Really removing things.** Trims and blurs make a new video. Tests check every frame of the shared file for the hidden text.
- **Hiding while you record.** Drag over something private and it's covered in the shared copy from that moment.
- **Finding private details for you.** One button reads the video on your own computer and hides emails, keys, passwords and names, also while the page scrolls. It hides first and lets you show what's fine, because the other way round a forgotten check is a leak. It can miss things, and the page says so.
- **Private links that stay private.** One place in the API decides who can watch. Expired, deleted and wrong links all look the same.
- **Video never passes through my server.** It goes from the browser to storage and from storage to the viewer, so one $7 server is enough.

## What I left out

- **Folders, view counts and a desktop app.** They're useful, but they don't make a single recording better.

## How it's built

Next.js on Vercel. A Rust API with PostgreSQL on AWS Lightsail. Private S3 storage. Transcripts by Deepgram, plans by DeepSeek. They're made when you press Stop, or only when you ask if you turn that off.

The demo on the home page was recorded, blurred, shared, commented on and turned into a plan with the app itself. The app in that recording is invented.
