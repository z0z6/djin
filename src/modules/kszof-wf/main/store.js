'use strict';
// Prosty, trwały magazyn danych w pliku JSON (zapis atomowy).
const fs = require('fs');
const path = require('path');
const { LIBRARY, RECOMMENDATIONS } = require('../renderer/lib/bank.js');
const MODES = ['none', 'local', 'codex', 'gemini', 'claude-code', 'api'];

const DEFAULT_SETTINGS = {
  profile: {
    name: '',
    title: 'nauczyciel wychowania fizycznego',
    institution: '', // nagłówek dokumentu (nazwa i adres szkoły, każda linia osobno)
    city: ''
  },
  ai: {
    // 'none' – Bez AI | 'local' – model lokalny (Ollama) | 'codex' | 'gemini' | 'claude-code' – konta | 'api' – klucz API
    provider: 'none',
    order: ['codex', 'gemini', 'claude-code'], // kolejność kont przy przełączaniu po wyczerpaniu limitu
    fallback: true,
    connected: {}, // id konta -> true, gdy zalogowane
    consent: {}, // id konta -> data zgody na instalację i logowanie
    paths: {}, // id konta -> ścieżka wskazana ręcznie
    plans: {}, // id konta -> 'auto' | 'free' | 'paid' (ręczne ustawienie planu)
    detected: {}, // id konta -> { tier: 'free' | 'paid', plan } – plan wykryty z programu
    paidModels: true, // na płatnym planie korzystaj z wybranych mocniejszych modeli
    model: 'sonnet', // Claude Code
    codexModel: '', // ChatGPT – puste = domyślny model konta
    geminiModel: '', // Gemini – puste = domyślny model konta
    apiModel: 'claude-sonnet-5-5',
    claudePath: '',
    // model lokalny: engine 'auto' | 'ollama' | 'lmstudio'; model – nazwa w Ollama; lmsModel – klucz modelu w LM Studio
    local: { engine: 'auto', url: 'http://127.0.0.1:11434', model: '', lmsUrl: 'http://127.0.0.1:1234', lmsModel: '', ctx: 16384 }
  },
  // Wygląd dokumentu
  template: {
    header: '', // puste = dane ośrodka z profilu
    signature: '', // puste = imię, nazwisko i funkcja z profilu (gdy w ocenie nie wpisano zespołu)
    footnote: '',
    defaultRefStyle: 'imie',
    defaultDocType: 'ocena',
    numberSections: true,
    ppCodes: false, // oznaczenia wymagań podstawy programowej (WF.1…) w wynikach badania
    font: 'Times New Roman',
    fontSize: 12,
    lineSpacing: 1.5,
    marginCm: 2.5,
    justify: true,
    firstLineIndent: true
  },
  // Szkoły (arkusze): I–III, IV–VIII, SPdP
  presets: require('./presets-default').PRESETS,
  recommendations: null, // null = domyślny bank zaleceń
  generator: { length: 'normal', dash: true }, // generator ocen opisowych: długość i „– ” na początku
  ui: { theme: 'system', accent: 'boisko' }
};

const DATA_VERSION = 1;

const DEFAULT_DATA = {
  version: DATA_VERSION,
  settings: DEFAULT_SETTINGS,
  opinions: [], // oceny uczniów
  people: [], // kartoteka uczniów zaimportowana z pliku (np. z Vulcana)
  library: null // null = jeszcze nie zmieniano; wczytywany jest bank domyślny
};

function deepMerge(base, extra) {
  if (Array.isArray(base)) return Array.isArray(extra) ? extra : base;
  if (base && typeof base === 'object') {
    const out = { ...base };
    if (extra && typeof extra === 'object' && !Array.isArray(extra)) {
      for (const k of Object.keys(extra)) {
        out[k] = k in base ? deepMerge(base[k], extra[k]) : extra[k];
      }
    }
    return out;
  }
  return extra === undefined ? base : extra;
}

// Uzupełnia dane zapisane przez starsze wersje aplikacji.
function migrate(data) {
  if (!MODES.includes(data.settings.ai.provider)) data.settings.ai.provider = 'none';
  data.version = DATA_VERSION;
  return data;
}

// ── trwały zapis (Windows: antywirus, indeksowanie i OneDrive potrafią na chwilę zablokować plik) ──
const RETRY_CODES = new Set(['EPERM', 'EBUSY', 'EACCES', 'EEXIST', 'ENOTEMPTY', 'EAGAIN']);
const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const KEEP_DAILY = 14;

