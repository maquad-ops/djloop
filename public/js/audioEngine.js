// C:\dj-loop\public\js\audioEngine.js
// Motore audio: scheduler con lookahead su AudioContext.currentTime.
// Le patch LLM vengono messe in coda e applicate sul confine del ciclo (step 0).

export const TRACK_NAMES = ['kick', 'snare', 'hihat', 'bass'];
const STEPS = 16;

const DEFAULT_STATE = () => ({
  bpm: 120,
  tracks: {
    kick:  { steps: [1,0,0,0, 1,0,0,0, 1,0,0,0, 1,0,0,0], volume: 0.9 },
    snare: { steps: [0,0,0,0, 1,0,0,0, 0,0,0,0, 1,0,0,0], volume: 0.7 },
    hihat: { steps: [0,0,1,0, 0,0,1,0, 0,0,1,0, 0,0,1,0], volume: 0.4 },
    bass:  { steps: [1,0,0,1, 0,0,1,0, 1,0,0,0, 0,1,0,0], volume: 0.6 }
  }
});

export class AudioEngine {
  constructor() {
    this.state = DEFAULT_STATE();
    this.pending = null;        // patch in attesa del prossimo ciclo
    this.step = 0;              // prossimo step da schedulare
    this.uiStep = -1;           // step per l'evidenziazione UI
    this.nextTime = 0;
    this.timer = null;
    this.ctx = null;
    this.master = null;
    this.noise = null;

    this.padBuffers = Array(16).fill(null);
    this.padMeta = Array.from({ length: 16 }, (_, i) => ({
      name: `Pad ${i + 1}`,
      volume: 0.8,
      pitch: 1
    }));
    this.padQueue = [];
    this.quantize = true;
  }

  // ---------- Contesto e avvio ----------

  ensureContext() {
    if (this.ctx) return;
    this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(this.ctx.destination);
    this.noise = this.createNoiseBuffer();
  }

  createNoiseBuffer() {
    const len = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  get running() {
    return this.timer !== null;
  }

  async start() {
    this.ensureContext();
    await this.ctx.resume();
    if (this.pending && !this.running) this.applyPending();
    if (this.running) return;

    this.nextTime = this.ctx.currentTime + 0.05;
    this.timer = setInterval(() => this.schedule(), 25);
  }

  stop() {
    clearInterval(this.timer);
    this.timer = null;
    this.uiStep = -1;
    this.ctx?.suspend();
  }

  // ---------- Scheduler ----------

  schedule() {
    const horizon = this.ctx.currentTime + 0.12; // lookahead 120 ms
    while (this.nextTime < horizon) {
      this.playStep(this.step, this.nextTime);
      this.uiStep = this.step;

      this.nextTime += 60 / this.state.bpm / 4; // durata di un sedicesimo
      this.step = (this.step + 1) % STEPS;

      // Confine del ciclo: applica la patch prima di schedulare lo step 0
      if (this.step === 0 && this.pending) this.applyPending();
    }
  }

  playStep(step, time) {
    for (const name of TRACK_NAMES) {
      const tr = this.state.tracks[name];
      if (tr?.steps?.[step]) this.drum(name, time, tr.volume ?? 0.8);
    }
    // Trigger dei pad quantizzati
    while (this.padQueue.length) this.triggerPad(this.padQueue.shift(), time);
  }

  // ---------- Patch ----------

  queuePatch(patch) {
    const prev = this.pending || {};
    this.pending = {
      ...prev,
      ...patch,
      tracks: { ...(prev.tracks || {}), ...(patch.tracks || {}) }
    };
  }

  applyPending() {
    const p = this.pending;
    this.pending = null;
    if (!p) return;

    if (p.bpm) this.state.bpm = p.bpm;
    for (const [name, t] of Object.entries(p.tracks || {})) {
      const cur = this.state.tracks[name] || { steps: Array(STEPS).fill(0), volume: 0.8 };
      this.state.tracks[name] = { ...cur, ...t };
    }
    this.onPatchApplied?.();
  }

  snapshot() {
    return { bpm: this.state.bpm, tracks: structuredClone(this.state.tracks) };
  }

  toggleStep(name, idx) {
    const tr = this.state.tracks[name];
    tr.steps[idx] = tr.steps[idx] ? 0 : 1;
  }

  // ---------- Suoni di default ----------

  drum(name, t, vol) {
    switch (name) {
      case 'kick':  return this.kick(t, vol);
      case 'snare': return this.snare(t, vol);
      case 'hihat': return this.hat(t, vol);
      case 'bass':  return this.bass(t, vol);
    }
  }

  env(gainNode, t, vol, dur) {
    gainNode.gain.setValueAtTime(vol, t);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  }

  kick(t, v) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.frequency.setValueAtTime(150, t);
    o.frequency.exponentialRampToValueAtTime(40, t + 0.12);
    this.env(g, t, v, 0.35);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.4);
  }

  snare(t, v) {
    const n = this.ctx.createBufferSource();
    n.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1800;
    const g = this.ctx.createGain();
    this.env(g, t, v * 0.8, 0.2);
    n.connect(f).connect(g).connect(this.master);
    n.start(t, Math.random() * 0.5);
    n.stop(t + 0.2);

    const o = this.ctx.createOscillator();
    const og = this.ctx.createGain();
    o.type = 'triangle';
    o.frequency.value = 180;
    this.env(og, t, v * 0.5, 0.1);
    o.connect(og).connect(this.master);
    o.start(t);
    o.stop(t + 0.12);
  }

  hat(t, v) {
    const n = this.ctx.createBufferSource();
    n.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 7000;
    const g = this.ctx.createGain();
    this.env(g, t, v * 0.5, 0.05);
    n.connect(f).connect(g).connect(this.master);
    n.start(t, Math.random() * 0.5);
    n.stop(t + 0.06);
  }

  bass(t, v) {
    const o = this.ctx.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = 55;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 400;
    const g = this.ctx.createGain();
    this.env(g, t, v * 0.6, 0.25);
    o.connect(f).connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.3);
  }

  // ---------- Pad ----------

  /** Chiamato da mouse/tastiera. Quantizzato = parte al prossimo step. */
  pressPad(i) {
    this.ensureContext();
    if (this.ctx.state === 'suspended') this.ctx.resume();

    if (this.quantize && this.running) {
      this.padQueue.push(i);
    } else {
      this.triggerPad(i, this.ctx.currentTime);
    }
  }

  triggerPad(i, t) {
    const meta = this.padMeta[i];
    const buf = this.padBuffers[i];

    if (buf) {
      const s = this.ctx.createBufferSource();
      s.buffer = buf;
      s.playbackRate.value = meta.pitch;
      const g = this.ctx.createGain();
      g.gain.value = meta.volume;
      s.connect(g).connect(this.master);
      s.start(t);
      return;
    }

    // Suono di default: tono intonato cromaticamente per ogni pad
    const o = this.ctx.createOscillator();
    o.type = i % 2 ? 'triangle' : 'sine';
    o.frequency.value = 220 * Math.pow(2, i / 12);
    const g = this.ctx.createGain();
    this.env(g, t, meta.volume * 0.4, 0.5);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.55);
  }
}