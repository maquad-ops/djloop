// C:\Mauro\node\djloop\backend\services\musicValidator.js
import { INSTRUMENTS } from './gm.js';

export { INSTRUMENTS };

export class MusicError extends Error {
  constructor(message) {
    super(message);
    this.name = 'MusicError';
  }
}

export const BEATS_PER_BAR = 4;      // metrica fissa 4/4
export const DEFAULT_BPM = 120;
export const BPM_RANGE = [40, 200];
export const MAX_BARS = 16;
export const MAX_NOTES = 512;

function foldToRange(midi, low, high) {
  let m = midi;
  while (m < low) m += 12;
  while (m > high) m -= 12;
  return m;
}

function normalizeNote(note, inst, totalBeats) {
  const midi = Math.round(Number(note?.midi));
  const start = Number(note?.start);
  const dur = Number(note?.dur);

  if (!Number.isFinite(midi) || !Number.isFinite(start) || !Number.isFinite(dur)) return null;
  if (start < 0 || start >= totalBeats || dur <= 0) return null;

  const vel = Number.isFinite(Number(note.vel))
    ? Math.min(1, Math.max(0, Number(note.vel)))
    : 0.8;

  return {
    midi: foldToRange(midi, inst.low, inst.high),
    start,
    dur: Math.min(dur, totalBeats - start),
    vel
  };
}

/**
 * Valida e normalizza una clip.
 * Lancia MusicError se la clip non è utilizzabile.
 */
export function validateClip(clip) {
  const inst = INSTRUMENTS[clip?.instrument];
  if (!inst) throw new MusicError(`Strumento non supportato: ${clip?.instrument}`);

  const bpm = Number(clip.bpm) || DEFAULT_BPM;
  if (bpm < BPM_RANGE[0] || bpm > BPM_RANGE[1]) {
    throw new MusicError(`BPM fuori range (${BPM_RANGE[0]}-${BPM_RANGE[1]}): ${bpm}`);
  }

  const bars = Math.round(Number(clip.bars));
  if (!(bars >= 1 && bars <= MAX_BARS)) {
    throw new MusicError(`Numero di battute non valido (1-${MAX_BARS}): ${clip.bars}`);
  }

  const startBar = Math.max(0, Math.floor(Number(clip.startBar) || 0));
  const rawNotes = Array.isArray(clip.notes) ? clip.notes : [];

  if (rawNotes.length > MAX_NOTES) {
    throw new MusicError(`Troppe note nella clip (max ${MAX_NOTES})`);
  }

  const totalBeats = bars * BEATS_PER_BAR;
  const notes = rawNotes
    .map((n) => normalizeNote(n, inst, totalBeats))
    .filter(Boolean);

  if (!notes.length) throw new MusicError('La clip non contiene note valide');

  return { instrument: clip.instrument, bpm, startBar, bars, notes };
}