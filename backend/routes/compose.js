// C:\Mauro\node\djloop\backend\routes\compose.js
import { Router } from 'express';
import { askLlm } from '../services/llmClient.js';
import { extractJson } from '../services/patchValidator.js';
import { encodeProject, sanitizeProject } from '../services/projectContext.js';
import { COMPOSE_SYSTEM, buildComposition } from '../services/composer.js';
import { BPM_RANGE, DEFAULT_BPM, MusicError } from '../services/musicValidator.js';

const router = Router();
const CONTEXT_CHARS = Number(process.env.LLM_CONTEXT_CHARS) || 1800;
const COMPOSE_TOKENS = Number(process.env.LLM_COMPOSE_TOKENS) || 350;
const MAX_REQUEST = 500;

function clampBpm(value) {
  const n = Math.round(Number(value)) || DEFAULT_BPM;
  return Math.min(BPM_RANGE[1], Math.max(BPM_RANGE[0], n));
}

router.post('/compose', async (req, res) => {
  try {
    const request = String(req.body?.request ?? '').trim().slice(0, MAX_REQUEST);
    if (!request) throw new MusicError('Scrivi una richiesta per l\'LLM');

    const key = String(req.body?.key ?? 'C major').slice(0, 20);
    const bpm = clampBpm(req.body?.bpm);
    const project = sanitizeProject(req.body?.project);
    const context = encodeProject({ bpm, key, lanes: project.lanes }, CONTEXT_CHARS);

    const llm = await askLlm(
      `Richiesta: ${request}\n\nProgetto attuale:\n${context}`,
      { system: COMPOSE_SYSTEM, maxTokens: COMPOSE_TOKENS }
    );
    if (!llm.ok) {
      return res.json({ clips: [], message: 'LLM non disponibile', warnings: [llm.error] });
    }

    const obj = extractJson(llm.content);
    if (!obj) {
      return res.json({ clips: [], message: 'Risposta non valida', warnings: ['Output LLM non JSON'] });
    }

    const { clips, warnings } = buildComposition(obj, {
      key,
      bpm,
      laneIds: project.lanes.map((l) => l.id)
    });

    res.json({
      clips,
      warnings,
      message: typeof obj.message === 'string' ? obj.message.slice(0, 200) : 'Proposta pronta'
    });
  } catch (err) {
    if (err instanceof MusicError) return res.status(400).json({ error: err.message });
    console.error(err);
    res.status(500).json({ error: 'Errore interno' });
  }
});

export default router;