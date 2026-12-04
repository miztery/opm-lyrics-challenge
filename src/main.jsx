import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Midi } from '@tonejs/midi';
import { Sequencer, WorkletSynthesizer } from 'spessasynth_lib';
import { Music2, Play, Pause, SkipForward, Eye, Plus, Trash2, Trophy, Users, Clock3, RotateCcw, Sparkles, Upload, AudioLines } from 'lucide-react';
import './style.css';

const starterSongs = [
  { id: 1, title: 'Sample OPM Round 1', artist: 'Add your own artist', lyrics: 'Palitan ang linyang ito ng lyrics na may pahintulot kang gamitin.\nIlagay ang bawat linya sa sariling row.\nPindutin ang Hide Words para gumawa ng puzzle.' },
  { id: 2, title: 'Sample OPM Round 2', artist: 'Add your own artist', lyrics: 'Ito ay sample text lamang para masubukan ang game.\nIdagdag ang paborito mong OPM song sa Song Library.\nHulaan ang nawawalang salita at kunin ang puntos!' }
];
const tokenize = (text) => text.split(/(\s+)/).map((part, i) => ({ part, i, word: /[A-Za-zÀ-ÿ0-9]/.test(part) }));
// Read standard MIDI lyric meta-events (0x05) and text meta-events (0x01).
// Important: read the track length BEFORE calculating its end. Some MIDI files
// (including the supplied example) contain several tracks and expose this offset bug.
function extractMidiLyrics(buffer) {
  const view = new DataView(buffer);
  let pos = 0;
  const u8 = () => view.getUint8(pos++);
  const u16 = () => { const n = view.getUint16(pos); pos += 2; return n; };
  const u32 = () => { const n = view.getUint32(pos); pos += 4; return n; };
  const ascii = (length) => {
    const value = new TextDecoder('ascii').decode(new Uint8Array(buffer, pos, length));
    pos += length;
    return value;
  };
  const readVLQ = (limit) => {
    let value = 0, byte, count = 0;
    do {
      if (pos >= limit || count++ > 3) throw new Error('Invalid MIDI variable-length quantity');
      byte = u8();
      value = (value << 7) | (byte & 0x7f);
    } while (byte & 0x80);
    return value;
  };
  if (ascii(4) !== 'MThd') throw new Error('Invalid MIDI header');
  const headerLength = u32();
  const format = u16();
  const trackCount = u16();
  const division = u16();
  if (headerLength > 6) pos = 8 + headerLength;
  if (division & 0x8000) return [];
  const events = [];
  const tempos = [{ tick: 0, us: 500000 }];

  for (let track = 0; track < trackCount && pos + 8 <= view.byteLength; track++) {
    const chunkId = ascii(4);
    const trackLength = u32();
    const end = pos + trackLength;
    if (chunkId !== 'MTrk' || end > view.byteLength) throw new Error('Invalid MIDI track chunk');
    let tick = 0;
    let runningStatus = 0;

    while (pos < end) {
      tick += readVLQ(end);
      let status = u8();
      if (status < 0x80) {
        pos--;
        status = runningStatus;
        if (!status) throw new Error('Invalid MIDI running status');
      } else if (status < 0xf0) {
        runningStatus = status;
      }

      if (status === 0xff) {
        const type = u8();
        const length = readVLQ(end);
        if (pos + length > end) throw new Error('Invalid MIDI meta-event length');
        if (type === 0x51 && length === 3) {
          const us = (view.getUint8(pos) << 16) | (view.getUint8(pos + 1) << 8) | view.getUint8(pos + 2);
          tempos.push({ tick, us });
        } else if (type === 0x05 || type === 0x01) {
          // Do not trim: trailing spaces separate lyric syllables/words, and CR marks line breaks.
          const text = new TextDecoder('utf-8').decode(new Uint8Array(buffer, pos, length)).replace(/\0/g, '');
          if (text.length) events.push({ tick, text, lyric: type === 0x05 });
        }
        pos += length;
      } else if (status === 0xf0 || status === 0xf7) {
        const length = readVLQ(end);
        pos += length;
      } else if (status >= 0x80 && status <= 0xef) {
        const kind = status & 0xf0;
        pos += (kind === 0xc0 || kind === 0xd0) ? 1 : 2;
      } else {
        // System-common/realtime messages are uncommon in karaoke files; skip their payload safely.
        const lengths = { 0xf1: 1, 0xf2: 2, 0xf3: 1, 0xf6: 0, 0xf8: 0, 0xfa: 0, 0xfb: 0, 0xfc: 0, 0xfe: 0 };
        pos += lengths[status] ?? 0;
      }
      if (pos > end) throw new Error('MIDI event exceeded its track boundary');
    }
    pos = end;
  }

  const lyricEvents = (events.some(event => event.lyric)
    ? events.filter(event => event.lyric)
    : events.filter(event => event.text.trim().length > 0)
  ).sort((a, b) => a.tick - b.tick);

  tempos.sort((a, b) => a.tick - b.tick);
  const toSeconds = (target) => {
    let seconds = 0, lastTick = 0, us = 500000;
    for (const tempo of tempos) {
      if (tempo.tick > target) break;
      seconds += (tempo.tick - lastTick) * us / division / 1000000;
      lastTick = tempo.tick;
      us = tempo.us;
    }
    return seconds + (target - lastTick) * us / division / 1000000;
  };
  return lyricEvents.map(event => ({
    time: toSeconds(event.tick),
    text: event.text.replace(/\r\n?/g, '\n')
  }));
}
function openSongDB() { return new Promise((resolve, reject) => { const request = indexedDB.open('opm-lyrics-challenge', 1); request.onupgradeneeded = () => request.result.createObjectStore('library'); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); }); }
async function loadSongLibrary() { const db = await openSongDB(); return new Promise((resolve, reject) => { const request = db.transaction('library', 'readonly').objectStore('library').get('songs'); request.onsuccess = () => resolve(request.result || null); request.onerror = () => reject(request.error); }); }
async function saveSongLibrary(songs) { const db = await openSongDB(); return new Promise((resolve, reject) => { const tx = db.transaction('library', 'readwrite'); tx.objectStore('library').put(songs, 'songs'); tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); }); }
async function loadSavedSoundFont() { const db = await openSongDB(); return new Promise((resolve, reject) => { const request = db.transaction('library', 'readonly').objectStore('library').get('soundfont'); request.onsuccess = () => resolve(request.result || null); request.onerror = () => reject(request.error); }); }
async function saveSoundFont(data) { const db = await openSongDB(); return new Promise((resolve, reject) => { const tx = db.transaction('library', 'readwrite'); tx.objectStore('library').put(data, 'soundfont'); tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); }); }
function bufferToBase64(buffer) { const bytes = new Uint8Array(buffer); let binary = ''; const chunk = 0x8000; for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk)); return btoa(binary); }
function App() {
  const [songs, setSongs] = useState(() => { try { return JSON.parse(localStorage.getItem('opm-songs')) || starterSongs; } catch { return starterSongs; } });
  const [songIndex, setSongIndex] = useState(0);
  const [difficulty, setDifficulty] = useState('Medium');
  const [teamMode, setTeamMode] = useState(true);
  const [teamNames, setTeamNames] = useState(['Team A', 'Team B']);
  const [scores, setScores] = useState([0, 0]);
  const [activeTeam, setActiveTeam] = useState(0);
  const [timer, setTimer] = useState(60);
  const [roundDuration, setRoundDuration] = useState(60);
  const [showAnswer, setShowAnswer] = useState(false);
  const [hidden, setHidden] = useState([]);
  const [playing, setPlaying] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [draft, setDraft] = useState({ title: '', artist: '', lyrics: '', midiData: '', midiName: '', midiLyrics: [] });
  const synthRef = useRef(null);
  const sfSynthRef = useRef(null);
  const sequencerRef = useRef(null);
  const loadedMidiRef = useRef('');
  const audioContextRef = useRef(null);
  const soundFontReadyRef = useRef(false);
  const [soundFontStatus, setSoundFontStatus] = useState('Built-in SoundFont will load when you play a song');
  const [soundFontName, setSoundFontName] = useState('Open FM/GM SoundFont');
  const [soundFontBusy, setSoundFontBusy] = useState(false);
  const [midiError, setMidiError] = useState('');
  const [karaokePosition, setKaraokePosition] = useState(-1);
  const [bulkStatus, setBulkStatus] = useState('');
  const song = songs[songIndex] || songs[0];
  const currentLyric = karaokePosition >= 0 ? (song?.midiLyrics?.[karaokePosition]?.text || '').trim() : '';
  const karaokeCues = song?.midiLyrics || [];
  const karaokeWindowStart = Math.max(0, karaokePosition - 3);
  const karaokeWindow = karaokeCues.slice(karaokeWindowStart, karaokeWindowStart + 9).map((cue, offset) => ({ ...cue, index: karaokeWindowStart + offset })).filter(cue => cue.text.trim());
  const nextLyric = karaokeCues.slice(karaokePosition + 1).find(cue => cue.text.trim())?.text.trim() || '';
  useEffect(() => { loadSongLibrary().then(saved => { if (saved?.length) setSongs(saved); }).catch(() => {}); }, []);
  useEffect(() => { setKaraokePosition(-1); setPlaying(false); setTimer(roundDuration); }, [songIndex]);
  const words = useMemo(() => tokenize(song?.lyrics || ''), [song]);
  const eligible = words.filter(x => x.word && x.part.length > 2);
  const hideCount = difficulty === 'Easy' ? 1 : difficulty === 'Medium' ? 3 : 5;
  const masked = words.map((w, idx) => hidden.includes(idx) && !showAnswer ? '▰▰▰▰' : w.part).join('');
  function persist(next) { setSongs(next); saveSongLibrary(next).catch(err => { console.error(err); setMidiError('Could not save the song library. Check available browser storage.'); }); }
  function readMidiFile(file, onLoaded) {
    setMidiError('');
    if (!file) return;
    if (!/\.(mid|midi)$/i.test(file.name)) { setMidiError(`${file.name}: please choose a .mid or .midi file.`); return; }
    if (file.size > 3 * 1024 * 1024) { setMidiError(`${file.name}: file is over 3 MB. Please use a smaller MIDI file.`); return; }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const dataUrl = String(reader.result);
        const bytes = Uint8Array.from(atob(dataUrl.split(',')[1]), c => c.charCodeAt(0));
        const midiLyrics = extractMidiLyrics(bytes.buffer);
        onLoaded(dataUrl.split(',')[1] || '', file.name, midiLyrics);
      } catch (err) { console.error(err); setMidiError(`Could not parse lyric events in ${file.name}; the melody file was still added without synchronized lyrics.`); onLoaded(dataUrl.split(',')[1] || '', file.name, []); }
    };
    reader.onerror = () => setMidiError(`Could not read ${file.name}.`);
    reader.readAsDataURL(file);
  }
  function attachMidi(file) {
    readMidiFile(file, (midiData, midiName, midiLyrics) => {
      const next = songs.map((item, i) => i === songIndex ? { ...item, midiData, midiName, midiLyrics } : item);
      persist(next); setMidiError('');
      if (!midiLyrics.length) setMidiError('MIDI uploaded, but it contains no standard lyric events. Add lyrics manually in the song editor.');
    });
  }
  function importMultipleMidi(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    const valid = files.filter(f => /\.(mid|midi)$/i.test(f.name) && f.size <= 3 * 1024 * 1024);
    if (!valid.length) { setMidiError('Choose one or more .mid/.midi files under 3 MB each.'); return; }
    let completed = 0; const imported = [];
    setBulkStatus(`Importing 0 of ${valid.length} MIDI files…`); setMidiError('');
    valid.forEach(file => readMidiFile(file, (midiData, midiName, midiLyrics) => {
      imported.push({ id: Date.now() + completed + Math.random(), title: file.name.replace(/\.(mid|midi)$/i, '').replace(/[_-]+/g, ' '), artist: 'OPM Artist', lyrics: midiLyrics.map(x => x.text).join(''), midiData, midiName, midiLyrics });
      completed += 1; setBulkStatus(`Imported ${completed} of ${valid.length} MIDI files…`);
      if (completed === valid.length) {
        const next = [...songs, ...imported]; persist(next); setSongIndex(next.length - 1); setHidden([]); setShowAnswer(false);
        setBulkStatus(`${imported.length} MIDI file(s) added to your song library.`);
      }
    }));
    if (valid.length !== files.length) setMidiError('Some files were skipped. Only .mid/.midi files under 3 MB each are supported.');
  }
  async function initialiseSoundFont(customBuffer = null, customName = '') {
    if (soundFontReadyRef.current && !customBuffer) return;
    setSoundFontBusy(true);
    setSoundFontStatus('Loading SoundFont… this may take a few seconds');
    try {
      let sfBuffer = customBuffer;
      let label = customName;
      if (!sfBuffer) {
        const saved = await loadSavedSoundFont().catch(() => null);
        if (saved?.data) { sfBuffer = Uint8Array.from(atob(saved.data), c => c.charCodeAt(0)).buffer; label = saved.name || 'Custom SoundFont'; }
      }
      if (!sfBuffer) {
        const localUrl = `${import.meta.env.BASE_URL}soundfonts/FM_GM_SoundFont_v0_2_1_mini.sf2`;
        let response = await fetch(localUrl);
        if (!response.ok) response = await fetch('https://raw.githubusercontent.com/zeittresor/opensoundfont/main/FM_GM_SoundFont_v0_2_1_mini.sf2');
        if (!response.ok) throw new Error('Could not download the built-in SoundFont. Upload an .sf2 file to continue.');
        sfBuffer = await response.arrayBuffer();
        label = 'Open FM/GM SoundFont (built-in)';
      }
      if (!audioContextRef.current) {
        const context = new AudioContext();
        await context.audioWorklet.addModule(`${import.meta.env.BASE_URL}spessasynth_processor.min.js`);
        const synth = new WorkletSynthesizer(context);
        synth.connect(context.destination);
        await synth.soundBankManager.addSoundBank(sfBuffer, 'main');
        await synth.isReady;
        audioContextRef.current = context;
        sfSynthRef.current = synth;
        sequencerRef.current = new Sequencer(synth);
      } else if (customBuffer) {
        await sfSynthRef.current.soundBankManager.addSoundBank(sfBuffer, 'custom');
      }
      soundFontReadyRef.current = true;
      setSoundFontName(label || 'Custom SoundFont');
      setSoundFontStatus('SoundFont ready — MIDI instruments enabled');
    } catch (err) {
      console.error(err);
      setSoundFontStatus(err.message || 'SoundFont could not be loaded');
      throw err;
    } finally { setSoundFontBusy(false); }
  }
  async function uploadSoundFont(file) {
    if (!file) return;
    if (!/\.sf2$/i.test(file.name)) { setMidiError('Please select a valid .sf2 SoundFont file.'); return; }
    if (file.size > 120 * 1024 * 1024) { setMidiError('SoundFont is too large. Please use an SF2 file under 120 MB.'); return; }
    try {
      const buffer = await file.arrayBuffer();
      const bytes = new Uint8Array(buffer);
      if (String.fromCharCode(...bytes.slice(0, 4)) !== 'RIFF' || String.fromCharCode(...bytes.slice(8, 12)) !== 'sfbk') throw new Error('This does not appear to be a valid SoundFont 2 file.');
      const data = bufferToBase64(buffer);
      await saveSoundFont({ name: file.name, data });
      // Recreate the synth so the selected SoundFont becomes the active bank.
      if (audioContextRef.current) { await audioContextRef.current.close(); audioContextRef.current = null; sfSynthRef.current = null; sequencerRef.current = null; loadedMidiRef.current = ''; soundFontReadyRef.current = false; }
      await initialiseSoundFont(buffer, file.name);
      setMidiError('');
    } catch (err) { console.error(err); setMidiError(err.message || 'Unable to load this SoundFont.'); }
  }
  async function toggleMidi() {
    if (!song?.midiData) return;
    try {
      await initialiseSoundFont();
      await audioContextRef.current.resume();
      const seq = sequencerRef.current;
      if (playing && !seq.paused) { seq.pause(); setPlaying(false); return; }
      if (loadedMidiRef.current === String(song.id) && !seq.isFinished) {
        if (timer <= 0) setTimer(roundDuration);
        seq.play(); setPlaying(true); return;
      }
      const bytes = Uint8Array.from(atob(song.midiData), c => c.charCodeAt(0));
      seq.loadNewSongList([{ binary: bytes.buffer, fileName: song.midiName || `${song.title}.mid` }]);
      loadedMidiRef.current = String(song.id);
      setTimer(roundDuration);
      seq.play(); setPlaying(true); setKaraokePosition(-1);
    } catch (err) { console.error(err); setMidiError(err.message || 'Unable to play this MIDI file.'); setPlaying(false); }
  }
  useEffect(() => {
    if (!playing || !sequencerRef.current) return;
    const timerId = window.setInterval(() => {
      const seq = sequencerRef.current;
      if (!seq) return;
      const currentTime = seq.currentTime || 0;
      const cues = song?.midiLyrics || [];
      let active = -1;
      for (let i = 0; i < cues.length; i++) { if (cues[i].time <= currentTime) { if (cues[i].text.trim()) active = i; } else break; }
      setKaraokePosition(active);
      if (seq.isFinished || (seq.duration > 0 && currentTime >= seq.duration)) { setPlaying(false); setKaraokePosition(-1); }
    }, 100);
    return () => window.clearInterval(timerId);
  }, [playing, song]);
  useEffect(() => {
    if (!playing) return;
    const countdownId = window.setInterval(() => {
      setTimer(current => {
        if (current <= 1) {
          window.clearInterval(countdownId);
          sequencerRef.current?.pause();
          setPlaying(false);
          setKaraokePosition(-1);
          return 0;
        }
        return current - 1;
      });
    }, 1000);
    return () => window.clearInterval(countdownId);
  }, [playing]);
  function resetRoundTimer() {
    sequencerRef.current?.pause();
    setPlaying(false);
    setTimer(roundDuration);
    setKaraokePosition(-1);
  }
  function makePuzzle() {
    const pool = eligible.map(w => w.i);
    const count = Math.min(hideCount, pool.length);
    const picks = [];
    while (picks.length < count) { const n = pool[Math.floor(Math.random() * pool.length)]; if (!picks.includes(n)) picks.push(n); }
    setHidden(picks); setShowAnswer(false); setTimer(roundDuration);
  }
  function nextSong() { sequencerRef.current?.pause(); setPlaying(false); setSongIndex(i => (i + 1) % songs.length); setHidden([]); setShowAnswer(false); setTimer(roundDuration); setPlaying(false); }
  function award(points = 1) { setScores(s => s.map((v, i) => i === activeTeam ? v + points : v)); setActiveTeam(t => (t + 1) % 2); }
  function addSong(e) { e.preventDefault(); if (!draft.title.trim() || !draft.lyrics.trim()) return; const next = [...songs, { ...draft, id: Date.now() }]; persist(next); setSongIndex(next.length - 1); setDraft({ title: '', artist: '', lyrics: '', midiData: '', midiName: '', midiLyrics: [] }); setEditorOpen(false); setHidden([]); }
  function removeSong(id) { sequencerRef.current?.pause(); setPlaying(false); const next = songs.filter(s => s.id !== id); persist(next); setSongIndex(0); setHidden([]); }
  return <div className="app-shell">
    <header className="topbar"><div className="brand"><div className="brand-icon"><Music2 size={23}/></div><div><div className="brand-name">OPM <span>LYRICS</span> CHALLENGE</div><div className="brand-sub">SING IT. COMPLETE IT. OWN THE STAGE.</div></div></div><div className="top-pill"><span className="live-dot"/> PARTY MODE</div></header>
    <main>
      <section className="hero"><div className="eyebrow"><Sparkles size={14}/> THE ULTIMATE OPM WORD-GUESSING GAME</div><h1>Can you complete<br/><span>the lyrics?</span></h1><p>Familiar songs. Missing words. One chance to prove you're the ultimate OPM fan.</p></section>
      <section className="score-row">
        {(teamMode ? teamNames : ['Player 1', 'Player 2']).map((name, i) => <div className={`score-card ${activeTeam === i ? 'active' : ''}`} key={i}><div className="team-label"><Users size={15}/> {name}</div><div className="score-num">{scores[i]}</div><div className="score-caption">POINTS</div>{activeTeam === i && <div className="turn-tag">YOUR TURN</div>}</div>)}
      </section>
      <section className="game-grid">
        <div className="game-panel">
          <div className="panel-top"><div className="round-label">NOW PLAYING <span>• ROUND {songIndex + 1}</span></div><div className={`timer ${timer <= 10 ? 'timer-urgent' : ''}`}><Clock3 size={16}/>{String(Math.floor(timer / 60)).padStart(2,'0')}:{String(timer % 60).padStart(2,'0')}</div></div>
          <div className="song-info"><div className="album-art"><Music2 size={38}/><span>OPM</span></div><div><div className="song-title">{song?.title}</div><div className="song-artist">{song?.artist || 'Unknown artist'}</div><div className="song-chip">LYRICS ROUND</div></div></div>
          <div className="midi-player"><div className="midi-details"><AudioLines size={17}/><span><b>MIDI MELODY</b><small>{song?.midiName || 'No MIDI file attached'}</small></span></div><div className="midi-actions"><label className="midi-upload"><Upload size={14}/> {song?.midiData ? 'Replace MIDI' : 'Upload .MID'}<input type="file" accept=".mid,.midi,audio/midi,audio/x-midi" onChange={e => { attachMidi(e.target.files?.[0]); e.target.value = ''; }}/></label><button className="midi-play" onClick={toggleMidi} disabled={!song?.midiData || soundFontBusy}>{playing ? <Pause size={15}/> : <Play size={15}/>} {playing ? 'Pause' : 'Play melody'}</button></div></div><div className="soundfont-panel"><div className="soundfont-info"><b>♫ SOUNDFONT ENGINE</b><small>{soundFontName} · {soundFontStatus}</small></div><label className="soundfont-upload"><Upload size={13}/> Choose .SF2<input type="file" accept=".sf2,application/octet-stream" onChange={e => { uploadSoundFont(e.target.files?.[0]); e.target.value = ''; }}/></label></div>{midiError && <div className="midi-error">{midiError}</div>}
          <div className="lyrics-box"><div className="lyrics-head"><span>COMPLETE THE LYRICS</span><span>{hidden.length} WORDS HIDDEN</span></div><div className="lyrics-text">{masked.split('\n').map((line, i) => <div key={i}>{line || <>&nbsp;</>}</div>)}</div><div className="lyrics-foot">Fill in the missing words before time runs out!</div></div>
          <div className="karaoke-screen"><div className="karaoke-top"><span><AudioLines size={14}/> LIVE KARAOKE</span><span>{song?.midiLyrics?.length ? `${song.midiLyrics.length} SYNCED LYRIC CUES` : 'NO EMBEDDED LYRICS'}</span></div>{song?.midiLyrics?.length ? <><div className="karaoke-stage">{karaokePosition < 0 ? <div className="karaoke-ready">♪ Get ready to sing! ♪<small>{playing ? 'Waiting for the first lyric…' : 'Press Play melody to begin'}</small></div> : <div className="karaoke-rolling">{karaokeWindow.map(cue => <span key={`${cue.index}-${cue.time}`} className={cue.index === karaokePosition ? 'lyric-active' : cue.index < karaokePosition ? 'lyric-past' : 'lyric-upcoming'}>{cue.text}</span>)}</div>}</div><div className="karaoke-next">{playing ? 'Sing along — the highlighted words follow the melody' : 'Your lyrics will light up in sync with the music'}</div></> : <div className="karaoke-empty">This MIDI file has no embedded lyric events. Try a karaoke MIDI (.mid) that contains lyrics, or add lyrics manually to use the word-guessing round.</div>}</div>
          <div className="controls"><button className="btn btn-primary" onClick={makePuzzle}><Sparkles size={17}/> {hidden.length ? 'RESHUFFLE WORDS' : 'HIDE RANDOM WORDS'}</button><button className="btn btn-ghost" onClick={() => setShowAnswer(v => !v)}><Eye size={17}/>{showAnswer ? 'Hide Answers' : 'Reveal Answers'}</button></div>
          <div className="secondary-controls"><label className="round-length">ROUND TIME <select value={roundDuration} onChange={e => { const value = Number(e.target.value); setRoundDuration(value); setTimer(value); sequencerRef.current?.pause(); setPlaying(false); setKaraokePosition(-1); }}><option value={30}>30 seconds</option><option value={45}>45 seconds</option><option value={60}>60 seconds</option><option value={90}>90 seconds</option><option value={120}>2 minutes</option><option value={180}>3 minutes</option></select></label><button onClick={resetRoundTimer}><RotateCcw size={14}/> Reset / Stop</button><button onClick={nextSong}><SkipForward size={15}/> Next song</button></div>
          <div className="scoring"><span>AWARD POINTS TO {teamMode ? teamNames[activeTeam] : 'PLAYER 1'}</span><div><button onClick={() => award(1)}>+1</button><button onClick={() => award(2)}>+2</button><button onClick={() => award(0)}>Next turn</button></div></div>
        </div>
        <aside className="side-panel"><div className="side-title"><Trophy size={18}/> GAME SETTINGS</div><label>DIFFICULTY</label><div className="difficulty">{['Easy','Medium','Hard'].map(d => <button className={difficulty === d ? 'selected' : ''} onClick={() => setDifficulty(d)} key={d}>{d}</button>)}</div><div className="setting-line"><span>Team mode</span><button className={`toggle ${teamMode ? 'on' : ''}`} onClick={() => setTeamMode(v => !v)}><i/></button></div><div className="setting-line"><span>Active team</span><select value={activeTeam} onChange={e => setActiveTeam(Number(e.target.value))}><option value={0}>{teamNames[0]}</option><option value={1}>{teamNames[1]}</option></select></div><div className="side-divider"/><div className="side-title"><Music2 size={18}/> SONG LIBRARY <span className="count">{songs.length}</span></div><button className="add-song" onClick={() => setEditorOpen(v => !v)}><Plus size={16}/> Add OPM song</button><label className="bulk-midi-upload"><Upload size={15}/> Upload multiple MIDI files<input type="file" accept=".mid,.midi,audio/midi,audio/x-midi" multiple onChange={e => { importMultipleMidi(e.target.files); e.target.value = ''; }}/></label>{bulkStatus && <div className="bulk-status">{bulkStatus}</div>}{editorOpen && <form className="song-form" onSubmit={addSong}><input placeholder="Song title" value={draft.title} onChange={e => setDraft({...draft,title:e.target.value})} required/><input placeholder="Artist" value={draft.artist} onChange={e => setDraft({...draft,artist:e.target.value})}/><textarea placeholder="Paste lyrics you have permission to use..." value={draft.lyrics} onChange={e => setDraft({...draft,lyrics:e.target.value})} required/><label className="form-midi-upload"><Upload size={14}/> {draft.midiName || 'Optional: attach a .MID melody'}<input type="file" accept=".mid,.midi,audio/midi,audio/x-midi" onChange={e => readMidiFile(e.target.files?.[0], (midiData, midiName, midiLyrics) => setDraft(d => ({...d, midiData, midiName, midiLyrics, lyrics: midiLyrics.map(x => x.text).join('')})))} /></label><button className="btn btn-primary" type="submit">Save song</button></form>}<div className="song-list">{songs.map((s,i) => <div className={`song-item ${i === songIndex ? 'current' : ''}`} key={s.id}><button onClick={() => {sequencerRef.current?.pause();setPlaying(false);setSongIndex(i);setHidden([]);setShowAnswer(false)}}><span className="song-index">{String(i+1).padStart(2,'0')}</span><span><b>{s.title}</b><small>{s.artist} {s.midiData ? '• MIDI' : ''} {s.midiLyrics?.length ? '• timed lyrics' : ''}</small></span></button>{songs.length > 1 && <button className="delete-song" title="Remove song" onClick={() => removeSong(s.id)}><Trash2 size={14}/></button>}</div>)}</div><div className="copyright-note">MIDI files and your song library are saved in this browser's IndexedDB. Use files you have permission to use. Lyrics and recordings only when you have permission or the appropriate license. This library is local to this browser and does not sync across devices.</div></aside>
      </section>
      <div className="howto"><div><b>01</b><span>Choose a song</span></div><div><b>02</b><span>Hide random words</span></div><div><b>03</b><span>Guess the missing lyrics</span></div><div><b>04</b><span>Score points & win!</span></div></div>
    </main><footer>MADE FOR OPM LOVERS <span>✦</span> SING LOUD, GUESS PROUD</footer>
  </div>
}

createRoot(document.getElementById('root')).render(<App/>);
