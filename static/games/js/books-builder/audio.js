// Toàn bộ âm thanh được tạo bằng Web Audio, không tải tệp nào.
import { prefs } from './core.js';

let ctx = null;
let master = null;
let sfx = null;
let musicBus = null;
let echo = null;
let noise = null;
let timer = null;
let nextBeat = 0;
let beat = 0;

function create() {
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  ctx = new AC();
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14;
  comp.connect(ctx.destination);
  master = ctx.createGain();
  master.gain.value = 0.9;
  master.connect(comp);
  sfx = ctx.createGain();
  sfx.connect(master);
  musicBus = ctx.createGain();
  musicBus.gain.value = 0.32;
  musicBus.connect(master);
  // tiếng vọng nhẹ cho chuông và đàn
  echo = ctx.createDelay(1);
  echo.delayTime.value = 0.23;
  const fb = ctx.createGain();
  fb.gain.value = 0.28;
  const damp = ctx.createBiquadFilter();
  damp.type = 'lowpass';
  damp.frequency.value = 2400;
  echo.connect(damp).connect(fb).connect(echo);
  damp.connect(master);
  noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return true;
}

/* Gọi trong sự kiện chạm/phím: trình duyệt chỉ cho phát tiếng sau thao tác của người chơi. */
export function unlock() {
  if (prefs.muted || document.hidden) return;
  if (!ctx && !create()) return;
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  syncMusic();
}

export function quiet() {
  stopMusic();
  if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
}

const ready = () => ctx && !prefs.muted && !document.hidden;

function tone(freq, { at = 0, dur = 0.3, gain = 0.2, type = 'sine', attack = 0.005, to = null, wet = 0, bus = null } = {}) {
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (to) osc.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g);
  g.connect(bus || sfx);
  if (wet) {
    const w = ctx.createGain();
    w.gain.value = wet;
    g.connect(w).connect(echo);
  }
  osc.start(t);
  osc.stop(t + dur + 0.05);
}

function hiss({ at = 0, dur = 0.15, gain = 0.15, freq = 1200, to = null, q = 0.8, type = 'bandpass' } = {}) {
  const t = ctx.currentTime + at;
  const src = ctx.createBufferSource();
  src.buffer = noise;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.Q.value = q;
  f.frequency.setValueAtTime(freq, t);
  if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(sfx);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.05);
}

/* Thang ngũ cung Rê trưởng: mỗi lần đúng liên tiếp lên một bậc. */
const SCALE = [293.66, 329.63, 369.99, 440, 493.88, 587.33, 659.25, 739.99, 880, 987.77, 1174.66, 1318.51, 1479.98, 1760];
const note = (i) => SCALE[Math.max(0, Math.min(SCALE.length - 1, i))];

function marimba(f, at = 0, gain = 0.26) {
  tone(f, { at, dur: 0.55, gain, wet: 0.25 });
  tone(f * 3.93, { at, dur: 0.09, gain: gain * 0.35 });
  tone(f * 2, { at, dur: 0.22, gain: gain * 0.18, type: 'triangle' });
}
function bell(f, at = 0, gain = 0.14) {
  tone(f, { at, dur: 1.3, gain, wet: 0.5 });
  tone(f * 2.76, { at, dur: 0.6, gain: gain * 0.4, wet: 0.3 });
  tone(f * 5.4, { at, dur: 0.25, gain: gain * 0.18 });
}

