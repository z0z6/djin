'use strict';
/* global UI, icon, IPET, WZORY, DOK, Layout, DocxExport, api, viewPeople, viewOwn, viewOwnNew, viewOwnEdit, viewOwnDoc, openOwnDraft, openOwnNew, isTextFile, bytesOf, b64File, isMobile */
// Moduł „Wzory” Djina: biblioteka wzorów (MEN / ORE / kuratoria), własny wzór, dokument źródłowy.
const { h, iconEl, toast, sheet, select, spinner, busy } = UI;
const { privacy: PRIV, catalog: CAT, prompts: PR, text: TX } = IPET;
const TPL = WZORY.templates;
const EX = WZORY.extract;

const state = {
  view: 'library', settings: {}, myTemplates: [], drafts: [], pool: [], student: null,
  tplId: null, values: {}, draftId: null,
  own: null, // wzór zapisany w starszej wersji Djina: { name, source: {id}, fields, values, text }
  intake: null, ownNew: null, ownEdit: null, ownDoc: null, // uczniowie z dokumentów i szablony (lib/dok/ekran-*.js)
  src: null, // { files: [], text, target, sections, ai }
  ai: { ok: false }
};

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function errToast(e) { toast(e.message || String(e), 'error', 8000); }
const fullName = (p) => [p && p.imie, p && p.nazwisko].filter(Boolean).join(' ');
function schoolYear() { const d = new Date(); const y = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1; return `${y}/${y + 1}`; }

// wartości ucznia i szkoły dla znaczników {{…}}
function studentValues(student = state.student) {
  const s = state.settings || {};
  const st = student ? { personal: student.personal } : { personal: {} };
  const v = PRIV.valuesFor(st, { szkola: s.szkola, rokSzkolny: s.rokSzkolny || schoolYear(), dyrektor: s.dyrektor, miejscowosc: s.miejscowosc });
  if (s.szkola) v.SZKOLA = st.personal.szkola || s.szkola;
  return v;
}

// ─────────── start ───────────
async function init() {
  await loadState();
  document.getElementById('file-source').addEventListener('change', (e) => { const f = [...e.target.files]; e.target.value = ''; addSourceFiles(f); });
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('drop', (e) => e.preventDefault());
  document.getElementById('content').addEventListener('scroll', (e) => e.target.classList.toggle('scrolled', e.target.scrollTop > 4));
  api.aiStatus().then((a) => { state.ai = a; if (state.view === 'source') rerender(); }).catch(() => {});
  render();
}

async function loadState() {
  const st = await api.getState();
  Object.assign(state, { settings: st.settings, myTemplates: st.myTemplates, drafts: st.drafts });
  try { state.pool = await api.studentsPool(); } catch (_) { state.pool = []; }
}

function go(view) { if (view !== 'ownDoc') state.ownDoc = null; state.view = view; render(); document.getElementById('content').scrollTop = 0; }
function rerender() { const c = document.getElementById('content'); const y = c.scrollTop; render(); c.scrollTop = y; }

// wywołanie z kafelka Djina
window.djinStart = async (start) => {
  const a = start && start.action;
  document.querySelectorAll('#sheet-root > *').forEach((el) => el.remove()); // okno otwarte przy poprzednim zadaniu
  if (a === 'library') go('library');
  else if (a === 'own') { state.own = null; if (!state.ownEdit) go('own'); }
  else if (a === 'people') go('people');
  else if (a === 'batch') go('batch');
  else if (a === 'source') { state.src = null; go('source'); }
  // uczniowie i dane szkoły mogły się zmienić w Djinie
  try { state.settings = (await api.getState()).settings; state.pool = await api.studentsPool(); rerender(); } catch (_) { /* ignore */ }
  return true;
};

// ─────────── pasek boczny ───────────
function renderSidebar() {
  const M = isMobile(); // na telefonie krótkie nazwy w dolnym pasku
  const items = [['library', 'book', M ? 'Wzory' : 'Wzory urzędowe'], ['own', 'doc', M ? 'Szablony' : 'Moje szablony'], ['source', 'wand', M ? 'Ze źródła' : 'Z dokumentu'], ...(api.saveAll ? [['batch', 'checkCircle', 'Komplet']] : []), ['drafts', 'folder', M ? 'Dokumenty' : 'Moje dokumenty', state.drafts.length || null], ['people', 'people', 'Uczniowie']];
  const active = (v) => state.view === v || (v === 'library' && state.view === 'fill') || (v === 'source' && state.view === 'editor') || (v === 'own' && /^own/.test(state.view));
  const item = ([v, ic, label, badge]) => h('div', { class: 'nav-item' + (active(v) ? ' active' : ''), 'data-view': v, onclick: () => go(v) }, h('span', { html: icon(ic, 17) }), h('span', { class: 'nav-label' }, label), badge ? h('span', { class: 'nav-badge muted-badge' }, badge) : null);
  document.getElementById('sidebar').replaceChildren(
    h('div', { class: 'brand' }, h('div', { class: 'brand-logo', html: icon('book', 20) }),
      h('div', null, h('div', { class: 'brand-name' }, 'Wzory'), h('div', { class: 'brand-sub' }, 'MEN · ORE · kuratoria'))),
    h('div', { class: 'nav-section' }, 'Dokumenty'),
...items.map(item),
    h('div', { class: 'nav-section' }, 'Moduł'),
    h('div', { class: 'nav-item' + (state.view === 'settings' ? ' active' : ''), onclick: () => go('settings') }, h('span', { html: icon('school', 17) }), h('span', { class: 'nav-label' }, 'Dane szkoły')),
    h('div', { class: 'sidebar-spacer' }),
    h('div', { class: 'side-note' }, iconEl('lock', 13), ' Dokumenty powstają na tym komputerze. Do AI trafia tylko tekst bez danych osobowych.'));
}

