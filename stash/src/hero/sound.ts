// Opt-in forest sound. Nothing plays until the user taps the sound toggle.
// Layers: quiet guitar + harmonica intro track, scroll-reactive wind, a stream
// that swells near the water scene, a slow chord pad that changes per scene,
// a wooden coin "plink" and a pentatonic bell chime for every deposit.

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let enabled = false;
let ambienceStarted = false;

let breezeGain: GainNode | null = null;
let breezeFilter: BiquadFilterNode | null = null;
let waterGain: GainNode | null = null;
let padOscs: OscillatorNode[] = [];
let padGain: GainNode | null = null;

let introEl: HTMLAudioElement | null = null;
let introFadeTimer: number | null = null;
const INTRO_TARGET_VOL = 0.22;

// One soft chord per stretch of the journey (A minor flavoured).
const CHORDS: number[][] = [
  [110.0, 164.81, 261.63], // Am
  [87.31, 130.81, 220.0], // F
  [146.83, 220.0, 293.66], // Dm
  [130.81, 196.0, 246.94], // C
  [98.0, 146.83, 246.94], // G
  [110.0, 164.81, 261.63], // Am, home
];
const BELL_NOTES = [440.0, 523.25, 587.33, 659.25, 783.99];

function ensureContext() {
  if (!ctx) {
    const AC =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0;
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

function noiseBuffer(c: AudioContext, seconds: number): AudioBuffer {
  const buffer = c.createBuffer(1, c.sampleRate * seconds, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function ensureIntroAudio(): HTMLAudioElement | null {
  if (typeof Audio === 'undefined') return null;
  if (!introEl) {
    introEl = new Audio('/intro.mp3');
    introEl.loop = true;
    introEl.preload = 'auto';
    introEl.volume = 0;
  }
  return introEl;
}

export function preloadIntro() {
  const el = ensureIntroAudio();
  if (el && el.readyState === 0) {
    el.load();
  }
}

export async function tryAutoplayIntro(): Promise<boolean> {
  const el = ensureIntroAudio();
  if (!el) return false;
  try {
    el.volume = 0.04;
    await el.play();
    enabled = true;
    const c = ensureContext();
    if (c && master) {
      startAmbience();
      master.gain.cancelScheduledValues(c.currentTime);
      master.gain.linearRampToValueAtTime(1, c.currentTime + 0.25);
    }
    fadeIntro(INTRO_TARGET_VOL, 320, false);
    return true;
  } catch {
    el.volume = 0;
    return false;
  }
}

function fadeIntro(target: number, durationMs: number, pauseAtZero = false) {
  const el = ensureIntroAudio();
  if (!el) return;
  if (introFadeTimer !== null) {
    window.clearInterval(introFadeTimer);
    introFadeTimer = null;
  }
  const start = el.volume;
  const steps = Math.max(1, Math.round(durationMs / 30));
  let i = 0;
  introFadeTimer = window.setInterval(() => {
    i += 1;
    const t = Math.min(1, i / steps);
    el.volume = Math.max(0, Math.min(1, start + (target - start) * t));
    if (t >= 1) {
      if (introFadeTimer !== null) {
        window.clearInterval(introFadeTimer);
        introFadeTimer = null;
      }
      if (pauseAtZero && target === 0) el.pause();
    }
  }, 30);
}

function startAmbience() {
  if (!ctx || !master || ambienceStarted) return;
  ambienceStarted = true;

  // Wind through bamboo leaves (scroll reactive).
  const wind = ctx.createBufferSource();
  wind.buffer = noiseBuffer(ctx, 4);
  wind.loop = true;
  breezeFilter = ctx.createBiquadFilter();
  breezeFilter.type = 'bandpass';
  breezeFilter.frequency.value = 460;
  breezeFilter.Q.value = 0.65;
  breezeGain = ctx.createGain();
  breezeGain.gain.value = 0.02;
  wind.connect(breezeFilter).connect(breezeGain).connect(master);
  wind.start();

  // Stream: brighter noise that only swells near the water scene.
  const water = ctx.createBufferSource();
  water.buffer = noiseBuffer(ctx, 3);
  water.loop = true;
  const waterFilter = ctx.createBiquadFilter();
  waterFilter.type = 'bandpass';
  waterFilter.frequency.value = 1900;
  waterFilter.Q.value = 0.9;
  waterGain = ctx.createGain();
  waterGain.gain.value = 0;
  water.connect(waterFilter).connect(waterGain).connect(master);
  water.start();

  // Slow chord pad that follows the scenes.
  padGain = ctx.createGain();
  padGain.gain.value = 0;
  const padFilter = ctx.createBiquadFilter();
  padFilter.type = 'lowpass';
  padFilter.frequency.value = 820;
  padFilter.connect(padGain).connect(master);
  padOscs = CHORDS[0].map((f, i) => {
    const o = ctx!.createOscillator();
    o.type = i === 0 ? 'sine' : 'triangle';
    o.frequency.value = f;
    o.detune.value = (i - 1) * 4;
    o.connect(padFilter);
    o.start();
    return o;
  });
  padGain.gain.linearRampToValueAtTime(0.03, ctx.currentTime + 3);
}

function bump(p: number, a: number, b: number, c: number, d: number): number {
  if (p <= a || p >= d) return 0;
  if (p < b) return (p - a) / (b - a);
  if (p > c) return 1 - (p - c) / (d - c);
  return 1;
}

let lastChord = -1;
export function setJourneyAudio(p: number, energy: number) {
  if (!enabled || !ctx || !master || !ambienceStarted) return;
  const now = ctx.currentTime;
  const canopy = bump(p, 0.42, 0.5, 0.66, 0.74);
  const water = bump(p, 0.18, 0.24, 0.32, 0.4);
  const e = Math.min(1, energy);
  breezeGain?.gain.setTargetAtTime(0.018 + e * 0.05 + canopy * 0.03, now, 0.35);
  breezeFilter?.frequency.setTargetAtTime(380 + e * 900 + canopy * 500, now, 0.35);
  waterGain?.gain.setTargetAtTime(water * 0.05, now, 0.5);

  const idx = Math.min(CHORDS.length - 1, Math.floor(p * CHORDS.length));
  if (idx !== lastChord) {
    lastChord = idx;
    padOscs.forEach((o, i) => o.frequency.setTargetAtTime(CHORDS[idx][i], now, 1.4));
  }
}

// A warm wooden "plink" as the coin lands in the slot.
export function plink() {
  if (!enabled || !ensureContext() || !ctx || !master) return;
  const t0 = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(1240, t0);
  osc.frequency.exponentialRampToValueAtTime(640, t0 + 0.09);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(0.2, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.36);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + 0.4);
}

// Pentatonic bell, one rising note per deposit.
export function chime(index: number) {
  if (!enabled || !ensureContext() || !ctx || !master) return;
  const t0 = ctx.currentTime + 0.05;
  const base = BELL_NOTES[index % BELL_NOTES.length] * (index >= BELL_NOTES.length ? 2 : 1);
  const partials: [number, number][] = [
    [1, 0.16],
    [2.01, 0.06],
    [3.2, 0.03],
  ];
  for (const [mult, vol] of partials) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = base * mult;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 2.2);
    osc.connect(g).connect(master);
    osc.start(t0);
    osc.stop(t0 + 2.3);
  }
}

export function setSoundEnabled(on: boolean) {
  enabled = on;
  const el = ensureIntroAudio();
  if (on) {
    const c = ensureContext();
    if (c && master) {
      startAmbience();
      master.gain.cancelScheduledValues(c.currentTime);
      master.gain.linearRampToValueAtTime(1, c.currentTime + 0.22);
    }
    if (el) {
      if (el.volume < 0.03) el.volume = 0.04;
      void el
        .play()
        .then(() => fadeIntro(INTRO_TARGET_VOL, 320, false))
        .catch(() => {
          // Browser blocked playback; the synthesized layers still play.
        });
    }
  } else {
    if (ctx && master) {
      master.gain.cancelScheduledValues(ctx.currentTime);
      master.gain.linearRampToValueAtTime(0, ctx.currentTime + 0.35);
    }
    fadeIntro(0, 400, true);
  }
}

export function stopIntro() {
  if (!enabled) return;
  setSoundEnabled(false);
}

// Warm golden harp-like arpeggio when the cabin door unlocks and opens.
export function unlockFanfare() {
  if (!enabled || !ensureContext() || !ctx || !master) return;
  const notes = [329.63, 440.0, 523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, idx) => {
    const t0 = ctx!.currentTime + idx * 0.085;
    const osc = ctx!.createOscillator();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const g = ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.14, t0 + 0.018);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.8);
    osc.connect(g).connect(master!);
    osc.start(t0);
    osc.stop(t0 + 1.9);
  });
}
