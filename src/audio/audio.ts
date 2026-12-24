// Generated music + sound effects with Tone.js. The only audio files are the Jester's recorded tutorial lines.
import * as Tone from 'tone';
import type { MusicPreset } from '../themes/themes';

export type Sfx =
  | 'click' | 'error' | 'shuffle' | 'deal' | 'draw' | 'place' | 'flip' | 'play' | 'reveal' | 'dice' | 'clash'
  | 'win' | 'lose' | 'tie' | 'war' | 'void' | 'slap' | 'swing' | 'switch' | 'redirect' | 'score' | 'discard'
  | 'rowShuffle' | 'reshuffle' | 'gameWin' | 'gameLose' | 'achieve' | 'fullDefense'
  // hologram duel
  | 'rise' | 'whoosh' | 'tap' | 'parry' | 'dissolve' | 'bounce' | 'dieLand' | 'blast'
  // signature moves
  | 'm-JESTER' | 'm-A' | 'm-K' | 'm-Q' | 'm-J' | 'm-10' | 'm-9' | 'm-8' | 'm-7' | 'm-6' | 'm-5' | 'm-4'
  | 'm-3' | 'm-2' | 'm-1' | 'm-0' | 'm-00';

let started = false; // instruments built
let musicVol: Tone.Volume | null = null;
let sfxVol: Tone.Volume | null = null;
let reverb: Tone.Reverb | null = null;
let musicLevel = 0.6;
let sfxLevel = 0.8;
let muted = false;
let duck = 0; // a battle is on
let held = false; // the explainer video is playing
let voiceDuck = 0; // the Jester is talking
let voiceVol: Tone.Volume | null = null;

// SFX instruments
let noise: Tone.NoiseSynth;
let noiseFilter: Tone.Filter;
let pluck: Tone.PolySynth;
let fm: Tone.FMSynth;
let kick: Tone.MembraneSynth;
let metal: Tone.MetalSynth;
let saw: Tone.MonoSynth;

// Music
let current: MusicPreset | null = null;
let mode: 'menu' | 'game' = 'menu';
let playing = false;
let parts: { dispose(): void }[] = [];
let loop: Tone.Loop | null = null;

function db(v: number): number {
  return v <= 0.001 ? -Infinity : 20 * Math.log10(v);
}

function applyVolumes() {
  if (!musicVol || !sfxVol) return;
  musicVol.volume.rampTo(muted || held ? -Infinity : db(musicLevel) - 2 - Math.max(duck, voiceDuck), 0.3);
  sfxVol.volume.value = muted ? -Infinity : db(sfxLevel) + 2;
  if (voiceVol) voiceVol.volume.value = muted ? -Infinity : 3;
}