function render() {
  renderSidebar();
  const views = { library: viewLibrary, fill: viewFill, own: viewOwn, ownNew: viewOwnNew, ownEdit: viewOwnEdit, ownDoc: viewOwnDoc, people: viewPeople, source: viewSource, editor: viewEditor, batch: viewBatch, drafts: viewDrafts, settings: viewSettings };
  const el = (views[state.view] || viewLibrary)();
  el.classList.add('fade-in');
  document.getElementById('content').replaceChildren(el);
}

const toolbar = (title, ...right) => h('div', { class: 'toolbar' }, h('h1', null, title), h('div', { class: 'spacer' }), ...right);

// ─────────── wybór ucznia ───────────
function studentCard(onChange) {
  const st = state.student;
  const opts = [{ value: '', label: state.pool.length ? '— wybierz ucznia —' : '— brak zapisanych uczniów —' }, ...state.pool.map((s) => ({ value: s.key, label: `${fullName(s.personal)}${s.personal.klasa ? ', kl. ' + s.personal.klasa : ''} · ${s.source}` }))];
  const pick = select(opts, st ? st.key : '', (v) => { state.student = state.pool.find((s) => s.key === v) || null; dropDjinDocs(); if (onChange) onChange(); rerender(); }, { class: 'input full' });
  return h('div', { class: 'card' },
    h('div', { class: 'card-title' }, iconEl('person', 16), 'Uczeń', h('div', { class: 'spacer' }), h('span', { class: 'chip green' }, iconEl('lock', 11), ' tylko na tym komputerze')),
    h('div', { class: 'student-row' }, pick, h('button', { class: 'btn', title: 'Dodaj uczniów z orzeczeń, opinii, ocen i wykazów, które już masz', onclick: () => go('people') }, iconEl('scan', 13), 'Z dokumentów'), h('button', { class: 'btn', onclick: () => manualStudent(onChange) }, iconEl('plus', 13), 'Wpisz ręcznie')),
    st ? h('div', { class: 'student-info muted small' },
      [['Data urodzenia', TX.formatDate(st.personal.dataUrodzenia)], ['Klasa', st.personal.klasa], ['Orzeczenie', st.personal.nrOrzeczenia], ['Rodzice', st.personal.rodzice]].filter(([, v]) => v).map(([k, v]) => h('span', null, `${k}: `, h('b', null, v))))
      : h('p', { class: 'muted small', style: { margin: '8px 0 0' } }, 'Uczniowie z orzeczeń (Asystent IPET) i z kwestionariuszy KSzOF są tu od razu. Dane ucznia wypełnią pola dokumentu.'));
}

function manualStudent(onChange) {
  const p = { imie: '', nazwisko: '', dataUrodzenia: '', klasa: '', rodzice: '', adres: '', nrOrzeczenia: '', dataOrzeczenia: '', poradnia: '' };
  const f = (key, label, type = 'text') => h('div', { class: 'field' }, h('label', null, label), h('input', { class: 'input full', type, oninput: (e) => { p[key] = e.target.value; } }));
  sheet({
    title: 'Uczeń – dane do dokumentów', subtitle: 'Zostają na tym komputerze (w module Wzory).', wide: true,
    body: h('div', { class: 'form-2' }, f('imie', 'Imię'), f('nazwisko', 'Nazwisko'), f('dataUrodzenia', 'Data urodzenia', 'date'), f('klasa', 'Klasa'), f('rodzice', 'Rodzice / opiekunowie'), f('adres', 'Adres'), f('nrOrzeczenia', 'Nr orzeczenia'), f('dataOrzeczenia', 'Data orzeczenia', 'date'), f('poradnia', 'Poradnia')),
    actions: [{ label: 'Anuluj' }, { label: 'Zapisz', kind: 'primary', onClick: async () => {
      try { const s = await api.saveStudent({ personal: p }); state.pool = await api.studentsPool(); state.student = state.pool.find((x) => x.key === s.key) || { ...s, source: 'Wzory' }; dropDjinDocs(); if (onChange) onChange(); rerender(); } catch (e) { errToast(e); return false; }
    } }]
  });
}

// ─────────── podgląd dokumentu (format: ## podtytuł, - punkt, | tabela |, **pogrubienie**) ───────────
function inline(t) { return String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/……/g, '<span class="gap">……</span>'); }
function previewHtml(doc) {
  const out = [`<h1>${inline(doc.title)}</h1>`];
  for (const s of doc.sections) {
    if (!s.content || !String(s.content).trim()) continue;
    if (s.title && s.key !== 'tresc') out.push(`<h2>${inline(s.title)}</h2>`);
    const lines = String(s.content).split('\n');
    for (let i = 0; i < lines.length; i++) {
      const t = lines[i].trim();
      if (!t) continue;
      if (t.startsWith('|')) {
        const rows = [];
        while (i < lines.length && lines[i].trim().startsWith('|')) { rows.push(lines[i].trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim())); i++; }
        i--;
        out.push('<table>' + rows.map((r, ri) => '<tr>' + r.map((c) => (ri ? `<td>${inline(c)}</td>` : `<th>${inline(c)}</th>`)).join('') + '</tr>').join('') + '</table>');
      } else if (/^#{2,4}\s/.test(t)) out.push(`<h3>${inline(t.replace(/^#+\s*/, ''))}</h3>`);
      else if (/^[-•*]\s+/.test(t)) out.push(`<li>${inline(t.replace(/^[-•*]\s+/, ''))}</li>`);
      else out.push(`<p>${inline(t)}</p>`);
    }
  }
  return out.join('').replace(/(<li>[\s\S]*?<\/li>)+/g, (m) => `<ul>${m}</ul>`);
}
const paper = (doc) => h('div', { class: 'paper', html: previewHtml(doc) });

async function exportDocx(doc, name) {
  const base64 = await DocxExport.build({ title: doc.title, school: state.settings.szkola || '', sections: doc.sections });
  const r = await api.saveFile({ name, base64 });
  if (r) toast('Zapisano: ' + r.path, 'success', 6000);
  return r;
}
const docName = (title) => `${title}${state.student ? ' – ' + fullName(state.student.personal) : ''}.docx`;

