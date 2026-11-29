// BEAMWRIGHT sound: all effects are synthesised with WebAudio, no
// audio files. A tiny noise buffer plus filtered oscillators gives
// thuds, snaps, whooshes and thruster hums. Sound starts only after
// the player first interacts, so browsers never block it.

let audioContext = null;
let muted = false;
let thrusterNodes = null;

export function setMuted(value) {
  muted = !!value;
  if (muted) stopThrusterHum();
}

export function isMuted() {
  return muted;
}

function ensureContext() {
  if (audioContext) return audioContext;
  try {
    const Ctor = window.AudioContext || window.webkitAudioContext;
    if (!Ctor) return null;
    audioContext = new Ctor();
  } catch (err) {
    audioContext = null;
  }
  return audioContext;
}

export function unlockAudio() {
  const ctx = ensureContext();
  if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
}

function noiseBuffer(ctx, seconds) {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function playNoise(ctx, duration, filterFreq, gainValue, type) {
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(ctx, duration);
  const filter = ctx.createBiquadFilter();
  filter.type = type || 'lowpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainValue, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start();
  source.stop(ctx.currentTime + duration);
}

function playTone(ctx, freqStart, freqEnd, duration, gainValue, type) {
  const osc = ctx.createOscillator();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freqStart, ctx.currentTime);
  osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), ctx.currentTime + duration);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(gainValue, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + duration);
}

export function playThud(strength) {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const s = Math.min(1, Math.max(0.15, strength || 0.4));
  playNoise(ctx, 0.16, 320 + s * 300, 0.25 * s, 'lowpass');
  playTone(ctx, 120, 45, 0.18, 0.3 * s, 'sine');
}

export function playSnap() {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  playNoise(ctx, 0.09, 2400, 0.3, 'bandpass');
  playTone(ctx, 700, 180, 0.08, 0.18, 'square');
}

export function playClick() {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  playTone(ctx, 880, 660, 0.05, 0.1, 'triangle');
}

export function playWhoosh() {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  playNoise(ctx, 0.5, 900, 0.22, 'bandpass');
}

export function playChime() {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  playTone(ctx, 523, 523, 0.3, 0.16, 'sine');
  setTimeout(() => {
    if (muted || !audioContext) return;
    playTone(audioContext, 784, 784, 0.4, 0.16, 'sine');
  }, 120);
}

export function playBoom() {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  // Deep blast: a long lowpassed noise burst under a sine that drops
  // from 150 Hz to the floor, plus a sharp crack on top.
  playNoise(ctx, 0.7, 240, 0.5, 'lowpass');
  playTone(ctx, 150, 30, 0.65, 0.5, 'sine');
  playNoise(ctx, 0.12, 3200, 0.3, 'highpass');
}

export function playCreak() {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  // Wood under strain: a short detuned saw groan sliding down, with
  // a bandpassed noise rasp so it reads as timber, not a synth note.
  playTone(ctx, 96, 58, 0.5, 0.12, 'sawtooth');
  playTone(ctx, 101, 62, 0.5, 0.09, 'sawtooth');
  playNoise(ctx, 0.45, 700, 0.1, 'bandpass');
}

export function playThunder() {
  if (muted) return;
  const ctx = ensureContext();
  if (!ctx) return;
  // Rolling thunder: a long low rumble that swells, then fades.
  playNoise(ctx, 1.4, 160, 0.4, 'lowpass');
  playTone(ctx, 70, 38, 1.2, 0.22, 'sine');
}

export function startThrusterHum() {
  if (muted || thrusterNodes) return;
  const ctx = ensureContext();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  osc.frequency.value = 68;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 420;
  const gain = ctx.createGain();
  gain.gain.value = 0.07;
  osc.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  osc.start();
  thrusterNodes = { osc, gain };
}

export function stopThrusterHum() {
  if (!thrusterNodes) return;
  try {
    thrusterNodes.gain.gain.setValueAtTime(0.0001, audioContext.currentTime);
    thrusterNodes.osc.stop(audioContext.currentTime + 0.1);
  } catch (err) {}
  thrusterNodes = null;
}
