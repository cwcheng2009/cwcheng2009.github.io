// Shared Web Audio engine: generative set + playable notes. One instance per page session.
const listeners = new Set();
// the generative set keeps changing: every phrase picks a new root, mode, density, register and colour
const MODES = [[0, 2, 3, 7, 9, 12, 14, 15, 19], [0, 2, 4, 7, 9, 12, 14, 16, 19], [0, 3, 5, 7, 10, 12, 15, 17, 19],
  [0, 2, 5, 7, 10, 12, 14, 17, 19], [0, 1, 5, 7, 8, 12, 13, 17, 19], [0, 4, 6, 7, 11, 12, 16, 18, 19]];
const ROOTS = [57, 53, 55, 50, 52, 60, 58];
const IDLE_MS = 30000;                                   // no mouse movement for 30 seconds -> fade out
const rnd = a => a[(Math.random() * a.length) | 0];
export const engine = {
  ctx: null, master: null, idle: null, filt: null, delay: null, droneOsc: [], phrase: null, phraseTimer: 0, idleTimer: 0, asleep: false, drone: null, analyser: null, freq: null, time: null, playing: false, timer: 0,
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  emit(e) { listeners.forEach(f => { try { f(e); } catch (_) {} }); },
  get ready() { return !!this.ctx && this.ctx.state === 'running'; },
  ensure() {
    if (this.ctx) { this.ctx.resume(); return this.ctx; }
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = ctx.createGain(); this.master.gain.value = 0.6;
    const filt = this.filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 2600; filt.Q.value = 3;
    const delay = this.delay = ctx.createDelay(1.5); delay.delayTime.value = 0.375; const fb = ctx.createGain(); fb.gain.value = 0.38;
    this.analyser = ctx.createAnalyser(); this.analyser.fftSize = 512;
    this.freq = new Uint8Array(this.analyser.frequencyBinCount); this.time = new Uint8Array(this.analyser.fftSize);
    this.master.connect(filt); filt.connect(this.analyser); filt.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(this.analyser);
    this.idle = ctx.createGain(); this.idle.gain.value = 1; this.analyser.connect(this.idle); this.idle.connect(ctx.destination);
    this.drone = ctx.createGain(); this.drone.gain.value = 0; this.drone.connect(this.master);
    [55, 82.41].forEach((f, i) => { const o = ctx.createOscillator(); o.type = i ? 'sawtooth' : 'sine'; o.frequency.value = f;
      const g = ctx.createGain(); g.gain.value = i ? 0.03 : 0.12; o.connect(g); g.connect(this.drone); o.start(); this.droneOsc.push(o); });
    this.watchIdle();
    return ctx;
  },
  sample() { if (this.analyser) { this.analyser.getByteFrequencyData(this.freq); this.analyser.getByteTimeDomainData(this.time); } },
  note(midi, { type = 'triangle', vel = 0.14, dur = 1.4, source = 'user' } = {}) {
    if (source === 'user' && !this.playing) return;     // silent until the visitor turns sound on
    const ctx = this.ensure(), t = ctx.currentTime, f = 440 * Math.pow(2, (midi - 69) / 12);
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f;
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
    this.emit({ type: 'note', midi, f, source });
  },
  // a new phrase every 8-20 s: root, mode, tempo, density, register, timbre, filter and echo all move
  newPhrase() {
    const ctx = this.ctx, t = ctx.currentTime, prev = this.phrase;
    const p = this.phrase = {
      root: prev && Math.random() < 0.35 ? prev.root : rnd(ROOTS), mode: rnd(MODES),
      steps: rnd([[125, 250, 375, 500], [250, 375, 500, 750], [125, 125, 250, 375], [375, 500, 750, 1000], [250, 250, 500, 1500]]),
      rest: Math.random() * 0.35, high: 0.1 + Math.random() * 0.4, low: Math.random() * 0.2,
      square: Math.random() * 0.7, vel: 0.08 + Math.random() * 0.05
    };
    const glide = 2 + Math.random() * 3, base = 440 * Math.pow(2, (p.root - 24 - 69) / 12);
    this.droneOsc.forEach((o, i) => o.frequency.setTargetAtTime(base * (i ? 1.4983 : 1), t, glide));   // root + fifth glide to the new key
    this.filt.frequency.setTargetAtTime(900 + Math.random() * 3400, t, 3);
    this.filt.Q.setTargetAtTime(1.5 + Math.random() * 6, t, 3);
    this.delay.delayTime.setTargetAtTime(rnd([0.25, 0.375, 0.5, 0.75]), t, 2);
    this.emit({ type: 'phrase', root: p.root });
    this.phraseTimer = setTimeout(() => this.newPhrase(), 8000 + Math.random() * 12000);
  },
  start() {
    const ctx = this.ensure(); this.drone.gain.setTargetAtTime(1, ctx.currentTime, 0.8);
    clearTimeout(this.timer); clearTimeout(this.phraseTimer); this.newPhrase(); this.wake();
    const step = () => {
      const p = this.phrase;
      if (!this.asleep && Math.random() > p.rest) {
        const oct = Math.random() < p.high ? 12 : Math.random() < p.low ? -12 : 0;
        this.note(p.root + rnd(p.mode) + oct, { type: Math.random() < p.square ? 'square' : 'triangle', vel: p.vel, dur: 0.8 + Math.random() * 1.6, source: 'gen' });
      }
      this.timer = setTimeout(step, rnd(p.steps));
    };
    step(); this.playing = true; this.emit({ type: 'state', playing: true });
  },
  // fade everything out after a minute without mouse movement; fade back in on the next movement
  watchIdle() {
    const kick = e => { if (e.type === 'touchstart' || e.movementX || e.movementY) this.wake(); };   // real movement only (ignore synthetic moves after scrolling)
    ['pointermove', 'mousemove', 'touchstart'].forEach(e => addEventListener(e, kick, { passive: true }));
    this.wake();
  },
  wake() {
    if (!this.ctx) return;
    clearTimeout(this.idleTimer);
    if (this.asleep) { this.asleep = false; this.idle.gain.cancelScheduledValues(this.ctx.currentTime); this.idle.gain.setTargetAtTime(1, this.ctx.currentTime, 0.6); this.emit({ type: 'idle', idle: false }); }
    this.idleTimer = setTimeout(() => {
      this.asleep = true; this.idle.gain.setTargetAtTime(0, this.ctx.currentTime, 1.5);   // ~5 s fade
      this.emit({ type: 'idle', idle: true });
    }, IDLE_MS);
  },
  stop() {
    if (!this.ctx) return; clearTimeout(this.timer); clearTimeout(this.phraseTimer); this.drone.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
    this.playing = false; this.emit({ type: 'state', playing: false });
  },
  toggle() { this.playing ? this.stop() : this.start(); },
  // interface sounds (research rack): hover = glassy blip, open = pull-out swoosh + arpeggio, close = swoosh down
  ui(kind, i = 0) {
    if (!this.playing) return;                           // interface sounds only after the visitor turns sound on
    const ctx = this.ensure(), t = ctx.currentTime;
    if (!this.uiBus) { this.uiBus = ctx.createGain(); this.uiBus.gain.value = 0.9; this.uiBus.connect(this.analyser); }
    const PENT = [0, 3, 5, 7, 10], root = 62 + PENT[i % 5] + (i >= 5 ? 12 : 0), hz = m => 440 * Math.pow(2, (m - 69) / 12);
    const tone = (m, at, dur, vel, type = 'sine', dest = this.uiBus) => {
      const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = hz(m);
      g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(vel, at + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      o.connect(g); g.connect(dest); o.start(at); o.stop(at + dur + 0.05);
    };
    const swoosh = (from, to, dur, vel) => {
      const n = ctx.createBufferSource(), b = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * dur), ctx.sampleRate), d = b.getChannelData(0);
      for (let k = 0; k < d.length; k++) d[k] = Math.random() * 2 - 1;
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 6; bp.frequency.setValueAtTime(from, t); bp.frequency.exponentialRampToValueAtTime(to, t + dur);
      const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vel, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      n.buffer = b; n.connect(bp); bp.connect(g); g.connect(this.uiBus); n.start(t);
    };
    if (kind === 'hover') { tone(root + 24, t, 0.22, 0.045); tone(root + 31, t + 0.012, 0.16, 0.02); }
    else if (kind === 'open') {
      swoosh(300, 3200, 0.28, 0.12); tone(root - 24, t, 0.35, 0.16, 'sine');                 // pull-out + low thump
      [0, 7, 12, 16].forEach((iv, k) => tone(root + iv, t + 0.06 + k * 0.07, 1.1, 0.07, 'triangle', this.master));
      this.emit({ type: 'note', midi: root, f: hz(root), source: 'ui' });
    } else if (kind === 'tick') { tone(root + 36, t, 0.09, 0.022); }                       // light touch for cards
    else if (kind === 'play') { swoosh(500, 2600, 0.18, 0.07); tone(root + 12, t + 0.04, 0.4, 0.05, 'triangle'); tone(root + 19, t + 0.1, 0.5, 0.04, 'triangle'); }
    else if (kind === 'close') { swoosh(2400, 260, 0.25, 0.09); tone(root - 12, t + 0.05, 0.5, 0.06, 'triangle'); }
  },

  setVolume(v) { this.ensure(); this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.05); }
};
