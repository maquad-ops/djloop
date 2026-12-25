// C:\Mauro\node\djloop\backend\routes\project.js
import { Router } from 'express';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BPM_RANGE, DEFAULT_BPM, MusicError, validateClip } from '../services/musicValidator.js';
import { buildChordClip, buildMelodyClip } from '../services/noteParser.js';
import { buildMidi } from '../services/midiExport.js';

const router = Router();
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXPORT_DIR = path.join(__dirname, '..', '..', 'exports');
const LIVE_FILE = 'live.mid';

function clampBpm(value) {
  const n = Math.round(Number(value)) || DEFAULT_BPM;
  return Math.min(BPM_RANGE[1], Math.max(BPM_RANGE[0], n));
}

/** Gestione errori comune: errori musicali -> 400, il resto -> 500. */
function wrap(handler) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (err) {
      if (err instanceof MusicError) {
        return res.status(400).json({ error: err.message });
      }
      console.error(err);
      res.status(500).json({ error: 'Errore interno' });
    }
  };
}

// Anteprima: notazione melodica -> clip validata (non salva nulla)
router.post('/parse-melody', wrap(async (req, res) => {
  const { clip, warnings } = buildMelodyClip({
    notation: req.body?.notation,
    instrument: req.body?.instrument ?? 'piano',
    key: req.body?.key ?? null,
    bpm: clampBpm(req.body?.bpm),
    startBar: req.body?.startBar ?? 0
  });
  res.json({ clip, warnings });
}));

// Anteprima: progressione accordi -> clip validata
router.post('/parse-chords', wrap(async (req, res) => {
  const { clip, chords } = buildChordClip({
    progression: req.body?.progression,
    instrument: req.body?.instrument ?? 'pad',
    bpm: clampBpm(req.body?.bpm),
    startBar: req.body?.startBar ?? 0
  });
  res.json({ clip, chords });
}));

// Export: progetto (tracce con clip) -> exports/live.mid, scaricabile come allegato
router.post('/export-midi', wrap(async (req, res) => {
  const tracks = (req.body?.tracks ?? []).map((t) => ({
    name: String(t.name ?? 'Track').slice(0, 60),
    clips: (t.clips ?? []).map((c) => validateClip(c))
  }));

  if (!tracks.length) throw new MusicError('Nessuna traccia da esportare');

  const midi = buildMidi({ bpm: clampBpm(req.body?.bpm), tracks });

  await fs.mkdir(EXPORT_DIR, { recursive: true });
  await fs.writeFile(path.join(EXPORT_DIR, LIVE_FILE), midi);

  res.set({
    'Content-Type': 'audio/midi',
    'Content-Disposition': `attachment; filename="${LIVE_FILE}"`
  });
  res.send(midi);
}));

export default router;