// C:\Mauro\node\djloop\public\js\project.js
// Modello dei dati: lane (sequenze di clip), clip (note in battiti, relative all'inizio della clip).
// Regola: nella stessa lane le clip non si sovrappongono mai. Lane diverse possono sovrapporsi.

export const BEATS_PER_BAR = 4;
export const MIN_CLIP_BEATS = 0.25;

let counter = 0;
export function newId(prefix) {
  counter += 1;
  return `${prefix}${counter}`;
}

/** Copia una clip con nuovo id. La posizione la decide il drop. */
export function cloneClip(clip) {
  return {
    id: newId('C'),
    name: clip.name,
    instrument: clip.instrument,
    length: clip.length,
    start: 0,
    notes: clip.notes.map((n) => ({ midi: n.midi, start: n.start, dur: n.dur, vel: n.vel }))
  };
}

export class Project {
  constructor() {
    this.bpm = 120;
    this.lanes = [];
    this.listeners = new Set();
    this.addLane('Piano', 'piano');
  }

  onChange(fn) { this.listeners.add(fn); }
  emit() { for (const fn of this.listeners) fn(this); }

  getLane(id) { return this.lanes.find((l) => l.id === id); }

  findClip(clipId) {
    for (const lane of this.lanes) {
      const clip = lane.clips.find((c) => c.id === clipId);
      if (clip) return { lane, clip };
    }
    return null;
  }

  /** Il loop va dall'inizio alla fine dell'ultima clip (minimo una battuta). */
  get loopLength() {
    let end = 0;
    for (const lane of this.lanes) {
      for (const c of lane.clips) end = Math.max(end, c.start + c.length);
    }
    return Math.max(end, BEATS_PER_BAR);
  }

  addLane(name, instrument) {
    const lane = { id: newId('L'), name, instrument, clips: [] };
    this.lanes.push(lane);
    this.emit();
    return lane;
  }

  removeLane(id) {
    this.lanes = this.lanes.filter((l) => l.id !== id);
    this.emit();
  }

  renameLane(id, name) {
    const lane = this.getLane(id);
    if (lane) { lane.name = name; this.emit(); }
  }

  setLaneInstrument(id, instrument) {
    const lane = this.getLane(id);
    if (lane) { lane.instrument = instrument; this.emit(); }
  }

  /** Inserisce alla posizione indicata. Le clip da quel punto in poi si spostano in avanti. */
  insertClip(laneId, start, clip) {
    const lane = this.getLane(laneId);
    if (!lane) return null;

    let at = Math.max(0, start);
    const straddle = lane.clips.find((c) => c.start < at && c.start + c.length > at);
    if (straddle) at = straddle.start + straddle.length;

    for (const c of lane.clips) {
      if (c.start >= at) c.start += clip.length;
    }
    clip.start = at;
    lane.clips.push(clip);
    lane.clips.sort((a, b) => a.start - b.start);
    this.emit();
    return clip;
  }

  /** Inserisce prima o dopo una clip di riferimento, oppure alla posizione assoluta indicata. */
  placeClip(laneId, spot, clip) {
    const lane = this.getLane(laneId);
    if (!lane) return null;

    let start = spot.start ?? 0;
    if (spot.anchorId) {
      const anchor = lane.clips.find((c) => c.id === spot.anchorId);
      if (anchor) start = spot.side === 'before' ? anchor.start : anchor.start + anchor.length;
    }
    return this.insertClip(laneId, start, clip);
  }

  /** Rimuove una clip senza emettere eventi. Le clip successive si spostano indietro della stessa durata. */
  removeClip(clipId) {
    const f = this.findClip(clipId);
    if (!f) return null;
    const { lane, clip } = f;
    lane.clips = lane.clips.filter((c) => c !== clip);
    const end = clip.start + clip.length;
    for (const c of lane.clips) {
      if (c.start >= end) c.start -= clip.length;
    }
    return clip;
  }

  /** Sposta una clip in un'altra posizione (o lane). */
  moveClip(clipId, laneId, spot) {
    if (!this.getLane(laneId)) return;
    const clip = this.removeClip(clipId);
    if (clip) this.placeClip(laneId, spot, clip);
  }

  deleteClip(clipId) {
    if (this.removeClip(clipId)) this.emit();
  }

  /** Cambia la durata. Allungando, le clip successive si spostano in avanti. */
  resizeClip(clipId, newLength) {
    const f = this.findClip(clipId);
    if (!f) return;
    const { lane, clip } = f;
    const len = Math.max(MIN_CLIP_BEATS, newLength);
    const delta = len - clip.length;
    if (Math.abs(delta) < 1e-9) return;

    if (delta > 0) {
      const end = clip.start + clip.length;
      for (const c of lane.clips) {
        if (c !== clip && c.start >= end) c.start += delta;
      }
    }
    clip.length = len;
    this.emit();
  }

  duplicateClip(clipId) {
    const f = this.findClip(clipId);
    if (!f) return null;
    return this.insertClip(f.lane.id, f.clip.start + f.clip.length, cloneClip(f.clip));
  }
}