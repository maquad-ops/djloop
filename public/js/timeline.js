// C:\Mauro\node\djloop\public\js\timeline.js
import { BEATS_PER_BAR, MIN_CLIP_BEATS, cloneClip } from './project.js';
import { INSTRUMENT_LABELS } from './instruments.js';
import { noteName } from './music/notes.js';

const LABEL_W = 160;      // colonna etichette delle lane (sticky a sinistra)
const CLIP_H = 60;
const SNAP_DROP = 1;      // drop nello spazio vuoto: battito intero
const SNAP_RESIZE = 0.25; // ridimensionamento: sedicesimi
const DRAG_THRESHOLD = 4; // pixel prima di considerare un trascinamento

const snap = (v, step) => Math.round(v / step) * step;

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function drawNotes(canvas, clip, ppb) {
  const c = canvas.getContext('2d');
  c.clearRect(0, 0, canvas.width, canvas.height);
  if (!clip.notes.length) return;

  const midis = clip.notes.map((n) => n.midi);
  const lo = Math.min(...midis);
  const hi = Math.max(...midis);
  const range = Math.max(hi - lo, 12);

  c.fillStyle = '#9ff0d8';
  for (const n of clip.notes) {
    const x = n.start * ppb;
    const w = Math.max(2, n.dur * ppb - 2);
    const y = ((hi - n.midi) / range) * (canvas.height - 6) + 3;
    c.fillRect(x, y, w, 4);
  }
}

export class Timeline {
  constructor(project, transport, els) {
    this.p = project;
    this.t = transport;
    this.els = els;
    this.ppb = 40;            // pixel per battito
    this.selectedLaneId = null;
    this.drag = null;
    this.resize = null;

    this.p.onChange(() => this.render());
    this.bindZoom();
    this.bindRuler();
    this.bindLanes();
    this.render();

    this.frame = this.frame.bind(this);
    requestAnimationFrame(this.frame);
  }

  // ---------- Selezione lane ----------

  setSelected(id) {
    this.selectedLaneId = id;
    this.els.lanes.querySelectorAll('.lane').forEach((row) => {
      row.classList.toggle('selected', row.dataset.laneId === id);
    });
  }

  currentLaneId() {
    if (this.p.getLane(this.selectedLaneId)) return this.selectedLaneId;
    return this.p.lanes[0]?.id ?? null;
  }

  // ---------- Zoom e barra di scorrimento ----------

  bindZoom() {
    const { zoom, zoomIn, zoomOut } = this.els;
    zoom.value = this.ppb;
    zoom.addEventListener('input', () => this.setZoom(Number(zoom.value)));
    zoomIn.onclick = () => this.setZoom(this.ppb * 1.25);
    zoomOut.onclick = () => this.setZoom(this.ppb / 1.25);
  }

  /** Cambia lo zoom mantenendo al centro la stessa porzione di timeline. */
  setZoom(value) {
    const { scroll, zoom } = this.els;
    const ppb = Math.min(160, Math.max(8, Math.round(value)));
    const centerBeat = (scroll.scrollLeft + scroll.clientWidth / 2 - LABEL_W) / this.ppb;
    this.ppb = ppb;
    zoom.value = ppb;
    this.render();
    scroll.scrollLeft = Math.max(0, LABEL_W + centerBeat * ppb - scroll.clientWidth / 2);
  }

  // ---------- Righello (click = posiziona la testina) ----------

  bindRuler() {
    this.els.ruler.addEventListener('pointerdown', (e) => {
      const track = this.els.ruler.querySelector('.ruler-track');
      const r = track.getBoundingClientRect();
      this.t.seek((e.clientX - r.left) / this.ppb);
    });
  }

  // ---------- Render ----------

  render() {
    const { ruler, lanes, content, scroll, zoomLabel } = this.els;
    const L = this.p.loopLength;
    const beats = Math.max(L, 32) + 16; // spazio extra per allungare il loop
    const width = beats * this.ppb;

    content.style.width = `${LABEL_W + width}px`;

    ruler.replaceChildren(el('div', 'ruler-label'));
    const track = el('div', 'ruler-track');
    track.style.width = `${width}px`;
    for (let b = 0; b * BEATS_PER_BAR < beats; b++) {
      const num = el('div', 'bar-num', String(b + 1));
      num.style.left = `${b * BEATS_PER_BAR * this.ppb}px`;
      track.append(num);
    }
    ruler.append(track);

    lanes.replaceChildren(...this.p.lanes.map((lane) => this.renderLane(lane, width)));

    zoomLabel.textContent = `${(scroll.clientWidth / (this.ppb * BEATS_PER_BAR)).toFixed(1)} battute visibili`;
  }

