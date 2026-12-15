'use strict';
// Ustawienia powłoki Djina (intro, dźwięk, podpowiedzi) – mały plik JSON w folderze danych.
const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  intro: { mode: 'full', sound: false }, // full – pełne intro przy każdym starcie, short – skrócone, off – od razu kafelki
  introSeen: 0,
  hints: true,
  pion: 'b' // ostatnio wybrany kwestionariusz: 'b' (pion B) albo 'wf'
};

function merge(a, b) {
  const out = Array.isArray(a) ? [...a] : { ...a };
  for (const [k, v] of Object.entries(b || {})) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && a && typeof a[k] === 'object' ? merge(a[k], v) : v;
  }
  return out;
}

class DjinStore {
  constructor(dir) {
    this.file = path.join(dir, 'djin.json');
    let data = {};
    try { data = JSON.parse(fs.readFileSync(this.file, 'utf8')); } catch (_) { /* pierwszy start */ }
    this.data = merge(JSON.parse(JSON.stringify(DEFAULTS)), data);
  }

  update(patch) {
    this.data = merge(this.data, patch || {});
    fs.mkdirSync(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    fs.renameSync(tmp, this.file);
    return this.data;
  }
}

module.exports = { DjinStore, DEFAULTS };
