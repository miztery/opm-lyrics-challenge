# OPM Lyrics Challenge — Karaoke Edition

A Vite + React OPM lyrics party game with MIDI karaoke playback.

## Run locally

```bash
npm install
npm run dev
```

## Deploy to GitHub + Vercel

1. Push the contents of this folder to a GitHub repository.
2. Import the repository in Vercel.
3. Keep the detected Vite build settings and deploy.

## Features

- Upload multiple `.mid` / `.midi` files at once from the Song Library. Each file becomes its own song entry; the filename is used as the initial song title.
- Upload or replace a MIDI file for the currently selected song.
- Reads standard MIDI lyric meta-events (`0x05`) and, when those are absent, text meta-events (`0x01`).
- Uses lyric event timing and MIDI tempo events to display synchronized karaoke lyric cues while the melody plays.
- Synthesizes MIDI notes in the browser; this is not the original commercial recording.
- Randomly hide words from the song text, reveal answers, score teams, and manage the song library.
- Stores the library and MIDI data in browser IndexedDB, which supports larger libraries than localStorage. Data stays in that browser/device and is not shared across devices. Clearing site data or changing browsers can remove the library.

## Important MIDI compatibility note

Not every `.mid` file contains lyrics. For synchronized karaoke, use a karaoke MIDI file that includes lyric meta-events. If the file only contains notes, it can still play as a melody, but the karaoke panel will explain that no embedded lyrics were found. You can also add lyrics manually through **Add OPM song**.

## Rights and permissions

The project contains placeholder sample text only. Upload MIDI files and add lyrics only when you have permission or the appropriate license.