// Zapis: plik tymczasowy + fsync, potem podmiana z ponawianiem; gdy podmiana się nie uda – nadpisanie w miejscu.
function writeFileDurable(file, text, fsx = fs) {
  const tmp = `${file}.${process.pid}.tmp`;
  const fd = fsx.openSync(tmp, 'w');
  try { fsx.writeSync(fd, text, null, 'utf8'); fsx.fsyncSync(fd); } finally { fsx.closeSync(fd); }
  let lastErr = null;
  for (let i = 0; i < 10; i++) {
    try { fsx.renameSync(tmp, file); return; } catch (e) { lastErr = e; if (!RETRY_CODES.has(e.code)) break; sleepSync(20 * (i + 1)); }
  }
  try {
    fsx.copyFileSync(tmp, file);
    try { fsx.unlinkSync(tmp); } catch (_) { /* zostanie posprzątany przy kolejnym zapisie */ }
  } catch (e) {
    try { fsx.unlinkSync(tmp); } catch (_) { /* ignore */ }
    const err = new Error(`Nie udało się zapisać danych (${(lastErr || e).code || (lastErr || e).message}). Folder: ${path.dirname(file)}. Sprawdź, czy folder nie jest tylko do odczytu albo blokowany przez program antywirusowy lub OneDrive.`);
    err.code = (lastErr || e).code;
    throw err;
  }
}

const isData = (d) => d && typeof d === 'object' && !Array.isArray(d) && (Array.isArray(d.opinions) || d.settings);
function readJson(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^﻿/, '');
  const d = JSON.parse(text);
  if (!isData(d)) throw new Error('To nie jest plik danych KSzOF-WF.');
  return d;
}

class Store {
  constructor(dir) {
    this.dir = dir;
    fs.mkdirSync(dir, { recursive: true });
    this.file = path.join(dir, 'kszof-wf-dane.json');
    this.backupDir = path.join(dir, 'kopie');
    this.restoredFrom = null; // ustawiane, gdy dane odczytano z kopii (plik główny uszkodzony)
    this.data = this._load();
    this.listeners = new Set();
  }

  // Kopie: <plik>.bak (poprzedni zapis) i kopie/kszof-wf-dane-RRRR-MM-DD.json (dzienne, 14 ostatnich)
  _candidates() {
    const list = [this.file + '.bak'];
    try { list.push(...fs.readdirSync(this.backupDir).filter((f) => f.endsWith('.json')).sort().reverse().map((f) => path.join(this.backupDir, f))); } catch (_) { /* brak kopii */ }
    return list;
  }

  _load() {
    const fresh = () => JSON.parse(JSON.stringify(DEFAULT_DATA));
    if (!fs.existsSync(this.file)) {
      // brak pliku głównego, ale są kopie (np. przerwany zapis) – odtwórz
      for (const f of this._candidates()) {
        try { const d = readJson(f); this.restoredFrom = f; return migrate(deepMerge(fresh(), d)); } catch (_) { /* następna */ }
      }
      return fresh();
    }
    try {
      return migrate(deepMerge(fresh(), readJson(this.file)));
    } catch (e) {
      try { fs.copyFileSync(this.file, this.file + '.uszkodzony-' + Date.now()); } catch (_) { /* ignore */ }
      for (const f of this._candidates()) {
        try { const d = readJson(f); this.restoredFrom = f; return migrate(deepMerge(fresh(), d)); } catch (_) { /* następna */ }
      }
      this.restoredFrom = 'brak kopii';
      return fresh();
    }
  }

  _dailyBackup() {
    try {
      if (!fs.existsSync(this.file)) return;
      const day = new Date().toISOString().slice(0, 10);
      const target = path.join(this.backupDir, `kszof-wf-dane-${day}.json`);
      if (fs.existsSync(target)) return;
      fs.mkdirSync(this.backupDir, { recursive: true });
      fs.copyFileSync(this.file, target);
      const old = fs.readdirSync(this.backupDir).filter((f) => /^kszof-wf-dane-\d{4}-\d{2}-\d{2}\.json$/.test(f)).sort();
      for (const f of old.slice(0, Math.max(0, old.length - KEEP_DAILY))) fs.unlinkSync(path.join(this.backupDir, f));
    } catch (_) { /* kopia dzienna nie może blokować zapisu */ }
  }

  save() {
    const text = JSON.stringify(this.data, null, 2);
    this._dailyBackup();
    if (fs.existsSync(this.file)) { try { fs.copyFileSync(this.file, this.file + '.bak'); } catch (_) { /* ignore */ } }
    writeFileDurable(this.file, text);
    for (const fn of this.listeners) { try { fn(); } catch (_) { /* ignore */ } }
  }

  // Kopia zapasowa całości (do pliku wskazanego przez użytkownika)
  exportText() { return JSON.stringify({ ...this.data, exportedAt: new Date().toISOString(), app: 'KSzOF-WF' }, null, 2); }