/** Build the whole audio graph. Safe before the context is running; it just stays silent. */
function build() {
  if (started) return;
  started = true;
  // master: gentle compression + limiter so everything is loud enough on phone speakers
  const limiter = new Tone.Limiter(-1).toDestination();
  const master = new Tone.Compressor({ threshold: -22, ratio: 3, attack: 0.01, release: 0.2 }).connect(limiter);
  voiceVol = new Tone.Volume(0).connect(limiter); // recorded and levelled already
  const makeup = new Tone.Gain(2.2).connect(master);
  reverb = new Tone.Reverb({ decay: 3, wet: 0.3 }).connect(makeup);
  musicVol = new Tone.Volume(-12).connect(reverb);
  sfxVol = new Tone.Volume(0).connect(makeup);
  const sfxVerb = new Tone.Reverb({ decay: 1.2, wet: 0.15 }).connect(sfxVol);
  noiseFilter = new Tone.Filter(2000, 'bandpass').connect(sfxVol);
  noise = new Tone.NoiseSynth({ noise: { type: 'white' }, envelope: { attack: 0.001, decay: 0.05, sustain: 0 } }).connect(noiseFilter);
  pluck = new Tone.PolySynth(Tone.Synth, { oscillator: { type: 'triangle' }, envelope: { attack: 0.005, decay: 0.2, sustain: 0.1, release: 0.3 } }).connect(sfxVerb);
  pluck.maxPolyphony = 24;
  fm = new Tone.FMSynth({ modulationIndex: 8, envelope: { attack: 0.01, decay: 0.3, sustain: 0.1, release: 0.4 } }).connect(sfxVerb);
  kick = new Tone.MembraneSynth({ octaves: 6, envelope: { attack: 0.001, decay: 0.4, sustain: 0 } }).connect(sfxVol);
  metal = new Tone.MetalSynth({ envelope: { attack: 0.001, decay: 0.3, release: 0.1 }, harmonicity: 5.1, modulationIndex: 32, resonance: 3000, octaves: 1.5 }).connect(sfxVerb);
  metal.volume.value = -14;
  saw = new Tone.MonoSynth({ oscillator: { type: 'sawtooth' }, filter: { Q: 4 }, envelope: { attack: 0.01, decay: 0.3, sustain: 0.2, release: 0.3 }, filterEnvelope: { attack: 0.01, decay: 0.3, sustain: 0.3, baseFrequency: 300, octaves: 4 } }).connect(sfxVerb);
  saw.volume.value = -10;
  applyVolumes();
}

// ------------------------------------------------------------ unlocking
// Browsers only let audio start inside a user gesture. Phones do not count a touch
// "pointerdown" as one, and iOS suspends audio again after the app is backgrounded,
// so we keep listening on every gesture type and resume whenever audio is not running.

const stateSubs = new Set<(running: boolean) => void>();
let listening = false;

export function audioRunning(): boolean {
  return started && Tone.getContext().state === 'running';
}

/** Subscribe to audio on/off changes; returns an unsubscribe function. */
export function onAudioState(fn: (running: boolean) => void): () => void {
  stateSubs.add(fn);
  return () => stateSubs.delete(fn);
}

function notify() {
  const r = audioRunning();
  stateSubs.forEach((fn) => fn(r));
  if (r && current && wantPlaying && !playing) startMusic();
}

/** Call inside a user gesture handler (synchronously). */
export function resumeAudio() {
  if (muted) return; // leave the device's audio to whatever else is playing
  try {
    // iOS: play through the ringer/silent switch like a media app
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession && nav.audioSession.type !== 'playback') nav.audioSession.type = 'playback';
  } catch {
    /* not supported */
  }
  const raw = Tone.getContext().rawContext as AudioContext;
  if (raw.state !== 'running') {
    raw.resume().then(notify, () => {});
    // older iOS needs a sound started inside the gesture to unlock
    try {
      const src = raw.createBufferSource();
      src.buffer = raw.createBuffer(1, 1, 22050);
      src.connect(raw.destination);
      src.start(0);
    } catch {
      /* ignore */
    }
  }
  build();
  notify();
}

/** Install permanent gesture listeners (once). */
export function initAudio() {
  if (listening) return;
  listening = true;
  const onGesture = () => {
    if (!audioRunning()) resumeAudio();
  };
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) {
    window.addEventListener(ev, onGesture, { capture: true, passive: true });
  }
  const raw = Tone.getContext().rawContext as AudioContext;
  raw.addEventListener?.('statechange', notify);
  document.addEventListener('visibilitychange', notify);
}

/** Plays a short test chime (used by Settings). */
export function testSound() {
  resumeAudio();
  sfx('win');
}

export function setVolumes(music: number, sfx: number, isMuted: boolean) {
  musicLevel = music;
  sfxLevel = sfx;
  const silenced = isMuted && !muted;
  muted = isMuted;
  applyVolumes();
  if (silenced) releaseAudio();
}

/** Turn sound back on. Call inside the tap that chose it, so the browser lets audio start. */
export function unmute() {
  muted = false;
  applyVolumes();
  resumeAudio();
}

