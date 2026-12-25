// C:\Mauro\node\djloop\backend\services\midiExport.js
// Scrive un file MIDI standard (SMF tipo 1). Ogni traccia contiene anche un meta-evento di testo
// "DJLOOP:" con la struttura delle clip (nomi, posizioni, lunghezze), letto da DJ Loop all'importazione.
// I DAW ignorano i meta-eventi di testo, quindi il file resta compatibile.
import { BEATS_PER_BAR, MusicError } from './musicValidator.js';
import { INSTRUMENTS } from './gm.js';

const PPQ = 480;
const META_PREFIX = 'DJLOOP:';

function beatsToTicks(beats) {
  return Math.round(beats * PPQ);
}

function varLen(value) {
  let v = value >>> 0;
  const bytes = [v & 0x7f];
  v >>>= 7;
  while (v > 0) {
    bytes.unshift((v & 0x7f) | 0x80);
    v >>>= 7;
  }
  return bytes;
}

function u32(n) {
  return [(n >>> 24) & 0xff, (n >>> 16) & 0xff, (n >>> 8) & 0xff, n & 0xff];
}

function u16(n) {
  return [(n >>> 8) & 0xff, n & 0xff];
}

function ascii(s) {
  return [...Buffer.from(String(s), 'latin1')];
}

function utf8Bytes(s) {
  return [...Buffer.from(String(s), 'utf8')];
}

function chunk(type, data) {
  return [...ascii(type), ...u32(data.length), ...data];
}

/** Ordina gli eventi per tick; a parità di tick i note-off precedono i note-on. */
function encodeTrack(events) {
  events.sort((a, b) => a.tick - b.tick || a.prio - b.prio);

  const body = [];
  let last = 0;
  for (const e of events) {
    body.push(...varLen(e.tick - last), ...e.bytes);
    last = e.tick;
  }
  body.push(0, 0xff, 0x2f, 0);

  return chunk('MTrk', body);
}

function conductorEvents(bpm) {
  const usPerBeat = Math.round(60000000 / bpm);
  return [
    {
      tick: 0,
      prio: -1,
      bytes: [0xff, 0x51, 0x03, (usPerBeat >> 16) & 0xff, (usPerBeat >> 8) & 0xff, usPerBeat & 0xff]
    },
    {
      tick: 0,
      prio: -1,
      bytes: [0xff, 0x58, 0x04, 0x04, 0x02, 0x18, 0x08]
    }
  ];
}

/** Meta-evento di testo (FF 01) con dati UTF-8. Il tipo 0x01 è ignorato dai DAW. */
function textMeta(text) {
  const data = utf8Bytes(text).slice(0, 4000);
  return [0xff, 0x01, ...varLen(data.length), ...data];
}

function trackEvents(track, channel) {
  const events = [];
  const nameBytes = ascii(track.name.slice(0, 60));
  events.push({ tick: 0, prio: -1, bytes: [0xff, 0x03, nameBytes.length, ...nameBytes] });

  // Struttura del progetto: posizioni e lunghezze esatte delle clip
  const layout = {
    v: 1,
    lane: track.laneId ?? null,
    instrument: track.instrument ?? null,
    clips: track.clips.map((c) => ({
      name: c.name ?? 'Clip',
      start: c.startBeat ?? 0,
      length: c.length ?? 0
    }))
  };
  events.push({ tick: 0, prio: -2, bytes: textMeta(META_PREFIX + JSON.stringify(layout)) });

  for (const clip of track.clips) {
    const inst = INSTRUMENTS[clip.instrument];
    if (!inst) throw new MusicError(`Strumento non supportato: ${clip.instrument}`);

    const offset = clip.startBeat ?? (clip.startBar ?? 0) * BEATS_PER_BAR;
    events.push({ tick: beatsToTicks(offset), prio: -1, bytes: [0xc0 | channel, inst.program] });

    for (const n of clip.notes) {
      const on = beatsToTicks(offset + n.start);
      const off = Math.max(on + 1, beatsToTicks(offset + n.start + n.dur));
      const vel = Math.max(1, Math.min(127, Math.round(n.vel * 127)));
      events.push({ tick: on, prio: 1, bytes: [0x90 | channel, n.midi, vel] });
      events.push({ tick: off, prio: 0, bytes: [0x80 | channel, n.midi, 0] });
    }
  }
  return events;
}

/**
 * tracks: [{ name, laneId, instrument, clips: [{ name, instrument, startBeat, length, notes }] }]
 * Il canale 10 (indice 9) è saltato: riservato alla batteria GM.
 */
export function buildMidi({ bpm = 120, tracks = [] }) {
  if (tracks.length > 15) throw new MusicError('Massimo 15 tracce per esportazione');

  const trackChunks = [encodeTrack(conductorEvents(bpm))];

  tracks.forEach((track, i) => {
    const channel = i < 9 ? i : i + 1;
    trackChunks.push(encodeTrack(trackEvents(track, channel)));
  });

  const header = [
    ...ascii('MThd'),
    ...u32(6),
    ...u16(1),
    ...u16(trackChunks.length),
    ...u16(PPQ)
  ];

  return Buffer.from([...header, ...trackChunks.flat()]);
}