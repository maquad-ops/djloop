// C:\Mauro\node\djloop\backend\server.js
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import musicRoutes from './routes/music.js';
import projectRoutes from './routes/project.js';
import composeRoutes from './routes/compose.js';
import instrumentRoutes from './routes/instruments.js';
import midiRoutes from './routes/midi.js';
import { checkLlmHealth } from './services/llmClient.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;

const app = express();

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, '..', 'public')));

app.use('/api', musicRoutes);
app.use('/api', projectRoutes);
app.use('/api', composeRoutes);
app.use('/api', instrumentRoutes);
app.use('/api', midiRoutes);

app.get('/api/health', async (_req, res) => {
  res.json({ ok: true, llm: await checkLlmHealth() });
});

app.use((err, _req, res, _next) => {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'JSON non valido' });
  }
  console.error(err);
  res.status(500).json({ error: 'Errore interno' });
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`DJ Loop attivo su http://127.0.0.1:${PORT}`);
});