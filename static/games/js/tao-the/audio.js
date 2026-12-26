/* All sound is synthesised with Web Audio; there are no sound files.
   Each work of creation has its own voice, and the background music gains a
   layer as the week goes on (wind, waves, birds, a choir for the Sabbath). */

const BASE = 261.63; // C4
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28, 31]; // major pentatonic
const hz = semis => BASE * 2 ** (semis / 12);
const note = i => hz(SCALE[Math.max(0, Math.min(i, SCALE.length - 1))]);
const rand = (a, b) => a + Math.random() * (b - a);

export function createSound() {
  let ctx = null, fx = null, bed = null, echo = null, air = null;
  let soundOn = true, musicOn = true, depth = 1, timer = 0, beat = 0, nextAt = 0;

  function build(context) {
    ctx = context;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 5;
    comp.connect(ctx.destination);

    fx = ctx.createGain();
    fx.gain.value = soundOn ? 0.6 : 0;
    fx.connect(comp);
    bed = ctx.createGain();
    bed.gain.value = soundOn && musicOn ? 0.32 : 0;
    bed.connect(comp);

    echo = ctx.createGain();
    const delay = ctx.createDelay(1), feedback = ctx.createGain(), tone = ctx.createBiquadFilter();
    delay.delayTime.value = 0.23;
    feedback.gain.value = 0.36;
    tone.type = 'lowpass';
    tone.frequency.value = 2600;
    echo.connect(delay);
    delay.connect(tone);
    tone.connect(feedback);
    feedback.connect(delay);
    tone.connect(fx);

    air = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = air.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }

  /* Browsers let audio start only after a tap or key press. */
  function unlock() {
    if (!soundOn) return false;
    if (!ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return false;
      try { build(new Ctx()); } catch { ctx = null; return false; }
    }
    if (ctx.state === 'suspended' && ctx.resume) ctx.resume().catch(() => {});
    startMusic();
    return true;
  }

  /* source → (filter) → envelope → pan → bus (+ echo) */
  function play(source, o, stopAt) {
    const t0 = o.at, attack = o.attack ?? 0.008;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(o.gain, t0 + attack);
    env.gain.exponentialRampToValueAtTime(0.0001, stopAt);
    let tail = env;
    if (o.pan && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = o.pan;
      env.connect(p);
      tail = p;
    }
    source.connect(env);
    tail.connect(o.bus || fx);
    if (o.echo) {
      const send = ctx.createGain();
      send.gain.value = o.echo;
      tail.connect(send);
      send.connect(echo);
    }
    source.start(t0);
    source.stop(stopAt + 0.05);
  }

  /* one oscillator; may glide to `to`, wobble (vibrato) and be muffled */
  function tone(o) {
    const at = ctx.currentTime + (o.delay || 0);
    const end = at + (o.attack ?? 0.008) + o.decay;
    const osc = ctx.createOscillator();
    osc.type = o.type || 'sine';
    osc.frequency.setValueAtTime(o.freq, at);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, end);
    if (o.detune) osc.detune.value = o.detune;
    if (o.vibrato) {
      const lfo = ctx.createOscillator(), amount = ctx.createGain();
      lfo.frequency.value = o.vibrato[0];
      amount.gain.value = o.vibrato[1];
      lfo.connect(amount);
      amount.connect(osc.frequency);
      lfo.start(at);
      lfo.stop(end + 0.05);
    }
    if (o.cut) {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = o.cut;
      osc.connect(f);
      play({ connect: n => f.connect(n), start: t => osc.start(t), stop: t => osc.stop(t) }, { ...o, at }, end);
    } else play(osc, { ...o, at }, end);
  }

  function noise(o) {
    const at = ctx.currentTime + (o.delay || 0);
    const end = at + o.duration;
    const src = ctx.createBufferSource();
    src.buffer = air;
    src.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = o.type || 'bandpass';
    f.Q.value = o.q ?? 0.8;
    f.frequency.setValueAtTime(o.freq, at);
    if (o.peak) {
      f.frequency.exponentialRampToValueAtTime(o.peak, at + o.duration / 2);
      f.frequency.exponentialRampToValueAtTime(o.to || o.freq, end);
    } else if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, end);
    src.connect(f);
    play({ connect: n => f.connect(n), start: t => src.start(t, rand(0, 1)), stop: t => src.stop(t) },
      { ...o, at, attack: o.attack ?? Math.min(0.03, o.duration * 0.3) }, end);
  }

  /* ---------- instruments ---------- */
  const pluck = (freq, delay, gain = 0.2, bus) => {
    tone({ freq, delay, gain, type: 'triangle', decay: 0.35, echo: 0.2, bus });
    tone({ freq: freq * 4, delay, gain: gain * 0.25, decay: 0.07, bus });
  };
  const bell = (freq, delay, gain = 0.1, decay = 1.1, bus) =>
    [[1, 1], [2.01, 0.5], [2.99, 0.28], [4.2, 0.14]].forEach(([mul, g]) =>
      tone({ freq: freq * mul, delay, gain: gain * g, decay: decay / Math.sqrt(mul), echo: 0.35, bus }));
  const chirp = (delay, base = 2300, gain = 0.07, pan = 0, bus) => {
    tone({ freq: base, to: base * 1.7, delay, gain, attack: 0.012, decay: 0.07, pan, echo: 0.25, bus });
    tone({ freq: base * 1.5, to: base * 0.9, delay: delay + 0.1, gain, decay: 0.09, pan, echo: 0.25, bus });
  };
  const bubble = (delay, base, gain = 0.12) => tone({ freq: base, to: base * 2.8, delay, gain, decay: 0.09, pan: rand(-0.6, 0.6), echo: 0.2 });
  const choir = (notes, delay, gain, length, bus) =>
    notes.forEach((n, i) => [-9, 9].forEach(detune =>
      tone({ freq: hz(n), delay, gain, attack: length * 0.3, decay: length * 0.7, type: 'sawtooth', cut: 1100 + i * 150, detune, vibrato: [5, hz(n) * 0.006], echo: 0.4, bus })));
  const wave = (delay, gain, duration, bus) => noise({ delay, gain, duration, type: 'lowpass', freq: 250, peak: 1900, to: 220, attack: duration * 0.45, bus, pan: rand(-0.4, 0.4) });

  /* ---------- one voice per tile ---------- */
  const VOICES = {
    deep: d => tone({ freq: 90, to: 60, delay: d, gain: 0.3, decay: 0.5, echo: 0.3 }),
    light: d => [0, 4, 7, 12, 16].forEach((n, i) => bell(hz(n + 12), d + i * 0.045, 0.07, 0.8)),
    sky: d => {
      noise({ delay: d, duration: 0.9, gain: 0.16, freq: 350, peak: 2600, to: 700, q: 2.5, echo: 0.3 });
      tone({ freq: hz(7), to: hz(14), delay: d, gain: 0.09, attack: 0.2, decay: 0.6, echo: 0.3 });
    },
    land: d => {
      tone({ freq: 130, to: 42, delay: d, gain: 0.45, decay: 0.45 });
      wave(d + 0.05, 0.3, 1.2);
    },
    plants: d => [0, 4, 7, 9, 12, 16, 19].forEach((n, i) => pluck(hz(n), d + i * 0.06, 0.16)),
    lights: d => {
      bell(hz(0), d, 0.14, 1.6);
      for (let i = 0; i < 8; i++) bell(note(8 + Math.floor(rand(0, 6))) * 2, d + 0.1 + i * 0.07, 0.035, 0.4);
    },
    fish: d => {
      noise({ delay: d, duration: 0.35, gain: 0.1, freq: 2400, to: 400, type: 'lowpass' });
      for (let i = 0; i < 7; i++) bubble(d + i * 0.07 + rand(0, 0.03), rand(260, 620));
    },
    birds: d => {
      [0, 0.22, 0.34, 0.6].forEach((t, i) => chirp(d + t, rand(1900, 2900), 0.09, i % 2 ? 0.6 : -0.6));
      pluck(note(9), d, 0.1);
    },
    /* a lion's friendly rumble, then hooves */
    animals: d => {
      tone({ freq: 105, to: 72, delay: d, gain: 0.3, type: 'sawtooth', cut: 620, attack: 0.08, decay: 0.55, vibrato: [27, 14] });
      noise({ delay: d, duration: 0.55, gain: 0.09, freq: 420, to: 260, q: 1.4 });
      [0.5, 0.62, 0.78, 0.9].forEach(t => tone({ freq: 340, to: 160, delay: d + t, gain: 0.16, type: 'triangle', decay: 0.05 }));
    },
    /* heartbeat and a warm chord */
    humans: d => {
      [0, 0.17, 0.62, 0.79].forEach((t, i) => tone({ freq: 95, to: 45, delay: d + t, gain: i % 2 ? 0.3 : 0.45, decay: 0.14 }));
      choir([0, 4, 7, 12], d + 0.15, 0.035, 1.6);
    },
    /* bells and choir */
    sabbath: d => {
      [12, 7, 9, 4, 5, 7, 12].forEach((n, i) => bell(hz(n), d + i * 0.3, 0.13, 2));
      choir([-12, -5, 4, 7, 12], d + 0.3, 0.035, 3.6);
    },
    eden: d => {
      wave(d, 0.14, 1.8);
      [0, 0.3, 0.55, 0.9].forEach(t => chirp(d + t, rand(2000, 3000), 0.07, rand(-0.7, 0.7)));
      [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => pluck(hz(n), d + i * 0.09, 0.14));
    },
    tree: d => {
      [0, 7, 12, 16, 19, 24, 28].forEach((n, i) => bell(hz(n), d + i * 0.11, 0.08, 1.8));
      choir([0, 7, 16], d, 0.03, 2.4);
    },
    newearth: d => {
      choir([-12, 0, 4, 7, 12, 16], d, 0.035, 4);
      [0, 4, 7, 12, 16, 19, 24, 28, 31].forEach((n, i) => bell(hz(n + 12), d + 0.4 + i * 0.12, 0.07, 1.6));
    },
  };

  /* ---------- background music ---------- */
  const CHORDS = [[-12, -5, 4], [-15, -8, 0], [-19, -12, -3], [-17, -10, -1]]; // C  Am  F  G
  const BAR = 3.2;

  function bar(delay) {
    const chord = CHORDS[beat % CHORDS.length];
    chord.forEach(n => tone({ freq: hz(n), delay, gain: 0.07, attack: 1.1, decay: BAR - 0.6, type: 'triangle', cut: 900, bus: bed }));
    /* a little music-box line; more notes once there is light */
    const count = depth >= 2 ? 3 : 1;
    for (let i = 0; i < count; i++) {
      pluck(hz(chord[(beat + i) % 3] + (i === 2 ? 24 : 12)), delay + i * (BAR / 4) + rand(0, 0.05), 0.09, bed);
    }
    if (depth >= 3) noise({ delay, duration: BAR, gain: 0.018, freq: 500, peak: 900, q: 3, attack: BAR / 2, bus: bed });
    if (depth >= 4 && beat % 2 === 0) wave(delay, 0.09, BAR * 1.4, bed);
    if (depth >= 6 && beat % 3 === 1) bell(note(8 + (beat % 5)), delay + 1.3, 0.04, 1.4, bed);
    if (depth >= 8 && beat % 2 === 1) chirp(delay + rand(0.3, 2), rand(2100, 2900), 0.04, rand(-0.8, 0.8), bed);
    if (depth >= 10) pluck(hz(chord[0]), delay + BAR / 2, 0.09, bed);
    if (depth >= 11) choir(chord.map(n => n + 12), delay, 0.012, BAR, bed);
    beat++;
  }

  function schedule() {
    if (!ctx || ctx.state !== 'running') return;
    if (nextAt < ctx.currentTime) nextAt = ctx.currentTime + 0.05;
    if (nextAt - ctx.currentTime < 0.6) {
      bar(nextAt - ctx.currentTime);
      nextAt += BAR;
    }
  }

  function startMusic() {
    if (!musicOn || !soundOn || timer || !ctx) return;
    timer = setInterval(schedule, 200);
  }
  function stopMusic() {
    clearInterval(timer);
    timer = 0;
    nextAt = 0;
  }

  function fade() {
    if (!ctx) return;
    fx.gain.setTargetAtTime(soundOn ? 0.6 : 0, ctx.currentTime, 0.02);
    bed.gain.setTargetAtTime(soundOn && musicOn ? 0.32 : 0, ctx.currentTime, 0.1);
  }

  const ready = () => soundOn && unlock();

  return {
    unlock,
    set({ sound, music }) {
      soundOn = sound;
      musicOn = music;
      if (!soundOn || !musicOn) stopMusic(); else startMusic();
      fade();
    },
    /* how far the week has gone, 1–14 */
    setDepth(tier) { depth = tier; },
    pause() { stopMusic(); if (ctx && ctx.suspend) ctx.suspend().catch(() => {}); },
    slide(dir) {
      if (!ready()) return;
      const pan = dir === 'left' ? -0.6 : dir === 'right' ? 0.6 : 0;
      noise({ duration: 0.12, gain: 0.13, freq: dir === 'up' ? 700 : 1500, to: dir === 'up' ? 1700 : 500, q: 0.9, pan });
    },
    /* tiles made by one move; `keys` in the order they were made */
    merge(levels) {
      if (!ready()) return;
      const sorted = [...levels].sort((a, b) => a.tier - b.tier);
      sorted.slice(-3).forEach((l, i) => pluck(note(l.tier - 1), 0.12 + i * 0.07, 0.24));
      VOICES[sorted[sorted.length - 1].key](0.16);
      if (sorted.length > 1) sorted.forEach((l, i) => bell(note(5 + i * 2) * 2, 0.34 + i * 0.07, 0.06, 0.5));
    },
    voice(key) { if (ready()) VOICES[key](0.02); },
    rest() { if (ready()) { bell(hz(7), 0.3, 0.09, 1.3); bell(hz(0), 0.55, 0.09, 1.6); } },
    blocked() { if (ready()) tone({ freq: 190, to: 90, type: 'square', cut: 500, decay: 0.11, gain: 0.14 }); },
    undo() { if (ready()) { tone({ freq: 900, to: 280, type: 'triangle', decay: 0.22, gain: 0.16, echo: 0.3 }); noise({ duration: 0.2, gain: 0.07, freq: 500, to: 2400, q: 1.2 }); } },
    restart() { if (ready()) [0, 4, 7, 12].forEach((n, i) => pluck(hz(n), i * 0.08, 0.18)); },
    click() { if (ready()) tone({ freq: 1320, decay: 0.05, gain: 0.09 }); },
    over() { if (ready()) [9, 7, 4, 0].forEach((n, i) => bell(hz(n - 12), 0.4 + i * 0.28, 0.14, 1)); },
    /* for tests: play into an OfflineAudioContext */
    attach(context) { build(context); },
    voices: Object.keys(VOICES),
    render(key) { VOICES[key](0); },
  };
}