/** Muted: stop the audio engine and give the device's audio back to other apps. */
function releaseAudio() {
  const raw = Tone.getContext().rawContext as AudioContext;
  if (raw.state === 'running') raw.suspend().catch(() => {});
  try {
    const nav = navigator as Navigator & { audioSession?: { type: string } };
    if (nav.audioSession) nav.audioSession.type = 'auto';
  } catch {
    /* not supported */
  }
}

export function duckMusic(on: boolean) {
  duck = on ? 9 : 0;
  applyVolumes();
}

/** Silence the music while the explainer video plays; it carries on afterwards. */
export function holdMusic(on: boolean) {
  if (held === on) return;
  held = on;
  applyVolumes();
}

export function audioMuted(): boolean {
  return muted;
}

// ------------------------------------------------------------ recorded voice

const voiceFiles = new Map<string, Promise<ArrayBuffer>>();
let voicePlayer: Tone.Player | null = null;
let voiceTurn = 0; // only the newest line may start

function voiceFile(url: string): Promise<ArrayBuffer> {
  let f = voiceFiles.get(url);
  if (!f) {
    f = fetch(url).then((r) => {
      if (!r.ok) throw new Error(`voice ${r.status}`);
      return r.arrayBuffer();
    });
    f.catch(() => voiceFiles.delete(url)); // try again next time
    voiceFiles.set(url, f);
  }
  return f;
}

/** Fetch recordings ahead of time, one after another, so each line starts at once. */
export async function preloadVoice(urls: string[]) {
  for (const u of urls) {
    try {
      await voiceFile(u);
    } catch {
      return; // offline: lines are fetched, or read by the device, when needed
    }
  }
}

/** Play a recording in place of the one before. False if it could not be played. */
export async function playVoice(url: string): Promise<boolean> {
  stopVoice();
  const turn = voiceTurn;
  try {
    const data = await voiceFile(url);
    if (turn !== voiceTurn) return true;
    const buffer = await Tone.getContext().decodeAudioData(data.slice(0));
    if (turn !== voiceTurn) return true;
    build();
    const player = new Tone.Player(buffer).connect(voiceVol!);
    player.onstop = () => {
      if (voicePlayer === player) stopVoice();
    };
    voicePlayer = player;
    voiceDuck = 16;
    applyVolumes();
    player.start();
    return true;
  } catch {
    if (turn === voiceTurn) stopVoice();
    return false;
  }
}

export function stopVoice() {
  voiceTurn++;
  const p = voicePlayer;
  voicePlayer = null;
  p?.dispose();
  if (voiceDuck) {
    voiceDuck = 0;
    applyVolumes();
  }
}

// ------------------------------------------------------------ music

let wantPlaying = false;

export function setMusic(preset: MusicPreset, m: 'menu' | 'game') {
  const same = current === preset && mode === m;
  current = preset;
  mode = m;
  wantPlaying = true;
  if (!started) return;
  if (same && playing) return;
  startMusic();
}

export function stopMusic() {
  wantPlaying = false;
  teardown();
}

function teardown() {
  const t = Tone.getTransport();
  t.stop();
  t.cancel();
  loop?.dispose();
  loop = null;
  parts.forEach((p) => p.dispose());
  parts = [];
  playing = false;
}

function noteAt(rootMidi: number, scale: number[], degree: number): string {
  const L = scale.length;
  const oct = Math.floor(degree / L);
  const idx = ((degree % L) + L) % L;
  const semis = (scale[idx] % 12) + 12 * oct + (scale[idx] >= 12 ? 12 : 0);
  return Tone.Frequency(rootMidi + semis, 'midi').toNote();
}

