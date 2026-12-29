'use strict';
// Usuwanie zbiorcze oraz Zapisz / Odczytaj na komputerze: dane modułów w pamięci (magazyny modułów), skany, szablony i kopie na dysku.
// Logika (co usunąć, co wczytać) – src/shell/zbior.js, szyfrowanie – src/shell/skarbiec.js. Odszyfrowane dane nie trafiają do okna.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const ZBIOR = require('../shell/zbior');
const SKARBIEC = require('../shell/skarbiec');
const CAT = require('../modules/ipet/renderer/lib/catalog');

const KSZOF = ['kszof-b', 'kszof-wf'];
const MAIN = new Set(['asystent-ipet-dane.json', 'kszof-b-dane.json', 'kszof-wf-dane.json', 'wzory-dane.json']);
const SKIP = new Set(['skany', 'moje-wzory']);
const title = (t) => (CAT.byId(t) ? CAT.byId(t).short : t);

// o: { dirs: { ipet, 'kszof-b', 'kszof-wf', wzory } – foldery danych, stores: () => { id: magazyn }, flush, reset, askSave, askOpen, version }
module.exports = function daneHost(o) {
  const stores = () => { const s = o.stores(); for (const id of ['ipet', ...KSZOF, 'wzory']) if (!s[id]) throw new Error('Jeden z modułów nie uruchomił się – uruchom Djina ponownie.'); return s; };
  const dane = () => Object.fromEntries(Object.entries(stores()).map(([id, s]) => [id, s.data]));
  const saveAll = () => { for (const s of Object.values(stores())) s.save(); };
  const scans = path.join(o.dirs.ipet, 'skany'), templates = path.join(o.dirs.wzory, 'moje-wzory');

  // kopie automatyczne modułów i pozostałości po starszych wersjach: [{ id modułu, plik }]
  function backups() {
    const out = [];
    const walk = (id, dir) => {
      let list = []; try { list = fs.readdirSync(dir, { withFileTypes: true }); } catch (_) { return; }
      for (const e of list) {
        const f = path.join(dir, e.name);
        if (e.isDirectory()) { if (!SKIP.has(e.name)) walk(id, f); } else if (!(dir === o.dirs[id] && MAIN.has(e.name)) && /\.(json|bak|tmp)$|uszkodzony/i.test(e.name)) out.push({ id, file: f });
      }
    };
    for (const id of Object.keys(o.dirs)) walk(id, o.dirs[id]);
    return out;
  }
  const rel = (b) => `${b.id}/${path.relative(o.dirs[b.id], b.file).split(path.sep).join('/')}`;
  const isCopy = (b) => !/\.(bak|tmp)$/i.test(b.file) && !/konta/i.test(path.basename(b.file)); // .bak to poprzedni zapis – oczyszcza się sam

  function list() {
    const L = ZBIOR.listAll(dane(), title);
    L.kopie = backups().filter(isCopy).map((b) => { const st = fs.statSync(b.file); return { id: rel(b), name: path.basename(b.file), what: `${Math.max(1, Math.round(st.size / 1024))} KB`, date: st.mtime.toISOString().slice(0, 10) }; }).sort((a, b) => b.date.localeCompare(a.date));
    return L;
  }
  function preview(sel) {
    const P = ZBIOR.preview(dane(), sel); const want = new Set(sel.kopie || []);
    P.counts.kopie = backups().filter((b) => want.has(rel(b))).length;
    return P;
  }

  async function remove(sel) {
    await o.flush(); await o.reset(); // otwarty dokument nie może zapisać się ponownie po usunięciu
    const D = dane(), want = new Set(sel.kopie || []), failed = [];
    const rm = (f) => { try { fs.rmSync(f, { recursive: true, force: true }); } catch (_) { failed.push(path.basename(f)); } };
    const copies = backups().filter(isCopy), allCopies = want.size > 0 && copies.every((b) => want.has(rel(b)));
    const R = ZBIOR.remove(D, sel);
    saveAll();
    // dopiero teraz: zapis ocen sam tworzy kopię dnia, jeśli jej nie ma
    backups().filter((b) => (allCopies ? isCopy(b) : want.has(rel(b)))).forEach((b) => rm(b.file));
    for (const id of R.scanDirs) rm(path.join(scans, path.basename(id)));
    for (const f of R.files) rm(path.join(templates, path.basename(f)));
    // skany, do których nic już nie prowadzi
    try { for (const d of fs.readdirSync(scans)) if (!D.ipet.students[d]) rm(path.join(scans, d)); } catch (_) { /* brak skanów */ }
    // te same osoby i dokumenty znikają z kopii automatycznych (także z .bak zapisanego przed chwilą)
    let unread = 0;
    for (const b of backups()) {
      let d; try { d = JSON.parse(fs.readFileSync(b.file, 'utf8').replace(/^\uFEFF/, '')); } catch (_) { unread++; continue; }
      try { if (ZBIOR.strip({ [b.id]: d }, R.X)) fs.writeFileSync(b.file, JSON.stringify(d)); } catch (_) { failed.push(path.basename(b.file)); }
    }
    return { counts: { ...R.counts, kopie: want.size }, failed, unread };
  }

  // ─────────── Zapisz / Odczytaj ───────────
  async function exportFile(password) {
    const st = SKARBIEC.passwordStrength(password); if (!st.ok) throw new Error(st.reason);
    await o.flush();
    const target = await o.askSave(`Djin – dane ${new Date().toLocaleDateString('sv')}.djin`); if (!target) return null;
    const data = ZBIOR.collect(dane()), payload = { app: o.version, created: new Date().toISOString(), data, scans: {}, templates: {} };
    for (const s of Object.values(data.ipet.students)) for (const sc of s.scans || []) { try { payload.scans[`${s.id}/${sc.id}`] = fs.readFileSync(path.join(scans, path.basename(s.id), path.basename(sc.id))).toString('base64'); } catch (_) { /* brak pliku skanu */ } }
    for (const t of data.wzory.myTemplates) { try { payload.templates[t.file] = fs.readFileSync(path.join(templates, path.basename(t.file))).toString('base64'); } catch (_) { /* brak pliku szablonu */ } }
    const buf = Buffer.from(await SKARBIEC.seal(payload, password));
    // najpierw plik obok – przerwany zapis nie psuje wcześniejszej kopii
    const tmp = `${target}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    try { fs.writeFileSync(tmp, buf); fs.renameSync(tmp, target); } catch (e) { try { fs.unlinkSync(tmp); } catch (_) { /* nie powstał */ } throw new Error(`Nie udało się zapisać pliku: ${e.code || e.message}`); }
    return { name: path.basename(target), size: buf.length, uczniowie: ZBIOR.contents(payload, {}).people.length };
  }

  const pending = new Map(); // token → { buf, payload } – odszyfrowane dane zostają tutaj
  async function pick() {
    const file = await o.askOpen(); if (!file) return null;
    const buf = new Uint8Array(fs.readFileSync(file)); SKARBIEC.inspect(buf);
    pending.clear(); const token = crypto.randomUUID(); pending.set(token, { buf });
    return { token, name: path.basename(file) };
  }
  const get = (token) => { const v = pending.get(token); if (!v) throw new Error('Wybierz plik jeszcze raz.'); return v; };
  async function open(token, password) {
    const v = get(token); v.payload = await SKARBIEC.unseal(v.buf, password); v.buf = null;
    return ZBIOR.contents(v.payload, dane());
  }
  async function apply(token, sel) {
    const v = get(token); if (!v.payload) throw new Error('Najpierw podaj hasło.');
    await o.flush(); await o.reset();
    const R = ZBIOR.merge(dane(), v.payload, sel || {}, { newId: () => crypto.randomUUID() });
    const put = (dir, name, b64) => { fs.mkdirSync(dir, { recursive: true }); fs.writeFileSync(path.join(dir, path.basename(name)), Buffer.from(b64, 'base64')); };
    for (const [k, b] of Object.entries(R.scans)) { const [id, f] = k.split('/'); put(path.join(scans, path.basename(id)), f, b); }
    for (const [f, b] of Object.entries(R.files)) put(templates, f, b);
    saveAll(); pending.delete(token);
    return R.counts;
  }
  return { list, preview, remove, exportFile, pick, open, apply, cancel: (token) => pending.delete(token) };
};
