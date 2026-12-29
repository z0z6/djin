'use strict';
// Djin – proces główny powłoki.
// Okno Djina (BaseWindow) zawiera widok powłoki (okładka z dżinem, kafelki zadań, pasek górny)
// oraz widoki modułów: Asystent IPET (orzeczenia), KSzOF-B i KSzOF-WF (kwestionariusze), Wzory.
const { app, BaseWindow, BrowserWindow, ipcMain, protocol, session, nativeTheme, shell, dialog } = require('electron');
const compat = require('./compat');
const path = require('path');
const fs = require('fs');

const { ModuleHost, migrateLegacy, setHub } = require('./module-host');
const { AiHub, HUB_IDS } = require('./ai-hub');
const { bridgeFor, aiOnly, embedCss } = require('./bridges');
const { DjinStore } = require('./djin-store');
const DANE = require('../shell/dane');
const daneHost = require('./dane-host');

const ROOT = path.join(__dirname, '..');
const TOP = 52; // wysokość paska Djina nad modułem

app.setName('Djin');
app.commandLine.appendSwitch('lang', 'pl');
if (process.platform === 'win32') app.setAppUserModelId('pl.z0z6.djin');
if (process.env.DJIN_DATA_DIR) app.setPath('userData', process.env.DJIN_DATA_DIR);
const portableDir = process.env.PORTABLE_EXECUTABLE_DIR;
const dataRoot = portableDir ? path.join(portableDir, 'Djin - dane') : app.getPath('userData');

if (!app.requestSingleInstanceLock()) { app.quit(); }

// djin:// – powłoka i moduł Wzory; app:// – Asystent IPET (moduły ES, WASM i fetch jak na stronie www)
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } },
  { scheme: 'djin', privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }
]);

// ─────────── moduły ───────────
let resolveReady;
const modulesReady = new Promise((r) => { resolveReady = r; });
let win = null;
let shellView = null;
let active = null; // id aktywnego modułu albo null (powłoka)
const startInfo = { migrated: [] };

const SPEC = [
  { id: 'ipet', title: 'Asystent IPET', legacy: ['Asystent IPET', 'asystent-ipet'] },
  { id: 'kszof-b', title: 'KSzOF-B', legacy: ['KSzOF-B', 'kszof-pionb'] },
  { id: 'kszof-wf', title: 'KSzOF-WF', legacy: ['KSzOF-WF', 'kszof-wf'] }
];

const modules = {};
for (const s of SPEC) {
  const h = new ModuleHost({ id: s.id, title: s.title, dir: path.join(ROOT, 'modules', s.id), dataRoot, getWindow: () => win });
  const m = migrateLegacy(h, s.legacy);
  if (m) startInfo.migrated.push({ module: s.title, ...m });
  try { h.load(modulesReady); } catch (e) { h.loadError = e; console.error(`[djin] moduł ${s.id}:`, e); }
  h.on('called', () => syncAi(h));
  modules[s.id] = h;
}

// Moduł Wzory (MEN / ORE / kuratoria, własne wzory, dokumenty źródłowe) – napisany dla Djina
const wzory = require('../modules/wzory/main');
let wzoryView = null;

let store = null;
let hub = null;
let wzoryStore = null;

// ─────────── synchronizacja kont AI między modułami ───────────
// Logowanie do ChatGPT / Gemini / Claude jest wspólne dla komputera (programy CLI), ustawienia – w każdym module.
// Gdy użytkownik zmieni konto w jednym module, Djin przenosi tę zmianę do pozostałych.
const ACC_KEYS = ['order', 'fallback', 'connected', 'consent', 'paths', 'model', 'codexModel', 'geminiModel', 'apiModel', 'claudePath'];
const KSZOF_KEYS = ['plans', 'detected', 'paidModels', 'local'];
const ACCOUNT_PROVIDERS = ['codex', 'gemini', 'claude-code', 'api', ...HUB_IDS];
const isKszof = (h) => h.id.startsWith('kszof');
const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
const aiSig = (h) => (h.store ? JSON.stringify(h.store.settings.ai) : '');
let syncing = false;

