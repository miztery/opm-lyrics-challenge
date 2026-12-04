# OPM Lyrics Challenge

A Vite + React browser game for hosting an OPM missing-lyrics party round.

## Run locally

```bash
npm install
npm run dev
```

## Deploy to GitHub + Vercel

1. Create a GitHub repository (for example, `opm-lyrics-challenge`).
2. Upload/push the contents of this folder to the repository root.
3. In Vercel, choose **Add New → Project**, import the GitHub repository, and keep the detected Vite settings.
4. Click **Deploy**. No environment variables are required.

## Features

- Randomly hide words from a song's entered lyrics (Easy: 1, Medium: 3, Hard: 5).
- Reveal answers, switch songs, adjust the timer, and award points.
- Two-team scoreboard and editable team labels in the source.
- Add, select, and delete songs. The song library is saved in the browser's local storage.
- Responsive neon karaoke-inspired layout.
- Upload `.mid` / `.midi` files per song and play/pause melodies with a built-in synthesizer. MIDI files are saved in the browser local storage; use small files (under 3 MB).

## Lyrics and music rights

The app intentionally ships with sample placeholder text, not copied OPM lyrics or recordings. Add lyrics and audio only when you have permission or the appropriate license. MIDI playback uses synthesized notes from user-uploaded MIDI files; it does not stream copyrighted recordings. Upload only files you have permission to use.
