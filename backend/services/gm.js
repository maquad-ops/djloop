// C:\Mauro\node\djloop\backend\services\gm.js
// Catalogo General MIDI completo: 128 programmi. Il numero di programma è l'indice MIDI (0-127).
// family: famiglia di suono usata dal sintetizzatore nel browser (vedi public/js/instruments.js).

const GM = [
  ['Pianoforte a coda acustico', 'piano'],
  ['Pianoforte acustico brillante', 'piano'],
  ['Pianoforte a coda elettrico', 'piano'],
  ['Pianoforte honky-tonk', 'piano'],
  ['Piano elettrico Rhodes', 'keys'],
  ['Piano elettrico FM', 'keys'],
  ['Clavicembalo', 'pluck'],
  ['Clavinet', 'keys'],
  ['Celesta', 'bell'],
  ['Glockenspiel', 'bell'],
  ['Carillon', 'bell'],
  ['Vibrafono', 'bell'],
  ['Marimba', 'perc'],
  ['Xilofono', 'perc'],
  ['Campane tubolari', 'bell'],
  ['Salterio', 'pluck'],
  ['Organo Hammond', 'organ'],
  ['Organo a percussione', 'organ'],
  ['Organo rock', 'organ'],
  ['Organo a canne', 'organ'],
  ['Organo ad ance', 'organ'],
  ['Fisarmonica', 'reed'],
  ['Armonica a bocca', 'reed'],
  ['Bandoneon', 'reed'],
  ['Chitarra acustica nylon', 'guitar'],
  ['Chitarra acustica acciaio', 'guitar'],
  ['Chitarra elettrica jazz', 'guitar'],
  ['Chitarra elettrica pulita', 'guitar'],
  ['Chitarra elettrica ovattata', 'guitar'],
  ['Chitarra overdrive', 'guitar'],
  ['Chitarra distorta', 'guitar'],
  ['Armonici di chitarra', 'guitar'],
  ['Basso acustico', 'bass'],
  ['Basso elettrico a dita', 'bass'],
  ['Basso elettrico a plettro', 'bass'],
  ['Basso fretless', 'bass'],
  ['Basso slap 1', 'bass'],
  ['Basso slap 2', 'bass'],
  ['Basso sintetico 1', 'bass'],
  ['Basso sintetico 2', 'bass'],
  ['Violino', 'strings'],
  ['Viola', 'strings'],
  ['Violoncello', 'strings'],
  ['Contrabbasso', 'strings'],
  ['Archi tremolo', 'strings'],
  ['Archi pizzicato', 'pluck'],
  ['Arpa', 'pluck'],
  ['Timpani', 'perc'],
  ["Ensemble d'archi 1", 'strings'],
  ["Ensemble d'archi 2", 'strings'],
  ['Archi sintetici 1', 'strings'],
  ['Archi sintetici 2', 'strings'],
  ['Coro "Aah"', 'pad'],
  ['Voce "Ooh"', 'pad'],
  ['Voce sintetica', 'pad'],
  ['Colpo orchestrale', 'brass'],
  ['Tromba', 'brass'],
  ['Trombone', 'brass'],
  ['Tuba', 'brass'],
  ['Tromba con sordina', 'brass'],
  ['Corno francese', 'brass'],
  ['Sezione di ottoni', 'brass'],
  ['Ottoni sintetici 1', 'brass'],
  ['Ottoni sintetici 2', 'brass'],
  ['Sax soprano', 'reed'],
  ['Sax contralto', 'reed'],
  ['Sax tenore', 'reed'],
  ['Sax baritono', 'reed'],
  ['Oboe', 'reed'],
  ['Corno inglese', 'reed'],
  ['Fagotto', 'reed'],
  ['Clarinetto', 'reed'],
  ['Ottavino', 'flute'],
  ['Flauto', 'flute'],
  ['Flauto dolce', 'flute'],
  ['Flauto di Pan', 'flute'],
  ['Bottiglia soffiata', 'flute'],
  ['Shakuhachi', 'flute'],
  ['Fischietto', 'flute'],
  ['Ocarina', 'flute'],
  ['Lead quadra', 'lead'],
  ['Lead dente di sega', 'lead'],
  ['Lead calliope', 'lead'],
  ['Lead chiff', 'lead'],
  ['Lead charang', 'lead'],
  ['Lead voce', 'lead'],
  ['Lead quinte', 'lead'],
  ['Lead basso e lead', 'lead'],
  ['Pad new age', 'pad'],
  ['Pad caldo', 'pad'],
  ['Pad polisintetico', 'pad'],
  ['Pad corale', 'pad'],
  ['Pad ad archetto', 'pad'],
  ['Pad metallico', 'pad'],
  ['Pad halo', 'pad'],
  ['Pad spazzato', 'pad'],
  ['FX pioggia', 'fx'],
  ['FX colonna sonora', 'fx'],
  ['FX cristallo', 'fx'],
  ['FX atmosfera', 'fx'],
  ['FX brillantezza', 'fx'],
  ['FX goblin', 'fx'],
  ['FX echi', 'fx'],
  ['FX fantascienza', 'fx'],
  ['Sitar', 'pluck'],
  ['Banjo', 'pluck'],
  ['Shamisen', 'pluck'],
  ['Koto', 'pluck'],
  ['Kalimba', 'bell'],
  ['Cornamusa', 'flute'],
  ['Violino folk', 'strings'],
  ['Shanai', 'reed'],
  ['Campanelli', 'bell'],
  ['Agogo', 'perc'],
  ['Steel drum', 'bell'],
  ['Woodblock', 'perc'],
  ['Taiko', 'perc'],
  ['Tom melodico', 'perc'],
  ['Batteria sintetica', 'perc'],
  ['Piatto al contrario', 'fx'],
  ['Rumore di tasti', 'fx'],
  ['Rumore di respiro', 'fx'],
  ['Rumore del mare', 'fx'],
  ['Cinguettio', 'fx'],
  ['Squillo di telefono', 'fx'],
  ['Elicottero', 'fx'],
  ['Applausi', 'fx'],
  ['Colpo di pistola', 'fx']
];

// Registro MIDI consigliato per famiglia (min, max)
const RANGES = {
  piano: [21, 108], keys: [36, 96], pluck: [36, 96], bell: [60, 96], perc: [36, 84],
  organ: [36, 96], guitar: [40, 88], bass: [28, 60], strings: [40, 88], pad: [36, 84],
  brass: [46, 84], reed: [50, 88], flute: [60, 96], lead: [60, 96], fx: [36, 96]
};

// Nomi brevi usati dall'LLM e dal codice: puntano a un programma GM
const ALIASES = {
  piano: 'gm0', keys: 'gm4', bass: 'gm33', pad: 'gm88', lead: 'gm80',
  strings: 'gm48', brass: 'gm61', guitar: 'gm25', flute: 'gm73', organ: 'gm19',
  bell: 'gm8', reed: 'gm68'
};

const INSTRUMENTS = {};

const GM_LIST = GM.map(([label, family], program) => {
  const [low, high] = RANGES[family];
  const entry = { key: `gm${program}`, label, program, family, low, high };
  INSTRUMENTS[entry.key] = entry;
  return { key: entry.key, label, family, program };
});

for (const [alias, key] of Object.entries(ALIASES)) {
  INSTRUMENTS[alias] = INSTRUMENTS[key];
}

export { INSTRUMENTS, GM_LIST, ALIASES as GM_ALIASES };