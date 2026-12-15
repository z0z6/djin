'use strict';
// Moduł „Wzory” Djina (proces główny): biblioteka wzorów MEN/ORE/kuratoriów, własne wzory DOCX
// i dokumenty źródłowe. Zapytania AI idą przez Asystenta IPET (ten sam strażnik prywatności
// i dziennik wysyłek) – wcześniej sprawdza je też strażnik Wzorów z danymi wybranego ucznia.
const { dialog, shell } = require('electron');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const guard = require('./main/guard');
const { analyzeDocx, fillDocx, docxText } = require('./main/docx-fields');

const DEFAULT = { version: 1, settings: { szkola: '', dyrektor: '', miejscowosc: '', rokSzkolny: '' }, myTemplates: [], drafts: [], students: [] };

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
      const p = path.join(process.env.DJIN_EXPORT_DIR, safeName(name).replace(/\.docx$/i, '') + '.' + ext);
      fs.writeFileSync(p, buffer);
      return { path: p };
    }
    const r = await dialog.showSaveDialog(win(), {
      title: 'Zapisz dokument', defaultPath: path.join(lastDir || require('electron').app.getPath('documents'), safeName(name).replace(/\.docx$/i, '') + '.' + ext),
      filters: [{ name: 'Dokument Word', extensions: ['docx'] }]
    });
    if (r.canceled || !r.filePath) return null;
    try { fs.writeFileSync(r.filePath, buffer); } catch (e) {
      if (e.code === 'EBUSY' || e.code === 'EPERM') throw new Error('Nie można zapisać pliku – zamknij go w Wordzie i spróbuj ponownie.');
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
  handle('student:save', (s) => {
    if (!s || !s.personal || !(s.personal.imie || s.personal.nazwisko)) throw new Error('Podaj imię i nazwisko ucznia.');
    const st = { key: s.key || 'wzory:' + uid(), personal: { ...s.personal } };
    store.data.students = [st, ...store.data.students.filter((x) => x.key !== st.key)];
    store.save();
    return st;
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
  handle('template:saveOwn', async ({ name, base64, fields }) => {
    fs.mkdirSync(store.templatesDir, { recursive: true });
    const id = uid();
    const file = id + '.docx';
    fs.writeFileSync(path.join(store.templatesDir, file), Buffer.from(base64, 'base64'));
    const t = { id, name: name || 'Mój wzór', file, fields: fields || [], createdAt: new Date().toISOString() };
    store.data.myTemplates = [t, ...store.data.myTemplates];
    store.save();
    return t;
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
