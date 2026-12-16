'use strict';
// Host modułów Djina.
//
// Każdy moduł (Asystent IPET, KSzOF-B, KSzOF-WF) to dotychczasowa aplikacja Electron – jej proces główny
// (src/modules/<id>/main/main.js) ładujemy BEZ ZMIAN, podsuwając mu „własny” moduł `electron`:
//  • app        – wspólna aplikacja Djina (ścieżka danych modułu: <dane Djina>/moduly/<id>),
//  • ipcMain    – kanały IPC przypięte do widoku modułu (webContents.ipc), więc nazwy kanałów
//                 w modułach mogą się powtarzać (np. 'ai:run', 'settings:set'),
//  • BrowserWindow z preloadem – zamiast nowego okna dostaje widok (WebContentsView) w oknie Djina,
//  • session/protocol – osobna partycja sesji (dane przeglądarki, blokada sieci, protokół app://).
// Interfejs modułu (renderer) również działa bez zmian – w swoim widoku, z własnym preloadem.
const Module = require('module');
const path = require('path');
const fs = require('fs');
const { EventEmitter } = require('events');
const electron = require('electron');

const { app, dialog, session, BrowserWindow } = electron;
const compat = require('./compat');

const hosts = []; // wszystkie moduły – do rozpoznania, kto wywołuje require('electron')
let HUB = null; // Centrum AI Djina (src/main/ai-hub.js)
function setHub(h) { HUB = h; }

function ownerOf(filename) {
  if (!filename) return null;
  return hosts.find((h) => filename.startsWith(h.dir + path.sep)) || null;
}

// Jedna podmiana Module._load dla wszystkich modułów
let hooked = false;
function installHook() {
  if (hooked) return;
  hooked = true;
  const orig = Module._load;
  Module._load = function (request, parent, isMain) {
    const owner = parent && ownerOf(parent.filename);
    if (owner) {
      if (request === 'electron') return owner.electron;
      const exp = orig.apply(this, arguments);
      // dostawcy AI modułu: Grok / DeepSeek / Qwen z Centrum AI Djina, Claude tylko na planie płatnym
      if (/(^|\/)ai\/providers(\.js)?$/.test(request) && exp && typeof exp.createProvider === 'function' && !exp.__djin) {
        const orig = exp.createProvider;
        const extra = ['grok', 'deepseek', 'qwen'];
        if (Array.isArray(exp.MODES)) for (const id of extra) if (!exp.MODES.includes(id)) exp.MODES.push(id);
        const createProvider = (id, ...rest) => {
          if (HUB && HUB.handles(id)) return HUB.provider(id);
          const p = orig(id, ...rest);
          if (id === 'claude-code' && HUB && HUB.claudeTier() !== 'paid') return HUB.blockedClaude(p);
          return p;
        };
        return Object.assign({}, exp, { createProvider, __djin: true });
      }
      // magazyn danych modułu – zapamiętujemy instancję (synchronizacja ustawień AI między modułami)
      if (/^\.\/store(\.js)?$/.test(request) && exp && typeof exp.Store === 'function' && !exp.Store.__djin) {
        const Base = exp.Store;
        class Store extends Base { constructor(...a) { super(...a); owner.store = this; } }
        Store.__djin = true;
        return Object.assign({}, exp, { Store });
      }
      return exp;
    }
    return orig.apply(this, arguments);
  };
}

class ModuleHost extends EventEmitter {
  /**
   * @param {object} o
   * @param {string} o.id        identyfikator modułu (kszof-b, kszof-wf, ipet)
   * @param {string} o.dir       katalog modułu (src/modules/<id>)
   * @param {string} o.title     nazwa wyświetlana
   * @param {string} o.dataRoot  katalog danych Djina
   * @param {() => BaseWindow} o.getWindow
   */
  constructor(o) {
    super();
    Object.assign(this, o);
    this.partition = 'persist:' + o.id;
    this.userData = path.join(o.dataRoot, 'moduly', o.id);
    this.handlers = new Map(); // kanał → funkcja (także do wywołań z procesu głównego Djina)
    this.listeners = new EventEmitter(); // ipcMain.on/once (np. 'app:flushed')
    this.view = null; // WebContentsView
    this.proxy = null;
    this.pendingLoad = null; // { kind: 'file'|'url', target }
    this.loaded = false;
    this.ready = null; // Promise – moduł zakończył start (whenReady)
    this.store = null;
    this.electron = this.makeElectron();
    hosts.push(this);
  }

