// C:\Mauro\node\djloop\public\js\instruments.js
// Catalogo strumenti (caricato dal backend) e sintesi nel browser per famiglia.
export const INSTRUMENT_LABELS = {}; // gmN -> nome italiano
const FAMILY = {};                   // gmN -> famiglia di suono
let ALIAS = {};                      // alias LLM -> gmN

export async function loadInstruments() {
  const res = await fetch('/api/instruments');
  if (!res.ok) throw new Error('Catalogo strumenti non disponibile');
  const { instruments, aliases } = await res.json();

  for (const it of instruments) {
    INSTRUMENT_LABELS[it.key] = it.label;
    FAMILY[it.key] = it.family;
  }
  ALIAS = aliases || {};
  return instruments;
}

/** Converte un alias (es. "bass") nella chiave gmN; le chiavi gmN restano invariate. */
export function resolveKey(key) {
  return ALIAS[key] || key;
}

export function labelOf(key) {
  return INSTRUMENT_LABELS[resolveKey(key)] || key;
}

const SPECS = {
  piano: { attack: 0.004, release: 0.6, peak: 0.35, filter: null,
           oscs: [[1, 'triangle', 0], [2, 'sine', 0]] },
  keys:  { attack: 0.005, release: 0.4, peak: 0.3, filter: 3000,
           oscs: [[1, 'sine', 0], [2, 'triangle', 3]] },
  pluck: { attack: 0.002, release: 0.3, peak: 0.3, filter: 1500,
           oscs: [[1, 'sawtooth', 0]] },
  bell:  { attack: 0.001, release: 1.2, peak: 0.25, filter: null,
           oscs: [[1, 'sine', 0], [2.76, 'sine', 0]] },
  perc:  { attack: 0.001, release: 0.15, peak: 0.4, filter: null,
           oscs: [[1, 'sine', 0], [3.5, 'sine', 0]] },
  organ: { attack: 0.02, release: 0.08, peak: 0.2, filter: null,
           oscs: [[1, 'sine', 0], [2, 'sine', 0], [3, 'sine', 0]] },
  guitar:{ attack: 0.002, release: 0.35, peak: 0.25, filter: 1200,
           oscs: [[1, 'sawtooth', 0]] },
  bass:  { attack: 0.01, release: 0.15, peak: 0.4, filter: 700,
           oscs: [[1, 'sawtooth', 0]] },
  strings: { attack: 0.12, release: 0.3, peak: 0.16, filter: 2200,
             oscs: [[1, 'sawtooth', -6], [1, 'sawtooth', 6]] },
  pad:   { attack: 0.15, release: 0.5, peak: 0.15, filter: 1800,
           oscs: [[1, 'sawtooth', -7], [1, 'sawtooth', 7]] },
  brass: { attack: 0.04, release: 0.15, peak: 0.25, filter: 1400,
           oscs: [[1, 'sawtooth', 0]] },
  reed:  { attack: 0.03, release: 0.15, peak: 0.2, filter: 1600,
           oscs: [[1, 'square', 0]] },
  flute: { attack: 0.05, release: 0.15, peak: 0.25, filter: null,
           oscs: [[1, 'sine', 0], [2, 'sine', 0]] },
  lead:  { attack: 0.01, release: 0.2, peak: 0.2, filter: 3000,
           oscs: [[1, 'square', 0]] },
  fx:    { attack: 0.3, release: 0.8, peak: 0.15, filter: 2500,
           oscs: [[1, 'triangle', 0], [1, 'sine', 7]] }
};

let audio = null;

export function getAudio() {
  if (!audio) {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    const master = ctx.createGain();
    master.gain.value = 0.7;
    master.connect(ctx.destination);
    audio = { ctx, master };
  }
  return audio;
}

const mtof = (midi) => 440 * Math.pow(2, (midi - 69) / 12);

/** Suona una nota a un istante preciso. Restituisce i nodi, così possono essere fermati subito. */
export function playNote(ctx, dest, instrument, midi, t, dur, vel = 0.8) {
  const family = FAMILY[resolveKey(instrument)] || 'piano';
  const spec = SPECS[family];
  const f = mtof(midi);
  const peak = spec.peak * Math.min(1, Math.max(0, vel));
  const holdEnd = t + Math.max(spec.attack, dur);
  const stopAt = holdEnd + spec.release + 0.05;

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + spec.attack);
  g.gain.setValueAtTime(peak, holdEnd);
  g.gain.exponentialRampToValueAtTime(0.0001, holdEnd + spec.release);
  g.connect(dest);

  let input = g;
  if (spec.filter) {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = spec.filter;
    lp.connect(g);
    input = lp;
  }

  const nodes = [];
  for (const [ratio, type, detune] of spec.oscs) {
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.value = f * ratio;
    o.detune.value = detune;
    o.connect(input);
    o.start(t);
    o.stop(stopAt);
    nodes.push(o);
  }
  return nodes;
}