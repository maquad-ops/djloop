// C:\Mauro\node\djloop\public\js\pianoRoll.js
// Editor delle note di una clip: griglia tempo/altezza, aggiunta, spostamento, durata, eliminazione.
import { noteName } from './music/notes.js';
import { BEATS_PER_BAR, MIN_CLIP_BEATS } from './project.js';

const LO = 36;      // C2
const HI = 96;      // C7
const ROW = 12;     // px per semitono
const PPB = 48;     // px per battito
const SNAP = 0.25;  // sedicesimi
const EDGE = 6;     // px a destra della nota dove si ridimensiona
const BLACK = new Set([1, 3, 6, 8, 10]);

const snap = (v) => Math.round(v / SNAP) * SNAP;

let ui = null;

/**
 * Apre l'editor delle note di una clip.
 * clip: clip del progetto (modificata in place); instrument: strumento della lane.
 */
export function openPianoRoll({ clip, instrument, project, transport }) {
  closePianoRoll();

  const overlay = document.createElement('div');
  overlay.className = 'pr-overlay';
  overlay.addEventListener('pointerdown', (e) => {
    if (e.target === overlay) closePianoRoll();
  });

  const box = document.createElement('div');
  box.className = 'pr-box';

  const head = document.createElement('div');
  head.className = 'pr-head';

  const title = document.createElement('strong');
  title.textContent = `Note: ${clip.name}`;

  const lenLabel = document.createElement('label');
  lenLabel.className = 'inline';
  lenLabel.textContent = 'Lunghezza (tempi) ';
  const lenInput = document.createElement('input');
  lenInput.type = 'number';
  lenInput.min = String(MIN_CLIP_BEATS);
  lenInput.max = '64';
  lenInput.step = String(SNAP);
  lenInput.value = clip.length;
  lenInput.style.width = '90px';
  lenLabel.append(lenInput);

  const hint = document.createElement('span');
  hint.className = 'muted';
  hint.textContent = 'Clic sinistro: aggiungi · trascina: sposta · bordo destro: durata · clic destro o Canc: elimina';

  const closeBtn = document.createElement('button');
  closeBtn.textContent = 'Chiudi';
  closeBtn.addEventListener('click', closePianoRoll);

  head.append(title, lenLabel, hint, closeBtn);

  const scroll = document.createElement('div');
  scroll.className = 'pr-scroll';
  const canvas = document.createElement('canvas');
  canvas.className = 'pr-canvas';
  scroll.append(canvas);

  box.append(head, scroll);
  overlay.append(box);
  document.body.append(overlay);

  ui = {
    overlay, canvas, scroll, lenInput,
    g: canvas.getContext('2d'),
    clip, instrument, project, transport,
    sel: null, drag: null
  };

  canvas.addEventListener('pointerdown', onDown);
  canvas.addEventListener('contextmenu', onContext);
  window.addEventListener('pointermove', onMove);
  window.addEventListener('pointerup', onUp);
  window.addEventListener('keydown', onKey);

  lenInput.addEventListener('change', () => {
    const v = Number(lenInput.value);
    if (Number.isFinite(v) && v >= MIN_CLIP_BEATS) {
      project.resizeClip(clip.id, v);
    }
    lenInput.value = clip.length;
    resize();
    draw();
  });

  resize();
  scroll.scrollTop = Math.max(0, (HI - 72) * ROW - 120);
  draw();
}

export function closePianoRoll() {
  if (!ui) return;
  window.removeEventListener('pointermove', onMove);
  window.removeEventListener('pointerup', onUp);
  window.removeEventListener('keydown', onKey);
  ui.overlay.remove();
  ui = null;
}

function resize() {
  const { canvas, clip } = ui;
  canvas.width = Math.round(Math.max(clip.length, 8) * PPB + 40);
  canvas.height = (HI - LO + 1) * ROW;
  canvas.style.width = `${canvas.width}px`;
  canvas.style.height = `${canvas.height}px`;
}

