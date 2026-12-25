// C:\Mauro\node\djloop\public\js\music\notes.js
// Nomi delle note in italiano. Due convenzioni di ottava:
// 'sci' -> Do4 = MIDI 60 (C4 scientifica)
// 'yam' -> Do3 = MIDI 60 (convenzione Yamaha)
export const settings = { convention: 'sci' };

const NAMES_IT = ['Do', 'Do♯', 'Re', 'Re♯', 'Mi', 'Fa', 'Fa♯', 'Sol', 'Sol♯', 'La', 'La♯', 'Si'];

export function noteName(midi, convention = settings.convention) {
  const pc = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1 - (convention === 'yam' ? 1 : 0);
  return `${NAMES_IT[pc]}${octave}`;
}