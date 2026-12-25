// C:\Mauro\node\djloop\public\js\app.js
import { Project, BEATS_PER_BAR, cloneClip, newId } from './project.js';
import { Transport } from './transport.js';
import { Timeline } from './timeline.js';
import { INSTRUMENT_LABELS, loadInstruments, labelOf } from './instruments.js';
import { noteName, settings } from './music/notes.js';
import { openPianoRoll, closePianoRoll } from './pianoRoll.js';

const $ = (id) => document.getElementById(id);

await loadInstruments();

const BPM_MIN = 40;
const BPM_MAX = 200;

const project = new Project();
project.lanes[0].instrument = 'gm0';
project.addLane('Pad', 'gm88');

const transport = new Transport(project);
const timeline = new Timeline(project, transport, {
  scroll: $('scroll'),
  content: $('content'),
  ruler: $('ruler'),
  lanes: $('lanes'),
  playhead: $('playhead'),
  playLabel: $('playLabel'),
  nowNote: $('nowNote'),
  ghost: $('ghost'),
  marker: $('dropMarker'),
  zoom: $('zoom'),
  zoomIn: $('zoomIn'),
  zoomOut: $('zoomOut'),
  zoomLabel: $('zoomLabel')
});

// Proposte correnti: { name, instrument, length, notes, lane, start }
let items = [];

// ---------- Utilità ----------

function setMsg(text) {
  $('msg').textContent = text;
}

function el(tag, text, cls) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (cls) node.className = cls;
  return node;
}

async function api(path, body) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Errore');
  return data;
}

/** Stato del progetto in forma serializzabile, da inviare all'LLM. */
function snapshotProject() {
  return {
    bpm: project.bpm,
    lanes: project.lanes.map((l) => ({
      id: l.id,
      name: l.name,
      instrument: l.instrument,
      clips: l.clips.map((c) => ({
        name: c.name,
        start: c.start,
        length: c.length,
        notes: c.notes
      }))
    }))
  };
}

function laneEnd(laneId) {
  const lane = project.getLane(laneId);
  return lane.clips.reduce((m, c) => Math.max(m, c.start + c.length), 0);
}

// ---------- BPM ----------

function clampBpm(value) {
  const n = Math.round(Number(value));
  if (!Number.isFinite(n)) return project.bpm;
  return Math.min(BPM_MAX, Math.max(BPM_MIN, n));
}

/** Cambia il tempo. Se il loop suona, la testina resta nello stesso punto del loop. */
function setBpm(value) {
  const v = clampBpm(value);
  if (v === project.bpm) return;
  if (transport.running) {
    const pos = transport.position();
    project.bpm = v;
    transport.seek(pos);
  } else {
    project.bpm = v;
  }
}

const bpmInput = $('bpmInput');
bpmInput.value = project.bpm;

bpmInput.addEventListener('input', () => {
  const v = Number(bpmInput.value);
  if (Number.isFinite(v) && v >= BPM_MIN && v <= BPM_MAX) setBpm(v);
});
bpmInput.addEventListener('change', () => {
  const v = clampBpm(bpmInput.value);
  bpmInput.value = v;
  setBpm(v);
});

// ---------- Anteprime ----------

function renderItem(item) {
  const card = el('div');
  card.style.cssText =
    'background:#1c1f28;border:1px solid #2a2d38;border-radius:8px;padding:8px;display:flex;flex-direction:column;gap:4px;';

  const title = el('strong', item.name);
  title.style.cursor = 'grab';

  const info = `${labelOf(item.instrument)} · ${item.length} tempi · ${item.notes.length} note` +
    (item.start != null ? ` · inizio ${item.start}` : '');
  const details = el('div', info, 'muted');

  const names = item.notes.slice(0, 12).map((n) => noteName(n.midi)).join(' ');
  const notesLine = el('div', names + (item.notes.length > 12 ? ' …' : ''), 'muted');

  const hint = el('div', 'Trascina sul timeline', 'muted');
  hint.style.cursor = 'grab';

  const listen = el('button', 'Ascolta');
  listen.addEventListener('click', () => transport.preview(item));

  const add = el('button', 'Aggiungi');
  add.addEventListener('click', () => addItem(item));

  const row = el('div', undefined, 'row');
  row.append(listen, add);

  timeline.attachNewDrag(title, () => item);
  timeline.attachNewDrag(hint, () => item);

  card.append(title, details, notesLine, hint, row);
  return card;
}