function startMusic() {
  if (!current || !musicVol) return;
  teardown();
  const p = current;
  const menu = mode === 'menu';
  const t = Tone.getTransport();
  t.bpm.value = menu ? Math.round(p.bpm * 0.85) : p.bpm;
  t.swing = p.swing;
  t.swingSubdivision = '16n';
  t.timeSignature = p.meter;
  if (reverb) reverb.wet.value = p.reverb;

  const padFilter = new Tone.Filter(p.bright, 'lowpass').connect(musicVol);
  const pad = new Tone.PolySynth(Tone.Synth, { oscillator: { type: p.pad } as never, envelope: { attack: 0.6, decay: 0.5, sustain: 0.6, release: 1.5 } }).connect(padFilter);
  pad.volume.value = -14;
  const lead = new Tone.Synth({ oscillator: { type: p.lead } as never, envelope: { attack: 0.01, decay: 0.2, sustain: 0.2, release: 0.4 } });
  const delay = new Tone.FeedbackDelay('8n.', 0.25).connect(musicVol);
  delay.wet.value = 0.25;
  lead.connect(delay);
  lead.volume.value = -12;
  const bass = new Tone.MonoSynth({ oscillator: { type: p.bass } as never, filter: { Q: 2 }, envelope: { attack: 0.01, decay: 0.3, sustain: 0.4, release: 0.3 }, filterEnvelope: { baseFrequency: 120, octaves: 2.5 } }).connect(musicVol);
  bass.volume.value = -10;
  const dk = new Tone.MembraneSynth({ octaves: 4, envelope: { decay: 0.3, sustain: 0 } }).connect(musicVol);
  dk.volume.value = -10;
  const hatF = new Tone.Filter(7000, 'highpass').connect(musicVol);
  const hat = new Tone.NoiseSynth({ envelope: { attack: 0.001, decay: 0.04, sustain: 0 } }).connect(hatF);
  hat.volume.value = -24;
  const snF = new Tone.Filter(1800, 'bandpass').connect(musicVol);
  const sn = new Tone.NoiseSynth({ envelope: { attack: 0.001, decay: 0.15, sustain: 0 } }).connect(snF);
  sn.volume.value = -18;
  parts.push(padFilter, pad, lead, delay, bass, dk, hatF, hat, snF, sn);

  const rootMidi = Tone.Frequency(p.root).toMidi();
  const steps = p.meter * 4;
  let step = 0;
  let arpIdx = 0;
  const drums = menu ? 'none' : p.drums;
  loop = new Tone.Loop((time) => {
    try {
      musicStep(time);
    } catch {
      // a throttled tab can fire two steps at the same instant; drop the hit, keep the music
    }
    step++;
  }, '16n');
  const musicStep = (time: number) => {
    const bar = Math.floor(step / steps);
    const s = step % steps;
    const deg = p.progression[bar % p.progression.length];
    const chord = [0, 2, 4].map((k) => noteAt(rootMidi, p.scale, deg + k));
    if (s === 0) pad.triggerAttackRelease(chord.map((n) => Tone.Frequency(n).transpose(12).toNote()), p.meter === 3 ? '2n.' : '1m', time);
    // bass
    if (s === 0 || (p.meter === 4 && s === 8) || (drums === 'funk' && (s === 6 || s === 10)) || (drums === 'bossa' && (s === 6 || s === 12))) {
      bass.triggerAttackRelease(noteAt(rootMidi - 12, p.scale, deg), '16n', time);
    }
    // arpeggio / lead
    const arpEvery = menu ? 4 : 2;
    if (s % arpEvery === 0) {
      const tones = [0, 2, 4, 7].map((k) => noteAt(rootMidi + 12, p.scale, deg + k));
      let n: string | null = null;
      if (p.arp === 'up') n = tones[arpIdx % 4];
      else if (p.arp === 'down') n = tones[3 - (arpIdx % 4)];
      else if (p.arp === 'updown') n = tones[[0, 1, 2, 3, 2, 1][arpIdx % 6]];
      else if (p.arp === 'random') n = tones[Math.floor(Math.random() * 4)];
      else if (Math.random() < 0.35) n = tones[Math.floor(Math.random() * 4)];
      if (n && !(menu && Math.random() < 0.4)) lead.triggerAttackRelease(n, '16n', time, 0.6 + Math.random() * 0.3);
      arpIdx++;
    }
    // drums
    const q = s % 4 === 0;
    switch (drums) {
      case 'four':
        if (q) dk.triggerAttackRelease('C1', '16n', time);
        if (s % 4 === 2) hat.triggerAttackRelease('16n', time);
        if (s === 4 || s === 12) sn.triggerAttackRelease('16n', time);
        break;
      case 'rock':
        if (s === 0 || s === 6 || s === 8) dk.triggerAttackRelease('C1', '16n', time);
        if (s === 4 || s === 12) sn.triggerAttackRelease('16n', time);
        if (s % 2 === 0) hat.triggerAttackRelease('32n', time);
        break;
      case 'chip':
        if (s === 0 || s === 8) dk.triggerAttackRelease('C2', '16n', time);
        if (s === 4 || s === 12) sn.triggerAttackRelease('32n', time);
        if (s % 2 === 0) hat.triggerAttackRelease('64n', time);
        break;
      case 'swing':
        if (s === 0 || s === 8) dk.triggerAttackRelease('C1', '16n', time, 0.6);
        if (s === 4 || s === 12) hat.triggerAttackRelease('16n', time);
        else if (q) hat.triggerAttackRelease('32n', time);
        break;
      case 'bossa':
        if (s === 0 || s === 6 || s === 8 || s === 14) dk.triggerAttackRelease('C1', '16n', time, 0.5);
        if ([0, 3, 6, 10, 12].includes(s)) hat.triggerAttackRelease('32n', time);
        break;
      case 'funk':
        if (s === 0 || s === 7 || s === 10) dk.triggerAttackRelease('C1', '16n', time);
        if (s === 4 || s === 12) sn.triggerAttackRelease('16n', time);
        hat.triggerAttackRelease('64n', time, s % 2 ? 0.4 : 0.8);
        break;
      case 'waltz':
        if (s === 0) dk.triggerAttackRelease('C1', '16n', time, 0.6);
        if (s === 4 || s === 8) hat.triggerAttackRelease('16n', time);
        break;
      case 'soft':
        if (s === 0) dk.triggerAttackRelease('C1', '16n', time, 0.4);
        if (s === 8 && p.meter === 4) hat.triggerAttackRelease('16n', time, 0.5);
        break;
    }
  };
  loop.start(0);
  t.start('+0.05');
  playing = true;
}