// ─────────── biblioteka ───────────
function viewLibrary() {
  return h('div', null,
    toolbar('Wzory urzędowe'),
    h('div', { class: 'page' },
      h('p', { class: 'lead' }, 'Wybierz dokument. Djin wstawi dane ucznia i szkoły.'),
      ...TPL.CATEGORIES.map((c) => h('section', { class: 'cat' },
        h('div', { class: 'cat-head' }, h('h2', null, c.title)),
        h('div', { class: 'tpl-grid' }, TPL.TEMPLATES.filter((t) => t.category === c.id).map((t) => h('button', { class: 'tpl-card', onclick: () => openTemplate(t.id) },
          h('span', { class: 'tpl-ic', style: { background: t.color }, html: icon(t.icon, 18) }),
          h('span', { class: 'tpl-txt' }, h('b', null, t.short), h('small', null, t.desc)),
          t.sections.some((s) => s.ai) ? h('span', { class: 'tpl-ai', title: 'Część treści Djin może napisać z dokumentów ucznia' }, iconEl('sparkles', 14)) : null)))))));
}

function openTemplate(id, values, draftId) {
  state.tplId = id;
  const t = TPL.byId(id);
  state.values = values || Object.fromEntries((t.fields || []).filter((f) => f.value || f.options).map((f) => [f.key, f.value || (f.options ? f.options[0] : '')]));
  state.draftId = draftId || null;
  go('fill');
}

function fieldControl(f) {
  const v = state.values[f.key] != null ? state.values[f.key] : '';
  const upd = (val) => { state.values[f.key] = val; const pv = document.getElementById('preview'); if (pv) pv.replaceChildren(paper(currentDoc())); };
  if (f.type === 'select') return select(f.options.map((o) => ({ value: o, label: o.length > 90 ? o.slice(0, 88) + '…' : o })), v, upd, { class: 'input full' });
  if (f.type === 'textarea' || f.type === 'rows') {
    const ta = h('textarea', { class: 'input full ta', rows: f.type === 'rows' ? 4 : 5, placeholder: f.placeholder || '', oninput: (e) => upd(e.target.value) });
    ta.value = v;
    return ta;
  }
  const inp = h('input', { class: 'input full', type: f.type === 'date' ? 'date' : f.type === 'time' ? 'time' : 'text', placeholder: f.placeholder || '', oninput: (e) => upd(e.target.value) });
  inp.value = v;
  return inp;
}

function currentDoc() { return TPL.build(TPL.byId(state.tplId), state.values, studentValues()); }

function viewFill() {
  const t = TPL.byId(state.tplId);
  if (!t) return viewLibrary();
  const hasAi = t.sections.some((s) => s.ai);
  const save = async (btn) => busy(btn, async () => {
    const r = await exportDocx(currentDoc(), docName(t.short));
    if (r) { const d = await api.saveDraft({ id: state.draftId, kind: 'template', templateId: t.id, title: t.short, studentName: state.student ? fullName(state.student.personal) : '', studentKey: state.student && state.student.key, values: state.values }); state.draftId = d.id; await refreshDrafts(); }
  }, 'Zapisuję…');
  return h('div', null,
    toolbar(t.short,
      h('button', { class: 'btn', onclick: () => go('library') }, iconEl('chevronL', 13), 'Wzory'),
      hasAi ? h('button', { class: 'btn', onclick: () => { state.src = newSrc('tpl:' + t.id); go('source'); } }, iconEl('sparkles', 13), 'Napisz z dokumentów') : null,
      h('button', { class: 'btn primary', onclick: (e) => save(e.currentTarget) }, iconEl('download', 13), 'Zapisz DOCX')),
    h('div', { class: 'page wide' },
      h('div', { class: 'fill-grid' },
        h('div', null,
          studentCard(),
          (t.fields || []).length ? h('div', { class: 'card' }, h('div', { class: 'card-title' }, iconEl('edit', 16), 'Do uzupełnienia'),
            ...t.fields.map((f) => h('div', { class: 'field' }, h('label', null, f.label), fieldControl(f)))) : null,
          h('div', { class: 'card basis' }, h('div', { class: 'card-title' }, iconEl('book', 16), 'Podstawa'), h('p', { class: 'small' }, t.basis), h('p', { class: 'muted xsmall' }, TPL.ORIGIN))),
        h('div', { class: 'preview-col' }, h('div', { class: 'preview-head muted small' }, iconEl('eye', 13), ' Podgląd – miejsca „……” uzupełnisz w Wordzie albo tutaj'), h('div', { id: 'preview' }, paper(currentDoc()))))));
}

// ─────────── wzory zapisane w starszej wersji (pola w pliku DOCX) – nowe szablony: lib/dok/ekran-szablony.js ───────────
async function useOwnTemplate(t) {
  try {
    const a = await api.analyzeDocx({ id: t.id });
    state.own = { name: t.name, source: { id: t.id }, fields: a.fields, text: a.text, values: {} };
    prefillOwn();
    go('own');
  } catch (e) { errToast(e); }
}

function prefillOwn() {
  const sv = studentValues();
  for (const f of state.own.fields) if (f.key && sv[f.key] && !state.own.values[f.gid]) state.own.values[f.gid] = sv[f.key];
}

