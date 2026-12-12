// Shared Web Audio engine: generative set + playable notes. One instance per page session.
const listeners = new Set();
const SCALE = [0, 2, 3, 7, 9, 12, 14, 15, 19];
export const engine = {
  ctx: null, master: null, drone: null, analyser: null, freq: null, time: null, playing: false, timer: 0,
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  emit(e) { listeners.forEach(f => { try { f(e); } catch (_) {} }); },
  get ready() { return !!this.ctx && this.ctx.state === 'running'; },
  ensure() {
    if (this.ctx) { this.ctx.resume(); return this.ctx; }
    const ctx = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = ctx.createGain(); this.master.gain.value = 0.6;
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 2600; filt.Q.value = 3;
    const delay = ctx.createDelay(1.5); delay.delayTime.value = 0.375; const fb = ctx.createGain(); fb.gain.value = 0.38;
    this.analyser = ctx.createAnalyser(); this.analyser.fftSize = 512;
    this.freq = new Uint8Array(this.analyser.frequencyBinCount); this.time = new Uint8Array(this.analyser.fftSize);
    this.master.connect(filt); filt.connect(this.analyser); filt.connect(delay); delay.connect(fb); fb.connect(delay); delay.connect(this.analyser);
    this.analyser.connect(ctx.destination);
    this.drone = ctx.createGain(); this.drone.gain.value = 0; this.drone.connect(this.master);
    [55, 82.41].forEach((f, i) => { const o = ctx.createOscillator(); o.type = i ? 'sawtooth' : 'sine'; o.frequency.value = f;
      const g = ctx.createGain(); g.gain.value = i ? 0.03 : 0.12; o.connect(g); g.connect(this.drone); o.start(); });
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
  start() {
    const ctx = this.ensure(); this.drone.gain.setTargetAtTime(1, ctx.currentTime, 0.8);
    clearTimeout(this.timer);
    const step = () => {
      const midi = 57 + SCALE[(Math.random() * SCALE.length) | 0] + (Math.random() < 0.3 ? 12 : 0);
      this.note(midi, { type: Math.random() < 0.5 ? 'triangle' : 'square', vel: 0.11, source: 'gen' });
      this.timer = setTimeout(step, [125, 250, 375, 500][(Math.random() * 4) | 0]);
    };
    step(); this.playing = true; this.emit({ type: 'state', playing: true });
  },
  stop() {
    if (!this.ctx) return; clearTimeout(this.timer); this.drone.gain.setTargetAtTime(0, this.ctx.currentTime, 0.3);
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