function renderItems() {
  const box = $('previewBox');
  if (!items.length) {
    box.className = 'preview empty';
    box.replaceChildren(document.createTextNode('Nessuna clip in anteprima'));
    return;
  }
  box.className = 'preview';
  box.replaceChildren(...items.map(renderItem));
}

function setItems(list, msg = '') {
  items = list;
  renderItems();
  setMsg(msg);
}

function addItem(item) {
  const laneId = item.lane && project.getLane(item.lane) ? item.lane : timeline.currentLaneId();
  if (!laneId) return;
  const start = item.start ?? laneEnd(laneId);
  project.insertClip(laneId, start, cloneClip(item));
  timeline.setSelected(laneId);
}

// ---------- Trasporto ----------

const playBtn = $('playBtn');

function togglePlay() {
  if (transport.running) {
    transport.stop();
    playBtn.textContent = '▶ Play';
  } else {
    transport.play();
    playBtn.textContent = '■ Stop';
  }
}

playBtn.addEventListener('click', togglePlay);
$('homeBtn').addEventListener('click', () => transport.seek(0));

window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && !e.target.closest('input, textarea, select')) {
    e.preventDefault();
    togglePlay();
  }
});

// ---------- Notazione ----------

const convSelect = $('convSelect');
convSelect.value = settings.convention;
convSelect.addEventListener('change', () => {
  settings.convention = convSelect.value;
  timeline.render();
  renderItems();
});

// ---------- Lane ----------

$('addLaneBtn').addEventListener('click', () => {
  const inst = $('newInstrument').value;
  const lane = project.addLane(labelOf(inst), inst);
  timeline.setSelected(lane.id);
});

// ---------- Menu contestuale sulle clip ----------

const menu = $('ctxMenu');
let ctxClipId = null;

function hideMenu() {
  menu.style.display = 'none';
  ctxClipId = null;
}

$('lanes').addEventListener('contextmenu', (e) => {
  const clipEl = e.target.closest('.clip');
  if (!clipEl) return;
  e.preventDefault();
  ctxClipId = clipEl.dataset.clipId;
  menu.style.left = `${e.clientX}px`;
  menu.style.top = `${e.clientY}px`;
  menu.style.display = 'flex';
});

window.addEventListener('pointerdown', (e) => {
  if (!menu.contains(e.target)) hideMenu();
});

window.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') hideMenu();
});

menu.addEventListener('click', (e) => {
  const act = e.target.dataset.act;
  const id = ctxClipId;
  hideMenu();
  if (!act || !id) return;

  if (act === 'dup') {
    project.duplicateClip(id);
  } else if (act === 'del') {
    project.deleteClip(id);
  } else if (act === 'edit') {
    const found = project.findClip(id);
    if (found) {
      openPianoRoll({
        clip: found.clip,
        instrument: found.lane.instrument,
        project,
        transport
      });
    }
  }
});

// ---------- Importa / esporta MIDI ----------

function hasContent() {
  return project.lanes.some((l) => l.clips.length > 0);
}

/**
 * Ricostruisce il progetto dal file importato.
 * Le clip mantengono nome, posizione e lunghezza esatte.
 */
function loadProject(data) {
  closePianoRoll();
  if (transport.running) {
    transport.stop();
    playBtn.textContent = '▶ Play';
  }

  project.bpm = data.bpm;
  bpmInput.value = data.bpm;

  project.lanes = data.lanes.map((l) => ({
    id: newId('L'),
    name: l.name,
    instrument: l.instrument,
    clips: l.clips.map((c) => ({
      id: newId('C'),
      name: c.name,
      instrument: l.instrument,
      start: c.start,
      length: c.length,
      notes: c.notes
    }))
  }));

  if (!project.lanes.length) project.addLane('Piano', 'gm0');
  timeline.setSelected(project.lanes[0].id);
  project.emit();
}