function viewOwnFill() {
  const O = state.own;
  const rows = O.fields.map((f) => h('tr', null,
    h('td', null, h('b', null, f.label), f.count > 1 ? h('span', { class: 'chip' }, `${f.count}×`) : null, f.key ? h('span', { class: 'chip green' }, 'dane ucznia') : null),
    h('td', null, (() => { const i = h('input', { class: 'input full', placeholder: 'wpisz wartość', oninput: (e) => { O.values[f.gid] = e.target.value; } }); i.value = O.values[f.gid] || ''; return i; })())));
  const fillBtn = async (btn) => busy(btn, async () => {
    const r = await api.fillDocx({ source: O.source, values: O.values, name: docName(O.name) });
    if (r) toast('Zapisano: ' + r.path, 'success', 6000);
  }, 'Wypełniam…');
  return h('div', null,
    toolbar(O.name,
      h('button', { class: 'btn', onclick: () => { state.own = null; go('own'); } }, iconEl('chevronL', 13), 'Moje szablony'),
      h('button', { class: 'btn primary', onclick: (e) => fillBtn(e.currentTarget) }, iconEl('download', 13), 'Wypełnij i zapisz DOCX')),
    h('div', { class: 'page wide' },
      h('div', { class: 'fill-grid' },
        h('div', null,
          studentCard(() => { prefillOwn(); }),
          h('div', { class: 'card' },
            h('div', { class: 'card-title' }, iconEl('edit', 16), `Pola we wzorze (${O.fields.length})`),
            O.fields.length ? h('table', { class: 'tbl fields' }, h('tbody', null, rows)) : h('p', { class: 'muted small' }, 'Nie znalazłem pól do wypełnienia. Dopisz we wzorze znaczniki, np. {{UCZEN}}, {{KLASA}}, albo etykiety z kropkami.'))),
        h('div', { class: 'preview-col' }, h('div', { class: 'preview-head muted small' }, iconEl('eye', 13), ' Tekst wzoru'), h('pre', { class: 'paper mono' }, O.text || '')))));
}

// ─────────── odczyt plików (lokalnie): Word, LibreOffice, RTF, tekst, PDF, skany i zdjęcia ───────────
async function readText(file, onProgress) {
  const { readers: READ } = DOK;
  const pct = (p) => onProgress && onProgress(`Rozpoznaję tekst – ${Math.round(p * 100)}%`);
  if (!isTextFile(file)) return READ.textOf((await Layout.readFile(file, { onProgress: pct })).blocks);
  const r = await READ.readDocument(file.name, await bytesOf(file));
  let text = READ.textOf(r.blocks);
  // skan wklejony do Worda
  if (text.trim().length < 100) for (const im of r.images || []) text += '\n' + READ.textOf((await Layout.readFile(b64File(im), { onProgress: pct })).blocks);
  return text;
}

// ─────────── dokument źródłowy ───────────
function newSrc(target) { return { files: [], text: '', target: target || 'tpl:informacja_ppp', result: null }; }

function targets() {
  const fromTpl = TPL.TEMPLATES.filter((t) => t.sections.some((s) => s.ai)).map((t) => ({ value: 'tpl:' + t.id, label: t.title, group: 'Wzory' }));
  const fromIpet = TPL.IPET_TARGETS.map((id) => CAT.byId(id)).filter(Boolean).map((t) => ({ value: 'ipet:' + t.id, label: t.title, group: 'Dokumenty zespołu (jak w Asystencie IPET)' }));
  return [...fromIpet, ...fromTpl];
}

// sekcje dokumentu docelowego: { key, title, ai, content (wzorcowa) }
function targetSections(target) {
  const [kind, id] = target.split(':');
  if (kind === 'tpl') {
    const t = TPL.byId(id);
    const doc = TPL.build(t, {}, studentValues());
    return { title: t.title, sections: t.sections.map((s, i) => ({ key: s.key, title: s.title || '', ai: s.ai || null, content: doc.sections[i].content })) };
  }
  const t = CAT.byId(id);
  return { title: t.title, sections: t.sections.map((s) => ({ key: s.key, title: s.title, ai: s.local ? null : s.title, content: s.local ? PRIV.fill(CAT.METRYCZKA, { personal: (state.student || {}).personal || {} }, ctxFill()) : '……' })) };
}
const ctxFill = () => ({ szkola: state.settings.szkola, rokSzkolny: state.settings.rokSzkolny || schoolYear(), dyrektor: state.settings.dyrektor, miejscowosc: state.settings.miejscowosc });

async function addSourceFiles(files) {
  if (!files || !files.length) return;
  if (!state.src) state.src = newSrc();
  const S = state.src;
  for (const f of files) {
    const item = { id: uid(), name: f.name, status: 'reading', progress: 'Czytam…', text: '' };
    S.files.push(item);
    rerender();
    try {
      item.text = await readText(f, (p) => { item.progress = p; const el = document.querySelector(`[data-file="${item.id}"] .fprog`); if (el) el.textContent = p; });
      item.status = 'ok';
    } catch (e) { item.status = 'error'; item.progress = e.message; }
    sourceText(S);
    rerender();
  }
}

function anonymize(text) {
  const st = state.student ? { personal: state.student.personal } : { personal: {} };
  const extra = [];
  if (state.settings.szkola && state.settings.szkola.length >= 6) extra.push({ value: state.settings.szkola, ph: 'SZKOLA' });
  return PRIV.pseudonymize(text, st, extra);
}

// dokumenty ucznia z Djina (IPET, WOPFU, oceny KSzOF) jako materiał – bez wgrywania plików
function djinDocs() {
  const S = state.src, st = state.student;
  if (!st) return null;
  if (!S.djin || S.djin.key !== st.key) {
    S.djin = { key: st.key, list: [] };
    const mine = S.djin;
    api.studentDocs(st.personal).then((l) => { mine.list = l; if (l.length && state.view === 'source' && S.djin === mine) rerender(); }).catch(() => {});
  }
  if (!S.djin.list.length) return null;
  const name = (d) => (d.type && CAT.byId(d.type) ? CAT.byId(d.type).short : d.title);
  const toggle = (d) => {
    const on = S.files.some((f) => f.djin === d.id);
    S.files = on ? S.files.filter((f) => f.djin !== d.id) : [...S.files, { id: uid(), djin: d.id, name: name(d), status: 'ok', progress: '', text: d.text }];
    sourceText(S); rerender();
  };
  return h('div', { class: 'djin-docs' }, h('div', { class: 'small strong' }, 'Z dokumentów ucznia w Djinie'),
    h('div', { class: 'chips' }, S.djin.list.map((d) => { const on = S.files.some((f) => f.djin === d.id); return h('button', { class: 'djin-doc' + (on ? ' on' : ''), 'data-djin': d.id, title: d.draft ? 'Wersja wzorcowa – jeszcze nieuzupełniona' : d.date, onclick: () => toggle(d) }, iconEl(on ? 'check' : 'plus', 12), name(d), d.draft ? h('small', null, 'wzorcowa') : null); })));
}
// materiał z Djina należy do jednego ucznia – po zmianie ucznia znika
function dropDjinDocs() { const S = state.src; if (!S || !S.files.some((f) => f.djin)) return; S.files = S.files.filter((f) => !f.djin); sourceText(S); }
const sourceText = (S) => { S.text = S.files.filter((x) => x.status === 'ok').map((x) => `=== ${x.name} ===\n${x.text}`).join('\n\n'); };

