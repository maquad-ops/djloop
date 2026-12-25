// C:\Mauro\node\djloop\public\js\transport.js
// Clock in battiti con scheduler a finestra: il loop è la regione 0..loopLength.
import { getAudio, playNote } from './instruments.js';

const LOOKAHEAD = 0.12; // secondi di anticipo rispetto all'orologio audio
const TICK_MS = 25;

export class Transport {
  constructor(project) {
    this.project = project;
    this.running = false;
    this.stoppedBeat = 0;     // posizione quando è fermo
    this.startBeat = 0;       // battito di partenza della riproduzione corrente
    this.startCtx = 0;        // istante audio corrispondente a startBeat
    this.scheduledUntil = 0;  // battito assoluto già schedulato
    this.timer = null;
    this.live = new Set();    // nodi audio in corso (per lo stop immediato)
    this.uiQueue = [];        // eventi note on/off per l'evidenziazione
    this.active = new Map();  // midi -> numero di note accese
    this.pending = [];        // note di anteprima accodate durante la riproduzione
  }

  get bpm() { return this.project.bpm; }

  beatAt(ctxTime) {
    return this.startBeat + ((ctxTime - this.startCtx) * this.bpm) / 60;
  }

  /** Posizione assoluta in battiti (non modulo loop). */
  position() {
    if (!this.running) return this.stoppedBeat;
    return this.beatAt(getAudio().ctx.currentTime);
  }

  async play() {
    const { ctx } = getAudio();
    await ctx.resume();
    if (this.running) return;
    this.startBeat = this.stoppedBeat;
    this.startCtx = ctx.currentTime + 0.05;
    this.scheduledUntil = this.startBeat;
    this.running = true;
    this.timer = setInterval(() => this.tick(), TICK_MS);
  }

  stop() {
    if (!this.running) return;
    this.stoppedBeat = this.position();
    this.running = false;
    clearInterval(this.timer);
    this.timer = null;
    this.killLive();
  }

  seek(beat) {
    const b = Math.max(0, beat);
    this.killLive();
    if (this.running) {
      this.startBeat = b;
      this.startCtx = getAudio().ctx.currentTime + 0.02;
      this.scheduledUntil = b;
    } else {
      this.stoppedBeat = b;
    }
  }

  killLive() {
    for (const o of this.live) {
      try { o.stop(); } catch { /* già fermato */ }
    }
    this.live.clear();
    this.uiQueue = [];
    this.active.clear();
    this.pending = [];
  }

  /** Note del loop in coordinate relative all'inizio del loop. */
  loopEvents() {
    const out = [];
    for (const lane of this.project.lanes) {
      for (const clip of lane.clips) {
        for (const n of clip.notes) {
          if (n.start >= clip.length) continue;
          out.push({
            beat: clip.start + n.start,
            dur: Math.min(n.dur, clip.length - n.start),
            midi: n.midi,
            vel: n.vel,
            instrument: lane.instrument
          });
        }
      }
    }
    return out;
  }

  tick() {
    const { ctx } = getAudio();
    const L = this.project.loopLength;
    const horizon = this.beatAt(ctx.currentTime + LOOKAHEAD);
    if (horizon <= this.scheduledUntil) return;

    const events = this.loopEvents();
    const kFrom = Math.floor(this.scheduledUntil / L);
    const kTo = Math.floor(horizon / L);
    for (let k = kFrom; k <= kTo; k++) {
      for (const ev of events) {
        const beat = k * L + ev.beat;
        if (beat >= this.scheduledUntil && beat < horizon) this.schedule(ev, beat);
      }
    }

    // Anteprime accodate durante la riproduzione
    this.pending = this.pending.filter((ev) => {
      if (ev.beat >= this.scheduledUntil && ev.beat < horizon) {
        this.schedule(ev, ev.beat);
        return false;
      }
      return ev.beat >= horizon;
    });

    this.scheduledUntil = horizon;
  }

  schedule(ev, beat) {
    const { ctx, master } = getAudio();
    const spb = 60 / this.bpm;
    const t = this.startCtx + (beat - this.startBeat) * spb;
    const durSec = ev.dur * spb;

    const nodes = playNote(ctx, master, ev.instrument, ev.midi, t, durSec, ev.vel);
    for (const o of nodes) {
      this.live.add(o);
      o.onended = () => this.live.delete(o);
    }
    this.uiQueue.push(
      { time: t, midi: ev.midi, on: true },
      { time: t + durSec, midi: ev.midi, on: false }
    );
  }

  /** Anteprima di una clip: con il loop in corso si accoda, a loop fermo suona subito da sola. */
  preview(clip) {
    const { ctx, master } = getAudio();
    ctx.resume();
    const spb = 60 / this.bpm;
    const notes = clip.notes
      .filter((n) => n.start < clip.length)
      .map((n) => ({
        offset: n.start,
        dur: Math.min(n.dur, clip.length - n.start),
        midi: n.midi,
        vel: n.vel,
        instrument: clip.instrument
      }));

    if (!this.running) {
      const t0 = ctx.currentTime + 0.03;
      for (const n of notes) {
        const nodes = playNote(ctx, master, n.instrument, n.midi, t0 + n.offset * spb, n.dur * spb, n.vel);
        for (const o of nodes) {
          this.live.add(o);
          o.onended = () => this.live.delete(o);
        }
      }
      return;
    }

    const base = Math.max(this.scheduledUntil, Math.ceil(this.beatAt(ctx.currentTime)));
    for (const n of notes) this.pending.push({ ...n, beat: base + n.offset });
  }

  /** Aggiorna le note attualmente in suono, per l'evidenziazione nell'interfaccia. */
  processUi() {
    if (!this.uiQueue.length) return;
    const now = getAudio().ctx.currentTime;
    const rest = [];
    for (const ev of this.uiQueue) {
      if (ev.time <= now) {
        const c = this.active.get(ev.midi) || 0;
        if (ev.on) {
          this.active.set(ev.midi, c + 1);
        } else if (c <= 1) {
          this.active.delete(ev.midi);
        } else {
          this.active.set(ev.midi, c - 1);
        }
      } else {
        rest.push(ev);
      }
    }
    this.uiQueue = rest;
  }

  activeMidi() {
    return [...this.active.keys()].sort((a, b) => a - b);
  }
}