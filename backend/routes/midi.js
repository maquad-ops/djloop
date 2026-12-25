// C:\Mauro\node\djloop\backend\routes\midi.js
import { Router } from 'express';
import express from 'express';
import { buildMidi } from '../services/midiExport.js';
import { parseMidi } from '../services/midiImport.js';
import { INSTRUMENTS, MusicError, BPM_RANGE, DEFAULT_BPM } from '../services/musicValidator.js';

const router = Router();
const MAX_LANES = 15;
const MAX_NOTES = 1024;
const MAX_CLIPS = 64;

function clampBpm(value) {
  const n = Math.round(Number(value)) || DEFAULT_BPM;
  return Math.min(BPM_RANGE[1], Math.max(BPM_RANGE[0], n));
}

function sanitizeNote(n) {
  const midi = Math.round(Number(n?.midi));
  const start = Number(n?.start);
  const dur = Number(n?.dur);
  if (!Number.isFinite(midi) || !Number.isFinite(start) || !Number.isFinite(dur)) return null;
  if (start < 0 || dur <= 0) return null;
  const vel = Number.isFinite(Number(n.vel)) ? Math.min(1, Math.max(0, Number(n.vel))) : 0.8;
  return { midi: Math.min(127, Math.max(0, midi)), start, dur, vel };
}

// Esportazione: progetto -> file .mid. Ogni lane diventa una traccia con le sue clip e la struttura.
router.post('/midi/export', (req, res) => {
  try {
    const bpm = clampBpm(req.body?.bpm);
    const lanes = Array.isArray(req.body?.lanes) ? req.body.lanes.slice(0, MAX_LANES) : [];

    const tracks = lanes
      .map((l) => {
        const instrument = INSTRUMENTS[l?.instrument] ? l.instrument : 'gm0';
        const clips = (Array.isArray(l?.clips) ? l.clips.slice(0, MAX_CLIPS) : [])
          .map((c) => ({
            name: String(c?.name ?? 'Clip').slice(0, 30),
            instrument,
            startBeat: Math.max(0, Number(c?.start) || 0),
            length: Math.max(0, Number(c?.length) || 0),
            notes: (Array.isArray(c?.notes) ? c.notes.slice(0, MAX_NOTES) : [])
              .map(sanitizeNote)
              .filter(Boolean)
          }));
        return {
          name: String(l?.name ?? 'Lane').slice(0, 60),
          laneId: String(l?.id ?? '').slice(0, 12),
          instrument,
          clips
        };
      })
      .filter((t) => t.clips.length);

    if (!tracks.length) throw new MusicError('Nessuna nota da esportare');

    const midi = buildMidi({ bpm, tracks });
    res.set({
      'Content-Type': 'audio/midi',
      'Content-Disposition': 'attachment; filename="djloop.mid"'
    });
    res.send(midi);
  } catch (err) {
    if (err instanceof MusicError) return res.status(400).json({ error: err.message });
    console.error(err);
    res.status(500).json({ error: 'Errore interno' });
  }
});

// Importazione: file .mid -> { bpm, lanes }
router.post('/midi/import', express.raw({ type: '*/*', limit: '2mb' }), (req, res) => {
  try {
    if (!Buffer.isBuffer(req.body) || !req.body.length) {
      throw new MusicError('File vuoto');
    }
    res.json(parseMidi(req.body));
  } catch (err) {
    if (err instanceof MusicError) return res.status(400).json({ error: err.message });
    console.error(err);
    res.status(400).json({ error: 'MIDI non leggibile' });
  }
});

export default router;