function viewSource() {
  if (!state.src) state.src = newSrc();
  const S = state.src;
  const anon = S.text ? anonymize(S.text) : { text: '', hits: [] };
  const st = state.student ? { personal: state.student.personal } : null;
  const leaks = st && anon.text ? PRIV.findLeaks(anon.text, PRIV.secretsFor(st)) : [];
  const dz = h('div', { class: 'dropzone compact', onclick: () => document.getElementById('file-source').click() },
    h('div', { class: 'dz-ic', html: icon('upload', 26) }),
    h('h2', null, 'Dodaj dokumenty źródłowe'),
    h('p', { class: 'muted' }, 'Opinia lub orzeczenie PPP, poprzedni IPET lub WOPFU, notatki, obserwacje – PDF, Word, zdjęcie. Odczyt na tym urządzeniu.'));
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('over'));
  dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('over'); addSourceFiles([...e.dataTransfer.files]); });
  const tsel = select(targets().map((t) => ({ value: t.value, label: t.label })), S.target, (v) => { S.target = v; }, { class: 'input full' });
  const ready = S.text && state.student;
  return h('div', null,
    toolbar('Z dokumentu źródłowego'),
    h('div', { class: 'page wide' },
      h('div', { class: 'steps-row' },
        stepPill(1, 'Uczeń', !!state.student), stepPill(2, 'Dokumenty źródłowe', !!S.text), stepPill(3, 'Dokument docelowy', true), stepPill(4, 'Djin pisze', false)),
      h('div', { class: 'fill-grid' },
        h('div', null,
          studentCard(),
          h('div', { class: 'card' }, h('div', { class: 'card-title' }, iconEl('doc', 16), 'Dokumenty źródłowe'),
            djinDocs(), dz,
            S.files.length ? h('ul', { class: 'flist' }, S.files.map((f) => h('li', { 'data-file': f.id },
              f.status === 'reading' ? spinner(13) : iconEl(f.status === 'ok' ? 'checkCircle' : 'warn', 15),
              h('b', null, f.name), h('span', { class: 'muted small fprog' }, f.status === 'ok' ? `${f.text.length.toLocaleString('pl-PL')} znaków` : f.progress),
              h('button', { class: 'icon-btn', title: 'Usuń', onclick: () => { S.files = S.files.filter((x) => x.id !== f.id); sourceText(S); rerender(); }, html: icon('x', 13) })))) : null),
          h('div', { class: 'card' }, h('div', { class: 'card-title' }, iconEl('flag', 16), 'Jaki dokument przygotować?'), tsel,
            h('div', { class: 'gen-actions' },
              h('button', { class: 'btn primary lg', disabled: !ready || !state.ai.ok, title: state.ai.ok ? '' : 'Wybierz model w Centrum AI (przycisk na górnym pasku)', onclick: (e) => busy(e.currentTarget, () => generate(true), 'Djin pisze…') }, iconEl('sparkles', 15), 'Napisz z AI'),
              h('button', { class: 'btn lg', disabled: !ready, onclick: (e) => busy(e.currentTarget, () => generate(false), 'Wybieram…') }, iconEl('list', 15), 'Bez AI – wybierz zdania')),
            !state.ai.ok ? h('p', { class: 'muted xsmall' }, 'Konto AI nie jest połączone – Djin może wybrać pasujące zdania z dokumentu bez AI. Model wybierzesz w Centrum AI (przycisk na górnym pasku).') : null,
            !ready ? h('p', { class: 'muted xsmall' }, 'Wybierz ucznia i dodaj co najmniej jeden dokument.') : null)),
        h('div', { class: 'preview-col' },
          h('div', { class: 'card sticky' },
            h('div', { class: 'card-title' }, iconEl('shield', 16), 'Tekst dla AI (bez danych osobowych)'),
            S.text ? [
              h('p', { class: 'muted small' }, `Ukryto ${anon.hits.length} ${TX.plural(anon.hits.length, 'fragment', 'fragmenty', 'fragmentów')} z danymi osobowymi. Pełny tekst zostaje na komputerze.`),
              h('pre', { class: 'anon mono' }, anon.text.slice(0, 6000) + (anon.text.length > 6000 ? '\n…' : '')),
              !state.student ? h('div', { class: 'guard warn' }, iconEl('warn', 14), ' Wybierz ucznia – bez tego strażnik nie rozpozna jego danych.')
                : leaks.length ? h('div', { class: 'guard warn' }, iconEl('warn', 14), ` Strażnik: zostały dane osobowe (${leaks.map((l) => l.kind).join(', ')}) – wysyłka będzie zablokowana.`)
                  : h('div', { class: 'guard ok' }, iconEl('checkCircle', 14), ' Strażnik prywatności: brak danych osobowych ucznia.')
            ] : h('p', { class: 'muted small' }, 'Tu zobaczysz tekst, który może trafić do AI – z danymi osobowymi zastąpionymi znacznikami {{UCZEN}}, {{IMIE}}…'))))));
}
const stepPill = (n, label, done) => h('div', { class: 'step-pill' + (done ? ' done' : '') }, h('span', null, done ? '✓' : n), label);

