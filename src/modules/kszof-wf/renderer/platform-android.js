'use strict';
/* global KS, pdfMake */
// Android (Capacitor): ten sam interfejs `window.api` co w Electronie (preload.js).
// Oceny i kartoteka – w prywatnym katalogu aplikacji na urządzeniu (bez kopii w chmurze Google).
// Agent AI korzysta z klucza API Claude; do modelu trafia wyłącznie materiał po pseudonimizacji,
// sprawdzony przez tego samego strażnika prywatności co na komputerze.
(function () {
  if (window.api || !window.Capacitor || !window.Capacitor.isNativePlatform || !window.Capacitor.isNativePlatform()) return;
  const cap = window.Capacitor;
  const FS = cap.registerPlugin('Filesystem');
  const PREF = cap.registerPlugin('Preferences');
  const SHARE = cap.registerPlugin('Share');
  const { ocena: O, bank: B, render: R, questionnaire: Q, prompts: T, privacy: PV, generator: GEN, mergeData: MD } = KS;
  const FILE = 'kszof-wf-dane.json';
  const USERS_FILE = 'kszof-wf-konta.json'; // konta z wersji 1.1–1.2 (scalane przy pierwszym uruchomieniu 1.3)
  const VERSION = '1.3.0';
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));

  const preset = (id, name, fullName, o) => ({ id, name, fullName, institution: '', city: '', signature: '', version: 'k48', refStyle: 'imie', place: 'na zajęciach', extraFields: [], ...o });
  const DEFAULT_SETTINGS = {
    profile: { name: '', title: 'nauczyciel wychowania fizycznego', institution: '', city: '' },
    ai: { provider: 'none', apiModel: 'claude-sonnet-5-5', connected: {}, local: { url: '', model: '' } },
    template: { header: '', signature: '', footnote: '', defaultRefStyle: 'imie', defaultDocType: 'ocena', numberSections: true, ppCodes: false, font: 'Times New Roman', fontSize: 12, lineSpacing: 1.5, marginCm: 2.5, justify: true, firstLineIndent: true },
    presets: [
      preset('k13', 'SP I–III', 'Szkoła Podstawowa Specjalna – klasy I–III', { version: 'k13' }),
      preset('k48', 'SP IV–VIII', 'Szkoła Podstawowa Specjalna – klasy IV–VIII', { version: 'k48' }),
      preset('pdp', 'SPdP', 'Szkoła Specjalna Przysposabiająca do Pracy', { version: 'pdp' })
    ],
    recommendations: null,
    generator: { length: 'normal', dash: true },
    ui: { theme: 'system', accent: 'boisko' }
  };

  function deepMerge(base, extra) {
    if (Array.isArray(base)) return Array.isArray(extra) ? extra : base;
    if (base && typeof base === 'object') {
      const out = { ...base };
      if (extra && typeof extra === 'object' && !Array.isArray(extra)) for (const k of Object.keys(extra)) out[k] = k in base ? deepMerge(base[k], extra[k]) : extra[k];
      return out;
    }
    return extra === undefined ? base : extra;
  }

  async function exists(path) { try { await FS.stat({ path, directory: 'DATA' }); return true; } catch (_) { return false; } }
  const readText = async (path) => (await FS.readFile({ path, directory: 'DATA', encoding: 'utf8' })).data;
  const writeText = (path, text) => FS.writeFile({ path, directory: 'DATA', encoding: 'utf8', data: text, recursive: true });
  const keyName = () => 'anthropic_api_key';
  const startInfo = {};

  // Wersje 1.1–1.2: konta użytkowników → jeden zestaw danych (oceny ze wszystkich kont, ustawienia z ostatnio używanego)
  async function consolidate() {
    if (!(await exists(USERS_FILE))) return;
    let index = { users: [] };
    try { index = JSON.parse(await readText(USERS_FILE)); } catch (_) { /* uszkodzona lista */ }
    const users = MD.orderUsers(index);
    const sources = [];
    for (const u of users) { try { sources.push(JSON.parse(await readText(`uzytkownicy/${MD.safeId(u.id)}/kszof-wf-dane.json`))); } catch (_) { /* brak danych */ } }
    let root = null;
    try { root = JSON.parse(await readText(FILE)); } catch (_) { /* brak */ }
    if (sources.length || root) await writeText(FILE, JSON.stringify(MD.mergeData([...sources, ...(root ? [root] : [])])));
    if (!(await PREF.get({ key: 'anthropic_api_key' })).value) {
      for (const u of users) { const k = await PREF.get({ key: 'anthropic_api_key_' + u.id }); if (k.value) { await PREF.set({ key: 'anthropic_api_key', value: k.value }); break; } }
    }
    await FS.rename({ from: USERS_FILE, to: 'kszof-wf-konta-archiwum.json', directory: 'DATA' });
    startInfo.merged = { users: users.length, opinions: sources.concat(root ? [root] : []).reduce((n, d) => n + ((d.opinions || []).length), 0) };
  }

  let data = null;
  async function load() {
    if (data) return data;
    try { await consolidate(); } catch (e) { startInfo.mergeError = e.message; }
    try {
      let raw;
      try { raw = JSON.parse(await readText(FILE)); } catch (e) {
        // plik uszkodzony lub brak – poprzednia wersja (.bak)
        if (!(await exists(FILE)) && !(await exists(FILE + '.bak'))) throw e;
        raw = JSON.parse(await readText(FILE + '.bak'));
        startInfo.restoredFrom = FILE + '.bak';
      }
      data = { version: 1, settings: deepMerge(clone(DEFAULT_SETTINGS), raw.settings || {}), opinions: raw.opinions || [], people: raw.people || [], library: raw.library || null };
      if (!['none', 'api'].includes(data.settings.ai.provider)) data.settings.ai.provider = 'none';
    } catch (_) {
      data = { version: 1, settings: clone(DEFAULT_SETTINGS), opinions: [], people: [], library: null };
    }
    return data;
  }
  // Zapis: poprzednia wersja → .bak, potem nowy plik. Błąd zapisu wraca do okna (komunikat i ponowienie).
  let saving = Promise.resolve();
  function save() {
    const snapshot = JSON.stringify(data);
    const job = saving.catch(() => {}).then(async () => {
      if (await exists(FILE)) { try { await FS.copy({ from: FILE, to: FILE + '.bak', directory: 'DATA', toDirectory: 'DATA' }); } catch (_) { /* ignore */ } }
      await writeText(FILE, snapshot);
    });
    saving = job.catch((e) => console.error(e));
    return job;
  }
  const library = () => { if (!Array.isArray(data.library)) data.library = clone(B.LIBRARY); return data.library; };
  const recs = () => data.settings.recommendations || clone(B.RECOMMENDATIONS);
  const getOp = (id) => { const op = data.opinions.find((o) => o.id === id); if (!op) throw new Error('Nie znaleziono oceny.'); return O.normalize(op); };
  async function putOp(op) {
    op.updatedAt = new Date().toISOString();
    const i = data.opinions.findIndex((o) => o.id === op.id);
    if (i >= 0) data.opinions[i] = op; else data.opinions.unshift(op);
    try { await save(); } catch (e) { throw new Error('Nie udało się zapisać oceny w pamięci urządzenia: ' + (e.message || e)); }
    return op;
  }

  // ── AI: klucz API Claude ──
  async function getKey() { const r = await PREF.get({ key: keyName() }); return r.value || ''; }
  async function anthropic({ system, prompt }) {
    const key = await getKey();
    if (!key) throw new Error('Brak klucza API. Wklej klucz w Ustawieniach → AI.');
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: data.settings.ai.apiModel || 'claude-sonnet-5-5', max_tokens: 12000, system, messages: [{ role: 'user', content: prompt }] })
    });
    const j = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error('Claude API: ' + ((j.error && j.error.message) || res.status));
    return { text: (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n') };
  }
  // Strażnik prywatności przed każdą wysyłką
  const runFor = (person) => async (req) => {
    if (data.settings.ai.provider !== 'api') throw new Error('Agent AI jest wyłączony. Włącz go w Ustawieniach → AI.');
    const leaks = PV.findLeaks(`${req.system}\n${req.prompt}`, person);
    if (leaks.length) throw new Error(`Strażnik prywatności zablokował wysyłkę: w tekście zostały dane osobowe (${leaks.join(', ')}). Usuń je z opisów lub notatek i spróbuj ponownie.`);
    return anthropic(req);
  };

  // ── PDF (pdfmake) z modelu dokumentu ──
  function toPdf(model) {
    const f = model.format;
    const pt = (cm) => cm * 28.35;
    const content = [];
    for (const b of model.blocks) {
      const st = R.paraStyle(b, f);
      if (b.kind === 'chart') {
        // wykres profilu – ta sama siatka co w DOCX i PDF z komputera (render.js → chartGrid)
        const g = R.chartGrid(b), C = R.CHART, fs = f.size - 2;
        const cell = (text, o = {}) => ({ text, fontSize: fs, alignment: o.align || 'center', bold: !!o.bold, fillColor: o.fill ? '#' + o.fill : undefined, colSpan: o.span || undefined });
        const head = [cell('Obszar', { align: 'left', bold: 1, fill: C.head })];
        for (let k = 0; k < g.max; k++) { head.push(cell(String(k + 1), { align: 'right', bold: 1, fill: C.head, span: g.per })); for (let j = 1; j < g.per; j++) head.push({}); }
        head.push(cell(b.valueLabel || 'Średnia', { bold: 1, fill: C.head }));
        if (g.hasDelta) head.push(cell(b.deltaLabel || 'Zmiana', { bold: 1, fill: C.head }));
        const body = [head, ...b.rows.map((r) => [cell(r.label, { align: 'left' }), ...Array.from({ length: g.n }, (_, i) => ({ text: '', fillColor: '#' + g.fill(r, i) })), cell(r.display, { bold: 1 }), ...(g.hasDelta ? [cell(r.delta || '')] : [])])];
        const nCols = g.cols.length, barStart = 1, barEnd = g.n; // pionowe linie tylko na brzegach słupka i co 1 punkt skali
        content.push({ table: { headerRows: 1, dontBreakRows: true, widths: g.cols.map((w) => w + '%'), body },
          layout: { hLineWidth: () => 0.5, hLineColor: () => '#' + C.line, vLineColor: () => '#' + C.line,
            vLineWidth: (i) => (i <= barStart || i > barEnd || i === nCols ? 0.5 : (i - barStart) % g.per === 0 ? 0.5 : 0) }, margin: [0, 4, 0, 6] });
        continue;
      }
      if (b.kind === 'table') {
        const body = b.rows.map((r, ri) => r.map((c, ci) => ({ text: c, bold: (b.header && ri === 0) || (b.lastBold && ri === b.rows.length - 1), fillColor: b.header && ri === 0 ? '#e7ecf2' : undefined, alignment: ci === 0 ? 'left' : 'center', fontSize: f.size - 2 })));
        content.push({ table: { headerRows: b.header ? 1 : 0, dontBreakRows: true, widths: (b.widths || b.rows[0].map(() => 100 / b.rows[0].length)).map((w) => w + '%'), body }, layout: { hLineWidth: () => 0.5, vLineWidth: () => 0.5, hLineColor: () => '#808080', vLineColor: () => '#808080' }, margin: [0, 4, 0, 6] });
        continue;
      }
      const runs = b.runs.map((r) => ({ text: r.text.replace(/^\t/, '   '), bold: !!r.bold, italics: !!r.italic }));
      const item = {
        text: b.kind === 'bullet' ? [{ text: '–  ' }, ...runs] : runs,
        fontSize: st.size, lineHeight: st.line * 1.05,
        alignment: b.align === 'both' ? 'justify' : b.align || 'left',
        margin: [pt(st.left || 0), st.before, 0, st.after]
      };
      if (st.indentFirst) item.leadingIndent = pt(st.indentFirst);
      if (b.pageBreak) item.pageBreak = 'before';
      content.push(item);
    }
    return { pageSize: 'A4', pageMargins: pt(f.marginCm), content, defaultStyle: { font: 'Roboto', fontSize: f.size } };
  }
  async function share(name, base64) {
    const r = await FS.writeFile({ path: 'eksport/' + name, directory: 'CACHE', data: base64, recursive: true });
    try { await SHARE.share({ title: name, url: r.uri, dialogTitle: 'Zapisz lub wyślij dokument' }); } catch (_) { /* anulowano */ }
    return { path: '' };
  }
  async function exportModel(model, base, format) {
    if (format === 'pdf') {
      const b64 = await new Promise((resolve) => pdfMake.createPdf(toPdf(model)).getBase64(resolve));
      return share(base + '.pdf', b64);
    }
    return share(base + '.docx', await R.renderDocx(model, { type: 'base64' }));
  }

  const listeners = {};
  const emit = (ch, payload) => (listeners[ch] || []).forEach((fn) => { try { fn(payload); } catch (_) { /* ignore */ } });
  const listItem = (op) => ({ id: op.id, name: O.fullName(op.person), date: op.date, updatedAt: op.updatedAt, docType: op.docType, version: op.version, className: op.school.className, preset: '', progress: O.progress(op, library()) });
  const fail = async () => { throw new Error('Na Androidzie agent AI korzysta z klucza API Claude (Ustawienia → AI).'); };

  window.api = {
    info: async () => ({ version: VERSION, platform: 'android', dataDir: 'pamięć aplikacji na urządzeniu', portable: false }),

    // ── dane: stan przy starcie, kopia zapasowa, odtworzenie ──
    dataStatus: async () => { await load(); return startInfo; },
    backupData: async () => { await load(); await share(`KSzOF-WF kopia ${new Date().toISOString().slice(0, 10)}.json`, btoa(unescape(encodeURIComponent(JSON.stringify({ ...data, exportedAt: new Date().toISOString(), app: 'KSzOF-WF' }))))); return { path: 'udostępniono' }; },
    restoreData: async (text) => {
      await load();
      let d;
      try { d = JSON.parse(String(text || '').replace(/^\uFEFF/, '')); } catch (_) { throw new Error('Plik kopii jest uszkodzony albo to nie jest plik JSON.'); }
      if (!d || typeof d !== 'object' || !(Array.isArray(d.opinions) || d.settings)) throw new Error('To nie jest kopia danych KSzOF-WF.');
      try { await writeText(`kopie/przed-odtworzeniem-${Date.now()}.json`, JSON.stringify(data)); } catch (_) { /* ignore */ }
      data = { version: 1, settings: deepMerge(clone(DEFAULT_SETTINGS), d.settings || {}), opinions: d.opinions || [], people: d.people || [], library: d.library || null };
      await save();
      return { opinions: data.opinions.length, people: data.people.length };
    },
    openBackups: async () => true,
    flushed: () => {},

    // ── generator ocen opisowych ──
    aiAssessment: async (id, opts) => {
      await load();
      const o = { scope: 'all', length: 'normal', dash: true, ...(opts || {}) };
      const op = { ...getOp(id), docTerm: o.term || null };
      const draft = GEN.generate(op, { ...o, recs: recs() });
      const material = O.aiMaterial(op, library());
      if (o.scope !== 'all') material.obszary = material.obszary.filter((a) => a.id === o.scope);
      const text = await T.generateAssessment(runFor(op.person), { draft, material, length: o.length, scope: o.scope === 'all' ? 'all' : (material.obszary[0] || {}).nazwa || o.scope, person: op.person, refName: O.refName(op.person) });
      return { text, provider: 'Claude (klucz API)' };
    },
    windowControl: async () => false,
    getSettings: async () => { await load(); return { settings: data.settings, hasApiKey: !!(await getKey()), claudePath: null }; },
    setSettings: async (patch) => {
      await load(); data.settings = deepMerge(data.settings, patch); if (patch && Array.isArray(patch.presets)) data.settings.presets = patch.presets; await save();
      return data.settings;
    },
    setApiKey: async (k) => { if (k && k.trim()) await PREF.set({ key: keyName(), value: k.trim() }); else await PREF.remove({ key: keyName() }); return !!(await getKey()); },
    setAiMode: async (mode) => { await load(); data.settings.ai.provider = mode === 'api' ? 'api' : 'none'; await save(); return data.settings; },
    testAi: async () => { await load(); const r = await anthropic({ system: 'Jesteś testem połączenia.', prompt: 'Odpowiedz dokładnie tekstem: OK' }); return 'Połączenie działa: ' + r.text.trim().slice(0, 40); },
    accountStatus: async (id) => ({ id, installed: false, loggedIn: false, unsupported: true }),
    accountInstall: fail, accountLogin: fail, accountCode: async () => false, accountCancel: async () => true, accountLogout: async (id) => ({ id }), accountPlan: async (id) => ({ id }), accountBrowse: async () => null,
    localStatus: async () => ({ installed: false, running: false, models: [] }), localStart: fail, localInstall: fail, localPull: fail, localCancelPull: async () => true, localBrowse: async () => null,

    getLibrary: async () => { await load(); return library(); },
    setLibrary: async (lib) => { await load(); data.library = lib; await save(); return lib; },
    resetLibrary: async () => { await load(); data.library = clone(B.LIBRARY); await save(); return data.library; },
    getRecs: async () => { await load(); return recs(); },
    setRecs: async (r) => { await load(); data.settings.recommendations = r; await save(); return r; },
    resetRecs: async () => { await load(); data.settings.recommendations = null; await save(); return recs(); },

    listOpinions: async () => { await load(); return data.opinions.map((o) => listItem(O.normalize(o))); },
    createOpinion: async (opts) => {
      await load();
      const o = opts || {};
      const pr = data.settings.presets.find((x) => x.id === o.presetId) || null;
      const op = O.emptyOcena(uuid(), { refStyle: data.settings.template.defaultRefStyle, docType: o.docType || data.settings.template.defaultDocType, version: (pr && pr.version) || o.version || 'k48' });
      if (pr) { op.presetId = pr.id; op.person.refStyle = pr.refStyle || op.person.refStyle; op.person.place = pr.place || ''; }
      return putOp(op);
    },
    getOpinion: async (id) => { await load(); return clone(O.refreshAuto(getOp(id), library())); },
    saveOpinion: async (op, refresh) => { await load(); O.normalize(op); if (refresh) O.refreshAuto(op, library()); return clone(await putOp(clone(op))); },
    duplicateOpinion: async (id) => { await load(); const c = clone(getOp(id)); c.id = uuid(); c.createdAt = new Date().toISOString(); return putOp(c); },
    removeOpinion: async (id) => { await load(); data.opinions = data.opinions.filter((o) => o.id !== id); await save(); return true; },
    previewOpinion: async (id, kind) => { await load(); const m = O.buildModel(getOp(id), library(), data.settings, kind ? { docType: kind } : null); return { html: R.renderBody(m), format: m.format, fontCss: R.FONT_FALLBACK[m.format.font] || 'serif' }; },
    exportOpinion: async (id, format, kind) => {
      await load();
      const op = getOp(id);
      if (!O.fullName(op.person)) throw new Error('Uzupełnij imię i nazwisko ucznia.');
      const ov = kind ? { docType: kind } : null;
      return exportModel(O.buildModel(op, library(), data.settings, ov), O.fileBase(op, ov), format);
    },
    // Druk na telefonie: PDF przez „Udostępnij” (Android oferuje tam drukowanie)
    printOpinion: async (id, kind) => {
      await load();
      const op = getOp(id);
      const ov = kind ? { docType: kind } : null;
      await exportModel(O.buildModel(op, library(), data.settings, ov), O.fileBase(op, ov), 'pdf');
      return { printed: false, shared: true };
    },
    printBlank: async (version) => { await load(); await exportModel(Q.buildModel({ version: version || 'all', manual: !version || version === 'all', settings: data.settings }), Q.fileBase(version), 'pdf'); return { printed: false, shared: true }; },
    exportBlank: async (version, format) => { await load(); return exportModel(Q.buildModel({ version: version || 'all', manual: !version || version === 'all', settings: data.settings }), Q.fileBase(version), format); },

    listPeople: async () => { await load(); return data.people; },
    importPeopleFile: async () => { throw new Error('Na telefonie wklej tabelę skopiowaną z Vulcana lub arkusza.'); },
    importPeopleText: async (text) => {
      await load();
      const people = KS.people.textToPeople(String(text || ''));
      if (!people.length) throw new Error('We wklejonym tekście nie znalazłem żadnej osoby z imieniem i nazwiskiem.');
      const key = (p) => (p.pesel ? 'p:' + p.pesel : `n:${p.lastName}|${p.firstName}|${p.birthDate}`.toLowerCase());
      const map = new Map(data.people.map((p) => [key(p), p]));
      let added = 0, updated = 0;
      for (const p of people) { const k = key(p); if (map.has(k)) { Object.assign(map.get(k), p, { id: map.get(k).id }); updated++; } else { map.set(k, p); data.people.push(p); added++; } }
      data.people.sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'pl'));
      await save();
      return { added, updated, total: data.people.length };
    },
    removePerson: async (id) => { await load(); data.people = data.people.filter((p) => p.id !== id); await save(); return true; },
    clearPeople: async () => { await load(); data.people = []; await save(); return true; },

    compose: async (id) => {
      await load();
      const op = getOp(id);
      const step = (n) => emit('agent:step', { id, n });
      step(1);
      const material = O.aiMaterial(op, library());
      step(2); step(3);
      const r = await T.composeDocument(runFor(op.person), { material, person: op.person, refName: O.refName(op.person) });
      step(4);
      return { ...r, provider: 'Klucz API Claude' };
    },
    polishArea: async (id, catId) => {
      await load();
      const op = getOp(id);
      const c = library().find((x) => x.id === catId);
      const { parts, extra } = O.sectionTexts(op, c);
      const text = await T.polishArea(runFor(op.person), { areaName: c.name, parts, extra, notes: op.notes, person: op.person, refName: O.refName(op.person) });
      return { text, provider: 'Klucz API Claude' };
    },
    proposeSummary: async (id) => {
      await load();
      const op = getOp(id);
      const sections = library().map((c) => ({ name: c.name, text: O.areaText(op, c) })).filter((s) => s.text);
      if (String(op.progress || '').trim()) sections.push({ name: 'Postępy', text: op.progress });
      const cur = O.currentTerm(op);
      const r = await T.proposeSummary(runFor(op.person), { sections, docLabel: O.docTypeOf(op).label, supportLevel: cur ? O.termLists(cur).supports.join(', ') : '', person: op.person, refName: O.refName(op.person), notes: op.notes });
      return { ...r, provider: 'Klucz API Claude' };
    },

    showFile: async () => true,
    openFile: async () => true,
    openExternal: async (u) => { if (/^https:\/\//.test(u)) window.open(u, '_system'); },
    on: (channel, fn) => { (listeners[channel] = listeners[channel] || []).push(fn); return () => { listeners[channel] = (listeners[channel] || []).filter((x) => x !== fn); }; }
  };
})();