// ------------------------------------------------------------ sfx

export function sfx(name: Sfx) {
  if (!started || muted || sfxLevel <= 0) return;
  const now = Tone.now() + 0.01;
  try {
    play(name, now);
  } catch {
    /* overlapping triggers can throw on some synths; ignore */
  }
}

// Monophonic synths throw if a new note starts before the previous one ends.
// slot() gives each instrument strictly increasing, non-overlapping times and drops
// a sound that would land too late (rapid-fire events in fast/instant mode).
const busy = new Map<object, number>();
function slot(inst: object, t: number, dur: number): number | null {
  const end = busy.get(inst) ?? 0;
  const start = Math.max(t, end + 0.005);
  if (start - t > 0.25) return null;
  busy.set(inst, start + dur + 0.01);
  return start;
}

function N(t: number, dur: number, freq: number, sweepTo?: number) {
  const s = slot(noise, t, dur);
  if (s === null) return;
  noiseFilter.frequency.setValueAtTime(freq, s);
  if (sweepTo) noiseFilter.frequency.exponentialRampToValueAtTime(sweepTo, s + dur);
  noise.triggerAttackRelease(dur, s);
}
const tick = (t: number, freq = 2500, dur = 0.03) => N(t, dur, freq);
function K(note: string, dur: number, t: number, vel = 1) {
  const s = slot(kick, t, dur);
  if (s !== null) kick.triggerAttackRelease(note, dur, s, vel);
}
function M(note: string, dur: number, t: number) {
  const s = slot(metal, t, dur);
  if (s !== null) metal.triggerAttackRelease(note, dur, s);
}
function F(note: string, dur: number, t: number, vel = 1) {
  const s = slot(fm, t, dur);
  if (s !== null) fm.triggerAttackRelease(note, dur, s, vel);
}
function S(note: string, dur: number, t: number) {
  const s = slot(saw, t, dur);
  if (s !== null) saw.triggerAttackRelease(note, dur, s);
}
function sweep(inst: Tone.MonoSynth | Tone.FMSynth, from: string, to: string, dur: number, t: number) {
  const s = slot(inst, t, dur + 0.05);
  if (s === null) return;
  inst.triggerAttack(from, s);
  inst.frequency.exponentialRampToValueAtTime(Tone.Frequency(to).toFrequency(), s + dur);
  inst.triggerRelease(s + dur + 0.05);
}