async function generate(useAi) {
  const S = state.src;
  const target = targetSections(S.target);
  const aiSecs = target.sections.filter((s) => s.ai);
  let texts = {};
  let provider = null;
  if (useAi) {
    const anon = anonymize(S.text).text;
    const system = `${PR.ROLE}\n\nPiszesz dokument szkolny na podstawie dostarczonego materiału. Korzystasz wyłącznie z faktów z materiału – nie dopisujesz diagnoz, wyników ani danych, których w nim nie ma. Dane osobowe są zastąpione znacznikami {{…}} – zachowaj je bez zmian i nie wpisuj żadnych imion ani nazwisk.`;
    const prompt = `Przygotuj treść sekcji dokumentu „${target.title}”.\n\nSekcje (klucz – tytuł – co napisać):\n${aiSecs.map((s) => `- ${s.key} – ${s.title || s.key} – ${s.ai}`).join('\n')}\n\nZasady: język polski, rzeczowy styl dokumentacji szkolnej; brakujące informacje oznacz „……”; format treści: akapity, wypunktowania „- ”, podtytuły „## ”.\nZwróć wyłącznie JSON w bloku \`\`\`json: { "sekcje": { "klucz": "treść", … } }\n\nMATERIAŁ:\n"""\n${anon.slice(0, 60000)}\n"""`;
    const r = await api.aiRun({ task: S.target, system, prompt }, state.student);
    provider = r.provider;
    const j = PR.extractJson(r.text);
    const sec = (j && (j.sekcje || j.sections)) || {};
    for (const s of aiSecs) texts[s.key] = sec[s.key] ? PRIV.fill(String(sec[s.key]), { personal: state.student.personal }, ctxFill()) : '……';
  } else {
    texts = EX.draft(S.text, aiSecs);
  }
  S.result = { title: target.title, provider, ai: useAi, sections: target.sections.map((s) => ({ key: s.key, title: s.title, ai: !!s.ai, content: s.ai ? texts[s.key] || '……' : s.content })) };
  state.draftId = null;
  toast(useAi ? `Gotowe – napisał: ${provider}. Sprawdź treść przed zapisaniem.` : 'Djin wybrał pasujące zdania z dokumentu – sprawdź i uzupełnij.', 'success', 5000);
  go('editor');
}

function viewEditor() {
  const S = state.src;
  if (!S || !S.result) return viewSource();
  const R = S.result;
  const save = (btn) => busy(btn, async () => {
    const r = await exportDocx({ title: R.title, sections: R.sections }, docName(R.title));
    if (r) { const d = await api.saveDraft({ id: state.draftId, kind: 'source', title: R.title, studentName: state.student ? fullName(state.student.personal) : '', studentKey: state.student && state.student.key, result: R }); state.draftId = d.id; await refreshDrafts(); }
  }, 'Zapisuję…');
  return h('div', null,
    toolbar(R.title.length > 60 ? R.title.slice(0, 58) + '…' : R.title,
      h('button', { class: 'btn', onclick: () => go('source') }, iconEl('chevronL', 13), 'Źródła'),
      h('button', { class: 'btn primary', onclick: (e) => save(e.currentTarget) }, iconEl('download', 13), 'Zapisz DOCX')),
    h('div', { class: 'page' },
      h('div', { class: 'info-bar small' }, iconEl(R.ai ? 'sparkles' : 'list', 14), R.ai ? ` Treść napisał ${R.provider || 'agent AI'} na podstawie dokumentu źródłowego. Sprawdź fakty – odpowiadasz za ostateczną wersję.` : ' Wersja bez AI: zdania z dokumentu źródłowego dopasowane do sekcji. Przeredaguj je i uzupełnij miejsca „……”.'),
      ...R.sections.map((s) => h('div', { class: 'card sec' },
        h('div', { class: 'card-title' }, s.title || 'Nagłówek', s.ai ? h('span', { class: 'chip purple' }, R.ai ? 'AI' : 'z dokumentu') : null),
        (() => { const ta = h('textarea', { class: 'input full ta', rows: Math.min(14, Math.max(3, String(s.content).split('\n').length + 1)), oninput: (e) => { s.content = e.target.value; } }); ta.value = s.content; return ta; })()))));
}

