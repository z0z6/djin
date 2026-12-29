'use strict';
// Djin na Androidzie (Capacitor): `window.djin` dla powłoki bez procesu Electrona.
// Moduły to osobne strony (modules/<id>/index.html) – kafelek przechodzi do nich, a przycisk „Djin” wraca.
(function () {
  if (window.djin) return;
  const KEY = 'djin-ustawienia';
  const DEFAULTS = { cover: { show: true }, hints: true, role: null, tiles: {}, pion: 'b', ai: {} };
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
  const writeJson = (path, obj) => FS.writeFile({ path, directory: 'DATA', encoding: 'utf8', data: JSON.stringify(obj), recursive: true });
  // dane dla kafelków: uczniowie („Dla kogo?”), arkusze KSzOF i wspólne dane szkoły – z plików modułów na tym telefonie (dane.js)
  const FILES = { ipet: 'asystent-ipet-dane.json', 'kszof-b': 'kszof-b-dane.json', 'kszof-wf': 'kszof-wf-dane.json', wzory: 'wzory-dane.json' };
  const PRESETS = [['k13', 'SP I–III', 'Szkoła Podstawowa Specjalna – klasy I–III'], ['k48', 'SP IV–VIII', 'Szkoła Podstawowa Specjalna – klasy IV–VIII'], ['pdp', 'SPdP', 'Szkoła Specjalna Przysposabiająca do Pracy']].map(([id, name, fullName]) => ({ id, name, fullName, version: id })); // gdy modułu jeszcze nie otwarto
  async function moduleFiles() { const out = {}; for (const [id, f] of Object.entries(FILES)) out[id] = (FS && (await readJson(f))) || {}; return out; }
  async function pupils() {
    const d = await moduleFiles(); const presets = {};
    for (const id of ['kszof-b', 'kszof-wf']) { const p = (d[id].settings || {}).presets; presets[id] = Array.isArray(p) ? p.map(({ id: pid, name, fullName, version }) => ({ id: pid, name, fullName, version })) : PRESETS; }
    return { students: window.DANE.pupils({ ipet: d.ipet.students, wzory: d.wzory.students, 'kszof-b': d['kszof-b'], 'kszof-wf': d['kszof-wf'] }), presets, schoolYear: window.DANE.schoolYear() };
  }
  const settingsOf = (d) => Object.fromEntries(Object.keys(FILES).map((id) => [id, d[id].settings || {}]));
  async function setSchool(form) {
    const d = await moduleFiles(); const p = window.DANE.schoolPatches(settingsOf(d), form || {});
    for (const id of Object.keys(p)) { d[id].settings = merge(d[id].settings || {}, p[id]); await writeJson(FILES[id], d[id]); }
    return window.DANE.readSchool(settingsOf(d));
  }
  // ── usuwanie zbiorcze, Zapisz / Odczytaj (zbior.js, skarbiec.js) – na plikach modułów w telefonie ──
  const uid = () => (window.crypto.randomUUID ? window.crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2, 10));
  const saveFiles = async (d) => { for (const [id, f] of Object.entries(FILES)) if (Object.keys(d[id]).length) await writeJson(f, d[id]); };
  const readB64 = async (path) => { try { return (await FS.readFile({ path, directory: 'DATA' })).data; } catch (_) { return null; } };
  const KOPIE = 'kopie'; // wspólny folder kopii KSzOF na telefonie
  const listDir = async (path) => { try { return (await FS.readdir({ path, directory: 'DATA' })).files.map((f) => (typeof f === 'string' ? f : f.name)); } catch (_) { return []; } };
  const titles = () => Object.fromEntries(window.ROLE.TILES.filter((t) => t.doc).map((t) => [t.doc, t.title]));
  const data = {
    list: async () => {
      const L = window.ZBIOR.listAll(await moduleFiles(), (t) => titles()[t] || t);
      L.kopie = (await listDir(KOPIE)).map((f) => ({ id: f, name: f, what: '', date: '' }));
      return L;
    },
    preview: async (sel) => { const P = window.ZBIOR.preview(await moduleFiles(), sel); P.counts.kopie = (sel.kopie || []).length; return P; },
    remove: async (sel) => {
      const d = await moduleFiles(), failed = []; let unread = 0;
      const R = window.ZBIOR.remove(d, sel);
      await saveFiles(d);
      for (const f of sel.kopie || []) { try { await FS.deleteFile({ path: `${KOPIE}/${f}`, directory: 'DATA' }); } catch (_) { failed.push(f); } }
      for (const id of R.scanDirs) {
        for (const f of await listDir('skany/' + id)) { try { await FS.deleteFile({ path: `skany/${id}/${f}`, directory: 'DATA' }); } catch (_) { failed.push(f); } }
        try { await FS.rmdir({ path: 'skany/' + id, directory: 'DATA', recursive: true }); } catch (_) { /* brak folderu */ }
      }
      // kopie: poprzedni zapis KSzOF (.bak) i folder kopii
      const clean = async (path, id) => {
        let text; try { text = (await FS.readFile({ path, directory: 'DATA', encoding: 'utf8' })).data; } catch (_) { return; }
        let b; try { b = JSON.parse(text); } catch (_) { unread++; return; }
        const X = id ? { [id]: b } : { 'kszof-b': b }; let ch = window.ZBIOR.strip(X, R.X);
        if (!id) ch = window.ZBIOR.strip({ 'kszof-wf': b }, R.X) || ch;
        if (ch) await writeJson(path, b);
      };
      for (const id of ['kszof-b', 'kszof-wf']) await clean(FILES[id] + '.bak', id);
      for (const f of await listDir(KOPIE)) await clean(`${KOPIE}/${f}`, null);
      return { counts: R.counts, failed, unread };
    }
  };
  const toB64 = (u) => new Promise((ok, err) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1]); r.onerror = err; r.readAsDataURL(new Blob([u])); });
  let opened = null; // { token, buf, payload }
  const vault = {
    export: async (pw) => {
      const st = window.SKARBIEC.passwordStrength(pw); if (!st.ok) throw new Error(st.reason);
      const d = await moduleFiles(), payload = { app: window.DJIN_VERSION || '', created: new Date().toISOString(), data: window.ZBIOR.collect(d), scans: {}, templates: {} };
      for (const s of Object.values(payload.data.ipet.students)) for (const sc of s.scans || []) { const b = await readB64(`skany/${s.id}/${sc.id}`); if (b) payload.scans[`${s.id}/${sc.id}`] = b; }
      for (const t of d.wzory.myTemplates || []) if (t.base64) payload.templates[t.file || `${t.id}.docx`] = t.base64;
      const buf = await window.SKARBIEC.seal(payload, pw), name = `Djin – dane ${new Date().toLocaleDateString('sv')}.djin`;
      const r = await FS.writeFile({ path: 'eksport/' + name, directory: 'CACHE', data: await toB64(buf), recursive: true });
      await cap.registerPlugin('Share').share({ title: name, url: r.uri, dialogTitle: 'Zapisz lub wyślij plik z danymi' });
      return { name, size: buf.length, uczniowie: window.ZBIOR.contents(payload, {}).people.length };
    },
    // wybór pliku otwiera okno systemowe – wywołuj wprost z kliknięcia
    pick: () => new Promise((ok, err) => {
      const i = document.createElement('input'); i.type = 'file';
      i.onchange = async () => { try { const f = i.files[0]; if (!f) return ok(null); ok(await vault.take(f)); } catch (e) { err(e); } };
      i.oncancel = () => ok(null); i.click();
    }),
    take: async (f) => { const buf = new Uint8Array(await f.arrayBuffer()); window.SKARBIEC.inspect(buf); opened = { token: uid(), buf }; return { token: opened.token, name: f.name }; },
    open: async (token, pw) => { if (!opened || opened.token !== token) throw new Error('Wybierz plik jeszcze raz.'); opened.payload = await window.SKARBIEC.unseal(opened.buf, pw); return window.ZBIOR.contents(opened.payload, await moduleFiles()); },
    apply: async (token, sel) => {
      if (!opened || opened.token !== token || !opened.payload) throw new Error('Wybierz plik jeszcze raz.');
      const d = await moduleFiles(), R = window.ZBIOR.merge(d, opened.payload, sel, { newId: uid });
      // na telefonie plik szablonu leży w danych Wzorów
      for (const t of d.wzory.myTemplates) if (!t.base64 && R.files[t.file]) t.base64 = R.files[t.file];
      for (const [k, b] of Object.entries(R.scans)) await FS.writeFile({ path: 'skany/' + k, directory: 'DATA', data: b, recursive: true });
      await saveFiles(d); opened = null;
      return R.counts;
    },
    cancel: async () => { opened = null; return true; }
  };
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
      // zadanie z danymi ucznia idzie przez pamięć karty, a nie w adresie strony
      if (start && start.person) { sessionStorage.setItem('djin-start', JSON.stringify(start)); location.href = PAGES[id] + '?djin=karta'; return true; }
      location.href = PAGES[id] + (start ? '?djin=' + encodeURIComponent(JSON.stringify(start)) : '');
      return true;
    },
    home: async () => true,
    pupils,
    school: async () => window.DANE.readSchool(settingsOf(await moduleFiles())),
    setSchool,
    data,
    vault,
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
