'use strict';
// Ustawienia powłoki Djina (okładka, podpowiedzi) – mały plik JSON w folderze danych.
const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  cover: { show: true }, // okładka z dżinem przy starcie (false – od razu kafelki)
  hints: true,
  role: null, // rola wybrana na pierwszym ekranie (src/shell/role.js); null – jeszcze nie wybrano
  tiles: {}, // tiles[rola][kafelek] = true | false – zmiany względem domyślnych kafelków roli (null = domyślnie)
  pion: 'b', // ostatnio wybrany kwestionariusz: 'b' (pion B) albo 'wf'
  ai: { plans: {}, grok: {}, openrouter: {}, consent: {} } // Centrum AI: plany (auto/darmowy/płatny), Grok, OpenRouter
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
