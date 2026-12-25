// C:\Mauro\node\djloop\backend\routes\instruments.js
import { Router } from 'express';
import { GM_LIST, GM_ALIASES } from '../services/gm.js';

const router = Router();

// Catalogo strumenti per il frontend: lista GM e alias brevi
router.get('/instruments', (_req, res) => {
  res.json({ instruments: GM_LIST, aliases: GM_ALIASES });
});

export default router;