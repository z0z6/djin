'use strict';
// Djin na Androidzie (Capacitor): `window.djin` dla powłoki bez procesu Electrona.
// Moduły to osobne strony (modules/<id>/index.html) – kafelek przechodzi do nich, a przycisk „Djin” wraca.
(function () {
  if (window.djin) return;
  const KEY = 'djin-ustawienia';
  const DEFAULTS = { cover: { show: true }, hints: true, pion: 'b', ai: {} };
  const merge = (a, b) => {
    const out = Array.isArray(a) ? [...a] : { ...a };
    for (const [k, v] of Object.entries(b || {})) out[k] = v && typeof v === 'object' && !Array.isArray(v) && a && typeof a[k] === 'object' ? merge(a[k], v) : v;
    return out;
  };
  const load = () => { try { return merge(DEFAULTS, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (_) { return merge(DEFAULTS, {}); } };
  const save = (s) => { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch (_) { /* brak miejsca */ } return s; };
  const cap = window.Capacitor;
  const PREF = cap && cap.registerPlugin ? cap.registerPlugin('Preferences') : null;

  const FS = cap && cap.registerPlugin ? cap.registerPlugin('Filesystem') : null;
  const KSZOF_FILES = ['kszof-b-dane.json', 'kszof-wf-dane.json'];
  const readJson = async (path) => { try { return JSON.parse((await FS.readFile({ path, directory: 'DATA', encoding: 'utf8' })).data); } catch (_) { return null; } };
  async function getKey() { try { return PREF ? (await PREF.get({ key: 'anthropic_api_key' })).value || '' : ''; } catch (_) { return ''; } }
  // wybór z Centrum AI: KSzOF zapisuje go w swoich plikach (settings.ai.provider), Asystent IPET używa klucza, gdy jest
  async function provider() {
    const d = FS ? await readJson(KSZOF_FILES[0]) : null;
    const p = d && d.settings && d.settings.ai && d.settings.ai.provider;
    return p === 'api' ? 'api' : p ? 'none' : (await getKey()) ? 'api' : 'none';
  }
  async function setProvider(mode) {
    for (const f of KSZOF_FILES) {
      const d = (await readJson(f)) || {};
      d.settings = d.settings || {};
      d.settings.ai = { ...(d.settings.ai || {}), provider: mode };
      await FS.writeFile({ path: f, directory: 'DATA', encoding: 'utf8', data: JSON.stringify(d), recursive: true });
    }
  }
  async function aiSummary() {
    const key = await getKey();
    const mode = await provider();
    return mode === 'api' ? { mode: 'api', label: 'Klucz API Claude', connected: !!key } : { mode: 'none', label: 'Bez AI', connected: false };
  }
  const unsupported = async () => { throw new Error('Na telefonie AI działa przez klucz API Claude. Konta połączysz w Djinie na komputerze.'); };
  const PAGES = { ipet: 'modules/ipet/index.html', 'kszof-b': 'modules/kszof-b/index.html', 'kszof-wf': 'modules/kszof-wf/index.html', wzory: 'modules/ipet/wzory.html' };

  window.djin = {
    info: async () => ({ version: window.DJIN_VERSION || '', platform: 'android', dataRoot: '', startInfo: { migrated: [] }, ai: await aiSummary(), modules: [{ id: 'ipet', title: 'Asystent IPET', ok: true }, { id: 'kszof-b', title: 'KSzOF-B', ok: true }, { id: 'kszof-wf', title: 'KSzOF-WF', ok: true }] }),
    settings: async () => { const s = load(); let back = false; try { back = sessionStorage.getItem('djin-cover-done') === '1'; } catch (_) { /* brak */ } return back ? merge(s, { cover: { show: false } }) : s; },
    setSettings: async (patch) => save(merge(load(), patch)),
    open: async (id, start) => {
      if (!PAGES[id]) throw new Error('Nieznany moduł: ' + id);
      try { sessionStorage.setItem('djin-cover-done', '1'); } catch (_) { /* brak */ }
      location.href = PAGES[id] + (start ? '?djin=' + encodeURIComponent(JSON.stringify(start)) : '');
      return true;
    },
    home: async () => true,
    ai: aiSummary,
    windowControl: async () => false,
    openExternal: async (u) => { window.open(u, '_blank'); return true; },
    openData: async () => true,
    on: () => () => {},
    // Centrum AI: programy z kontami (Codex, Antigravity, Claude Code, Grok Build) działają tylko na komputerze.
    // Na telefonie wszystkie moduły używają klucza API Claude wklejonego tutaj (Preferences: anthropic_api_key).
    aiCenter: {
      current: async () => ({ provider: await provider(), consent: {} }),
      status: async (id) => (id === 'api' ? { id, hasKey: !!(await getKey()) } : { id, error: 'Na telefonie niedostępne – połącz w Djinie na komputerze' }),
      consent: async () => true, install: unsupported, login: unsupported, code: unsupported, cancel: async () => true, logout: unsupported,
      plan: async () => true, setKey: unsupported, test: unsupported,
      setApiKey: async (k) => { const v = String(k || '').trim(); if (v) await PREF.set({ key: 'anthropic_api_key', value: v }); else await PREF.remove({ key: 'anthropic_api_key' }); return !!v; },
      use: async (id) => {
        if (id !== 'api' && id !== 'none') return unsupported();
        if (id === 'api' && !(await getKey())) throw new Error('Najpierw wklej klucz API Claude.');
        await setProvider(id);
        return aiSummary();
      }
    }
  };
})();