  gridStyle(node) {
    const ppb = this.ppb;
    node.style.backgroundImage =
      'linear-gradient(to right, #3a3f4f 1px, transparent 1px), linear-gradient(to right, #1f2230 1px, transparent 1px)';
    node.style.backgroundSize = `${BEATS_PER_BAR * ppb}px 100%, ${ppb}px 100%`;
  }

  renderLane(lane, width) {
    const row = el('div', 'lane' + (lane.id === this.selectedLaneId ? ' selected' : ''));
    row.dataset.laneId = lane.id;

    const label = el('div', 'lane-label');
    const nameIn = el('input');
    nameIn.value = lane.name;
    nameIn.addEventListener('change', () => this.p.renameLane(lane.id, nameIn.value.trim() || lane.name));

    const line = el('div', 'lrow');
    const sel = el('select');
    for (const [k, v] of Object.entries(INSTRUMENT_LABELS)) {
      const o = el('option', null, v);
      o.value = k;
      if (k === lane.instrument) o.selected = true;
      sel.append(o);
    }
    sel.addEventListener('change', () => this.p.setLaneInstrument(lane.id, sel.value));

    const del = el('button', 'del', '×');
    del.title = 'Elimina lane';
    del.addEventListener('click', (e) => {
      e.stopPropagation();
      if (lane.clips.length && !window.confirm('Eliminare la lane e le sue clip?')) return;
      this.p.removeLane(lane.id);
    });

    line.append(sel, del);
    label.append(nameIn, line);
    label.addEventListener('click', () => this.setSelected(lane.id));

    const track = el('div', 'lane-track');
    track.style.width = `${width}px`;
    this.gridStyle(track);
    for (const clip of lane.clips) track.append(this.renderClip(clip));

    row.append(label, track);
    return row;
  }

  renderClip(clip) {
    const node = el('div', 'clip');
    node.dataset.clipId = clip.id;
    node.style.left = `${clip.start * this.ppb}px`;
    node.style.width = `${clip.length * this.ppb}px`;
    node.title = clip.name;

    const cv = el('canvas', 'clip-canvas');
    cv.width = Math.max(2, Math.round(clip.length * this.ppb));
    cv.height = CLIP_H - 18;
    cv.style.width = `${cv.width}px`;
    cv.style.height = `${cv.height}px`;
    drawNotes(cv, clip, this.ppb);

    node.append(
      el('div', 'clip-title', `${clip.name} · ${clip.length} tempi`),
      cv,
      el('div', 'clip-handle')
    );
    return node;
  }

  // ---------- Drag & drop ----------

