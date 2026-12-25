// C:\Mauro\node\djloop\backend\services\projectContext.js
// Serializza il progetto in testo compatto per l'LLM.
// Note in notazione inglese con durata e posizione nella clip, es. "C4:q@0 E4:q@1".
import { INSTRUMENTS } from './musicValidator.js';

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const DURS = [[4, 'w'], [3, 'h.'], [2, 'h'], [1.5, 'q.'], [1, 'q'], [0.75, 'e.'], [0.5, 'e'], [0.25, 's']];
const MAX_LANES = 8;
const MAX_CLIPS_PER_LANE = 12;
const MAX_NOTES_PER_CLIP = 48;

export function midiName(midi) {
  return `${NAMES[((midi % 12) + 12) % 12]}${Math.floor(midi / 12) - 1}`;
}

function durToken(beats) {
  let best = DURS[0];
  for (const d of DURS) {
    if (Math.abs(d[0] - beats) < Math.abs(best[0] - beats)) best = d;
  }
  return best[1];
}

/**
 * Restituisce il testo del progetto, senza superare maxChars.
 * Le clip oltre il limite vengono indicate come omesse.
 */
export function encodeProject({ bpm, key, lanes }, maxChars = 1800) {
  const lines = [`BPM ${bpm}, metrica 4/4, tonalità ${key}`];
  let used = lines[0].length;

  const add = (line) => {
    if (used + line.length + 1 > maxChars) return false;
    lines.push(line);
    used += line.length + 1;
    return true;
  };

  for (const lane of lanes.slice(0, MAX_LANES)) {
    if (!add(`LANE ${lane.id} "${lane.name}" strumento=${lane.instrument}`)) return lines.join('\n');

    if (!lane.clips.length) {
      add('  (vuota)');
      continue;
    }

    for (const clip of lane.clips.slice(0, MAX_CLIPS_PER_LANE)) {
      const notes = [...clip.notes]
        .sort((a, b) => a.start - b.start)
        .slice(0, MAX_NOTES_PER_CLIP)
        .map((n) => `${midiName(n.midi)}:${durToken(n.dur)}@${n.start}`)
        .join(' ');

      const line = `  CLIP "${clip.name}" start=${clip.start} lunghezza=${clip.length}: ${notes || '(nessuna nota)'}`;
      if (!add(line)) {
        add('  ...(altre clip omesse per limite di contesto)');
        return lines.join('\n');
      }
    }
  }
  return lines.join('\n');
}

/** Ripulisce il progetto ricevuto dal frontend: valori attesi e limiti di dimensione. */
export function sanitizeProject(raw) {
  const lanes = Array.isArray(raw?.lanes)
    ? raw.lanes.slice(0, MAX_LANES).map((l) => ({
        id: String(l?.id ?? '').slice(0, 12),
        name: String(l?.name ?? 'Lane').slice(0, 30),
        instrument: INSTRUMENTS[l?.instrument] ? l.instrument : 'piano',
        clips: Array.isArray(l?.clips)
          ? l.clips.slice(0, MAX_CLIPS_PER_LANE).map((c) => ({
              name: String(c?.name ?? 'Clip').slice(0, 30),
              start: Number(c?.start) || 0,
              length: Number(c?.length) || 0,
              notes: Array.isArray(c?.notes)
                ? c.notes
                    .slice(0, MAX_NOTES_PER_CLIP)
                    .map((n) => ({ midi: Number(n?.midi), start: Number(n?.start), dur: Number(n?.dur) }))
                    .filter((n) => Number.isFinite(n.midi) && Number.isFinite(n.start) && n.dur > 0)
                : []
            }))
          : []
      }))
    : [];
  return { lanes };
}