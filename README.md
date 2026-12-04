# OPM Lyrics Challenge — Karaoke + SoundFont Edition

A Vite + React OPM lyrics party game with synchronized MIDI karaoke and SoundFont-based General MIDI playback.

## Run locally

```bash
npm install
npm run dev
```

The `predev` and `prebuild` scripts download the default `.sf2` bank and copy the SpessaSynth AudioWorklet processor into `public/`. The default SoundFont is approximately 14 MB, so the first preparation/build requires an internet connection.

## Deploy to GitHub + Vercel

1. Push the contents of this folder to a GitHub repository.
2. Import the repository in Vercel.
3. Use `npm run build` as the build command and `dist` as the output directory.
4. Vercel runs `prebuild` automatically to fetch the default SoundFont and prepare the browser audio worklet.

## SoundFont playback

- The game uses `spessasynth_lib` to play MIDI using `.sf2` instruments rather than a basic oscillator synth.
- A compact built-in General MIDI compatible SoundFont is fetched during project preparation and placed at `public/soundfonts/FM_GM_SoundFont_v0_2_1_mini.sf2`.
- You can also upload your own `.sf2` file in the SoundFont Engine panel. Your selected SoundFont is stored in this browser's IndexedDB and used for playback.
- MIDI tracks, instrument program changes, channels and percussion are rendered by the SoundFont synthesizer.
- SoundFont playback requires a modern browser with Web Audio API and AudioWorklet support.

### Default SoundFont attribution

`FM_GM_SoundFont_v0_2_1_mini.sf2` by the OpenSoundFont project / zeittresor, licensed under GNU GPL v3. The project describes it as a compact, experimental GM-compatible FM SoundFont, approximately 14 MB. Source: https://github.com/zeittresor/opensoundfont. The build script fetches the SF2 and its license text directly from the source repository. This is an FM-style bank, so acoustic instruments are synthesized interpretations rather than multisampled studio recordings.

### Audio engine attribution

`spessasynth_lib` and `spessasynth_core` by Spessasus, licensed under Apache License 2.0. https://github.com/spessasus/spessasynth_lib

## Features

- Upload multiple `.mid` / `.midi` files at once; each becomes a song entry.
- Reads standard MIDI lyric meta-events (`0x05`) and text meta-events (`0x01`).
- Synchronized karaoke cues use the lyric event timestamps from the MIDI tempo map.
- General MIDI instrument playback through a selectable SF2 SoundFont.
- Upload a replacement `.sf2` SoundFont; it is saved in the current browser's IndexedDB.
- Randomly hide words, reveal answers, score teams, and manage the song library.
- Song and SoundFont libraries are local to the current browser/device; they do not sync between devices. Clearing site data can remove them.

## Important MIDI compatibility note

Not every `.mid` file contains lyrics. For synchronized karaoke, use a karaoke MIDI file that includes lyric meta-events. A MIDI containing notes only can still play with SoundFont instruments, but the karaoke panel cannot show embedded lyrics from it.

## Rights and permissions

Only upload MIDI files and lyrics that you have permission or the appropriate license to use. The default SoundFont is a separate GPL-3.0 licensed asset; retain its license file and attribution when redistributing the built application.


## MIDI lyric parser fix (example file tested)

- Correctly calculates each `MTrk` chunk boundary before parsing its events. This fixes multi-track MIDI files where lyric tracks were skipped.
- Reads standard MIDI Lyric meta-events (`0x05`) and Text meta-events (`0x01`) across all tracks.
- Preserves trailing spaces between lyric syllables/words and converts carriage-return line markers into line breaks.
- Skips blank line-break events in the live karaoke highlight so the screen does not flash empty lyric cues.
- Verified against the supplied 12-track example MIDI: the parser extracts 408 lyric events from its `Melody` track.


## Follow-up fix for the supplied "Trust in Me" MIDI

The uploaded example was inspected directly. It is a valid 12-track MIDI with a `Melody` track containing 408 standard lyric meta-events (`0x05`). The first lyric cue is timed at approximately 22.42 seconds, so the karaoke screen correctly remains in its pre-lyrics state until that point in playback.

The application now also:
- Re-parses lyrics from previously saved MIDI data when the song library loads, repairing older saved entries that have MIDI bytes but no saved lyric array.
- Updates the song's text lyrics when a MIDI file is attached, not just its timed karaoke cue array.
- Adds a **Re-read lyrics** control beside the MIDI upload control for the selected song.
- Shows the detected lyric-event count and first lyric timestamp before playback, making the 22-second lead-in clear.
- Displays a detected-lyrics preview before the first cue is reached.

The MIDI parser was re-run against the supplied example and returned all 408 lyric events.