  bindLanes() {
    this.els.lanes.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const clipEl = e.target.closest('.clip');
      if (!clipEl) return;
      const found = this.p.findClip(clipEl.dataset.clipId);
      if (!found) return;
      e.preventDefault();

      if (e.target.classList.contains('clip-handle')) {
        this.startResize(found.clip, e);
      } else {
        this.startDrag({ type: 'move', clipId: found.clip.id, clip: found.clip }, e);
      }
    });
  }

  /** Rende trascinabile un elemento esterno (ad esempio l'anteprima) che crea una nuova clip. */
  attachNewDrag(node, getClip) {
    node.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      const clip = getClip();
      if (!clip) return;
      e.preventDefault();
      this.startDrag({ type: 'new', clip: cloneClip(clip) }, e);
    });
  }

  startDrag(payload, e) {
    this.drag = { payload, x0: e.clientX, y0: e.clientY, active: false };
    this.onDragMove = (ev) => this.moveDrag(ev);
    this.onDragUp = (ev) => this.endDrag(ev);
    window.addEventListener('pointermove', this.onDragMove);
    window.addEventListener('pointerup', this.onDragUp);
  }

  moveDrag(e) {
    const d = this.drag;
    if (!d) return;

    if (!d.active) {
      if (Math.hypot(e.clientX - d.x0, e.clientY - d.y0) < DRAG_THRESHOLD) return;
      d.active = true;
      this.els.ghost.textContent = d.payload.clip.name;
      this.els.ghost.style.display = 'block';
      if (d.payload.type === 'move') {
        this.els.lanes.querySelector(`[data-clip-id="${d.payload.clip.id}"]`)?.classList.add('dragging');
      }
    }

    this.els.ghost.style.left = `${e.clientX + 12}px`;
    this.els.ghost.style.top = `${e.clientY + 8}px`;
    const target = this.resolveDrop(e.clientX, e.clientY, this.excludeId(d));
    this.showMarker(target);
  }

  excludeId(d) {
    return d.payload.type === 'move' ? d.payload.clip.id : null;
  }

  /**
   * Individua dove cade il drop:
   * - sopra una clip: metà sinistra = prima, metà destra = dopo (stessa lane)
   * - nello spazio vuoto: posizione a battito intero
   */
  resolveDrop(x, y, excludeId) {
    const node = document.elementFromPoint(x, y);
    const trackEl = node?.closest('.lane-track');
    if (!trackEl) return null;

    const laneId = trackEl.parentElement.dataset.laneId;
    const lane = this.p.getLane(laneId);
    if (!lane) return null;

    const r = trackEl.getBoundingClientRect();
    const pb = Math.max(0, (x - r.left) / this.ppb);
    const others = lane.clips.filter((c) => c.id !== excludeId);
    const hit = others.find((c) => pb >= c.start && pb < c.start + c.length);

    if (hit) {
      const before = pb < hit.start + hit.length / 2;
      const beat = before ? hit.start : hit.start + hit.length;
      return {
        laneId,
        trackEl,
        beat,
        spot: { anchorId: hit.id, side: before ? 'before' : 'after' }
      };
    }

    let start = snap(pb, SNAP_DROP);
    const straddle = others.find((c) => c.start < start && c.start + c.length > start);
    if (straddle) start = straddle.start + straddle.length;
    return { laneId, trackEl, beat: start, spot: { start } };
  }

  showMarker(target) {
    const m = this.els.marker;
    if (!target) {
      m.style.display = 'none';
      return;
    }
    const r = target.trackEl.getBoundingClientRect();
    m.style.display = 'block';
    m.style.left = `${r.left + target.beat * this.ppb}px`;
    m.style.top = `${r.top}px`;
    m.style.height = `${r.height}px`;
  }

  endDrag(e) {
    const d = this.drag;
    window.removeEventListener('pointermove', this.onDragMove);
    window.removeEventListener('pointerup', this.onDragUp);
    this.drag = null;

    this.els.ghost.style.display = 'none';
    this.els.marker.style.display = 'none';
    this.els.lanes.querySelectorAll('.dragging').forEach((n) => n.classList.remove('dragging'));

    if (!d || !d.active) return;

    const target = this.resolveDrop(e.clientX, e.clientY, this.excludeId(d));
    if (!target) return;

    if (d.payload.type === 'move') {
      this.p.moveClip(d.payload.clip.id, target.laneId, target.spot);
    } else {
      this.p.placeClip(target.laneId, target.spot, cloneClip(d.payload.clip));
    }
    this.setSelected(target.laneId);
  }

  // ---------- Ridimensionamento ----------

  startResize(clip, e) {
    const node = this.els.lanes.querySelector(`[data-clip-id="${clip.id}"]`);
    this.resize = { clip, node, x0: e.clientX, origLen: clip.length, len: clip.length };

    this.onResizeMove = (ev) => {
      const r = this.resize;
      if (!r) return;
      r.len = Math.max(MIN_CLIP_BEATS, snap(r.origLen + (ev.clientX - r.x0) / this.ppb, SNAP_RESIZE));
      if (r.node) r.node.style.width = `${r.len * this.ppb}px`;
    };

    this.onResizeUp = () => {
      window.removeEventListener('pointermove', this.onResizeMove);
      window.removeEventListener('pointerup', this.onResizeUp);
      const r = this.resize;
      this.resize = null;
      if (r && Math.abs(r.len - r.origLen) > 1e-9) {
        this.p.resizeClip(r.clip.id, r.len);
      } else {
        this.render();
      }
    };

    window.addEventListener('pointermove', this.onResizeMove);
    window.addEventListener('pointerup', this.onResizeUp);
  }

  // ---------- Playhead, autoscroll, nota in suono ----------

  frame() {
    const { scroll, playhead, playLabel, nowNote } = this.els;
    this.t.processUi();

    const L = this.p.loopLength;
    const pos = this.t.position();
    const loopPos = ((pos % L) + L) % L;
    const x = LABEL_W + loopPos * this.ppb;

    playhead.style.left = `${x}px`;
    const bar = Math.floor(loopPos / BEATS_PER_BAR) + 1;
    const beat = Math.floor(loopPos % BEATS_PER_BAR) + 1;
    playLabel.textContent = `${bar}.${beat}`;

    const names = this.t.activeMidi().map((m) => noteName(m)).join(' ');
    nowNote.textContent = this.t.running ? `♪ ${names || '—'}` : '';

    if (this.t.running) {
      const vw = scroll.clientWidth;
      const rel = x - scroll.scrollLeft;
      if (rel < LABEL_W + 20 || rel > vw - 40) {
        scroll.scrollLeft = Math.max(0, x - vw * 0.25);
      }
    }

    requestAnimationFrame(this.frame);
  }
}