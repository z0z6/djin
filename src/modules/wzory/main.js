'use strict';
// Moduł „Wzory” Djina (proces główny): biblioteka wzorów MEN/ORE/kuratoriów, własne wzory DOCX
// i dokumenty źródłowe. Zapytania AI idą przez Asystenta IPET (ten sam strażnik prywatności
// i dziennik wysyłek) – wcześniej sprawdza je też strażnik Wzorów z danymi wybranego ucznia.
const { dialog, shell, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const guard = require('./main/guard');
const { analyzeDocx, fillDocx, docxText } = require('./main/docx-fields');

const DEFAULT = { version: 1, settings: { szkola: '', dyrektor: '', miejscowosc: '', rokSzkolny: '', autor: '' }, myTemplates: [], drafts: [], students: [] };

class WzoryStore {
  constructor(dir) {
    this.dir = dir;
    this.file = path.join(dir, 'wzory-dane.json');
    try { this.data = { ...JSON.parse(JSON.stringify(DEFAULT)), ...JSON.parse(fs.readFileSync(this.file, 'utf8')) }; } catch (_) { this.data = JSON.parse(JSON.stringify(DEFAULT)); }
  }
  save() {
    fs.mkdirSync(this.dir, { recursive: true });
    const tmp = this.file + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(this.data, null, 2));
    try { fs.copyFileSync(this.file, this.file + '.bak'); } catch (_) { /* pierwszy zapis */ }
    fs.renameSync(tmp, this.file);
  }
  get templatesDir() { return path.join(this.dir, 'moje-wzory'); }
}

const safeName = (s) => String(s || 'dokument').replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 120);
const uid = () => Date.now().toString(36) + crypto.randomBytes(3).toString('hex');

