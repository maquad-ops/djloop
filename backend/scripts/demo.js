// C:\Mauro\node\djloop\backend\scripts\demo.js
// Test senza LLM e senza browser: genera exports\live.mid con piano e pad.
// Esecuzione: node backend\scripts\demo.js
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildChordClip, buildMelodyClip } from '../services/noteParser.js';
import { buildMidi } from '../services/midiExport.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT_DIR = path.join(__dirname, '..', '..', 'exports');

const melody = buildMelodyClip({
  instrument: 'piano',
  key: 'C major',
  notation: 'C4:q D4:q E4:q F4:q | G4:h E4:h | F4:q E4:q D4:q C4:q | C4:w'
});

const chords = buildChordClip({
  instrument: 'pad',
  progression: 'C Am F G'
});

const midi = buildMidi({
  bpm: 120,
  tracks: [
    { name: 'Piano', clips: [melody.clip] },
    { name: 'Pad', clips: [chords.clip] }
  ]
});

await fs.mkdir(OUT_DIR, { recursive: true });
const file = path.join(OUT_DIR, 'live.mid');
await fs.writeFile(file, midi);

console.log(`MIDI scritto: ${file} (${midi.length} byte)`);
if (melody.warnings.length) console.log('Avvisi:', melody.warnings.join('; '));