  get dataDir() { return path.join(this.userData, 'dane'); }

  // ─────────── podstawiony moduł `electron` ───────────
  makeElectron() {
    const host = this;
    const fakeApp = new Proxy({}, {
      get(_t, k) {
        switch (k) {
          case 'setName': case 'setAppUserModelId': case 'setAboutPanelOptions': return () => {};
          case 'requestSingleInstanceLock': return () => true;
          case 'whenReady': return () => host.ready;
          case 'getPath': return (name) => (name === 'userData' ? host.userData : app.getPath(name));
          case 'getName': return () => host.title;
          case 'on': case 'once': return (ev, fn) => {
            // zakończenie pracy (programy AI, pobieranie modeli) – tak jak w samodzielnej aplikacji
            if (ev === 'before-quit' || ev === 'will-quit') app[k](ev, fn);
            return fakeApp;
          };
          case 'quit': return () => app.quit();
          default: {
            const v = app[k];
            return typeof v === 'function' ? v.bind(app) : v;
          }
        }
      }
    });

    const fakeIpc = {
      handle(channel, fn) {
        host.handlers.set(channel, fn);
        if (host.view) host.view.webContents.ipc.handle(channel, host.wrap(channel, fn));
      },
      removeHandler(channel) { host.handlers.delete(channel); if (host.view) host.view.webContents.ipc.removeHandler(channel); },
      on(ch, fn) { host.listeners.on(ch, fn); return fakeIpc; },
      once(ch, fn) { host.listeners.once(ch, fn); return fakeIpc; },
      removeListener(ch, fn) { host.listeners.removeListener(ch, fn); return fakeIpc; },
      removeAllListeners(ch) { host.listeners.removeAllListeners(ch); return fakeIpc; }
    };

    function FakeBrowserWindow(opts) {
      const prefs = (opts && opts.webPreferences) || {};
      // okno główne modułu (z preloadem) → widok w oknie Djina; pozostałe (PDF, druk) – prawdziwe ukryte okna
      if (!prefs.preload) return new BrowserWindow(opts);
      return host.createProxy(opts);
    }
    FakeBrowserWindow.getAllWindows = () => BrowserWindow.getAllWindows();
    FakeBrowserWindow.getFocusedWindow = () => BrowserWindow.getFocusedWindow();
    FakeBrowserWindow.fromWebContents = (wc) => (host.view && wc === host.view.webContents ? host.proxy : BrowserWindow.fromWebContents(wc));

    // okna dialogowe modułu przypinamy do okna Djina
    const fakeDialog = new Proxy(dialog, {
      get(t, k) {
        const v = t[k];
        if (typeof v !== 'function') return v;
        return (...args) => {
          if (args[0] === host.proxy) args[0] = host.getWindow();
          return v.apply(t, args);
        };
      }
    });

    const sess = () => session.fromPartition(host.partition);
    const fakeSession = new Proxy(session, { get(t, k) { if (k === 'defaultSession') return sess(); const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; } });
    const fakeProtocol = new Proxy(electron.protocol, {
      get(t, k) {
        if (k === 'registerSchemesAsPrivileged') return () => {}; // schematy rejestruje Djin (przed startem aplikacji)
        if (k === 'handle') return (scheme, fn) => compat.handleProtocol(sess().protocol, scheme, fn);
        if (['unhandle', 'isProtocolHandled'].includes(k)) return (...a) => (typeof sess().protocol[k] === 'function' ? sess().protocol[k](...a) : false);
        const v = t[k];
        return typeof v === 'function' ? v.bind(t) : v;
      }
    });
    // Motyw okna ustawia Djin – moduły mają własne motywy (html[data-theme]), więc ich zmiany nie przestawiają całej aplikacji
    const fakeTheme = new Proxy(electron.nativeTheme, {
      get(t, k) { const v = t[k]; return typeof v === 'function' ? v.bind(t) : v; },
      set() { return true; }
    });
    // Ikona w zasobniku – jedna dla całego Djina; moduły nie tworzą własnych (tworzenie zgłasza błąd, moduł go pomija)
    function FakeTray() { throw new Error('Djin: zasobnik obsługuje powłoka'); }

    return new Proxy(electron, {
      get(t, k) {
        switch (k) {
          case 'app': return fakeApp;
          case 'ipcMain': return fakeIpc;
          case 'BrowserWindow': return FakeBrowserWindow;
          case 'dialog': return fakeDialog;
          case 'session': return fakeSession;
          case 'protocol': return fakeProtocol;
          case 'nativeTheme': return fakeTheme;
          case 'Tray': return FakeTray;
          default: return t[k];
        }
      }
    });
  }