// ─────────── komplet: wiele dokumentów dla wielu uczniów naraz ───────────
// Najpierw wzory opracowane w szkole („Moje szablony”), potem urzędowe. Treści wzorów Djin nie zmienia – wpisuje tylko dane.
const B = { docs: new Set(), who: new Set(), vals: {}, fields: {}, date: '' };
const isGroupDoc = (d) => !!(d.own && isSzablon(d.own) && d.own.scope === 'group'); // jeden dokument dla klasy lub zespołu
const batchDocs = () => [...state.myTemplates.map((t) => ({ id: 'own:' + t.id, own: t, title: t.name, desc: isSzablon(t) && t.scope === 'group' ? 'mój szablon · dla klasy lub zespołu' : 'mój szablon' })), ...TPL.TEMPLATES.map((t) => ({ id: 'tpl:' + t.id, tpl: t, title: t.short, desc: t.desc }))];
async function batchToggle(d, on) {
  if (on) B.docs.add(d.id); else B.docs.delete(d.id);
  if (on && !B.fields[d.id]) {
    try {
      // pola, których Djin nie zna z danych ucznia i szkoły – do wpisania raz dla wszystkich
      // szablon z własnego druku: dane ucznia mają źródła, opisy (long) są dla każdego inne – zostają do dopisania w Wordzie
      if (d.own && isSzablon(d.own)) B.fields[d.id] = d.own.fields.filter((f) => f.type === 'text' && !f.source).map((f) => ({ ...f, id: f.id, type: 'text' }));
      else B.fields[d.id] = d.own ? (await api.analyzeDocx({ id: d.own.id })).fields.map((f) => ({ ...f, id: f.gid })) : (d.tpl.fields || []).map((f) => ({ ...f, id: f.key }));
      B.vals[d.id] = d.tpl ? Object.fromEntries((d.tpl.fields || []).filter((f) => f.value || f.options).map((f) => [f.key, f.value || f.options[0]])) : {};
    } catch (e) { B.docs.delete(d.id); errToast(e); }
  }
  rerender();
}
async function batchRun() {
  const docs = batchDocs().filter((d) => B.docs.has(d.id)); const who = state.pool.filter((s) => B.who.has(s.key)); const files = []; const notes = [];
  const bytes = {}; for (const d of docs) if (d.own && isSzablon(d.own)) bytes[d.id] = await ownBytes(d.own.id);
  // szablon z własnego druku: dane ucznia i szkoły wpisują się same, puste miejsca trafiają na listę „do uzupełnienia”
  const szablon = async (d, s, folder) => {
    const t = d.own, x = { student: s ? { key: s.key, personal: s.personal, codes: s.codes || [] } : null, date: B.date || DOK.szablony.today(), from: '', to: '', data: {} };
    DOK.szablony.refresh(x, t, ownCtx(x));
    for (const [id, v] of Object.entries(B.vals[d.id] || {})) if (String(v).trim()) x.data[id] = { text: v, auto: false };
    const lack = t.fields.filter((f) => (f.type === 'text' || f.type === 'long') && (f.inflected || !String((x.data[f.id] || {}).text || '').trim())).map((f) => f.label);
    if (lack.length) notes.push(`${folder} – ${t.name}: ${lack.slice(0, 4).join(', ')}${lack.length > 4 ? ` i ${lack.length - 4} więcej` : ''}`);
    files.push({ folder, name: s ? `${t.name} – ${folder}` : t.name, base64: ownB64(await DOK.docx.save(await ownFilled({ d: x, t, bytes: bytes[d.id] }))) });
  };
  for (const d of docs) if (isGroupDoc(d)) await szablon(d, null, 'Klasa i zespół');
  for (const s of who) {
    const sv = studentValues(s); const folder = fullName(s.personal);
    for (const d of docs) {
      if (isGroupDoc(d)) continue;
      if (d.own && isSzablon(d.own)) { await szablon(d, s, folder); continue; }
      const vals = B.vals[d.id] || {}; const name = `${d.title} – ${folder}`;
      if (d.own) files.push({ folder, name, source: { id: d.own.id }, values: Object.fromEntries((B.fields[d.id] || []).map((f) => [f.gid, vals[f.gid] || (f.key && sv[f.key]) || '']).filter(([, v]) => v)) });
      else { const doc = TPL.build(d.tpl, vals, sv); files.push({ folder, name, base64: await DocxExport.build({ title: doc.title, school: state.settings.szkola || '', sections: doc.sections }) }); }
    }
  }
  const r = await api.saveAll({ files });
  if (r) sheet({ title: r.errors.length ? 'Zapisano część dokumentów' : 'Komplet zapisany', body: h('div', null, h('p', null, `${r.saved} ${TX.plural(r.saved, 'plik', 'pliki', 'plików')} Word – każdy uczeń ma swój folder.`), r.errors.map((x) => h('p', { class: 'guard warn' }, x)), notes.length ? [h('p', null, h('b', null, 'Do uzupełnienia w Wordzie:')), h('div', { class: 'batch-notes' }, notes.map((x) => h('div', null, x)))] : null), actions: [{ label: 'Zamknij' }, { label: 'Pokaż folder', kind: 'primary', onClick: () => { api.openFile(r.path); } }] });
  return r;
}
function viewBatch() {
  const docs = batchDocs(); const on = docs.filter((d) => B.docs.has(d.id)); const people = state.pool.filter((s) => B.who.has(s.key)).length; const n = on.reduce((a, d) => a + (isGroupDoc(d) ? 1 : people), 0);
  const known = studentValues(state.pool.find((s) => B.who.has(s.key)) || null);
  const todo = (d) => (B.fields[d.id] || []).filter((f) => (d.own && !isSzablon(d.own) ? !(f.key && (known[f.key] || /^(UCZEN|IMIE|NAZWISKO|PESEL|ADRES|KLASA|RODZICE|DATA_URODZENIA|MIEJSCE_URODZENIA|NR_ORZECZENIA|DATA_ORZECZENIA|PORADNIA|OKRES)$/.test(f.key))) : true));
  const input = (d, f) => {
    const v = B.vals[d.id][f.id] || ''; const set = (e) => { B.vals[d.id][f.id] = e.target.value; };
    if (f.type === 'select') return select(f.options.map((o) => ({ value: o, label: o.length > 70 ? o.slice(0, 68) + '…' : o })), v, (x) => { B.vals[d.id][f.id] = x; }, { class: 'input full' });
    const el = f.type === 'textarea' || f.type === 'rows' ? h('textarea', { class: 'input full ta', rows: 3, placeholder: f.placeholder || '', oninput: set }) : h('input', { class: 'input full', type: ['date', 'time'].includes(f.type) ? f.type : 'text', placeholder: f.placeholder || 'puste = zostaje miejsce do wpisania', oninput: set });
    el.value = v; return el;
  };
  const check = (label, small, checked, fn, id) => h('label', { class: 'batch-row' }, h('input', { type: 'checkbox', checked, 'data-batch': id, onchange: (e) => fn(e.target.checked) }), h('span', null, h('b', null, label), small ? h('small', null, small) : null));
  return h('div', null,
    toolbar('Komplet dla kilku uczniów', h('button', { class: 'btn primary', id: 'batch-run', disabled: !n, onclick: (e) => busy(e.currentTarget, () => batchRun().catch(errToast), 'Przygotowuję…') }, iconEl('download', 13), n ? `Przygotuj ${n} ${TX.plural(n, 'dokument', 'dokumenty', 'dokumentów')}` : 'Zaznacz dokumenty i uczniów')),
    h('div', { class: 'page wide' },
      h('p', { class: 'lead' }, 'Zaznacz dokumenty i uczniów. Djin wpisze ich dane i zapisze wszystko do jednego folderu.'),
      h('div', { class: 'batch-grid' },
        h('div', { class: 'card' }, h('div', { class: 'card-title' }, '1. Dokumenty'), docs.map((d) => check(d.title, d.desc, B.docs.has(d.id), (v) => batchToggle(d, v), d.id)), h('button', { class: 'btn sm', style: { marginTop: '10px' }, onclick: () => openOwnNew() }, iconEl('plus', 13), 'Dodaj szablon z druku')),
        h('div', { class: 'card' }, h('div', { class: 'card-title' }, '2. Uczniowie', h('div', { class: 'spacer' }), state.pool.length ? h('button', { class: 'btn sm', onclick: () => { if (B.who.size < state.pool.length) state.pool.forEach((s) => B.who.add(s.key)); else B.who.clear(); rerender(); } }, B.who.size < state.pool.length ? 'Zaznacz wszystkich' : 'Odznacz wszystkich') : null),
          state.pool.length ? state.pool.map((s) => check(fullName(s.personal), s.personal.klasa ? 'klasa ' + s.personal.klasa : s.source, B.who.has(s.key), (v) => { if (v) B.who.add(s.key); else B.who.delete(s.key); rerender(); }, s.key)) : h('p', { class: 'muted small' }, 'Nie ma jeszcze uczniów. Najszybciej dodasz ich z dokumentów, które już masz.'),
          h('button', { class: 'btn sm', style: { marginTop: '10px', marginRight: '8px' }, onclick: () => go('people') }, iconEl('scan', 13), 'Z dokumentów'),
          h('button', { class: 'btn sm', style: { marginTop: '10px' }, onclick: () => manualStudent() }, iconEl('plus', 13), 'Wpisz ucznia'))),
      on.some((d) => d.own && isSzablon(d.own)) ? h('div', { class: 'card' }, h('div', { class: 'field batch-date' }, h('label', null, 'Data dokumentów'), (() => { const i = h('input', { class: 'input', type: 'date', onchange: (e) => { B.date = e.target.value; } }); i.value = B.date || DOK.szablony.today(); return i; })())) : null,
      on.some((d) => todo(d).length) ? h('div', { class: 'card' }, h('div', { class: 'card-title' }, '3. Wspólne dla wszystkich (opcjonalnie)'), h('p', { class: 'muted small' }, 'Wpisz tylko to, co jest jednakowe u wszystkich zaznaczonych uczniów, np. datę spotkania. Resztę dopiszesz w Wordzie.'), on.filter((d) => todo(d).length).map((d) => h('div', { class: 'batch-doc' }, h('h3', null, d.title), h('div', { class: 'form-2' }, todo(d).map((f) => h('div', { class: 'field' }, h('label', null, f.label), input(d, f))))))) : null));
}

