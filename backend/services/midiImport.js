// C:\Mauro\node\djloop\backend\services\midiImport.js
// Legge un file MIDI. Se trova i meta-eventi "DJLOOP:" ricostruisce esattamente le clip e le lane
// del progetto. Altrimenti ricade su una clip per traccia (file MIDI esterni).
import { BEATS_PER_BAR, BPM_RANGE, DEFAULT_BPM, MusicError } from './musicValidator.js';

const MAX_LANES = 15;
const MAX_NOTES_PER_TRACK = 4096;
const GRID = 16;
const META_PREFIX = 'DJLOOP:';

const snapGrid = (beats) => Math.round(beats * GRID) / GRID;

export function parseMidi(buf) {
  if (buf.length < 14 || buf.toString('latin1', 0, 4) !== 'MThd') {
    throw new MusicError('File MIDI non valido');
  }

  const hlen = buf.readUInt32BE(4);
  const ntrks = buf.readUInt16BE(10);
  const division = buf.readUInt16BE(12);
  if (division & 0x8000) throw new MusicError('Formato di tempo SMPTE non supportato');
  const ppq = division || 480;

  let p = 8 + hlen;
  let bpm = null;
  const tracks = [];

  const varLen = () => {
    let v = 0;
    let b;
    do {
      if (p >= buf.length) throw new MusicError('MIDI danneggiato');
      b = buf[p++];
      v = (v << 7) | (b & 0x7f);
    } while (b & 0x80);
    return v;
  };

  for (let ti = 0; ti < ntrks && p + 8 <= buf.length; ti++) {
    const id = buf.toString('latin1', p, p + 4);
    const len = buf.readUInt32BE(p + 4);
    p += 8;
    const end = Math.min(buf.length, p + len);

    if (id !== 'MTrk') {
      p = end;
      continue;
    }

    let tick = 0;
    let running = 0;
    let program = null;
    let name = null;
    let layout = null;
    const open = new Map();
    const notes = [];

    while (p < end) {
      tick += varLen();

      let status = buf[p];
      if (status & 0x80) {
        p++;
        if (status < 0xf0) running = status;
      } else {
        status = running;
      }

      if (status === 0xff) {
        const type = buf[p++];
        const mlen = varLen();
        const data = buf.subarray(p, p + mlen);
        p += mlen;

        if (type === 0x51 && mlen === 3 && bpm === null) {
          bpm = Math.round(60000000 / ((data[0] << 16) | (data[1] << 8) | data[2]));
        } else if (type === 0x03 && name === null) {
          name = data.toString('latin1').trim();
        } else if (type === 0x01 && layout === null) {
          const text = data.toString('utf8');
          if (text.startsWith(META_PREFIX)) {
            try {
              layout = JSON.parse(text.slice(META_PREFIX.length));
            } catch {
              layout = null;
            }
          }
        } else if (type === 0x2f) {
          break;
        }
      } else if (status === 0xf0 || status === 0xf7) {
        p += varLen();
      } else {
        const type = status & 0xf0;
        const chan = status & 0x0f;
        const twoData = type !== 0xc0 && type !== 0xd0;
        const d1 = buf[p];
        const d2 = twoData ? buf[p + 1] : 0;
        p += twoData ? 2 : 1;

        if (type === 0xc0 && program === null) program = d1;
        if (chan === 9) continue;

        const key = chan * 128 + d1;
        if (type === 0x90 && d2 > 0) {
          open.set(key, { tick, vel: d2 / 127 });
        } else if (type === 0x80 || (type === 0x90 && d2 === 0)) {
          const on = open.get(key);
          if (on) {
            open.delete(key);
            if (notes.length < MAX_NOTES_PER_TRACK) {
              notes.push({ midi: d1, start: on.tick, end: tick, vel: on.vel });
            }
          }
        }
      }
    }

    p = end;
    tracks.push({ name, program, notes, layout });
  }

  const finalBpm = bpm && bpm >= BPM_RANGE[0] && bpm <= BPM_RANGE[1] ? bpm : DEFAULT_BPM;
  const toBeats = (tk, ppqValue) => tk / ppqValue;

  const lanes = [];
  tracks.forEach((t, i) => {
    if (!t.notes.length || lanes.length >= MAX_LANES) return;

    const instrument = t.layout?.instrument ?? `gm${t.program ?? 0}`;
    const laneName = t.name || `Traccia ${i + 1}`;

    // Riferimento: clip del progetto (se presenti) oppure clip unica per traccia
    const beatNotes = t.notes.map((n) => ({
      midi: Math.min(127, Math.max(0, n.midi)),
      abs: toBeats(n.start, ppq),
      dur: Math.max(1 / GRID, snapGrid(toBeats(n.end, ppq) - toBeats(n.start, ppq))),
      vel: n.vel
    }));

    if (t.layout && Array.isArray(t.layout.clips) && t.layout.clips.length) {
      const clips = t.layout.clips.map((c) => {
        const start = Math.max(0, Number(c.start) || 0);
        const length = Math.max(1 / GRID, Number(c.length) || BEATS_PER_BAR);
        const inside = beatNotes
          .filter((n) => n.abs >= start && n.abs < start + length)
          .map((n) => ({
            midi: n.midi,
            start: snapGrid(n.abs - start),
            dur: Math.min(n.dur, length - snapGrid(n.abs - start)),
            vel: n.vel
          }))
          .filter((n) => n.dur > 0);
        return { name: String(c.name ?? 'Clip').slice(0, 30), start, length, notes: inside };
      });
      lanes.push({ name: laneName, instrument, clips });
      return;
    }

    const minStart = Math.min(...beatNotes.map((n) => n.abs));
    const maxEnd = Math.max(...beatNotes.map((n) => n.abs + n.dur));
    const clipStart = Math.floor(minStart / BEATS_PER_BAR) * BEATS_PER_BAR;
    const length = Math.max(
      BEATS_PER_BAR,
      Math.ceil((maxEnd - clipStart) / BEATS_PER_BAR) * BEATS_PER_BAR
    );
    const clipNotes = beatNotes.map((n) => ({
      midi: n.midi,
      start: snapGrid(n.abs - clipStart),
      dur: n.dur,
      vel: n.vel
    }));

    lanes.push({
      name: laneName,
      instrument,
      clips: [{ name: laneName, start: clipStart, length, notes: clipNotes }]
    });
  });

  if (!lanes.length) throw new MusicError('Nessuna nota trovata nel file MIDI');

  return { bpm: finalBpm, lanes };
}