  // Każde wywołanie IPC: { ok, data } jak w module; po zmianach ustawień – synchronizacja kont AI z innymi modułami
  wrap(channel, fn) {
    return async (e, ...args) => {
      const r = await fn(e, ...args);
      this.emit('called', channel);
      return r;
    };
  }

  // Wywołanie kanału modułu z procesu głównego Djina (np. lista uczniów, zapytanie AI z modułu Wzory)
  async invoke(channel, ...args) {
    const fn = this.handlers.get(channel);
    if (!fn) throw new Error(`Moduł ${this.title} nie obsługuje „${channel}”.`);
    const r = await fn({ sender: this.view && this.view.webContents, djin: true }, ...args);
    this.emit('called', channel);
    if (r && typeof r === 'object' && 'ok' in r) { if (!r.ok) throw new Error(r.error); return r.data; }
    return r;
  }

  createProxy(opts) {
    const host = this;
    const prefs = { ...(opts.webPreferences || {}), partition: this.partition };
    const view = compat.createView(prefs);
    view.setBackgroundColor(opts.backgroundColor || '#00000000');
    this.view = view;
    const wc = view.webContents;
    for (const [ch, fn] of this.handlers) wc.ipc.handle(ch, this.wrap(ch, fn));
    wc.ipc.on('app:flushed', (...a) => this.listeners.emit('app:flushed', ...a));
    wc.on('did-finish-load', () => { this.loaded = true; this.emit('loaded'); });
    const win = () => this.getWindow();
    const fwd = new EventEmitter();
    for (const ev of ['maximize', 'unmaximize', 'focus', 'blur', 'minimize', 'restore']) win().on(ev, (...a) => fwd.emit(ev, ...a));
    // wysyłki modułu do jego okna (np. postęp logowania do konta AI) widzi też Centrum AI w powłoce
    const wcOut = new Proxy(wc, {
      get(t, k) {
        if (k === 'send') return (ch, ...a) => { t.send(ch, ...a); host.emit('send', ch, ...a); };
        const v = t[k];
        return typeof v === 'function' ? v.bind(t) : v;
      }
    });
    const proxy = {
      webContents: wcOut,
      id: wc.id,
      loadFile(file, o) { host.pendingLoad = { kind: 'file', target: file, opts: o }; return Promise.resolve(); },
      loadURL(url, o) { host.pendingLoad = { kind: 'url', target: url, opts: o }; return Promise.resolve(); },
      on(ev, fn) { if (ev !== 'close' && ev !== 'closed' && ev !== 'ready-to-show') fwd.on(ev, fn); return proxy; },
      once(ev, fn) { if (ev === 'ready-to-show') return proxy; if (ev !== 'close' && ev !== 'closed') fwd.once(ev, fn); return proxy; },
      removeListener(ev, fn) { fwd.removeListener(ev, fn); return proxy; },
      setMenuBarVisibility() {}, setTitle() {}, setIcon() {}, setProgressBar() {},
      show() { const w = win(); if (w && !w.isDestroyed()) w.show(); },
      showInactive() {}, focus() { const w = win(); if (w && !w.isDestroyed()) w.focus(); },
      hide() {}, // moduły nie chowają okna Djina
      isVisible() { const w = win(); return !!w && !w.isDestroyed() && w.isVisible(); },
      isDestroyed() { const w = win(); return !w || w.isDestroyed() || wc.isDestroyed(); },
      isMinimized() { return win().isMinimized(); },
      isMaximized() { return win().isMaximized(); },
      minimize() { win().minimize(); },
      maximize() { win().maximize(); },
      unmaximize() { win().unmaximize(); },
      restore() { win().restore(); },
      close() { win().close(); },
      destroy() { win().close(); },
      getBounds() { return win().getBounds(); }
    };
    this.proxy = proxy;
    return proxy;
  }