function hasKey(h) { try { return fs.existsSync(path.join(h.dataDir, 'klucz.bin')); } catch (_) { return false; } }

function syncAi(from) {
  if (syncing || !from.store) return;
  const sig = aiSig(from);
  if (from._aiSig === sig) return;
  from._aiSig = sig;
  const src = from.store.settings.ai;
  const providerUsable = src.provider === 'api' ? hasKey(from) : (src.provider === 'claude-code' && hub && hub.claudeTier() !== 'paid') ? false : !!(src.connected || {})[src.provider];
  syncing = true;
  try {
    for (const h of Object.values(modules)) {
      if (h === from || !h.store) continue;
      const patch = {};
      for (const k of ACC_KEYS) if (k in src) patch[k] = clone(src[k]);
      if (isKszof(h) && isKszof(from)) for (const k of KSZOF_KEYS) if (k in src) patch[k] = clone(src[k]);
      if (ACCOUNT_PROVIDERS.includes(src.provider) && providerUsable) patch.provider = src.provider;
      else if (isKszof(h) && isKszof(from) && (src.provider === 'none' || src.provider === 'local')) patch.provider = src.provider;
      h.store.updateSettings({ ai: patch });
      h._aiSig = aiSig(h);
      h.stale = true; // interfejs modułu odświeży ustawienia przy następnym otwarciu
    }
    copyApiKey(from);
  } finally { syncing = false; }
  sendShell('djin:ai', aiSummary());
}

// klucz API Claude – ten sam we wszystkich modułach
function copyApiKey(from) {
  const keyFile = path.join(from.dataDir, 'klucz.bin');
  for (const h of Object.values(modules)) {
    if (h === from) continue;
    const dst = path.join(h.dataDir, 'klucz.bin');
    try {
      if (fs.existsSync(keyFile)) { fs.mkdirSync(h.dataDir, { recursive: true }); fs.copyFileSync(keyFile, dst); } else if (fs.existsSync(dst)) fs.unlinkSync(dst);
    } catch (_) { /* brak dostępu – moduł poprosi o klucz osobno */ }
  }
}

// Krótki opis stanu AI dla powłoki (kafelki, pasek)
function aiSummary() {
  const h = modules['kszof-b'].store ? modules['kszof-b'] : modules.ipet;
  if (!h.store) return { mode: 'none', label: 'Bez AI' };
  const ai = h.store.settings.ai;
  const names = { codex: 'ChatGPT', gemini: 'Google Gemini', 'claude-code': 'Claude', api: 'Klucz API Claude', local: 'Model lokalny', none: 'Bez AI', grok: 'Grok', deepseek: 'DeepSeek', qwen: 'Qwen' };
  const connected = ai.provider === 'none' ? false : ai.provider === 'local' ? true : ai.provider === 'api' ? hasKey(h)
    : ai.provider === 'grok' ? !!(hub && (hub.cfg.grok || {}).connected) : ['deepseek', 'qwen'].includes(ai.provider) ? !!(hub && hub.getKey())
      : ai.provider === 'claude-code' && hub && hub.claudeTier() !== 'paid' ? false : !!(ai.connected || {})[ai.provider];
  return { mode: ai.provider, label: names[ai.provider] || ai.provider, connected };
}

// ─────────── okno ───────────
function sendShell(ch, payload) { if (shellView && !shellView.webContents.isDestroyed()) shellView.webContents.send(ch, payload); }

