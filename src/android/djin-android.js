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

  async function aiSummary() {
    let key = '';
    try { key = PREF ? (await PREF.get({ key: 'anthropic_api_key' })).value || '' : ''; } catch (_) { /* brak wtyczki */ }
    return key ? { mode: 'api', label: 'Claude (klucz API)', connected: true } : { mode: 'none', label: 'Bez AI', connected: false };
  }
  const unsupported = async () => { throw new Error('Na Androidzie konta AI łączy się w module: Ustawienia → AI → klucz API Claude.'); };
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
    // Na telefonie moduły używają klucza API Claude wpisanego w ich ustawieniach.
    aiCenter: {
      current: async () => ({ provider: (await aiSummary()).mode, consent: {} }),
      status: async (id) => ({ id, error: id === 'local' ? 'Na telefonie niedostępne' : 'Na telefonie niedostępne – w Asystencie IPET i KSzOF użyj klucza API (Ustawienia → AI)' }),
      consent: async () => true, install: unsupported, login: unsupported, code: unsupported, cancel: async () => true, logout: unsupported,
      plan: async () => true, setKey: unsupported, test: unsupported, use: async (id) => { if (id !== 'none') return unsupported(); return true; }
    }
  };
})();