export const sound = {
  tap() { if (ready()) { tone(520, { dur: 0.07, gain: 0.12, type: 'triangle' }); hiss({ dur: 0.04, gain: 0.05, freq: 2600 }); } },
  page() { if (ready()) hiss({ dur: 0.22, gain: 0.09, freq: 700, to: 4200, q: 0.6 }); },
  /* cuốn sách đáp xuống kệ + nốt nhạc theo chuỗi đúng */
  place(combo = 1) {
    if (!ready()) return;
    hiss({ dur: 0.09, gain: 0.22, freq: 380, type: 'lowpass' });
    tone(120, { dur: 0.14, gain: 0.3, to: 70 });
    marimba(note((combo - 1) % 10 + (combo > 10 ? 3 : 0)), 0.05);
    if (combo > 1 && combo % 5 === 0) [0, 2, 4].forEach((s, i) => bell(note(7 + s), 0.14 + i * 0.07, 0.09));
  },
  wrong() {
    if (!ready()) return;
    tone(196, { dur: 0.18, gain: 0.22, type: 'triangle', to: 165 });
    tone(147, { at: 0.13, dur: 0.3, gain: 0.22, type: 'triangle', to: 120 });
    hiss({ dur: 0.1, gain: 0.08, freq: 250, type: 'lowpass' });
  },
  select() { if (ready()) marimba(note(5), 0, 0.14); },
  swap() { if (ready()) { hiss({ dur: 0.18, gain: 0.08, freq: 900, to: 2400 }); marimba(note(3), 0.02, 0.14); marimba(note(6), 0.1, 0.14); } },
  check(i) { if (ready()) marimba(note(i), 0, 0.2); },
  hint() { if (ready()) { bell(note(9), 0, 0.08); bell(note(11), 0.12, 0.06); } },
  chant(i) { if (ready()) { marimba(note([0, 2, 3, 2, 4, 5, 3, 4, 6, 5][i % 10]), 0, 0.22); hiss({ dur: 0.07, gain: 0.06, freq: 1800 }); } },
  star(i) { if (ready()) { bell(note(5 + i * 2), 0, 0.18); hiss({ dur: 0.3, gain: 0.04, freq: 5000, to: 9000 }); } },
  badge() { if (ready()) [5, 7, 8, 10].forEach((n, i) => bell(note(n), i * 0.09, 0.1)); },
  win() {
    if (!ready()) return;
    [0, 2, 3, 5].forEach((n, i) => marimba(note(n), i * 0.11, 0.24));
    [5, 7, 8].forEach((n) => tone(note(n), { at: 0.46, dur: 1.4, gain: 0.09, type: 'triangle', wet: 0.4 }));
    bell(note(10), 0.5, 0.12);
    tone(73.4, { at: 0.46, dur: 1.1, gain: 0.2 });
  },
  over() { if (ready()) [5, 3, 2, 0].forEach((n, i) => tone(note(n), { at: i * 0.18, dur: 0.6, gain: 0.14, type: 'triangle', wet: 0.3 })); },
  low() { if (ready()) { tone(98, { dur: 0.12, gain: 0.18, to: 80 }); tone(98, { at: 0.16, dur: 0.12, gain: 0.12, to: 80 }); } },
};

/* ───── Nhạc nền: hợp âm chậm và tiếng đàn hạc ngẫu hứng ───── */
const CHORDS = [
  [146.83, 220, 369.99], // D
  [123.47, 185, 293.66], // Bm
  [98, 196, 293.66], // G
  [110, 220, 329.63], // A
];
const BEAT = 0.6;

function schedule() {
  if (!ready()) return;
  while (nextBeat < ctx.currentTime + 1.5) {
    const at = Math.max(0, nextBeat - ctx.currentTime);
    const chord = CHORDS[Math.floor(beat / 8) % CHORDS.length];
    if (beat % 8 === 0) {
      chord.forEach((f, i) => tone(f, { at, dur: BEAT * 8.6, gain: i ? 0.07 : 0.11, type: 'triangle', attack: 1.4, bus: musicBus }));
    }
    if (beat % 2 === 0 || Math.random() < 0.35) {
      const f = beat % 8 === 0 ? chord[2] * 2 : note(4 + Math.floor(Math.random() * 7));
      tone(f, { at, dur: 1.5, gain: 0.09, wet: 0.45, bus: musicBus });
    }
    nextBeat += BEAT;
    beat++;
  }
}
function stopMusic() {
  clearInterval(timer);
  timer = null;
  if (musicBus && ctx) musicBus.gain.setTargetAtTime(0, ctx.currentTime, 0.05);
}
export function syncMusic() {
  if (!prefs.music || !ready()) { if (timer) stopMusic(); return; }
  if (timer) return;
  musicBus.gain.cancelScheduledValues(ctx.currentTime);
  musicBus.gain.setValueAtTime(0.32, ctx.currentTime);
  nextBeat = ctx.currentTime + 0.1;
  schedule();
  timer = setInterval(schedule, 400);
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) quiet();
  else if (ctx && !prefs.muted) ctx.resume().then(syncMusic).catch(() => {});
});
window.addEventListener('pagehide', quiet);
