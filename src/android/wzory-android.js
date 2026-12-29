'use strict';
/* global WZORY, IPET */
// Wzory na Androidzie (Capacitor): ten sam `window.api` co w Electronie (src/modules/wzory/preload.js).
// Dane w prywatnym katalogu aplikacji, uczniowie z plików Asystenta IPET i KSzOF na tym urządzeniu,
// DOCX przez JSZip w przeglądarce, zapis przez „Udostępnij”, AI – klucz API Claude (jak w modułach).
(function () {
  if (window.api || !window.Capacitor || !window.Capacitor.isNativePlatform || !window.Capacitor.isNativePlatform()) return;
  const cap = window.Capacitor;
  const FS = cap.registerPlugin('Filesystem');
  const PREF = cap.registerPlugin('Preferences');
  const SHARE = cap.registerPlugin('Share');
  const FILE = 'wzory-dane.json';
  const DEFAULT = { version: 1, settings: { szkola: '', dyrektor: '', miejscowosc: '', rokSzkolny: '', autor: '' }, myTemplates: [], drafts: [], students: [] };
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  let data = null;

  const readJson = async (path) => { try { return JSON.parse((await FS.readFile({ path, directory: 'DATA', encoding: 'utf8' })).data); } catch (_) { return null; } };
  async function load() { if (!data) data = { ...JSON.parse(JSON.stringify(DEFAULT)), ...((await readJson(FILE)) || {}) }; return data; }
  async function save() { await FS.writeFile({ path: FILE, directory: 'DATA', encoding: 'utf8', data: JSON.stringify(data), recursive: true }); }

  async function shareFile(name, base64) {
    const safe = String(name || 'dokument.docx').replace(/[\\/:*?"<>|]+/g, '_');
    const r = await FS.writeFile({ path: 'eksport/' + safe, directory: 'CACHE', data: base64, recursive: true });
    await SHARE.share({ title: safe, url: r.uri, dialogTitle: 'Zapisz lub wyślij dokument' });
    return { path: safe };
  }

  async function pool() {
    const out = [];
    const ipet = await readJson('asystent-ipet-dane.json');
    const students = ipet && ipet.students ? (Array.isArray(ipet.students) ? ipet.students : Object.values(ipet.students)) : [];
    for (const s of students) if (s && s.personal) out.push({ source: 'Asystent IPET', key: 'ipet:' + s.id, personal: { ...s.personal }, codes: s.codes || [] });
    for (const [file, title, id] of [['kszof-b-dane.json', 'KSzOF-B', 'kszof-b'], ['kszof-wf-dane.json', 'KSzOF-WF', 'kszof-wf']]) {
      const d = await readJson(file);
      for (const op of (d && d.opinions) || []) {
        const p = op.person || {};
        if (!p.firstName && !p.lastName) continue;
        const sc = op.school || {};
        out.push({ source: title, key: id + ':' + op.id, personal: { imie: p.firstName, nazwisko: p.lastName, dataUrodzenia: p.birthDate, pesel: p.pesel, adres: p.address, klasa: sc.className, nrOrzeczenia: sc.orzeczenieNo, dataOrzeczenia: sc.orzeczenieDate, poradnia: sc.orzeczeniePpp, okres: sc.orzeczenieOkres } });
      }
    }
    const seen = new Set();
    return out.filter((s) => { const k = `${s.personal.imie || ''} ${s.personal.nazwisko || ''}`.trim().toLowerCase(); if (!k || seen.has(k)) return false; seen.add(k); return true; });
  }

  // uczniowie z dokumentów → pliki Asystenta IPET i KSzOF (moduły wczytują je przy otwarciu)
  async function importStudents(list) {
    const UCZ = window.DOK.uczniowie; const now = new Date().toISOString();
    const write = (path, obj) => FS.writeFile({ path, directory: 'DATA', encoding: 'utf8', data: JSON.stringify(obj), recursive: true });
    const ipet = (await readJson('asystent-ipet-dane.json')) || {};
    const students = (ipet.students = Array.isArray(ipet.students) ? Object.fromEntries(ipet.students.map((s) => [s.id, s])) : ipet.students || {});
    const mine = Object.values(students).map((s) => ({ ...s }));
    const plan = UCZ.planImport(list, mine, data.students, { privacy: IPET.privacy, settings: ipet.settings, newId: uid });
    for (const { student, scans } of plan.items) {
      for (const sc of scans) { const id = `${uid()}.jpg`; await FS.writeFile({ path: `skany/${student.id}/${id}`, directory: 'DATA', data: sc.data, recursive: true }); student.scans = [...(student.scans || []), { id, name: sc.name }]; }
      student.updatedAt = now; if (!student.createdAt) student.createdAt = now; students[student.id] = student;
    }
    await write('asystent-ipet-dane.json', ipet);
    for (const f of ['kszof-b-dane.json', 'kszof-wf-dane.json']) { const d = (await readJson(f)) || {}; d.people = UCZ.mergePeople(d.people || [], plan.people); await write(f, d); }
    if (Object.keys(plan.moved).length) { data.students = data.students.filter((x) => !plan.moved[x.key]); for (const d of data.drafts) if (plan.moved[d.studentKey]) d.studentKey = plan.moved[d.studentKey]; await save(); }
    return { added: plan.added, updated: plan.updated, keys: plan.keys };
  }

  // strażnik prywatności Wzorów (jak src/modules/wzory/main/guard.js) + wszyscy uczniowie, zespół i szkoła z Asystenta IPET
  async function guard(text, student) {
    const s = data.settings || {};
    const extra = [];
    const ipet = (await readJson('asystent-ipet-dane.json')) || {};
    for (const st of Object.values(ipet.students || {})) if (st && st.personal) extra.push(...IPET.privacy.secretsFor(st));
    const set = ipet.settings || {};
    for (const m of set.team || []) if (m && m.name) for (const t of m.name.split(/\s+/)) if (t.length >= 3) extra.push({ value: t, ph: 'OSOBA', kind: 'name' });
    if (set.school && set.school.nazwa && set.school.nazwa.length >= 6) extra.push({ value: set.school.nazwa, ph: 'SZKOLA' });
    for (const p of await pool()) extra.push(...IPET.privacy.secretsFor({ personal: p.personal }));
    if (s.szkola && s.szkola.length >= 6) extra.push({ value: s.szkola, ph: 'SZKOLA' });
    for (const t of String(s.dyrektor || '').split(/\s+/)) if (t.length >= 3) extra.push({ value: t, ph: 'OSOBA', kind: 'name' });
    const leaks = IPET.privacy.findLeaks(text, [...IPET.privacy.secretsFor(student || {}), ...extra]);
    if (leaks.length) throw new Error(`Strażnik prywatności zablokował wysyłkę do AI – w treści wykryto: ${[...new Set(leaks.map((l) => `${l.kind} (${l.sample})`))].slice(0, 5).join(', ')}.`);
  }
  async function apiKey() { try { return (await PREF.get({ key: 'anthropic_api_key' })).value || ''; } catch (_) { return ''; } }

  const D = () => WZORY.docx;
  // układ telefonu z Asystenta IPET (styles.css: body.mobile – dolny pasek zakładek)
  const mobile = () => { document.body.classList.add('mobile'); const st = document.createElement('style'); st.textContent = 'body.mobile .side-note{display:none}'; document.head.appendChild(st); };
  if (document.body) mobile(); else document.addEventListener('DOMContentLoaded', mobile);
  window.api = {
    info: async () => ({ platform: 'android', dataDir: '' }),
    getState: async () => { await load(); return { settings: data.settings, myTemplates: data.myTemplates.map(({ base64, ...t }) => t), drafts: data.drafts.map(({ id, title, studentName, templateId, kind, updatedAt }) => ({ id, title, studentName, templateId, kind, updatedAt })), students: data.students }; },
    setSettings: async (patch) => { await load(); data.settings = { ...data.settings, ...(patch || {}) }; await save(); return data.settings; },
    studentsPool: async () => { await load(); return [...data.students.map((s) => ({ ...s, source: 'Wzory' })), ...(await pool())]; },
    studentDocs: async (personal) => { await load(); const ipet = (await readJson('asystent-ipet-dane.json')) || {}; return window.DANE.pupilDocs({ ipet: ipet.students, wzory: data.students, 'kszof-b': (await readJson('kszof-b-dane.json')) || {}, 'kszof-wf': (await readJson('kszof-wf-dane.json')) || {} }, personal || {}); },
    saveStudent: async (s) => { await load(); if (!s || !s.personal || !(s.personal.imie || s.personal.nazwisko)) throw new Error('Podaj imię i nazwisko ucznia.'); const st = { key: s.key || 'wzory:' + uid(), personal: { ...s.personal } }; data.students = [st, ...data.students.filter((x) => x.key !== st.key)]; await save(); return st; },
    importStudents: async (list) => { await load(); return importStudents(list); },
    saveDraft: async (d) => { await load(); const item = { ...d, id: d.id || uid(), updatedAt: new Date().toISOString() }; data.drafts = [item, ...data.drafts.filter((x) => x.id !== item.id)].slice(0, 200); await save(); return item; },
    getDraft: async (id) => { await load(); return data.drafts.find((x) => x.id === id) || null; },
    deleteDraft: async (id) => { await load(); data.drafts = data.drafts.filter((x) => x.id !== id); await save(); return true; },
    pickFiles: async () => [],
    analyzeDocx: async (src) => { await load(); const b64 = src.id ? (data.myTemplates.find((t) => t.id === src.id) || {}).base64 : src.base64; return D().analyzeDocx(b64); },
    docxText: async (b64) => D().docxText(b64),
    saveOwnTemplate: async ({ id, name, base64, fields, kind, scope, tables }) => { await load(); const old = id ? data.myTemplates.find((x) => x.id === id) : null; const t = { id: old ? old.id : uid(), name: name || 'Mój wzór', base64, fields: fields || [], createdAt: old ? old.createdAt : new Date().toISOString() }; if (kind) Object.assign(t, { kind, scope: scope || 'participant', tables: tables || [] }); data.myTemplates = [t, ...data.myTemplates.filter((x) => x.id !== t.id)]; await save(); const { base64: _b, ...meta } = t; return meta; },
    ownTemplateFile: async (id) => { await load(); const t = data.myTemplates.find((x) => x.id === id); if (!t) throw new Error('Nie znaleziono szablonu – mógł zostać usunięty.'); return t.base64; },
    deleteOwnTemplate: async (id) => { await load(); data.myTemplates = data.myTemplates.filter((t) => t.id !== id); await save(); return true; },
    fillDocx: async ({ source, values, name }) => { await load(); const b64 = source.id ? (data.myTemplates.find((t) => t.id === source.id) || {}).base64 : source.base64; return shareFile(name, await D().fillDocx(b64, values || {})); },
    saveFile: async ({ name, base64 }) => shareFile(name, base64),
    aiRun: async (req, student) => {
      await load();
      await guard(`${req.system}\n${req.prompt}`, student);
      const ipetSet = ((await readJson('asystent-ipet-dane.json')) || {}).settings || {};
      const key = await apiKey();
      if (!key) throw new Error('Brak klucza API Claude. Wklej go w Centrum AI (przycisk na górnym pasku Djina).');
      const r = await fetch('https://api.anthropic.com/v1/messages', {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
        body: JSON.stringify({ model: (ipetSet.ai && ipetSet.ai.apiModel) || 'claude-sonnet-5-5', max_tokens: 8000, system: req.system, messages: [{ role: 'user', content: req.prompt }] })
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error((j.error && j.error.message) || `Claude API: HTTP ${r.status}`);
      return { text: (j.content || []).filter((b) => b.type === 'text').map((b) => b.text).join('\n'), provider: 'Claude (klucz API)' };
    },
    aiStatus: async () => ({ ok: !!(await apiKey()), provider: 'api' }),
    openModule: async (id, start) => { location.href = `../${id}/index.html` + (start ? '?djin=' + encodeURIComponent(JSON.stringify(start)) : ''); return true; },
    showFile: async () => true,
    openFile: async () => true
  };
})();