function lockSession(ses, allow) {
  ses.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !allow.test(d.url) }));
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.wasm': 'application/wasm', '.gz': 'application/gzip', '.webm': 'video/webm', '.mp4': 'video/mp4' };
// djin://shell/… → src/shell, djin://wzory/… → src/modules/wzory/renderer, djin://ipet/… → interfejs Asystenta IPET (biblioteki, OCR)
const HOSTS = { shell: path.join(ROOT, 'shell'), wzory: path.join(ROOT, 'modules', 'wzory', 'renderer'), ipet: path.join(ROOT, 'modules', 'ipet', 'renderer') };
function serveDjin(ses) {
  compat.handleProtocol(ses.protocol, 'djin', async (req) => {
    const u = new URL(req.url);
    const base = HOSTS[u.hostname];
    if (!base) return new Response('not found', { status: 404 });
    let rel = decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'index.html';
    let root = base;
    // Wzory korzystają z bibliotek Asystenta IPET: djin://wzory/ipet/… oraz vendor/ (OCR, PDF, DOCX)
    if (u.hostname === 'wzory' && (rel.startsWith('ipet/') || rel.startsWith('vendor/'))) { root = HOSTS.ipet; rel = rel.replace(/^ipet\//, ''); }
    const file = path.normalize(path.join(root, rel));
    if (!file.startsWith(root)) return new Response('forbidden', { status: 403 });
    try {
      const buf = await fs.promises.readFile(file);
      return new Response(buf, { headers: { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-cache' } });
    } catch (_) { return new Response('not found', { status: 404 }); }
  });
}

function iconPath() { return path.join(ROOT, 'shell', 'assets', 'icon.png'); }

function createWindow() {
  const isMac = process.platform === 'darwin';
  const winOpts = {
    width: 1320, height: 880, minWidth: 1060, minHeight: 700,
    show: false, frame: isMac, titleBarStyle: isMac ? 'hiddenInset' : undefined,
    backgroundColor: '#f4f0ff', icon: iconPath(), title: 'Djin'
  };
  const djinSes = session.fromPartition('persist:djin');
  serveDjin(djinSes);
  lockSession(djinSes, /^(djin|data|blob|devtools):/i);
  const shellPrefs = { preload: path.join(ROOT, 'preload-shell.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, partition: 'persist:djin', spellcheck: false };
  if (compat.legacy) {
    // Electron 22 (Windows 7): powłoka to strona samego okna, moduły – BrowserView nad nią
    win = new BrowserWindow({ ...winOpts, webPreferences: shellPrefs });
    shellView = { webContents: win.webContents, setBounds() {}, setBackgroundColor() {} };
  } else {
    win = new BaseWindow(winOpts);
    shellView = compat.createView(shellPrefs);
    shellView.setBackgroundColor('#f4f0ff');
    win.contentView.addChildView(shellView);
  }
  win.setMenuBarVisibility && win.setMenuBarVisibility(false);
  shellView.webContents.on('did-fail-load', (_e, code, desc, url) => console.error('[djin] nie wczytano powłoki:', code, desc, url));
  shellView.webContents.loadURL('djin://shell/index.html');
  shellView.webContents.once('did-finish-load', () => { if (!process.env.DJIN_HIDDEN) win.show(); });
  shellView.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  shellView.webContents.on('will-navigate', (e) => e.preventDefault());

  // Wzory: osobna sesja bez dostępu do sieci (dokumenty z danymi uczniów)
  const wzSes = session.fromPartition('persist:wzory');
  serveDjin(wzSes);
  lockSession(wzSes, /^(djin|data|blob|devtools):/i);
  wzoryView = compat.createView({ preload: path.join(ROOT, 'modules', 'wzory', 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, partition: 'persist:wzory', spellcheck: true });
  wzoryView.webContents.setWindowOpenHandler(({ url }) => { if (/^https:\/\//.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  wzoryView.webContents.on('will-navigate', (e) => e.preventDefault());
  wzoryStore = wzory.setup({
    view: wzoryView, getWindow: () => win, dataDir: path.join(dataRoot, 'moduly', 'wzory', 'dane'),
    invoke: (id, ch, ...args) => modules[id].invoke(ch, ...args),
    studentsPool, importStudents, pupilDocs: async (personal) => DANE.pupilDocs(await rawData(), personal || {}), openModule: (id, start) => { sendShell('djin:nav', { module: id, start }); return openModule(id, start); }
  });

  win.on('resize', layout);
  win.on('maximize', () => sendShell('djin:window', { maximized: true }));
  win.on('unmaximize', () => sendShell('djin:window', { maximized: false }));

  // Zamknięcie: najpierw moduły zapisują oczekujące zmiany
  let closing = false;
  win.on('close', (e) => {
    if (closing) return;
    e.preventDefault();
    closing = true;
    Promise.all(Object.values(modules).map((h) => h.flush())).finally(() => { if (win && !win.isDestroyed()) win.destroy(); app.quit(); });
  });
  layout();
}

const moduleView = (id) => (id === 'wzory' ? wzoryView : modules[id] && modules[id].view);

function layout() {
  if (!win || win.isDestroyed()) return;
  const b = win.getContentBounds();
  shellView.setBounds({ x: 0, y: 0, width: b.width, height: b.height });
  const v = active && moduleView(active);
  if (v) v.setBounds({ x: 0, y: TOP, width: b.width, height: Math.max(0, b.height - TOP) });
}

const wzoryLoaded = { p: null };
async function showModuleView(id) {
  if (id === 'wzory') {
    if (!wzoryLoaded.p) wzoryLoaded.p = wzoryView.webContents.loadURL('djin://wzory/index.html');
    await wzoryLoaded.p;
    return wzoryView;
  }
  const h = modules[id];
  if (!h) throw new Error('Nieznany moduł: ' + id);
  if (h.loadError) throw new Error(`Moduł ${h.title} nie uruchomił się: ${h.loadError.message}`);
  const first = !h.loaded;
  await h.ensureLoaded();
  const wc = h.view.webContents;
  if (first) {
    await wc.insertCSS(embedCss(id));
    // wybór modelu tylko w Centrum AI: moduł zgłasza „otwórz Centrum AI” komunikatem w konsoli
    if (!h.wired) wc.on('console-message', (e, _level, message) => {
      if (String((e && e.message) || message || '') === '[djin:centrum-ai]') { goHome(); sendShell('djin:open-ai', { from: id }); }
    });
    h.wired = true; // po usunięciu albo odczytaniu danych moduł wczytuje się od nowa
    await wc.executeJavaScript(aiOnly(id)).catch((e) => console.error('[djin] ai-only', id, e.message));
  } else if (h.stale) await wc.executeJavaScript(bridgeFor(id, { action: 'refresh' })).catch(() => {});
  h.stale = false;
  return h.view;
}

// Otwiera moduł (opcjonalnie od konkretnego zadania – start: { action, ... })
async function openModule(id, start) {
  const view = await showModuleView(id);
  for (const other of [...Object.keys(modules), 'wzory']) {
    const v = moduleView(other);
    if (v && other !== id) compat.removeView(win, v);
  }
  compat.addView(win, view);
  active = id;
  layout();
  view.webContents.focus();
  if (start && start.action) {
    const js = id === 'wzory' ? `window.djinStart && window.djinStart(${JSON.stringify(start)})` : bridgeFor(id, start);
    if (js) await view.webContents.executeJavaScript(js).catch((e) => console.error('[djin] start', id, e.message));
  }
  return true;
}

function goHome() {
  if (active) { const v = moduleView(active); if (v) compat.removeView(win, v); }
  active = null;
  layout();
  shellView.webContents.focus();
  return true;
}

// Uczniowie ze wszystkich modułów – do wypełniania wzorów
async function studentsPool() {
  const out = [];
  try {
    const st = await modules.ipet.invoke('state:get');
    for (const s of st.students || []) out.push({ source: 'Asystent IPET', key: 'ipet:' + s.id, personal: { ...s.personal }, codes: s.codes || [] });
  } catch (_) { /* moduł nie gotowy */ }
  for (const id of ['kszof-b', 'kszof-wf']) {
    const h = modules[id];
    if (!h.store) continue;
    for (const op of h.store.data.opinions || []) {
      const p = op.person || {};
      if (!p.firstName && !p.lastName) continue;
      out.push({
        source: h.title, key: id + ':' + op.id,
        personal: { imie: p.firstName, nazwisko: p.lastName, dataUrodzenia: p.birthDate, pesel: p.pesel, adres: p.address, klasa: (op.school || {}).className, szkola: ((h.store.settings.profile || {}).school) || '', nrOrzeczenia: (op.school || {}).orzeczenieNo, dataOrzeczenia: (op.school || {}).orzeczenieDate, poradnia: (op.school || {}).orzeczeniePpp, okres: (op.school || {}).orzeczenieOkres }
      });
    }
  }
  // ten sam uczeń w kilku modułach – jeden wpis (pierwszeństwo: Asystent IPET)
  const seen = new Set();
  return out.filter((s) => { const k = `${s.personal.imie || ''} ${s.personal.nazwisko || ''}`.trim().toLowerCase(); if (!k || seen.has(k)) return false; seen.add(k); return true; });
}

// Uczniowie z dokumentów (moduł Wzory) → Asystent IPET ze skanami i kartoteki KSzOF („Z kartoteki” w ocenie).
// AI się nie uruchamia; wzorcowe dokumenty tworzy Asystent IPET przy otwarciu ucznia (bridges.js, djinNew).
async function importStudents(list, manual) {
  const UCZ = require('./../modules/wzory/renderer/lib/dok/uczniowie');
  if (!modules.ipet || modules.ipet.loadError) throw new Error('Asystent IPET nie uruchomił się – nie mogę zapisać uczniów.');
  const st = await modules.ipet.invoke('state:get');
  const plan = UCZ.planImport(list, st.students || [], manual || [], { privacy: require('./../modules/ipet/renderer/lib/privacy'), settings: st.settings, newId: () => require('crypto').randomUUID() });
  for (const { student, scans } of plan.items) {
    for (const sc of scans) student.scans = [...(student.scans || []), await modules.ipet.invoke('scan:save', student.id, sc.name, sc.data)];
    await modules.ipet.invoke('student:save', student);
  }
  modules.ipet.stale = true;
  for (const id of ['kszof-b', 'kszof-wf']) { const h = modules[id]; if (h && h.store && h.store.mergePeople) { h.store.mergePeople(JSON.parse(JSON.stringify(plan.people))); h.stale = true; } }
  return plan;
}

// ─────────── dane dla kafelków: „Dla kogo?” i wspólne dane szkoły (src/shell/dane.js) ───────────
async function rawData() {
  const raw = { wzory: wzoryStore ? wzoryStore.data.students : [] };
  try { raw.ipet = (await modules.ipet.invoke('state:get')).students; } catch (_) { /* moduł nie gotowy */ }
  for (const id of ['kszof-b', 'kszof-wf']) raw[id] = modules[id] && modules[id].store ? modules[id].store.data : {};
  return raw;
}
async function tilesData() {
  const raw = await rawData();
  const presets = {};
  for (const id of ['kszof-b', 'kszof-wf']) {
    const h = modules[id];
    presets[id] = h && h.store ? h.store.settings.presets.map(({ id: pid, name, fullName, version }) => ({ id: pid, name, fullName, version })) : [];
  }
  return { students: DANE.pupils(raw), presets, schoolYear: DANE.schoolYear() };
}
function schoolSettings() {
  const out = { wzory: wzoryStore ? wzoryStore.data.settings : {} };
  for (const h of Object.values(modules)) out[h.id] = h.store ? h.store.settings : {};
  return out;
}
function setSchool(form) {
  const p = DANE.schoolPatches(schoolSettings(), form || {});
  for (const h of Object.values(modules)) if (p[h.id] && h.store) { h.store.updateSettings(p[h.id]); h.stale = true; }
  if (p.wzory && wzoryStore) { Object.assign(wzoryStore.data.settings, p.wzory); wzoryStore.save(); }
  return DANE.readSchool(schoolSettings());
}

// ─────────── usuwanie zbiorcze, Zapisz / Odczytaj (dane-host.js) ───────────
async function flushViews() {
  if (wzoryLoaded.p && wzoryView) await wzoryView.webContents.executeJavaScript("typeof ownFlush === 'function' ? ownFlush().then(() => true) : true").catch(() => {});
  if (modules.ipet.loaded) await new Promise((r) => setTimeout(r, 800)); // Asystent IPET zapisuje dokument z opóźnieniem 0,7 s
  await Promise.all(Object.values(modules).map((h) => h.flush()));
}
// Okna modułów zaczynają od nowa: nie zostaje w nich otwarty dokument, który mógłby nadpisać zmienione dane
async function resetViews() {
  goHome();
  for (const h of Object.values(modules)) {
    if (!h.view || !h.loadPromise) continue;
    await h.view.webContents.loadURL('about:blank').catch(() => {});
    h.loaded = false; h.loadPromise = null; h.stale = false;
  }
  if (wzoryLoaded.p) { await wzoryView.webContents.loadURL('about:blank').catch(() => {}); wzoryLoaded.p = null; }
}
let host = null;
const FILTERS = [{ name: 'Dane Djina', extensions: ['djin'] }];
const daneApi = () => host || (host = daneHost({
  version: app.getVersion(), flush: flushViews, reset: resetViews,
  dirs: { ...Object.fromEntries(Object.values(modules).map((h) => [h.id, h.dataDir])), wzory: path.join(dataRoot, 'moduly', 'wzory', 'dane') },
  stores: () => ({ ...Object.fromEntries(Object.values(modules).map((h) => [h.id, h.store])), wzory: wzoryStore }),
  askSave: async (name) => {
    if (process.env.DJIN_VAULT_FILE) return process.env.DJIN_VAULT_FILE; // testy
    const r = await dialog.showSaveDialog(win, { title: 'Zapisz dane do pliku', defaultPath: path.join(app.getPath('documents'), name), filters: FILTERS });
    return r.canceled || !r.filePath ? null : /\.djin$/i.test(r.filePath) ? r.filePath : r.filePath + '.djin';
  },
  askOpen: async () => {
    if (process.env.DJIN_VAULT_FILE) return process.env.DJIN_VAULT_FILE;
    const r = await dialog.showOpenDialog(win, { title: 'Odczytaj dane z pliku', properties: ['openFile'], filters: FILTERS });
    return r.canceled ? null : r.filePaths[0] || null;
  }
}));

// ─────────── IPC powłoki ───────────
function handle(channel, fn) {
  ipcMain.handle(channel, async (e, ...args) => {
    if (shellView && e.sender !== shellView.webContents) return { ok: false, error: 'Niedozwolone wywołanie.' };
    try { return { ok: true, data: await fn(...args) }; } catch (err) { return { ok: false, error: err.message || String(err) }; }
  });
}

function registerIpc() {
  handle('djin:info', () => ({ version: app.getVersion(), platform: process.platform, dataRoot, startInfo, ai: aiSummary(), modules: Object.values(modules).map((h) => ({ id: h.id, title: h.title, ok: !h.loadError })) }));
  handle('djin:settings', () => store.data);
  handle('djin:setSettings', (patch) => store.update(patch));
  handle('djin:open', (id, start) => openModule(id, start));
  handle('djin:home', () => goHome());
  handle('djin:pupils', () => tilesData());
  handle('djin:school', () => DANE.readSchool(schoolSettings()));
  handle('djin:data:list', () => daneApi().list());
  handle('djin:data:preview', (sel) => daneApi().preview(sel || {}));
  handle('djin:data:remove', (sel) => daneApi().remove(sel || {}));
  handle('djin:vault:export', (pw) => daneApi().exportFile(pw));
  handle('djin:vault:pick', () => daneApi().pick());
  handle('djin:vault:open', (token, pw) => daneApi().open(token, pw));
  handle('djin:vault:apply', (token, sel) => daneApi().apply(token, sel));
  handle('djin:vault:cancel', (token) => daneApi().cancel(token));
  handle('djin:setSchool', (form) => setSchool(form));
  handle('djin:ai', () => aiSummary());
  handle('djin:window', (action) => {
    if (action === 'close') { win.close(); return false; }
    if (action === 'minimize') { win.minimize(); return win.isMaximized(); }
    if (action === 'maximize') { const t = !win.isMaximized(); if (t) win.maximize(); else win.unmaximize(); return t; }
    return win.isMaximized();
  });
  // ── Centrum AI ──
  const kb = () => modules['kszof-b'];
  const ACC = ['codex', 'gemini', 'claude-code'];
  handle('djin:ai:status', async (id) => {
    if (id === 'grok') return { ...(await hub.grokStatus()), tier: hub.tier('grok'), plan: hub.cfg.grok && hub.cfg.grok.detected, manual: (hub.cfg.plans || {}).grok || 'auto' };
    if (id === 'deepseek' || id === 'qwen') {
      let det = (hub.cfg.openrouter || {}).detected || null;
      if (hub.getKey()) det = await hub.detectOpenRouter().catch(() => det);
      return { id, hasKey: !!hub.getKey(), detected: det, tier: hub.tier(id), manual: (hub.cfg.plans || {})[id] || 'auto' };
    }
    if (ACC.includes(id)) {
      const st = await kb().invoke('account:status', id);
      return { ...st, tier: id === 'claude-code' ? hub.claudeTier() : st.tier, manual: (kb().store.settings.ai.plans || {})[id] || 'auto' };
    }
    if (id === 'local') { const ai = kb().store.settings.ai; return { id, model: (ai.local || {}).model || (ai.local || {}).lmsModel || '' }; }
    if (id === 'api') return { id, hasKey: hasKey(kb()), model: kb().store.settings.ai.apiModel || '' };
    return { id };
  });
  handle('djin:ai:current', () => ({ provider: kb().store.settings.ai.provider, consent: (store.data.ai || {}).consent || {}, summary: aiSummary() }));
  handle('djin:ai:consent', (id) => { store.update({ ai: { consent: { [id]: new Date().toISOString() } } }); return true; });
  handle('djin:ai:install', async (id) => {
    if (id === 'grok') { await hub.grokInstall((text) => sendShell('djin:acc', { id, type: 'log', text: String(text) })); return hub.grokStatus(); }
    return kb().invoke('account:install', id);
  });
  handle('djin:ai:login', (id, mode) => (id === 'grok' ? hub.grokLogin() : kb().invoke('account:login', id, mode || 'auto')));
  handle('djin:ai:code', (id, code) => kb().invoke('account:code', id, code));
  handle('djin:ai:cancel', (id) => (id === 'grok' ? hub.grokCancel() : kb().invoke('account:cancel', id)));
  handle('djin:ai:logout', async (id) => { const r = id === 'grok' ? await hub.grokLogout() : await kb().invoke('account:logout', id); sendShell('djin:ai', aiSummary()); return r; });
  handle('djin:ai:plan', async (id, value) => {
    if (!['auto', 'free', 'paid'].includes(value)) throw new Error('Nieznany plan.');
    if (HUB_IDS.includes(id)) { hub.save({ plans: { [id]: value } }); return true; }
    await kb().invoke('account:plan', id, value);
    sendShell('djin:ai', aiSummary());
    return true;
  });
  handle('djin:ai:setKey', async (key) => { hub.setKey(key); const det = key ? await hub.detectOpenRouter() : null; sendShell('djin:ai', aiSummary()); return det; });
  handle('djin:ai:setApiKey', async (key) => {
    const ok = await kb().invoke('apikey:set', String(key || '').trim());
    copyApiKey(kb());
    sendShell('djin:ai', aiSummary());
    return ok;
  });
  handle('djin:ai:test', (id) => (HUB_IDS.includes(id) ? hub.provider(id).test() : kb().invoke('ai:test', id)));
  handle('djin:ai:use', async (id) => {
    if (id === 'claude-code' && hub.claudeTier() !== 'paid') throw new Error('Claude Code działa tylko w planach Pro, Max lub Ultra. Djin włączy Claude, gdy wykryje płatny plan – albo zaznacz plan płatny ręcznie, jeśli go masz.');
    if (HUB_IDS.includes(id)) {
      for (const h of Object.values(modules)) {
        if (!h.store) continue;
        h.store.updateSettings({ ai: { provider: id, connected: { [id]: true } } });
        h._aiSig = aiSig(h);
        h.stale = true;
      }
    } else {
      await kb().invoke('ai:mode', id);
    }
    sendShell('djin:ai', aiSummary());
    return aiSummary();
  });
  handle('djin:openExternal', (u) => { if (/^https:\/\//.test(u)) shell.openExternal(u); return true; });
  handle('djin:openData', () => shell.openPath(dataRoot));
}

// Tryb deweloperski: zrzuty (DJIN_SHOTS=katalog, DJIN_STEPS="nazwa@cel=<JS>=ms,…", cel: shell | ipet | kszof-b | kszof-wf | wzory)
async function devScreenshots(dir) {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  fs.mkdirSync(dir, { recursive: true });
  const steps = (process.env.DJIN_STEPS || 'start').split(',');
  await wait(1200);
  for (const step of steps) {
    const [head, js, delay] = step.split('=');
    const [name, target = 'shell'] = head.split('@');
    const wc = target === 'shell' ? shellView.webContents : moduleView(target) && moduleView(target).webContents;
    // pliki testowe dla Wzorów (DJIN_TEST_DIR): window.__testFiles = { nazwa: base64 }
    if (target === 'wzory' && wc && process.env.DJIN_TEST_DIR && !devScreenshots.files) {
      const td = process.env.DJIN_TEST_DIR; devScreenshots.files = true;
      const files = Object.fromEntries(fs.readdirSync(td).filter((f) => fs.statSync(path.join(td, f)).isFile()).map((f) => [f, fs.readFileSync(path.join(td, f)).toString('base64')]));
      await wc.executeJavaScript(`window.__testFiles=${JSON.stringify(files)};window.__F=(n)=>{const b=atob(window.__testFiles[n]);const a=new Uint8Array(b.length);for(let i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return new File([a],n,{type:/jpg$/.test(n)?'image/jpeg':''});};true`);
    }
    let result;
    if (js && wc) result = await wc.executeJavaScript(decodeURIComponent(js)).catch((e) => console.error('[step]', name, e.message));
    if (/\.(docx|txt|json)$/.test(name)) { if (result) fs.writeFileSync(path.join(dir, name), /\.docx$/.test(name) ? Buffer.from(result, 'base64') : String(typeof result === 'string' ? result : JSON.stringify(result, null, 2))); continue; }
    await wait(Number(delay) || 900);
    // zrzut całego okna: powłoka + aktywny moduł pod paskiem.
    // Bez GPU (np. CI) capturePage potrafi nigdy nie wrócić – limit czasu, a DJIN_NO_CAPTURE=1 wyłącza zrzuty.
    if (process.env.DJIN_NO_CAPTURE) continue;
    const grab = (wc) => Promise.race([wc.capturePage(), new Promise((r) => setTimeout(() => r(null), 5000))]);
    const shot = await grab(shellView.webContents);
    const v = active && moduleView(active);
    if (v) {
      const m = await grab(v.webContents);
      if (m) fs.writeFileSync(path.join(dir, name + '.module.png'), m.toPNG());
    }
    if (shot) fs.writeFileSync(path.join(dir, name + '.png'), shot.toPNG());
    else console.log('[djin] zrzut pominięty (capturePage nie odpowiedział):', name);
  }
  app.quit();
}

app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.show(); win.focus(); } });

app.whenReady().then(async () => {
  store = new DjinStore(dataRoot);
  hub = new AiHub({ dataRoot, store, modules, emit: (ch, p) => sendShell(ch, p) });
  setHub(hub);
  // postęp instalacji i logowania kont (KSzOF-B) – także do Centrum AI w powłoce
  modules['kszof-b'].on('send', (ch, p) => {
    if (ch === 'account:log') sendShell('djin:acc', { ...p, type: 'log' });
    if (ch === 'account:login') { sendShell('djin:acc', { ...p, type: 'login' }); if (p && p.stage === 'done') setTimeout(() => sendShell('djin:ai', aiSummary()), 300); }
  });
  nativeTheme.themeSource = 'system';
  createWindow();
  registerIpc();
  resolveReady(); // moduły startują (whenReady w ich procesach głównych)
  await new Promise((r) => setImmediate(r));
  for (const h of Object.values(modules)) h._aiSig = aiSig(h);
  if (process.env.DJIN_SHOTS) {
    for (const v of [shellView, wzoryView, ...Object.values(modules).map((h) => h.view)]) {
      if (v) v.webContents.on('console-message', (...a) => { const e = a[0]; console.log('[renderer]', e && e.message ? e.message : a.slice(1).join(' ')); });
    }
    shellView.webContents.once('did-finish-load', () => devScreenshots(process.env.DJIN_SHOTS));
  }
});

app.on('window-all-closed', () => app.quit());
module.exports = { openModule, goHome, modules, dialog };
