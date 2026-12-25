// C:\Mauro\node\djloop\backend\services\noteParser.js
import { BEATS_PER_BAR, DEFAULT_BPM, MusicError, validateClip } from './musicValidator.js';

// Notazione melodica compatta, pensata per essere generata dall'LLM:
//   altezza:  nota A-G, alterazione opzionale (# o b), ottava opzionale (default 4)
//   durata:   w=semibreve h=minima q=semiminima e=croma s=semicroma, punto opzionale (.)
//   pausa:    R:durata
//   barre:    | (facoltativo, serve per il controllo delle battute)
// Esempio: "C4:q D4:q E4:q F4:q | G4:h E4:h | F#4:e. G4:s A4:q | C5:w"

const LETTER_PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const DUR_BEATS = { w: 4, h: 2, q: 1, e: 0.5, s: 0.25 };
const NOTE_RE = /^(R|[A-G])([#b]?)(\d)?:([whqes])(\.?)$/i;

const SCALES = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10]   // minore naturale
};

const KEY_RE = /^([A-G])([#b]?)\s*(maggiore|major|minore|minor|min|m)?$/i;

// Accordi: radice + qualità. Estensione: ottava 3 per la radice.
const CHORD_RE = /^([A-G])([#b]?)(m7|maj7|m|dim|7)?$/i;
const CHORD_TYPES = {
  '':    [0, 4, 7],
  m:     [0, 3, 7],
  dim:   [0, 3, 6],
  '7':   [0, 4, 7, 10],
  m7:    [0, 3, 7, 10],
  maj7:  [0, 4, 7, 11]
};

function accidentalValue(acc) {
  if (acc === '#') return 1;
  if (acc.toLowerCase() === 'b') return -1;
  return 0;
}

function parseNoteToken(token) {
  const m = NOTE_RE.exec(token);
  if (!m) throw new MusicError(`Token non valido: "${token}" (formato atteso: C4:q)`);

  const [, letterRaw, acc, octaveRaw, durRaw, dot] = m;
  const letter = letterRaw.toUpperCase();
  const beats = DUR_BEATS[durRaw.toLowerCase()] * (dot ? 1.5 : 1);

  if (letter === 'R') return { rest: true, beats };

  const octave = octaveRaw === undefined ? 4 : Number(octaveRaw);
  const midi = (octave + 1) * 12 + LETTER_PC[letter] + accidentalValue(acc);
  return { rest: false, midi, beats };
}

/** Tonalità: "C", "Am", "F# major", "Bb minore". Restituisce pitch class della tonica e scala. */
export function parseKey(str) {
  const m = KEY_RE.exec(String(str ?? '').trim());
  if (!m) throw new MusicError(`Tonalità non valida: "${str}"`);

  const tonicPc = (LETTER_PC[m[1].toUpperCase()] + accidentalValue(m[2]) + 12) % 12;
  const isMinor = !!m[3] && /^(m|min|minor|minore)$/i.test(m[3]);
  return { tonicPc, scale: isMinor ? SCALES.minor : SCALES.major };
}

/** Sposta una nota di un semitono se cade fuori dalla scala (cerca la più vicina). */
export function snapToKey(midi, key) {
  if (!key) return midi;
  const pc = (((midi - key.tonicPc) % 12) + 12) % 12;
  if (key.scale.includes(pc)) return midi;

  for (const d of [1, -1, 2, -2]) {
    const p = (((pc + d) % 12) + 12) % 12;
    if (key.scale.includes(p)) return midi + d;
  }
  return midi;
}

/**
 * Converte la notazione in note con start/dur in battiti.
 * Ogni barra "|" completa la battuta con una pausa se mancano tempi.
 */
export function parseMelody(notation, key = null) {
  const tokens = String(notation ?? '').trim().split(/\s+/).filter(Boolean);
  if (!tokens.length) throw new MusicError('Notazione melodia vuota');

  const notes = [];
  const warnings = [];
  let cursor = 0;

  const padToBar = (label) => {
    const rem = (BEATS_PER_BAR - (cursor % BEATS_PER_BAR)) % BEATS_PER_BAR;
    if (rem > 0) {
      cursor += rem;
      warnings.push(`${label}: aggiunta pausa di ${rem} tempi per completare la battuta`);
    }
  };

  for (const tok of tokens) {
    if (tok === '|') {
      padToBar(`battuta ${Math.floor(cursor / BEATS_PER_BAR) + 1}`);
      continue;
    }

    const ev = parseNoteToken(tok);
    if (!ev.rest) {
      notes.push({
        midi: key ? snapToKey(ev.midi, key) : ev.midi,
        start: cursor,
        dur: ev.beats,
        vel: 0.8
      });
    }
    cursor += ev.beats;
  }

  padToBar('fine melodia');

  return { notes, beats: cursor, bars: cursor / BEATS_PER_BAR, warnings };
}

/** Costruisce una clip melodica validata. */
export function buildMelodyClip({
  notation,
  instrument = 'piano',
  bpm = DEFAULT_BPM,
  key = null,
  startBar = 0
}) {
  const parsedKey = key ? parseKey(key) : null;
  const { notes, bars, warnings } = parseMelody(notation, parsedKey);
  const clip = validateClip({ instrument, bpm, startBar, bars, notes });
  return { clip, warnings };
}

function parseChordSymbol(sym) {
  const m = CHORD_RE.exec(sym);
  if (!m) throw new MusicError(`Accordo non valido: "${sym}"`);

  const pc = (LETTER_PC[m[1].toUpperCase()] + accidentalValue(m[2]) + 12) % 12;
  const quality = (m[3] ?? '').toLowerCase();
  return { pc, intervals: CHORD_TYPES[quality] };
}

/**
 * Progressione d'accordi: "C Am F G", un accordo per battuta.
 * Ogni accordo diventa una nota-accordo tenuta per tutta la battuta.
 */
export function buildChordClip({
  progression,
  instrument = 'pad',
  bpm = DEFAULT_BPM,
  startBar = 0
}) {
  const symbols = String(progression ?? '').split(/[\s|]+/).filter(Boolean);
  if (!symbols.length) throw new MusicError('Progressione accordi vuota');

  const notes = [];
  symbols.forEach((sym, bar) => {
    const { pc, intervals } = parseChordSymbol(sym);
    const root = 48 + pc; // radice in ottava 3
    for (const iv of intervals) {
      notes.push({
        midi: root + iv,
        start: bar * BEATS_PER_BAR,
        dur: BEATS_PER_BAR,
        vel: 0.6
      });
    }
  });

  const clip = validateClip({ instrument, bpm, startBar, bars: symbols.length, notes });
  return { clip, chords: symbols };
}