# DJ Loop

Console musicale in loop continuo per Windows, con timeline a lane e clip, editor delle note, import ed export MIDI, e composizione assistita da un LLM locale (llama.cpp).

Il loop suona nel browser con Web Audio API, quindi resta fluido anche quando il modello sta ancora generando una risposta.

## Funzionalità

- Timeline a battute con lane libere (più strumenti per lane, nessuna sovrapposizione nella stessa lane)
- Clip in sequenza o in parallelo, con drag & drop, ridimensionamento e menu contestuale
- Editor delle note (piano roll) con aggiunta, spostamento, durata ed eliminazione
- Loop dinamico: si estende in base alle clip inserite
- Zoom, barra di scorrimento, testina con autoscroll e nota in suono
- 128 strumenti General MIDI, con nomi in italiano
- Notazione melodica compatta (es. `C4:q D4:q E4:q F4:q | G4:h`) e progressioni d'accordi
- Importazione ed esportazione MIDI, con struttura delle clip preservata
- Composizione con LLM locale: il modello riceve la richiesta e l'intero progetto

## Requisiti

- Windows 10 o 11
- [Node.js](https://nodejs.org/) 18 o superiore (consigliata la versione LTS)
- [llama.cpp](https://github.com/ggml-org/llama.cpp) con `llama-server.exe`, in `C:\llama-cpp\`
- Un modello GGUF in `C:\llama-cpp\models\` (vedi sotto)
- Browser moderno (Chrome, Edge o Firefox)

Hardware minimo consigliato: CPU a 4 thread, 16 GB di RAM. L'LLM gira anche senza GPU, ma con tempi di risposta di alcuni secondi per ogni richiesta.

## Installazione

### 1. Installa Node.js

Scarica l'installer LTS da nodejs.org e conferma le impostazioni predefinite. Verifica in un prompt dei comandi:

```bat
node -v
npm -v
```

### 2. Scarica il progetto

Copia la cartella del progetto in un percorso senza spazi, ad esempio:

```
C:\Mauro\node\djloop\
```

La struttura attesa è questa:

```
djloop\
├── backend\
│   ├── server.js
│   ├── routes\
│   ├── scripts\
│   └── services\
├── public\
│   ├── index.html
│   ├── css\
│   └── js\
├── menu.ps1
├── ai_start.bat
├── ai_stop.bat
└── package.json
```

### 3. Installa le dipendenze

Apri un prompt dei comandi nella cartella del progetto ed esegui:

```bat
cd C:\Mauro\node\djloop
npm install
```

Il progetto usa una sola dipendenza esterna, Express. Non servono compilatori, librerie native o altri strumenti.

### 4. Installa llama.cpp

Scarica la build Windows di llama.cpp dalla pagina delle release ufficiali e decomprimila in `C:\llama-cpp\`. Il file `llama-server.exe` deve trovarsi in quella cartella.

### 5. Scarica un modello

Il progetto è pensato per modelli piccoli e quantizzati in formato GGUF, da 0,8 a 2 miliardi di parametri, con quantizzazione Q4_K_M. Mettili in `C:\llama-cpp\models\`.

Modelli consigliati per CPU con 16 GB di RAM:

| Modello | Dimensione | Note |
|---|---|---|
| Qwen2.5 1.5B Instruct (Q4_K_M) | ~1 GB | Buon equilibrio tra velocità e JSON corretto |
| Qwen3 1.7B (Q4_K_M) | ~1,2 GB | Funziona con il ragionamento disattivato |
| Qwen3.5 2B (Q4_K_M) | ~1,5 GB | Più capace, risposte più lente |

Il launcher elenca automaticamente tutti i file `.gguf` presenti nella cartella, escludendo quelli che iniziano con `mmproj`.

## Avvio

### Con il launcher (consigliato)

Fai doppio clic su `ai_start.bat`. Il launcher:

1. verifica che `llama-server.exe`, Node.js e le dipendenze siano presenti
2. ti mostra l'elenco dei modelli: scegli con le frecce e conferma con Invio
3. avvia `llama-server` e attende che il modello sia caricato
4. avvia il backend Node
5. apre il browser su `http://127.0.0.1:3000`

Per fermare tutto, esegui `ai_stop.bat`.

### Senza launcher

Se preferisci avviare i processi a mano, apri due prompt dei comandi.

Nel primo, avvia il modello:

```bat
C:\llama-cpp\llama-server.exe -m C:\llama-cpp\models\qwen2.5-1.5b-instruct-q4_k_m.gguf --host 127.0.0.1 --port 8080 -c 8192 -t 2 -ngl 0 --jinja --reasoning off
```

Nel secondo, avvia l'app:

```bat
cd C:\Mauro\node\djloop
npm start
```

Poi apri `http://127.0.0.1:3000` nel browser.

### Solo la timeline (senza LLM)

Non serve `llama-server`. Il backend parte comunque e l'indicatore in alto mostra `LLM: offline`. Tutte le funzioni di composizione manuale, import ed export MIDI restano disponibili.

## Variabili d'ambiente

Tutte opzionali. Si impostano prima di `npm start`.

| Variabile | Default | Descrizione |
|---|---|---|
| `PORT` | `3000` | Porta del backend |
| `LLM_URL` | `http://127.0.0.1:8080` | Indirizzo di llama-server |
| `LLM_TIMEOUT_MS` | `300000` | Timeout di una richiesta all'LLM |
| `LLM_MAX_TOKENS` | `160` | Token massimi per le risposte brevi |
| `LLM_COMPOSE_TOKENS` | `350` | Token massimi per la composizione |
| `LLM_CONTEXT_CHARS` | `1800` | Dimensione del progetto inviato all'LLM |

Su CPU lente conviene ridurre `LLM_COMPOSE_TOKENS` a 250 e `LLM_CONTEXT_CHARS` a 1000.

## Uso rapido

1. Crea o seleziona una lane. Ogni lane ha uno strumento GM, cambiabile dal menu a tendina.
2. Scrivi una melodia nel campo **Melodia (solfeggio)** e premi **Genera melodia**, oppure scrivi una richiesta nel campo **Richiesta all'LLM** e premi **Componi con LLM**.
3. Ascolta l'anteprima con **Ascolta**, poi trascinala sul timeline.
4. Trascina una clip sulla metà sinistra o destra di un'altra clip della stessa lane per inserirla prima o dopo. Lo spazio successivo si sposta automaticamente.
5. Clic destro su una clip per clonarla, eliminarla o modificare le note.
6. Premi **Play** oppure la barra spaziatrice.

### Scorciatoie

| Tasto | Azione |
|---|---|
| Spazio | Play / Stop |
| Ctrl+Invio nel campo richiesta | Invia la richiesta all'LLM |
| Canc nel piano roll | Elimina la nota selezionata |
| Clic destro su una nota (piano roll) | Elimina la nota |
| Esc | Chiude il menu o l'editor |

## Suggerimenti su strumenti e note

### Scegliere gli strumenti

Ogni lane suona un solo strumento GM. Per un arrangiamento completo conviene creare una lane per ruolo:

- **Base armonica**: Pad (es. *Pad caldo*, gm89), Archi d'ensemble (gm48) o Pianoforte (gm0)
- **Melodia**: Pianoforte acustico (gm0), Lead quadra (gm80) o Flauto (gm73)
- **Basso**: Basso elettrico a dita (gm33) o Basso sintetico 1 (gm38)
- **Contrappunto**: Sax tenore (gm66), Violino (gm40) o Vibrafono (gm11)
- **Ritmo**: Batteria sintetica (gm117) o Woodblock (gm115)

Gli strumenti dai registri estremi (Contrabbasso, Ottavino, Tuba) funzionano bene solo nel loro registro. Se una nota è fuori estensione, il validatore la riporta all'ottava più vicina.

### Scegliere la tonalità

- **A minore** (`A minor`): malinconica, ideale per ambient, downtempo e dance riflessiva.
- **C maggiore** (`C major`): luminosa e neutra, buona per iniziare.
- **D minore** (`D minor`): più cupa, adatta a basse e pad drammatici.
- **G maggiore** (`G major`): calda e piena, buona per sax e archi.

Imposta la tonalità prima di generare: l'LLM e il validatore la usano per scegliere le note.

### Scrivere melodie

Ogni nota è nel formato `NOTA+ALTERAZIONE+OTTAVA:DURATA`:

- Nota: `C D E F G A B`
- Alterazione: `#` per diesis, `b` per bemolle (es. `F#4`, `Bb3`)
- Ottava: `C4` è il do centrale. Il default è 4 se non la scrivi.
- Durata: `w` semibreve, `h` minima, `q` semiminima, `e` croma, `s` semicroma
- Punto: `q.` vale una semiminima e mezza
- Pausa: `R:q`
- Barra: `|` separa le battute, facoltativa

Esempi:

```
C4:q D4:q E4:q F4:q | G4:h E4:h
A3:e C4:e E4:e A4:e G4:q.  E4:e | A4:w
R:q E4:e G4:e B4:q.  A4:e | G4:h R:h
```

Una battuta in 4/4 vale 4 tempi: `q q q q` oppure `h h`, o `h q q`.

### Scrivere accordi

Scrivi una sequenza di accordi separati da spazio, uno per battuta:

```
C Am F G
Am F C G
Dm Bb C A
```

Gli accordi supportati sono maggiore (`C`), minore (`Am`), diminuito (`Bdim`), settima (`G7`), minore settima (`Dm7`) e maggiore settima (`Cmaj7`).

### Ritmi di batteria

Per la batteria con lo strumento *Batteria sintetica*, usa queste altezze:

- Kick: `C2`
- Snare: `D2`
- Hi-hat chiuso: `F#2`
- Hi-hat aperto: `A#2`
- Clap: `E2`

Esempio di battuta dance con kick sui tempi e hi-hat sugli ottavi:

```
C2:q F#2:e C2:q F#2:e | C2:q F#2:e C2:q F#2:e
```

### Richieste efficaci all'LLM

Il modello piccolo risponde meglio a richieste precise:

- Indica sempre il numero di battute: "8 battute" invece di "un po' di musica"
- Indica lo strumento e il ruolo: "basso sotto la melodia", "pad con accordi lunghi"
- Indica la tonalità nel campo apposito, non solo nel testo
- Chiedi una clip alla volta, poi verifica l'ascolto prima di passare alla successiva

Esempi:

- `aggiungi un basso sotto la melodia, 8 battute, note regolari sulla radice`
- `pad ambient con accordi lunghi Am F C G, 8 battute`
- `frase di synth lead sul registro acuto, 4 battute, note brevi`

## Struttura del progetto

| File | Ruolo |
|---|---|
| `backend/server.js` | Avvio del server Express |
| `backend/routes/` | Endpoint REST: musica, progetto, composizione, MIDI, strumenti |
| `backend/services/` | Parser della notazione, validatore, export/import MIDI, client LLM |
| `backend/services/gm.js` | Catalogo dei 128 strumenti General MIDI |
| `public/js/project.js` | Modello dei dati: lane e clip |
| `public/js/transport.js` | Orologio, scheduler e anteprime |
| `public/js/timeline.js` | Timeline, zoom, drag & drop, testina |
| `public/js/pianoRoll.js` | Editor delle note |
| `public/js/instruments.js` | Sintesi nel browser per famiglia di strumento |

## Risoluzione dei problemi

**`ERR_CONNECTION_REFUSED` su `127.0.0.1:3000`**
Il backend non è in esecuzione. Avvialo con `npm start` e leggi l'eventuale errore nel prompt.

**`LLM: offline` nell'intestazione**
`llama-server` non risponde su `127.0.0.1:8080`. Verifica che il launcher abbia caricato il modello, oppure che `LLM_URL` punti all'indirizzo giusto.

**La risposta dell'LLM arriva dopo molto tempo**
È normale su CPU. Riduci `LLM_COMPOSE_TOKENS` o chiedi clip più corte.

**Il MIDI importato non ha le stesse clip**
Le clip sono ricostruite solo se il file è stato esportato da DJ Loop. Un MIDI esterno viene importato con una clip per traccia.

**Nessun suono nel file MIDI esportato in VLC**
VLC richiede un soundfont. Configura FluidSynth con un file `.sf2`, oppure apri il file in una DAW.

## Licenza

Da definire.