function arp(notes: string[], t: number, gap = 0.08, dur = '16n') {
  notes.forEach((n, i) => pluck.triggerAttackRelease(n, dur, t + i * gap));
}

function play(name: Sfx, t: number) {
  switch (name) {
    case 'click': pluck.triggerAttackRelease('C6', '64n', t, 0.4); break;
    case 'error': arp(['C3', 'B2'], t, 0.08); break;
    case 'shuffle': for (let i = 0; i < 14; i++) tick(t + i * 0.035, 1800 + (i % 3) * 600, 0.02); break;
    case 'reshuffle': for (let i = 0; i < 20; i++) tick(t + i * 0.03, 1500 + (i % 4) * 500, 0.02); arp(['C5', 'E5', 'G5'], t + 0.6); break;
    case 'deal': tick(t, 3200, 0.025); break;
    case 'draw': tick(t, 2800, 0.04); pluck.triggerAttackRelease('G5', '64n', t + 0.03, 0.3); break;
    case 'place': K('A2', 0.06, t, 0.3); tick(t, 900, 0.04); break;
    case 'discard': tick(t, 1200, 0.06); K('E2', 0.06, t + 0.02, 0.2); break;
    case 'flip': N(t, 0.15, 800, 4000); break;
    case 'play': sweep(saw, 'C3', 'C5', 0.35, t); break;
    case 'reveal': F('E5', 0.12, t, 0.5); break;
    case 'dice': for (let i = 0; i < 6; i++) tick(t + i * 0.06 + Math.random() * 0.02, 3500, 0.015); K('C4', 0.03, t + 0.4, 0.2); break;
    case 'bounce': tick(t, 1800 + Math.random() * 2600, 0.012); break;
    case 'blast': K('F1', 0.5, t + 0.03, 0.9); N(t + 0.03, 0.5, 2400, 120); for (let i = 0; i < 6; i++) tick(t + 0.18 + i * 0.05, 3600 - i * 450, 0.02); break;
    case 'dieLand': tick(t, 900 + Math.random() * 400, 0.03); break;
    case 'clash': M('C4', 0.25, t); K('G1', 0.25, t, 0.8); break;
    case 'win': arp(['C5', 'E5', 'G5', 'C6'], t, 0.07, '8n'); break;
    case 'lose': arp(['E4', 'C4', 'A3'], t, 0.12, '8n'); break;
    case 'tie': F('A3', 0.12, t); F('A3', 0.12, t + 0.15); break;
    case 'war': K('C1', 0.5, t); S('C2', 0.4, t + 0.05); M('C3', 0.25, t + 0.1); break;
    case 'void': arp(['A5', 'E5', 'A5', 'E6'], t, 0.05); break;
    case 'fullDefense': M('G3', 0.5, t); arp(['G3', 'D4', 'G4'], t + 0.1, 0.1, '8n'); break;
    case 'slap': N(t, 0.08, 1500); K('A1', 0.12, t, 0.9); break;
    case 'swing': N(t, 0.28, 400, 5000); break;
    case 'rise': sweep(fm, 'C4', 'G5', 0.32, t); for (let i = 0; i < 4; i++) tick(t + 0.08 + i * 0.05, 5200 - i * 400, 0.02); break;
    case 'whoosh': N(t, 0.34, 300, 2600); break;
    case 'tap': tick(t, 3600, 0.03); F('B5', 0.05, t + 0.01, 0.35); break;
    case 'parry': M('G5', 0.12, t); tick(t, 6000, 0.03); K('E2', 0.08, t, 0.4); break;
    case 'dissolve': for (let i = 0; i < 8; i++) tick(t + i * 0.03, 4800 - i * 350, 0.02); sweep(fm, 'G5', 'C4', 0.3, t + 0.02); break;
    case 'switch': arp(['C5', 'G5', 'C5', 'G5'], t, 0.06); break;
    case 'redirect': sweep(fm, 'C4', 'C6', 0.3, t); break;
    case 'score': arp(['E6', 'G6'], t, 0.06); break;
    case 'rowShuffle': for (let i = 0; i < 6; i++) tick(t + i * 0.05, 1200, 0.03); break;
    case 'gameWin': arp(['C5', 'E5', 'G5', 'C6', 'E6', 'G6', 'C7'], t, 0.1, '8n'); K('C1', 1, t); break;
    case 'achieve': arp(['G5', 'C6', 'E6', 'G6'], t, 0.07, '8n'); break;
    case 'gameLose': arp(['G4', 'Eb4', 'C4', 'G3'], t, 0.22, '4n'); break;
    // signature moves
    case 'm-JESTER': for (let i = 0; i < 5; i++) { pluck.triggerAttackRelease(['C5', 'E5', 'G5', 'B5', 'D6'][i], '32n', t + i * 0.09); tick(t + i * 0.09, 3500, 0.015); } break;
    case 'm-A': sweep(saw, 'C4', 'C6', 0.2, t); break;
    case 'm-K': N(t, 0.28, 400, 5000); K('D1', 0.25, t + 0.2); break;
    case 'm-Q': arp(['E5', 'B5', 'E6', 'B5', 'E5'], t, 0.05); break;
    case 'm-J': play('slap', t); break;
    case 'm-10': arp(['C5', 'G5', 'C6', 'E6'], t, 0.05, '8n'); M('C5', 0.25, t + 0.2); break;
    case 'm-9': for (let i = 0; i < 9; i++) pluck.triggerAttackRelease('A5', '64n', t + i * 0.04, 0.3); break;
    case 'm-8': play('dice', t); F('G4', 0.25, t + 0.45); break;
    case 'm-7': sweep(saw, 'C2', 'C1', 0.4, t); break;
    case 'm-6': play('redirect', t); break;
    case 'm-5': arp(['C6', 'A5', 'F5', 'D5'], t, 0.05); break;
    case 'm-4': K('C2', 0.4, t); for (let i = 0; i < 5; i++) tick(t + 0.3 + i * 0.03, 900, 0.02); break;
    case 'm-3': play('dice', t); arp(['E5', 'C5'], t + 0.5, 0.1); break;
    case 'm-2': arp(['C5', 'C6'], t, 0.12); break;
    case 'm-1': play('dice', t); pluck.triggerAttackRelease('A5', '8n', t + 0.45); break;
    case 'm-0': arp(['C4', 'E4', 'G4', 'C5', 'E5', 'G5'], t, 0.05, '8n'); break;
    case 'm-00': arp(['C6', 'G6'], t, 0.12, '4n'); arp(['C5', 'G5'], t + 0.06, 0.12, '4n'); break;
  }
}
