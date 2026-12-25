// C:\Mauro\node\djloop\backend\routes\music.js
import { Router } from 'express';
import { askLlm } from '../services/llmClient.js';
import { parseAndValidate } from '../services/patchValidator.js';

const router = Router();
const MAX_TEXT = 500;

/**
 * Riduce lo stato a una forma compatta: ogni traccia diventa una stringa di 16 caratteri.
 * Esempio: {"kick":{"steps":[1,0,0,0,...]}} -> {"kick":"1000100010001000"}
 */
function compactState(s) {
  if (!s || typeof s !== 'object') return { bpm: 120, tracks: {} };

  const out = { bpm: Number(s.bpm) || 120, tracks: {} };
  for (const [name, t] of Object.entries(s.tracks || {})) {
    if (!Array.isArray(t?.steps)) continue;

    const pattern = t.steps.slice(0, 16).map((v) => (v ? '1' : '0')).join('').padEnd(16, '0');
    const volume = Number.isFinite(Number(t.volume)) ? Number(t.volume) : 0.8;
    out.tracks[name] = volume === 0.8 ? pattern : { steps: pattern, volume };
  }
  return out;
}

router.post('/command', async (req, res) => {
  const text = String(req.body?.text ?? '').trim().slice(0, MAX_TEXT);
  if (!text) return res.status(400).json({ error: 'Comando vuoto' });

  // Lista pad condensata in una stringa: meno token da elaborare
  const userContent = JSON.stringify({
    state: compactState(req.body?.state),
    pads: 'pad1..pad16',
    command: text
  });

  const llm = await askLlm(userContent);
  if (!llm.ok) {
    return res.json({ patch: {}, message: 'LLM non disponibile, loop invariato', error: llm.error });
  }

  res.json(parseAndValidate(llm.content));
});

export default router;