function setup(ctx) {
  const store = new WzoryStore(ctx.dataDir);
  const wc = ctx.view.webContents;
  const win = () => ctx.getWindow();
  let lastDir = null;

  const handle = (ch, fn) => wc.ipc.handle(ch, async (_e, ...args) => {
    try { return { ok: true, data: await fn(...args) }; } catch (err) { return { ok: false, error: err.message || String(err) }; }
  });

  async function saveBuffer(name, buffer, ext = 'docx') {
    if (process.env.DJIN_EXPORT_DIR) {
      fs.mkdirSync(process.env.DJIN_EXPORT_DIR, { recursive: true });
      const p = path.join(process.env.DJIN_EXPORT_DIR, safeName(name).replace(/\.(docx|pdf)$/i, '') + '.' + ext);
      fs.writeFileSync(p, buffer);
      return { path: p };
    }
    const r = await dialog.showSaveDialog(win(), {
      title: 'Zapisz dokument', defaultPath: path.join(lastDir || require('electron').app.getPath('documents'), safeName(name).replace(/\.(docx|pdf)$/i, '') + '.' + ext),
      filters: [ext === 'pdf' ? { name: 'Dokument PDF', extensions: ['pdf'] } : { name: 'Dokument Word', extensions: ['docx'] }]
    });
    if (r.canceled || !r.filePath) return null;
    try { fs.writeFileSync(r.filePath, buffer); } catch (e) {
      if (e.code === 'EBUSY' || e.code === 'EPERM') throw new Error('Nie można zapisać pliku – zamknij go w innym programie i spróbuj ponownie.');
      throw e;
    }
    lastDir = path.dirname(r.filePath);
    return { path: r.filePath };
  }

  handle('app:info', () => ({ platform: process.platform, dataDir: ctx.dataDir }));
  handle('state:get', () => ({ settings: store.data.settings, myTemplates: store.data.myTemplates, drafts: store.data.drafts.map(({ id, title, studentName, templateId, kind, updatedAt }) => ({ id, title, studentName, templateId, kind, updatedAt })), students: store.data.students }));
  handle('settings:set', (patch) => { store.data.settings = { ...store.data.settings, ...(patch || {}) }; store.save(); return store.data.settings; });

  // uczniowie: z modułów Djina + wpisani ręcznie w Wzorach
  handle('students:pool', async () => {
    const pool = await ctx.studentsPool();
    return [...store.data.students.map((s) => ({ ...s, source: 'Wzory' })), ...pool];
  });
  handle('student:docs', (personal) => ctx.pupilDocs(personal)); // IPET, WOPFU i oceny KSzOF ucznia, które już są w Djinie
  handle('student:save', (s) => {
    if (!s || !s.personal || !(s.personal.imie || s.personal.nazwisko)) throw new Error('Podaj imię i nazwisko ucznia.');
    const st = { key: s.key || 'wzory:' + uid(), personal: { ...s.personal } };
    store.data.students = [st, ...store.data.students.filter((x) => x.key !== st.key)];
    store.save();
    return st;
  });

  // uczniowie z dokumentów (okno odczytało je lokalnie) → Asystent IPET + kartoteki KSzOF
  handle('students:import', async (list) => {
    const r = await ctx.importStudents(list, store.data.students);
    // wpisani wcześniej ręcznie w Wzorach są teraz w Asystencie IPET – zostaje jeden wpis
    const moved = r.moved || {};
    if (Object.keys(moved).length) {
      store.data.students = store.data.students.filter((x) => !moved[x.key]);
      for (const d of store.data.drafts) if (moved[d.studentKey]) d.studentKey = moved[d.studentKey];
      store.save();
    }
    return { added: r.added, updated: r.updated, keys: r.keys };
  });

  // dokumenty robocze (wypełnione wzory i dokumenty ze źródeł)
  handle('draft:save', (d) => {
    if (!d) throw new Error('Brak dokumentu.');
    const item = { ...d, id: d.id || uid(), updatedAt: new Date().toISOString() };
    store.data.drafts = [item, ...store.data.drafts.filter((x) => x.id !== item.id)].slice(0, 200);
    store.save();
    return item;
  });
  handle('draft:get', (id) => store.data.drafts.find((x) => x.id === id) || null);
  handle('draft:delete', (id) => { store.data.drafts = store.data.drafts.filter((x) => x.id !== id); store.save(); return true; });

  // wybór pliku: wzór (DOCX / PDF / obraz) albo dokument źródłowy
  handle('file:pick', async (kind) => {
    const filters = kind === 'template'
      ? [{ name: 'Wzór (Word, PDF, skan)', extensions: ['docx', 'pdf', 'jpg', 'jpeg', 'png'] }]
      : [{ name: 'Dokumenty (PDF, Word, skan, tekst)', extensions: ['pdf', 'docx', 'jpg', 'jpeg', 'png', 'txt'] }];
    const r = await dialog.showOpenDialog(win(), { title: kind === 'template' ? 'Wybierz wzór dokumentu' : 'Wybierz dokumenty źródłowe', filters, properties: kind === 'template' ? ['openFile'] : ['openFile', 'multiSelections'] });
    if (r.canceled || !r.filePaths.length) return [];
    return r.filePaths.map((p) => ({ name: path.basename(p), ext: path.extname(p).slice(1).toLowerCase(), base64: fs.readFileSync(p).toString('base64') }));
  });

  // własny wzór DOCX: pola, zapis do biblioteki, wypełnienie
  const tplBuffer = (t) => (t.id ? fs.readFileSync(path.join(store.templatesDir, path.basename(t.file))) : Buffer.from(t.base64, 'base64'));
  handle('docx:analyze', async (src) => analyzeDocx(src.id ? tplBuffer(store.data.myTemplates.find((x) => x.id === src.id) || {}) : Buffer.from(src.base64, 'base64')));
  handle('docx:text', async (base64) => docxText(Buffer.from(base64, 'base64')));
  // kind: 'szablon' – szablon z edytora (scope, tables); id – poprawiany szablon (nowy plik, stary usuwany po zapisie)
  handle('template:saveOwn', async ({ id: cur, name, base64, fields, kind, scope, tables }) => {
    fs.mkdirSync(store.templatesDir, { recursive: true });
    const old = cur ? store.data.myTemplates.find((x) => x.id === cur) : null;
    const id = old ? old.id : uid();
    const file = old ? `${id}-${uid()}.docx` : id + '.docx';
    fs.writeFileSync(path.join(store.templatesDir, file), Buffer.from(base64, 'base64'));
    const t = { id, name: name || 'Mój wzór', file, fields: fields || [], createdAt: old ? old.createdAt : new Date().toISOString() };
    if (kind) Object.assign(t, { kind, scope: scope || 'participant', tables: tables || [] });
    store.data.myTemplates = [t, ...store.data.myTemplates.filter((x) => x.id !== id)];
    store.save();
    if (old && old.file !== file) { try { fs.unlinkSync(path.join(store.templatesDir, path.basename(old.file))); } catch (_) { /* brak pliku */ } }
    return t;
  });
  handle('template:file', (id) => {
    const t = store.data.myTemplates.find((x) => x.id === id);
    if (!t) throw new Error('Nie znaleziono szablonu – mógł zostać usunięty.');
    try { return tplBuffer(t).toString('base64'); } catch (_) { throw new Error(`Brakuje pliku szablonu „${t.name}” w folderze danych.`); }
  });
  handle('template:deleteOwn', (id) => {
    const t = store.data.myTemplates.find((x) => x.id === id);
    if (t) { try { fs.unlinkSync(path.join(store.templatesDir, path.basename(t.file))); } catch (_) { /* brak pliku */ } }
    store.data.myTemplates = store.data.myTemplates.filter((x) => x.id !== id);
    store.save();
    return true;
  });
  handle('docx:fill', async ({ source, values, name }) => {
    const buf = source.id ? tplBuffer(store.data.myTemplates.find((x) => x.id === source.id) || {}) : Buffer.from(source.base64, 'base64');
    return saveBuffer(name, await fillDocx(buf, values || {}));
  });
  // PDF z podglądu szablonu: ukryte okno bez skryptów i bez sieci
  handle('file:savePdf', async ({ name, html }) => {
    const tmp = path.join(require('electron').app.getPath('temp'), `djin-${uid()}.html`);
    const w = new BrowserWindow({ show: false, webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: false, partition: 'djin-druk' } });
    try {
      fs.writeFileSync(tmp, html, { mode: 0o600 });
      w.webContents.session.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(file|data):/i.test(d.url) }));
      await w.loadFile(tmp);
      return await saveBuffer(name, await w.webContents.printToPDF({ preferCSSPageSize: true, printBackground: true }), 'pdf');
    } finally {
      if (!w.isDestroyed()) w.destroy();
      try { fs.unlinkSync(tmp); } catch (_) { /* już usunięty */ }
    }
  });
  // Komplet dokumentów: jeden folder, osobny podfolder dla każdego ucznia. files: [{ folder, name, base64 } | { folder, name, source: { id }, values }]
  handle('files:saveAll', async ({ files }) => {
    if (!Array.isArray(files) || !files.length) throw new Error('Zaznacz co najmniej jeden dokument i ucznia.');
    let base = process.env.DJIN_EXPORT_DIR;
    if (!base) {
      const r = await dialog.showOpenDialog(win(), { title: 'Gdzie zapisać komplet dokumentów?', buttonLabel: 'Zapisz tutaj', defaultPath: lastDir || require('electron').app.getPath('documents'), properties: ['openDirectory', 'createDirectory'] });
      if (r.canceled || !r.filePaths[0]) return null;
      base = lastDir = r.filePaths[0];
    }
    const d = new Date(); const dir = path.join(base, `Dokumenty ${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
    let saved = 0; const errors = [];
    for (const f of files) {
      try {
        const buf = f.source ? await fillDocx(tplBuffer(store.data.myTemplates.find((x) => x.id === f.source.id) || {}), f.values || {}) : Buffer.from(f.base64, 'base64');
        const sub = path.join(dir, safeName(f.folder)); fs.mkdirSync(sub, { recursive: true });
        fs.writeFileSync(path.join(sub, safeName(f.name).replace(/\.docx$/i, '') + '.docx'), buf); saved++;
      } catch (e) { errors.push(`${f.folder} – ${f.name}: ${e.code === 'EBUSY' || e.code === 'EPERM' ? 'plik jest otwarty w Wordzie' : e.message}`); }
    }
    return { path: dir, saved, errors };
  });
  handle('file:save', async ({ name, base64 }) => saveBuffer(name, Buffer.from(base64, 'base64')));

  // AI: strażnik z danymi ucznia → Asystent IPET (konto AI, strażnik wszystkich uczniów, dziennik wysyłek)
  handle('ai:run', async (req, student) => {
    guard.check(`${req.system}\n${req.prompt}`, student, store.data.settings);
    return ctx.invoke('ipet', 'ai:run', { task: 'wzory:' + (req.task || 'dokument'), system: req.system, prompt: req.prompt, webSearch: false });
  });
  handle('ai:status', async () => {
    try {
      const st = await ctx.invoke('ipet', 'state:get');
      const ai = st.settings.ai;
      const ok = ai.provider === 'api' ? st.hasApiKey : !!(ai.connected || {})[ai.provider];
      return { ok, provider: ai.provider };
    } catch (_) { return { ok: false }; }
  });
  handle('open:module', (id, start) => ctx.openModule(id, start));
  handle('shell:showFile', (p) => shell.showItemInFolder(p));
  handle('shell:openFile', (p) => shell.openPath(p));
  return store;
}

module.exports = { setup, WzoryStore };