// ─────────── moje dokumenty ───────────
async function refreshDrafts() { const st = await api.getState(); state.drafts = st.drafts; renderSidebar(); }

function viewDrafts() {
  return h('div', null,
    toolbar('Moje dokumenty'),
    h('div', { class: 'page' },
      state.drafts.length ? h('div', { class: 'card', style: { padding: 0, overflow: 'hidden' } }, h('table', { class: 'tbl list' },
        h('thead', null, h('tr', null, h('th', null, 'Dokument'), h('th', null, 'Uczeń'), h('th', null, 'Zmieniono'), h('th', null, ''))),
        h('tbody', null, state.drafts.map((d) => h('tr', { class: 'clickable', onclick: () => openDraft(d.id) },
          h('td', null, h('b', null, d.title), ' ', h('span', { class: 'chip' }, d.kind === 'source' ? 'z dokumentu' : d.kind === 'szablon' ? 'mój szablon' : 'wzór')),
          h('td', null, d.studentName || '—'),
          h('td', null, new Date(d.updatedAt).toLocaleString('pl-PL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })),
          h('td', { style: { textAlign: 'right' } }, h('button', { class: 'icon-btn', title: 'Usuń', onclick: async (e) => { e.stopPropagation(); await api.deleteDraft(d.id); await refreshDrafts(); rerender(); }, html: icon('trash', 15) }))))))) :
        h('div', { class: 'card' }, h('div', { class: 'empty' }, h('p', null, 'Zapisane dokumenty pojawią się tutaj – możesz do nich wrócić i zapisać ponownie.')))));
}

async function openDraft(id) {
  const d = await api.getDraft(id);
  if (!d) return;
  state.student = state.pool.find((s) => s.key === d.studentKey) || state.student;
  if (d.kind === 'szablon') { try { await openOwnDraft(d); } catch (e) { errToast(e); } return; }
  if (d.kind === 'template') openTemplate(d.templateId, d.values, d.id);
  else { state.src = { ...newSrc(), result: d.result }; state.draftId = d.id; go('editor'); }
}

// ─────────── dane szkoły ───────────
function viewSettings() {
  const s = state.settings;
  const f = (key, label, ph) => h('div', { class: 'field' }, h('label', null, label), (() => { const i = h('input', { class: 'input full', placeholder: ph || '', onchange: async (e) => { state.settings = await api.setSettings({ [key]: e.target.value }); toast('Zapisano', 'success', 1500); } }); i.value = s[key] || ''; return i; })());
  return h('div', null,
    toolbar('Dane szkoły'),
    h('div', { class: 'page narrow' },
      h('div', { class: 'card' },
        h('p', { class: 'muted small' }, 'Te dane trafiają do nagłówków i podpisów we wzorach ({{SZKOLA}}, {{DYREKTOR}}, {{MIEJSCOWOSC}}, {{ROK_SZKOLNY}}). Nie są wysyłane do AI.'),
        f('szkola', 'Nazwa szkoły', 'np. Specjalny Ośrodek Szkolno-Wychowawczy nr 1'),
        f('dyrektor', 'Dyrektor', 'imię i nazwisko'),
        f('miejscowosc', 'Miejscowość'),
        f('rokSzkolny', 'Rok szkolny', schoolYear()),
        f('autor', 'Twoje imię i nazwisko', 'do podpisu w Twoich szablonach'))));
}

window.addEventListener('DOMContentLoaded', () => init().catch(errToast));
