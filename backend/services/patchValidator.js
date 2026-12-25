// C:\Mauro\node\djloop\backend\services\patchValidator.js
const TRACKS = ['kick', 'snare', 'hihat', 'bass'];
const FALLBACK_MESSAGE = 'Nessuna modifica applicata';

function normalizeSteps(value) {
  if (typeof value === 'string' && /^[01]{16}$/.test(value)) {
    return value.split('').map(Number);
  }
  if (Array.isArray(value) && value.length === 16) {
    return value.map((v) => (Number(v) > 0 ? 1 : 0));
  }
  return null;
}

/**
 * Estrae il primo oggetto JSON dal testo grezzo dell'LLM.
 * Tollera markdown e testo extra. Restituisce null se non trova un oggetto valido.
 */
export function extractJson(raw) {
  const text = String(raw).replace(/```json|```/g, '').trim();
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start === -1 || end <= start) return null;
    try {
      return JSON.parse(text.slice(start, end + 1));
    } catch {
      return null;
    }
  }
}

/** Converte l'output grezzo dell'LLM in una patch sicura, senza eccezioni. */
export function parseAndValidate(raw) {
  const obj = extractJson(raw);

  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) {
    return { patch: {}, message: FALLBACK_MESSAGE, error: 'Output LLM non JSON' };
  }

  const patch = {};

  if (obj.bpm !== undefined) {
    const bpm = Number(obj.bpm);
    if (Number.isFinite(bpm)) {
      patch.bpm = Math.min(200, Math.max(60, Math.round(bpm)));
    }
  }

  if (obj.tracks && typeof obj.tracks === 'object') {
    patch.tracks = {};
    for (const name of TRACKS) {
      const t = obj.tracks[name];
      if (!t || typeof t !== 'object') continue;

      const out = {};
      const steps = normalizeSteps(t.steps);
      if (steps) out.steps = steps;

      if (t.volume !== undefined && Number.isFinite(Number(t.volume))) {
        out.volume = Math.min(1, Math.max(0, Number(t.volume)));
      }

      if (Object.keys(out).length) patch.tracks[name] = out;
    }
    if (!Object.keys(patch.tracks).length) delete patch.tracks;
  }

  const message = typeof obj.message === 'string' ? obj.message.slice(0, 120) : 'Patch applicata';
  return { patch, message };
}