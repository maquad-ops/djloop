// C:\Mauro\node\djloop\backend\services\composer.js
import { BEATS_PER_BAR, INSTRUMENTS } from './musicValidator.js';
import { buildChordClip, buildMelodyClip } from './noteParser.js';

export const COMPOSE_SYSTEM = `Sei un arrangiatore musicale. Ricevi la richiesta dell'utente, la tonalità, il BPM e il progetto attuale (lane con strumento e clip con note).
Proponi da 1 a 3 nuove clip coerenti con il progetto: stessa tonalità, metrica 4/4, ritmo e registro compatibili con ciò che esiste già. Se c'è una melodia, basso e pad devono seguirne armonia e ritmo.
Rispondi SOLO con un oggetto JSON su una riga, senza markdown:
{"message":"descrizione breve in italiano","clips":[{"lane":"id di una lane esistente oppure null","instrument":"piano|bass|pad|lead","start":battito di inizio multiplo di 4,"name":"nome breve","notation":"C4:q E4:q | G3:h"}]}
Per una progressione di accordi usa "chords":"C Am F G" al posto di "notation".
Regole per notation: note in sequenza senza @; durate w h q e s, con punto opzionale (q.); pause R:q; barre | facoltative; nomi in inglese (C, D, E, F, G, A, B, con # o b).
Registro: basso ottava 2-3, pad 3-4, piano e lead 4-5. Usa solo note della tonalità indicata.
Non ripetere il materiale già presente: aggiungi contenuto nuovo. Non produrre più di 3 clip.`;

/**
 * Trasforma la risposta dell'LLM in clip validate.
 * Ogni proposta non valida finisce nei warning, senza bloccare le altre.
 */
export function buildComposition(obj, { key, bpm, laneIds }) {
  const items = Array.isArray(obj?.clips) ? obj.clips.slice(0, 3) : [];
  const clips = [];
  const warnings = [];

  for (const it of items) {
    try {
      const instrument = INSTRUMENTS[it?.instrument] ? it.instrument : 'piano';
      const start = Math.max(0, Math.round(Number(it?.start) || 0));
      const name = String(it?.name ?? 'Proposta').slice(0, 30);
      const chords = typeof it?.chords === 'string' ? it.chords.trim() : '';

      const built = chords
        ? buildChordClip({ progression: chords, instrument, bpm }).clip
        : buildMelodyClip({ notation: String(it?.notation ?? ''), instrument, bpm, key }).clip;

      clips.push({
        name,
        lane: laneIds.includes(it?.lane) ? it.lane : null,
        instrument: built.instrument,
        start,
        length: built.bars * BEATS_PER_BAR,
        notes: built.notes
      });
    } catch (err) {
      warnings.push(err.message);
    }
  }

  return { clips, warnings };
}