  // Odtworzenie z kopii: bieżące dane trafiają najpierw do kopie/przed-odtworzeniem-….json
  restoreFromText(text) {
    let d;
    try { d = JSON.parse(String(text || '').replace(/^﻿/, '')); } catch (_) { throw new Error('Plik kopii jest uszkodzony albo to nie jest plik JSON.'); }
    if (!isData(d)) throw new Error('To nie jest kopia danych KSzOF-WF.');
    fs.mkdirSync(this.backupDir, { recursive: true });
    if (fs.existsSync(this.file)) fs.copyFileSync(this.file, path.join(this.backupDir, `przed-odtworzeniem-${new Date().toISOString().replace(/[:.]/g, '-')}.json`));
    delete d.exportedAt; delete d.app;
    this.data = migrate(deepMerge(JSON.parse(JSON.stringify(DEFAULT_DATA)), d));
    this.save();
    return { opinions: this.data.opinions.length, people: (this.data.people || []).length };
  }

  onChange(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }

  get settings() { return this.data.settings; }

  updateSettings(patch) {
    this.data.settings = deepMerge(this.data.settings, patch);
    this.save();
    return this.data.settings;
  }

  get library() {
    if (!Array.isArray(this.data.library)) this.data.library = JSON.parse(JSON.stringify(LIBRARY));
    return this.data.library;
  }

  setLibrary(lib) { this.data.library = lib; this.save(); return this.data.library; }
  resetLibrary() { this.data.library = JSON.parse(JSON.stringify(LIBRARY)); this.save(); return this.data.library; }

  get recommendations() { return this.data.settings.recommendations || RECOMMENDATIONS; }

  // Dodaje lub aktualizuje osoby w kartotece (klucz: PESEL albo nazwisko + imię + data urodzenia).
  mergePeople(list) {
    const key = (p) => (p.pesel ? 'p:' + p.pesel : `n:${p.lastName}|${p.firstName}|${p.birthDate}`.toLowerCase());
    const map = new Map(this.data.people.map((p) => [key(p), p]));
    let added = 0, updated = 0;
    for (const p of list) {
      const k = key(p);
      if (map.has(k)) { Object.assign(map.get(k), p, { id: map.get(k).id }); updated++; } else { map.set(k, p); this.data.people.push(p); added++; }
    }
    this.data.people.sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'pl'));
    this.save();
    return { added, updated, total: this.data.people.length };
  }

  clearPeople() { this.data.people = []; this.save(); }

  opinion(id) { return this.data.opinions.find((o) => o.id === id) || null; }

  saveOpinion(op) {
    op.updatedAt = new Date().toISOString();
    const i = this.data.opinions.findIndex((o) => o.id === op.id);
    if (i >= 0) this.data.opinions[i] = op; else this.data.opinions.unshift(op);
    this.save();
    return op;
  }

  removeOpinion(id) {
    this.data.opinions = this.data.opinions.filter((o) => o.id !== id);
    this.save();
  }
}

// Wersje 1.1–1.2 miały konta użytkowników (konta.json + uzytkownicy/<id>/). Od 1.3 jedna aplikacja = jeden użytkownik:
// dane wszystkich kont trafiają do jednego pliku; folder uzytkownicy/ zostaje jako archiwum, konta.json → konta-archiwum.json.
function consolidateAccounts(dir) {
  const { mergeData, orderUsers, safeId } = require('../renderer/lib/merge-data.js');
  const konta = path.join(dir, 'konta.json');
  if (!fs.existsSync(konta)) return null;
  let index = { users: [] };
  try { index = JSON.parse(fs.readFileSync(konta, 'utf8')); } catch (_) { /* uszkodzona lista kont */ }
  const users = orderUsers(index);
  const dirOf = (id) => path.join(dir, 'uzytkownicy', safeId(id));
  const sources = [];
  for (const u of users) { try { sources.push(readJson(path.join(dirOf(u.id), 'kszof-wf-dane.json'))); } catch (_) { /* konto bez danych */ } }
  const rootFile = path.join(dir, 'kszof-wf-dane.json');
  let root = null;
  try { root = readJson(rootFile); } catch (_) { /* brak danych sprzed kont */ }
  if (root) fs.copyFileSync(rootFile, path.join(dir, 'kszof-wf-dane.przed-scaleniem-kont.json'));
  let merged = null;
  if (sources.length || root) {
    merged = mergeData([...sources, ...(root ? [root] : [])]);
    writeFileDurable(rootFile, JSON.stringify(merged, null, 2));
  }
  const key = path.join(dir, 'klucz.bin');
  if (!fs.existsSync(key)) for (const u of users) { const k = path.join(dirOf(u.id), 'klucz.bin'); if (fs.existsSync(k)) { fs.copyFileSync(k, key); break; } }
  fs.renameSync(konta, path.join(dir, 'konta-archiwum.json'));
  return { users: users.length, opinions: merged ? merged.opinions.length : 0 };
}

module.exports = { Store, consolidateAccounts, DEFAULT_SETTINGS, DATA_VERSION, migrate, writeFileDurable, deepMerge, DEFAULT_DATA };
