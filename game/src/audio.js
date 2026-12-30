// audio.js — small generated rink sounds. No audio files: every sound is a
// WebAudio tone or filtered noise burst, created on first user gesture.

let ctx = null;
let master = null;
let enabled = true;

function ensureContext() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
  return ctx;
}

export function setSoundEnabled(on) {
  enabled = on;
  if (on) ensureContext();
  return enabled;
}

export function soundEnabled() {
  return enabled;
}

function tone(freq, dur, type = 'sine', gain = 0.18, slideTo = null, delay = 0) {
  if (!enabled || !ensureContext()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, filterFreq, gain = 0.12, delay = 0) {
  if (!enabled || !ensureContext()) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  filter.Q.value = 0.8;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

// The low rumble as granite leaves the hand.
export function playRelease() {
  noiseBurst(0.5, 220, 0.16);
  tone(96, 0.45, 'triangle', 0.10, 64);
}

// Granite on granite: a bright clack scaled by impact strength.
export function playClack(strength) {
  const s = Math.min(1, Math.max(0.08, strength));
  noiseBurst(0.09, 2400 + s * 1800, 0.10 + s * 0.22);
  tone(1150 + s * 700, 0.10, 'triangle', 0.05 + s * 0.10, 700);
}

// Broom on ice while sweeping; call sparingly, it throttles itself.
let lastSweepAt = 0;
export function playSweep(intensity) {
  const now = performance.now();
  if (now - lastSweepAt < 140) return;
  lastSweepAt = now;
  noiseBurst(0.16, 900 + intensity * 900, 0.03 + intensity * 0.07);
}

export function playScore(points) {
  const base = [523.25, 659.25, 783.99, 1046.5];
  for (let i = 0; i < Math.min(points + 1, 4); i++) {
    tone(base[i], 0.34, 'triangle', 0.16, null, i * 0.11);
  }
}

export function playBlank() {
  tone(392, 0.3, 'triangle', 0.12);
  tone(329.63, 0.42, 'triangle', 0.12, null, 0.16);
}

export function playWin() {
  [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
    tone(f, 0.5, 'triangle', 0.17, null, i * 0.14);
  });
  noiseBurst(0.7, 3200, 0.05, 0.2);
}

export function playLose() {
  [440, 392, 329.63, 261.63].forEach((f, i) => {
    tone(f, 0.48, 'triangle', 0.14, null, i * 0.17);
  });
}

export function playClick() {
  tone(740, 0.07, 'triangle', 0.08, 560);
}