function pointOf(e) {
  const r = ui.canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

function noteRect(n) {
  return { x: n.start * PPB, y: (HI - n.midi) * ROW, w: n.dur * PPB, h: ROW - 1 };
}

function hitNote(p) {
  const notes = ui.clip.notes;
  for (let i = notes.length - 1; i >= 0; i--) {
    const n = notes[i];
    const r = noteRect(n);
    if (p.x >= r.x && p.x <= r.x + r.w && p.y >= r.y && p.y <= r.y + r.h) {
      return { note: n, edge: p.x >= r.x + r.w - EDGE };
    }
  }
  return null;
}

function removeNote(note) {
  const i = ui.clip.notes.indexOf(note);
  if (i < 0) return;
  ui.clip.notes.splice(i, 1);
  if (ui.sel === note) ui.sel = null;
  ui.project.emit();
  draw();
}

function onDown(e) {
  if (!ui || e.button !== 0) return;
  const p = pointOf(e);
  const hit = hitNote(p);

  if (hit) {
    ui.sel = hit.note;
    ui.drag = hit.edge
      ? { mode: 'resize', note: hit.note, x0: p.x, origDur: hit.note.dur }
      : { mode: 'move', note: hit.note, x0: p.x, y0: p.y, origStart: hit.note.start, origMidi: hit.note.midi };
    draw();
    return;
  }

  const { clip, instrument, transport, project } = ui;
  const midi = HI - Math.floor(p.y / ROW);
  const start = Math.max(0, snap(p.x / PPB));
  if (midi < LO || midi > HI || start >= clip.length) return;

  const note = { midi, start, dur: 1, vel: 0.8 };
  clip.notes.push(note);
  ui.sel = note;
  ui.drag = null;
  transport.preview({ instrument, length: 1, notes: [{ ...note, start: 0 }] });
  project.emit();
  draw();
}

function onContext(e) {
  e.preventDefault();
  if (!ui) return;
  const hit = hitNote(pointOf(e));
  if (hit) removeNote(hit.note);
}

function onMove(e) {
  const d = ui?.drag;
  if (!d) return;
  const p = pointOf(e);
  const { clip } = ui;
  const n = d.note;

  if (d.mode === 'move') {
    const dx = p.x - d.x0;
    const dy = p.y - d.y0;
    n.start = Math.max(0, Math.min(snap(d.origStart + dx / PPB), clip.length - SNAP));
    n.midi = Math.min(HI, Math.max(LO, d.origMidi - Math.round(dy / ROW)));
  } else {
    const dx = p.x - d.x0;
    n.dur = Math.max(SNAP, Math.min(snap(d.origDur + dx / PPB), clip.length - n.start));
  }
  draw();
}

function onUp() {
  if (!ui || !ui.drag) return;
  ui.drag = null;
  ui.project.emit();
  draw();
}

function onKey(e) {
  if (!ui) return;
  if (e.key === 'Escape') {
    closePianoRoll();
    return;
  }
  if ((e.key === 'Delete' || e.key === 'Backspace') && ui.sel && !e.target.closest('input')) {
    e.preventDefault();
    removeNote(ui.sel);
  }
}

function draw() {
  if (!ui) return;
  const { canvas, g, clip, sel } = ui;
  const W = canvas.width;
  const H = canvas.height;

  g.fillStyle = '#13151b';
  g.fillRect(0, 0, W, H);

  for (let m = LO; m <= HI; m++) {
    const y = (HI - m) * ROW;
    g.fillStyle = BLACK.has(m % 12) ? '#161922' : '#1c1f28';
    g.fillRect(0, y, W, ROW);
    if (m % 12 === 0) {
      g.fillStyle = '#3a3f4f';
      g.fillRect(0, y + ROW - 1, W, 1);
    }
  }

  const beats = Math.ceil(W / PPB);
  for (let b = 0; b <= beats; b++) {
    g.fillStyle = b % BEATS_PER_BAR === 0 ? '#4a4f62' : '#262a36';
    g.fillRect(b * PPB, 0, 1, H);
  }

  g.fillStyle = '#ff5d8f';
  g.fillRect(clip.length * PPB, 0, 2, H);

  g.font = '10px system-ui';
  for (const n of clip.notes) {
    const r = noteRect(n);
    g.fillStyle = n === sel ? '#ffd166' : '#21d4a3';
    g.fillRect(r.x, r.y, r.w, r.h);
    if (r.w > 30) {
      g.fillStyle = '#000';
      g.fillText(noteName(n.midi), r.x + 3, r.y + ROW - 3);
    }
  }
}