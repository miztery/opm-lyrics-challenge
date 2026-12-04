import React, { useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Midi } from '@tonejs/midi';
import * as Tone from 'tone';
import { Music2, Play, Pause, SkipForward, Eye, Plus, Trash2, Trophy, Users, Clock3, RotateCcw, Sparkles, Upload, AudioLines } from 'lucide-react';
import './style.css';

const starterSongs = [
  { id: 1, title: 'Sample OPM Round 1', artist: 'Add your own artist', lyrics: 'Palitan ang linyang ito ng lyrics na may pahintulot kang gamitin.\nIlagay ang bawat linya sa sariling row.\nPindutin ang Hide Words para gumawa ng puzzle.' },
  { id: 2, title: 'Sample OPM Round 2', artist: 'Add your own artist', lyrics: 'Ito ay sample text lamang para masubukan ang game.\nIdagdag ang paborito mong OPM song sa Song Library.\nHulaan ang nawawalang salita at kunin ang puntos!' }
];
const tokenize = (text) => text.split(/(\s+)/).map((part, i) => ({ part, i, word: /[A-Za-zÀ-ÿ0-9]/.test(part) }));
function App() {
  const [songs, setSongs] = useState(() => { try { return JSON.parse(localStorage.getItem('opm-songs')) || starterSongs; } catch { return starterSongs; } });
  const [songIndex, setSongIndex] = useState(0);
  const [difficulty, setDifficulty] = useState('Medium');
  const [teamMode, setTeamMode] = useState(true);
  const [teamNames, setTeamNames] = useState(['Team A', 'Team B']);
  const [scores, setScores] = useState([0, 0]);
  const [activeTeam, setActiveTeam] = useState(0);
  const [timer, setTimer] = useState(20);
  const [showAnswer, setShowAnswer] = useState(false);
  const [hidden, setHidden] = useState([]);
  const [playing, setPlaying] = useState(false);
  const [editorOpen, setEditorOpen] = useState(false);
  const [draft, setDraft] = useState({ title: '', artist: '', lyrics: '', midiData: '', midiName: '' });
  const synthRef = useRef(null);
  const [midiError, setMidiError] = useState('');
  const song = songs[songIndex] || songs[0];
  const words = useMemo(() => tokenize(song?.lyrics || ''), [song]);
  const eligible = words.filter(x => x.word && x.part.length > 2);
  const hideCount = difficulty === 'Easy' ? 1 : difficulty === 'Medium' ? 3 : 5;
  const masked = words.map((w, idx) => hidden.includes(idx) && !showAnswer ? '▰▰▰▰' : w.part).join('');
  function persist(next) { setSongs(next); localStorage.setItem('opm-songs', JSON.stringify(next)); }
  function readMidiFile(file, onLoaded) {
    setMidiError('');
    if (!file) return;
    if (!/\.(mid|midi)$/i.test(file.name)) { setMidiError('Please choose a .mid or .midi file.'); return; }
    if (file.size > 3 * 1024 * 1024) { setMidiError('MIDI file is too large. Please use a file under 3 MB.'); return; }
    const reader = new FileReader();
    reader.onload = () => onLoaded(String(reader.result).split(',')[1] || '', file.name);
    reader.onerror = () => setMidiError('Could not read that MIDI file. Please try another one.');
    reader.readAsDataURL(file);
  }
  function attachMidi(file) {
    readMidiFile(file, (midiData, midiName) => {
      const next = songs.map((item, i) => i === songIndex ? { ...item, midiData, midiName } : item);
      persist(next); setMidiError('');
    });
  }
  async function toggleMidi() {
    if (!song?.midiData) return;
    try {
      if (playing) { Tone.Transport.pause(); setPlaying(false); return; }
      await Tone.start();
      if (!synthRef.current) synthRef.current = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'triangle' }, envelope: { attack: 0.01, decay: 0.1, sustain: 0.25, release: 0.5 } }).toDestination();
      if (Tone.Transport.state === 'paused') { Tone.Transport.start(); setPlaying(true); return; }
      Tone.Transport.stop(); Tone.Transport.cancel();
      const bytes = Uint8Array.from(atob(song.midiData), c => c.charCodeAt(0));
      const midi = new Midi(bytes);
      const bpm = midi.header.tempos?.[0]?.bpm || 120;
      Tone.Transport.bpm.value = bpm;
      midi.tracks.forEach(track => track.notes.forEach(note => {
        Tone.Transport.schedule(time => synthRef.current.triggerAttackRelease(note.name, Math.max(0.06, note.duration), time, note.velocity), note.time);
      }));
      Tone.Transport.scheduleOnce(() => setPlaying(false), Math.max(0.2, midi.duration));
      Tone.Transport.start(); setPlaying(true);
    } catch (err) { console.error(err); setMidiError('Unable to play this MIDI file. Please try another .mid file.'); setPlaying(false); }
  }
  function makePuzzle() {
    const pool = eligible.map(w => w.i);
    const count = Math.min(hideCount, pool.length);
    const picks = [];
    while (picks.length < count) { const n = pool[Math.floor(Math.random() * pool.length)]; if (!picks.includes(n)) picks.push(n); }
    setHidden(picks); setShowAnswer(false); setTimer(20);
  }
  function nextSong() { Tone.Transport.stop(); Tone.Transport.cancel(); setSongIndex(i => (i + 1) % songs.length); setHidden([]); setShowAnswer(false); setTimer(20); setPlaying(false); }
  function award(points = 1) { setScores(s => s.map((v, i) => i === activeTeam ? v + points : v)); setActiveTeam(t => (t + 1) % 2); }
  function addSong(e) { e.preventDefault(); if (!draft.title.trim() || !draft.lyrics.trim()) return; const next = [...songs, { ...draft, id: Date.now() }]; persist(next); setSongIndex(next.length - 1); setDraft({ title: '', artist: '', lyrics: '', midiData: '', midiName: '' }); setEditorOpen(false); setHidden([]); }
  function removeSong(id) { Tone.Transport.stop(); Tone.Transport.cancel(); setPlaying(false); const next = songs.filter(s => s.id !== id); persist(next); setSongIndex(0); setHidden([]); }
  return <div className="app-shell">
    <header className="topbar"><div className="brand"><div className="brand-icon"><Music2 size={23}/></div><div><div className="brand-name">OPM <span>LYRICS</span> CHALLENGE</div><div className="brand-sub">SING IT. COMPLETE IT. OWN THE STAGE.</div></div></div><div className="top-pill"><span className="live-dot"/> PARTY MODE</div></header>
    <main>
      <section className="hero"><div className="eyebrow"><Sparkles size={14}/> THE ULTIMATE OPM WORD-GUESSING GAME</div><h1>Can you complete<br/><span>the lyrics?</span></h1><p>Familiar songs. Missing words. One chance to prove you're the ultimate OPM fan.</p></section>
      <section className="score-row">
        {(teamMode ? teamNames : ['Player 1', 'Player 2']).map((name, i) => <div className={`score-card ${activeTeam === i ? 'active' : ''}`} key={i}><div className="team-label"><Users size={15}/> {name}</div><div className="score-num">{scores[i]}</div><div className="score-caption">POINTS</div>{activeTeam === i && <div className="turn-tag">YOUR TURN</div>}</div>)}
      </section>
      <section className="game-grid">
        <div className="game-panel">
          <div className="panel-top"><div className="round-label">NOW PLAYING <span>• ROUND {songIndex + 1}</span></div><div className="timer"><Clock3 size={16}/>{timer}s</div></div>
          <div className="song-info"><div className="album-art"><Music2 size={38}/><span>OPM</span></div><div><div className="song-title">{song?.title}</div><div className="song-artist">{song?.artist || 'Unknown artist'}</div><div className="song-chip">LYRICS ROUND</div></div></div>
          <div className="midi-player"><div className="midi-details"><AudioLines size={17}/><span><b>MIDI MELODY</b><small>{song?.midiName || 'No MIDI file attached'}</small></span></div><div className="midi-actions"><label className="midi-upload"><Upload size={14}/> {song?.midiData ? 'Replace MIDI' : 'Upload .MID'}<input type="file" accept=".mid,.midi,audio/midi,audio/x-midi" onChange={e => { attachMidi(e.target.files?.[0]); e.target.value = ''; }}/></label><button className="midi-play" onClick={toggleMidi} disabled={!song?.midiData}>{playing ? <Pause size={15}/> : <Play size={15}/>} {playing ? 'Pause' : 'Play melody'}</button></div></div>{midiError && <div className="midi-error">{midiError}</div>}
          <div className="lyrics-box"><div className="lyrics-head"><span>COMPLETE THE LYRICS</span><span>{hidden.length} WORDS HIDDEN</span></div><div className="lyrics-text">{masked.split('\n').map((line, i) => <div key={i}>{line || <>&nbsp;</>}</div>)}</div><div className="lyrics-foot">Fill in the missing words before time runs out!</div></div>
          <div className="controls"><button className="btn btn-primary" onClick={makePuzzle}><Sparkles size={17}/> {hidden.length ? 'RESHUFFLE WORDS' : 'HIDE RANDOM WORDS'}</button><button className="btn btn-ghost" onClick={() => setShowAnswer(v => !v)}><Eye size={17}/>{showAnswer ? 'Hide Answers' : 'Reveal Answers'}</button></div>
          <div className="secondary-controls"><button onClick={() => setTimer(t => Math.max(0, t - 5))}>− 5 sec</button><button onClick={() => setTimer(20)}><RotateCcw size={14}/> Reset timer</button><button onClick={nextSong}><SkipForward size={15}/> Next song</button></div>
          <div className="scoring"><span>AWARD POINTS TO {teamMode ? teamNames[activeTeam] : 'PLAYER 1'}</span><div><button onClick={() => award(1)}>+1</button><button onClick={() => award(2)}>+2</button><button onClick={() => award(0)}>Next turn</button></div></div>
        </div>
        <aside className="side-panel"><div className="side-title"><Trophy size={18}/> GAME SETTINGS</div><label>DIFFICULTY</label><div className="difficulty">{['Easy','Medium','Hard'].map(d => <button className={difficulty === d ? 'selected' : ''} onClick={() => setDifficulty(d)} key={d}>{d}</button>)}</div><div className="setting-line"><span>Team mode</span><button className={`toggle ${teamMode ? 'on' : ''}`} onClick={() => setTeamMode(v => !v)}><i/></button></div><div className="setting-line"><span>Active team</span><select value={activeTeam} onChange={e => setActiveTeam(Number(e.target.value))}><option value={0}>{teamNames[0]}</option><option value={1}>{teamNames[1]}</option></select></div><div className="side-divider"/><div className="side-title"><Music2 size={18}/> SONG LIBRARY <span className="count">{songs.length}</span></div><button className="add-song" onClick={() => setEditorOpen(v => !v)}><Plus size={16}/> Add OPM song</button>{editorOpen && <form className="song-form" onSubmit={addSong}><input placeholder="Song title" value={draft.title} onChange={e => setDraft({...draft,title:e.target.value})} required/><input placeholder="Artist" value={draft.artist} onChange={e => setDraft({...draft,artist:e.target.value})}/><textarea placeholder="Paste lyrics you have permission to use..." value={draft.lyrics} onChange={e => setDraft({...draft,lyrics:e.target.value})} required/><label className="form-midi-upload"><Upload size={14}/> {draft.midiName || 'Optional: attach a .MID melody'}<input type="file" accept=".mid,.midi,audio/midi,audio/x-midi" onChange={e => readMidiFile(e.target.files?.[0], (midiData, midiName) => setDraft(d => ({...d, midiData, midiName})))} /></label><button className="btn btn-primary" type="submit">Save song</button></form>}<div className="song-list">{songs.map((s,i) => <div className={`song-item ${i === songIndex ? 'current' : ''}`} key={s.id}><button onClick={() => {Tone.Transport.stop();Tone.Transport.cancel();setPlaying(false);setSongIndex(i);setHidden([]);setShowAnswer(false)}}><span className="song-index">{String(i+1).padStart(2,'0')}</span><span><b>{s.title}</b><small>{s.artist}</small></span></button>{songs.length > 1 && <button className="delete-song" title="Remove song" onClick={() => removeSong(s.id)}><Trash2 size={14}/></button>}</div>)}</div><div className="copyright-note">MIDI files are stored locally in this browser. Use files you have permission to use. Lyrics and recordings only when you have permission or the appropriate license. Songs are saved in this browser only.</div></aside>
      </section>
      <div className="howto"><div><b>01</b><span>Choose a song</span></div><div><b>02</b><span>Hide random words</span></div><div><b>03</b><span>Guess the missing lyrics</span></div><div><b>04</b><span>Score points & win!</span></div></div>
    </main><footer>MADE FOR OPM LOVERS <span>✦</span> SING LOUD, GUESS PROUD</footer>
  </div>
}

createRoot(document.getElementById('root')).render(<App/>);
