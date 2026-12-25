// C:\dj-loop\public\js\padGrid.js
// Griglia 4x4 di pad: mouse, tastiera, drag-and-drop di file audio, salvataggio nomi.

// Mappatura tastiera per riga: 1-4 / Q-R / A-F / Z-V (modificabile qui)
export const KEYMAP = ['1','2','3','4','q','w','e','r','a','s','d','f','z','x','c','v'];
const STORAGE_KEY = 'djloop.pads.v1';

export function initPads(container, engine) {
  container.innerHTML = '';
  const pads = [];

  for (let i = 0; i < 16; i++) {
    const el = document.createElement('button');
    el.className = 'pad';
    el.innerHTML = `
      <span class="key">${KEYMAP[i].toUpperCase()}</span>
      <span class="name">${engine.padMeta[i].name}</span>`;

    el.addEventListener('pointerdown', () => {
      engine.pressPad(i);
      flash(el);
    });

    el.addEventListener('dragover', (e) => {
      e.preventDefault();
      el.classList.add('over');
    });
    el.addEventListener('dragleave', () => el.classList.remove('over'));
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      el.classList.remove('over');
      const file = e.dataTransfer.files[0];
      if (file) loadFile(engine, i, file, el);
    });

    container.appendChild(el);
    pads.push(el);
  }

  window.addEventListener('keydown', (e) => {
    if (e.repeat) return;
    if (e.target.matches('textarea, input')) return; // non interferire con la scrittura
    const idx = KEYMAP.indexOf(e.key.toLowerCase());
    if (idx >= 0) {
      e.preventDefault();
      engine.pressPad(idx);
      flash(pads[idx]);
    }
  });

  return pads;
}

function flash(el) {
  el.classList.add('active');
  setTimeout(() => el.classList.remove('active'), 120);
}

export async function loadFile(engine, i, file, el) {
  engine.ensureContext();
  const arr = await file.arrayBuffer();
  engine.padBuffers[i] = await engine.ctx.decodeAudioData(arr);
  engine.padMeta[i].name = file.name.replace(/\.[^.]+$/, '').slice(0, 18);
  el.querySelector('.name').textContent = engine.padMeta[i].name;
}

/** Salva nome, volume e pitch dei pad (i buffer audio non vengono salvati). */
export function savePads(engine) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(engine.padMeta));
}

export function loadPadConfig(engine, pads) {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return false;
  try {
    const meta = JSON.parse(raw);
    meta.forEach((m, i) => {
      if (!engine.padMeta[i] || !m) return;
      engine.padMeta[i] = { ...engine.padMeta[i], ...m };
      pads[i].querySelector('.name').textContent = engine.padMeta[i].name;
    });
    return true;
  } catch {
    return false;
  }
}