// audio.js — tiny WebAudio synth: no samples, no network.
// Sounds are short oscillator envelopes; a soft two-note pad loops under
// play. Everything is created lazily on the first user gesture.

let ctx = null;
let master = null;
let muted = false;
let padTimer = null;

export function ensureAudio() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(ctx.destination);
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, dur, { type = 'sine', gain = 0.2, slideTo = null, delay = 0 } = {}) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(gain, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g).connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, gain = 0.15, delay = 0) {
  if (!ctx || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, (ctx.sampleRate * dur) | 0);
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 900;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(filter).connect(g).connect(master);
  src.start(t0);
}

export const sfx = {
  step() { tone(180 + Math.random() * 40, 0.05, { type: 'triangle', gain: 0.03 }); },
  bump() { tone(90, 0.08, { type: 'square', gain: 0.05, slideTo: 60 }); },
  coin() { tone(1180, 0.09, { gain: 0.12 }); tone(1560, 0.14, { gain: 0.1, delay: 0.05 }); },
  gem() { [880, 1174, 1568].forEach((f, i) => tone(f, 0.16, { gain: 0.11, delay: i * 0.06 })); },
  key() { tone(660, 0.1, { type: 'triangle', gain: 0.14 }); tone(990, 0.18, { type: 'triangle', gain: 0.14, delay: 0.08 }); },
  door() { noiseBurst(0.35, 0.12); tone(140, 0.4, { type: 'sawtooth', gain: 0.05, slideTo: 90 }); tone(784, 0.2, { gain: 0.1, delay: 0.25 }); },
  locked() { tone(220, 0.09, { type: 'square', gain: 0.07 }); tone(196, 0.12, { type: 'square', gain: 0.07, delay: 0.09 }); },
  trap() { noiseBurst(0.18, 0.2); tone(520, 0.22, { type: 'sawtooth', gain: 0.1, slideTo: 130 }); },
  hit() { tone(320, 0.3, { type: 'sawtooth', gain: 0.14, slideTo: 70 }); noiseBurst(0.25, 0.14); },
  oil() { tone(440, 0.12, { type: 'triangle', gain: 0.1, slideTo: 660 }); },
  win() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.34, { type: 'triangle', gain: 0.14, delay: i * 0.11 })); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, { type: 'triangle', gain: 0.12, delay: i * 0.14 })); },
  ui() { tone(740, 0.06, { type: 'triangle', gain: 0.07 }); },
};

/** Slow alternating minor pad; call once, it self-schedules. */
export function startPad() {
  if (!ctx || padTimer) return;
  const chords = [[220, 261.6], [196, 246.9], [174.6, 220], [164.8, 207.7]];
  let i = 0;
  const play = () => {
    if (!muted) for (const f of chords[i % chords.length]) tone(f, 3.4, { gain: 0.028 });
    i++;
    padTimer = setTimeout(play, 3200);
  };
  play();
}