$('exportBtn').addEventListener('click', async () => {
  try {
    const res = await fetch('/api/midi/export', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bpm: project.bpm,
        lanes: project.lanes.map((l) => ({
          id: l.id,
          name: l.name,
          instrument: l.instrument,
          clips: l.clips.map((c) => ({
            name: c.name,
            start: c.start,
            length: c.length,
            notes: c.notes
          }))
        }))
      })
    });

    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      throw new Error(d.error || 'Esportazione non riuscita');
    }

    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `djloop-${Date.now()}.mid`;
    a.click();
    URL.revokeObjectURL(url);
    setMsg('MIDI esportato');
  } catch (err) {
    setMsg(err.message);
  }
});

$('importBtn').addEventListener('click', () => $('midiFile').click());

$('midiFile').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;

  if (hasContent() && !window.confirm('Importare sostituirà il progetto attuale. Continuare?')) return;

  try {
    const buf = await file.arrayBuffer();
    const res = await fetch('/api/midi/import', {
      method: 'POST',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: buf
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Importazione non riuscita');

    loadProject(data);
    setMsg(`Importato: ${data.lanes.length} lane, ${data.bpm} BPM`);
  } catch (err) {
    setMsg(err.message);
  }
});

// ---------- Composizione con LLM ----------

$('composeBtn').addEventListener('click', async () => {
  const request = $('request').value.trim();
  if (!request) {
    setMsg('Scrivi una richiesta');
    return;
  }

  const btn = $('composeBtn');
  btn.disabled = true;
  setMsg('Compongo… (su CPU può richiedere alcuni minuti)');

  try {
    const data = await api('/api/compose', {
      request,
      key: $('keyInput').value,
      bpm: project.bpm,
      project: snapshotProject()
    });

    const list = data.clips.map((c) => ({
      name: c.name,
      instrument: c.instrument,
      length: c.length,
      notes: c.notes,
      lane: c.lane,
      start: c.start
    }));

    const warn = data.warnings?.length ? ` · ${data.warnings.join('; ')}` : '';
    setItems(list, list.length ? `${data.message}${warn}` : `Nessuna proposta${warn}`);
  } catch (err) {
    setMsg(err.message);
  } finally {
    btn.disabled = false;
  }
});

// ---------- Generazione manuale ----------

$('genMelody').addEventListener('click', async () => {
  try {
    const data = await api('/api/parse-melody', {
      notation: $('notation').value,
      instrument: $('newInstrument').value,
      key: $('keyInput').value,
      bpm: project.bpm,
      startBar: 0
    });
    setItems(
      [{
        name: 'Melodia',
        instrument: data.clip.instrument,
        length: data.clip.bars * BEATS_PER_BAR,
        notes: data.clip.notes,
        lane: null,
        start: null
      }],
      data.warnings.join('; ')
    );
  } catch (err) {
    setMsg(err.message);
  }
});

$('genChords').addEventListener('click', async () => {
  try {
    const data = await api('/api/parse-chords', {
      progression: $('progression').value,
      instrument: $('newInstrument').value,
      bpm: project.bpm,
      startBar: 0
    });
    setItems([{
      name: `Accordi ${data.chords.join(' ')}`,
      instrument: data.clip.instrument,
      length: data.clip.bars * BEATS_PER_BAR,
      notes: data.clip.notes,
      lane: null,
      start: null
    }]);
  } catch (err) {
    setMsg(err.message);
  }
});

// ---------- Stato LLM ----------

async function checkHealth() {
  try {
    const res = await fetch('/api/health');
    const data = await res.json();
    $('llmStatus').textContent = data.llm ? 'LLM: online' : 'LLM: offline';
  } catch {
    $('llmStatus').textContent = 'LLM: backend offline';
  }
}

// ---------- Init ----------

(function init() {
  const sel = $('newInstrument');
  for (const [key, label] of Object.entries(INSTRUMENT_LABELS)) {
    const o = document.createElement('option');
    o.value = key;
    o.textContent = label;
    sel.append(o);
  }
  sel.value = 'gm0';
  renderItems();
  checkHealth();
  setInterval(checkHealth, 10000);
})();