  // Pierwsze otwarcie modułu – wczytanie interfejsu
  ensureLoaded() {
    if (!this.view || !this.pendingLoad) return Promise.reject(new Error(`Moduł ${this.title} nie wystartował.`));
    if (this.loadPromise) return this.loadPromise;
    const wc = this.view.webContents;
    const p = this.pendingLoad;
    this.loadPromise = new Promise((resolve) => {
      if (this.loaded) return resolve();
      wc.once('did-finish-load', () => resolve());
      if (p.kind === 'file') wc.loadFile(p.target, p.opts); else wc.loadURL(p.target, p.opts);
    });
    return this.loadPromise;
  }

  // Zapis oczekujących zmian modułu przed zamknięciem Djina (moduł odpowiada 'app:flushed')
  flush(timeout = 4000) {
    if (!this.view || !this.loaded || this.view.webContents.isDestroyed()) return Promise.resolve();
    return new Promise((resolve) => {
      const t = setTimeout(done, timeout);
      function done() { clearTimeout(t); resolve(); }
      this.listeners.once('app:flushed', done);
      this.view.webContents.send('app:flush');
      // moduły bez obsługi 'app:flush' (Asystent IPET zapisuje od razu) – krótszy czas oczekiwania
      if (this.id === 'ipet') setTimeout(done, 300);
    });
  }

  // Wczytanie procesu głównego modułu (przed app.whenReady Djina)
  load(readyPromise) {
    installHook();
    this.ready = readyPromise;
    const keep = {};
    // zmienne środowiskowe samodzielnych aplikacji nie mogą przestawić folderu danych modułu
    for (const k of ['PORTABLE_EXECUTABLE_DIR', 'KSZOF_DATA_DIR', 'APP_DATA_DIR', 'KSZOF_SHOTS', 'APP_SHOTS', 'KSZOF_EXPORT_DIR']) { keep[k] = process.env[k]; delete process.env[k]; }
    if (process.env.DJIN_EXPORT_DIR) process.env.KSZOF_EXPORT_DIR = process.env.DJIN_EXPORT_DIR; // testy: eksport bez okna zapisu
    try {
      require(path.join(this.dir, 'main', 'main.js'));
    } finally {
      for (const [k, v] of Object.entries(keep)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
      if (process.env.DJIN_EXPORT_DIR) process.env.KSZOF_EXPORT_DIR = process.env.DJIN_EXPORT_DIR;
    }
  }
}

// Przeniesienie danych z samodzielnej aplikacji (przy pierwszym uruchomieniu Djina)
function migrateLegacy(host, legacyNames) {
  if (fs.existsSync(host.dataDir)) return null;
  for (const name of legacyNames) {
    const src = path.join(app.getPath('appData'), name, 'dane');
    if (!fs.existsSync(src)) continue;
    try {
      fs.mkdirSync(path.dirname(host.dataDir), { recursive: true });
      fs.cpSync(src, host.dataDir, { recursive: true, errorOnExist: false });
      return { from: name, path: src };
    } catch (e) { return { from: name, error: e.message }; }
  }
  return null;
}

module.exports = { ModuleHost, migrateLegacy, setHub };
