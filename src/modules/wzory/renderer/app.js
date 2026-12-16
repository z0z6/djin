'use strict';
/* global UI, icon, IPET, WZORY, OCR, DocxExport, api */
// Moduł „Wzory” Djina: biblioteka wzorów (MEN / ORE / kuratoria), własny wzór, dokument źródłowy.
const { h, iconEl, toast, sheet, select, spinner, busy } = UI;
const { privacy: PRIV, catalog: CAT, prompts: PR, text: TX } = IPET;
const TPL = WZORY.templates;
const EX = WZORY.extract;

const state = {
  view: 'library', settings: {}, myTemplates: [], drafts: [], pool: [], student: null,
  tplId: null, values: {}, draftId: null,
  own: null, // { name, ext, source: {base64}|{id}, fields, values, text, saveAsMine }
  src: null, // { files: [], text, target, sections, ai }
  ai: { ok: false }
};

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
function errToast(e) { toast(e.message || String(e), 'error', 8000); }
const fullName = (p) => [p && p.imie, p && p.nazwisko].filter(Boolean).join(' ');
function schoolYear() { const d = new Date(); const y = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1; return `${y}/${y + 1}`; }

// wartości ucznia i szkoły dla znaczników {{…}}
function studentValues() {
  const s = state.settings || {};
  const st = state.student ? { personal: state.student.personal } : { personal: {} };
  const v = PRIV.valuesFor(st, { szkola: s.szkola, rokSzkolny: s.rokSzkolny || schoolYear(), dyrektor: s.dyrektor, miejscowosc: s.miejscowosc });
  if (s.szkola) v.SZKOLA = st.personal.szkola || s.szkola;
  return v;
}

// ─────────── start ───────────
async function init() {
  await loadState();
  for (const [id, kind] of [['file-template', 'template'], ['file-source', 'source']]) {
    document.getElementById(id).addEventListener('change', (e) => { const f = [...e.target.files]; e.target.value = ''; if (kind === 'template') loadTemplateFile(f[0]); else addSourceFiles(f); });
  }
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

function go(view) { state.view = view; render(); document.getElementById('content').scrollTop = 0; }
function rerender() { const c = document.getElementById('content'); const y = c.scrollTop; render(); c.scrollTop = y; }

// wywołanie z kafelka Djina
window.djinStart = async (start) => {
  const a = start && start.action;
  if (a === 'library') go('library');
  else if (a === 'own') { state.own = null; go('own'); }
  else if (a === 'source') { state.src = null; go('source'); }
  try { state.pool = await api.studentsPool(); rerender(); } catch (_) { /* ignore */ }
  return true;
};

// ─────────── pasek boczny ───────────
function renderSidebar() {
  const items = [['library', 'book', 'Wzory urzędowe'], ['own', 'doc', 'Mój wzór'], ['source', 'wand', 'Z dokumentu źródłowego'], ['drafts', 'folder', 'Moje dokumenty', state.drafts.length || null]];
  const active = (v) => state.view === v || (v === 'library' && state.view === 'fill') || (v === 'source' && state.view === 'editor');
  document.getElementById('sidebar').replaceChildren(
    h('div', { class: 'brand' }, h('div', { class: 'brand-logo', html: icon('book', 20) }),
      h('div', null, h('div', { class: 'brand-name' }, 'Wzory'), h('div', { class: 'brand-sub' }, 'MEN · ORE · kuratoria'))),
    h('div', { class: 'nav-section' }, 'Dokumenty'),
    ...items.map(([v, ic, label, badge]) => h('div', { class: 'nav-item' + (active(v) ? ' active' : ''), onclick: () => go(v) }, h('span', { html: icon(ic, 17) }), h('span', { class: 'nav-label' }, label), badge ? h('span', { class: 'nav-badge muted-badge' }, badge) : null)),
    h('div', { class: 'nav-section' }, 'Moduł'),
    h('div', { class: 'nav-item' + (state.view === 'settings' ? ' active' : ''), onclick: () => go('settings') }, h('span', { html: icon('school', 17) }), h('span', { class: 'nav-label' }, 'Dane szkoły')),
    h('div', { class: 'sidebar-spacer' }),
    h('div', { class: 'side-note' }, iconEl('lock', 13), ' Dokumenty powstają na tym komputerze. Do AI trafia tylko tekst bez danych osobowych.'));
}

function render() {
  renderSidebar();
  const views = { library: viewLibrary, fill: viewFill, own: viewOwn, source: viewSource, editor: viewEditor, drafts: viewDrafts, settings: viewSettings };
  const el = (views[state.view] || viewLibrary)();
  el.classList.add('fade-in');
  document.getElementById('content').replaceChildren(el);
}

const toolbar = (title, ...right) => h('div', { class: 'toolbar' }, h('h1', null, title), h('div', { class: 'spacer' }), ...right);

// ─────────── wybór ucznia ───────────
function studentCard(onChange) {
  const st = state.student;
  const opts = [{ value: '', label: state.pool.length ? '— wybierz ucznia —' : '— brak zapisanych uczniów —' }, ...state.pool.map((s) => ({ value: s.key, label: `${fullName(s.personal)}${s.personal.klasa ? ', kl. ' + s.personal.klasa : ''} · ${s.source}` }))];
  const pick = select(opts, st ? st.key : '', (v) => { state.student = state.pool.find((s) => s.key === v) || null; if (onChange) onChange(); rerender(); }, { class: 'input full' });
  return h('div', { class: 'card' },
    h('div', { class: 'card-title' }, iconEl('person', 16), 'Uczeń', h('div', { class: 'spacer' }), h('span', { class: 'chip green' }, iconEl('lock', 11), ' tylko na tym komputerze')),
    h('div', { class: 'student-row' }, pick, h('button', { class: 'btn', onclick: () => manualStudent(onChange) }, iconEl('plus', 13), 'Wpisz ręcznie')),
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
      try { const s = await api.saveStudent({ personal: p }); state.pool = await api.studentsPool(); state.student = state.pool.find((x) => x.key === s.key) || { ...s, source: 'Wzory' }; if (onChange) onChange(); rerender(); } catch (e) { errToast(e); return false; }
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
      h('p', { class: 'lead' }, 'Wybierz dokument – Djin wstawi dane ucznia i szkoły, a Ty uzupełnisz tylko to, czego nie wie. ', h('span', { class: 'muted' }, TPL.ORIGIN)),
      ...TPL.CATEGORIES.map((c) => h('section', { class: 'cat' },
        h('div', { class: 'cat-head' }, h('h2', null, c.title), h('span', { class: 'muted small' }, c.hint)),
        h('div', { class: 'tpl-grid' }, TPL.TEMPLATES.filter((t) => t.category === c.id).map((t) => h('button', { class: 'tpl-card', onclick: () => openTemplate(t.id) },
          h('span', { class: 'tpl-ic', style: { background: t.color }, html: icon(t.icon, 18) }),
          h('span', { class: 'tpl-txt' }, h('b', null, t.short), h('small', null, t.desc)),
          t.sections.some((s) => s.ai) ? h('span', { class: 'chip purple', title: 'Część treści Djin może napisać z dokumentu źródłowego' }, iconEl('sparkles', 11), ' z dokumentu') : null)))))));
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
      hasAi ? h('button', { class: 'btn', onclick: () => { state.src = newSrc('tpl:' + t.id); go('source'); } }, iconEl('sparkles', 13), 'Napisz z dokumentu') : null,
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

// ─────────── własny wzór ───────────
function viewOwn() {
  const O = state.own;
  if (O) return viewOwnFill();
  const pickBtn = h('button', { class: 'btn primary lg', onclick: () => document.getElementById('file-template').click() }, iconEl('upload', 15), 'Wczytaj wzór');
  const dz = h('div', { class: 'dropzone', onclick: () => document.getElementById('file-template').click() },
    h('div', { class: 'dz-ic', html: icon('doc', 30) }),
    h('h2', null, 'Upuść tu wzór ze szkoły lub kuratorium'),
    h('p', { class: 'muted' }, 'Word (.docx) – Djin zachowa układ i wypełni pola. PDF lub skan – Djin odczyta tekst i przygotuje dokument w uproszczonym układzie.'),
    h('div', { class: 'dz-actions' }, pickBtn));
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('over'));
  dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('over'); loadTemplateFile(e.dataTransfer.files[0]); });
  return h('div', null,
    toolbar('Mój wzór'),
    h('div', { class: 'page' },
      dz,
      h('div', { class: 'tips muted small' }, iconEl('info', 13), ' Pola rozpoznawane automatycznie: znaczniki {{UCZEN}}, [[klasa]], «data» oraz etykiety z kropkami lub podkreśleniami, np. „Imię i nazwisko ucznia: ……………”, a także tabele „etykieta | pusta komórka”.'),
      state.myTemplates.length ? h('section', { class: 'cat' }, h('div', { class: 'cat-head' }, h('h2', null, 'Moje zapisane wzory')),
        h('div', { class: 'tpl-grid' }, state.myTemplates.map((t) => h('div', { class: 'tpl-card static' },
          h('span', { class: 'tpl-ic', style: { background: 'var(--accent)' }, html: icon('doc', 18) }),
          h('span', { class: 'tpl-txt' }, h('b', null, t.name), h('small', null, `${(t.fields || []).length} pól · ${new Date(t.createdAt).toLocaleDateString('pl-PL')}`)),
          h('button', { class: 'btn sm primary', onclick: () => useOwnTemplate(t) }, 'Użyj'),
          h('button', { class: 'icon-btn', title: 'Usuń', onclick: async () => { await api.deleteOwnTemplate(t.id); await loadState(); rerender(); }, html: icon('trash', 15) }))))) : null));
}

const b64ToBytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
async function fileToBase64(file) { const buf = new Uint8Array(await file.arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000)); return btoa(s); }

async function loadTemplateFile(file) {
  if (!file) return;
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  try {
    if (ext === 'docx') {
      const base64 = await fileToBase64(file);
      const a = await api.analyzeDocx({ base64 });
      state.own = { name: file.name.replace(/\.docx$/i, ''), ext, source: { base64 }, fields: a.fields, text: a.text, values: {}, saveAsMine: true };
    } else {
      state.own = { name: file.name.replace(/\.[^.]+$/, ''), ext, reading: true, values: {}, fields: [] };
      go('own');
      const text = await readText(file, (p) => { const el = document.getElementById('own-progress'); if (el) el.textContent = p; });
      state.own = { ...state.own, reading: false, text, fields: textFields(text) };
    }
    prefillOwn();
    go('own');
  } catch (e) { errToast(e); state.own = null; go('own'); }
}

async function useOwnTemplate(t) {
  try {
    const a = await api.analyzeDocx({ id: t.id });
    state.own = { name: t.name, ext: 'docx', source: { id: t.id }, fields: a.fields, text: a.text, values: {}, saveAsMine: false, saved: true };
    prefillOwn();
    go('own');
  } catch (e) { errToast(e); }
}

function prefillOwn() {
  const sv = studentValues();
  for (const f of state.own.fields) if (f.key && sv[f.key] && !state.own.values[f.gid]) state.own.values[f.gid] = sv[f.key];
}

// pola w tekście (PDF / skan): etykieta + kropki
function textFields(text) {
  const out = [];
  const seen = new Set();
  const re = /([A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż][A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż0-9 ()/,\-–]{1,60}?)\s*:?\s*((?:[._…]\s?){4,}|_{3,})/g;
  for (const m of String(text).matchAll(re)) {
    const label = m[1].trim();
    const key = keyFor(label);
    const gid = key ? 'k:' + key : 'l:' + label.toLowerCase();
    if (seen.has(gid)) continue;
    seen.add(gid);
    out.push({ gid, label, key, count: 1, kinds: ['dots'] });
  }
  return out;
}
const KEYS = [[/imi\S* i nazwisk/i, 'UCZEN'], [/urodzeni/i, 'DATA_URODZENIA'], [/pesel/i, 'PESEL'], [/orzeczeni\S* (nr|numer)|(nr|numer) orzecz/i, 'NR_ORZECZENIA'], [/rok szkolny/i, 'ROK_SZKOLNY'], [/^klasa|oddzia/i, 'KLASA'], [/wychowawc/i, 'WYCHOWAWCA'], [/szko[lł]/i, 'SZKOLA'], [/rodzic|opiekun/i, 'RODZICE'], [/adres/i, 'ADRES'], [/poradni/i, 'PORADNIA'], [/^data$|^dnia$/i, 'DATA']];
const keyFor = (label) => { for (const [re, k] of KEYS) if (re.test(label.trim())) return k; return null; };

function viewOwnFill() {
  const O = state.own;
  if (O.reading) return h('div', null, toolbar('Mój wzór'), h('div', { class: 'page' }, h('div', { class: 'card analyzing' }, spinner(18), h('b', null, ' Odczytuję wzór na tym komputerze…'), h('div', { id: 'own-progress', class: 'muted small' }, ''))));
  const isDocx = O.ext === 'docx';
  const rows = O.fields.map((f) => h('tr', null,
    h('td', null, h('b', null, f.label), f.count > 1 ? h('span', { class: 'chip' }, `${f.count}×`) : null, f.key ? h('span', { class: 'chip green' }, 'dane ucznia') : null),
    h('td', null, (() => { const i = h('input', { class: 'input full', placeholder: 'wpisz wartość', oninput: (e) => { O.values[f.gid] = e.target.value; } }); i.value = O.values[f.gid] || ''; return i; })())));
  const fillBtn = async (btn) => busy(btn, async () => {
    if (isDocx) {
      if (O.saveAsMine && !O.saved) { const t = await api.saveOwnTemplate({ name: O.name, base64: O.source.base64, fields: O.fields }); O.saved = true; O.source = { id: t.id }; state.myTemplates = [t, ...state.myTemplates]; }
      const r = await api.fillDocx({ source: O.source, values: O.values, name: docName(O.name) });
      if (r) toast('Zapisano: ' + r.path, 'success', 6000);
    } else {
      const doc = { title: O.name, sections: [{ key: 'tresc', content: fillTextTemplate(O.text, O.fields, O.values) }] };
      await exportDocx(doc, docName(O.name));
    }
  }, 'Wypełniam…');
  return h('div', null,
    toolbar(O.name,
      h('button', { class: 'btn', onclick: () => { state.own = null; go('own'); } }, iconEl('chevronL', 13), 'Inny wzór'),
      h('button', { class: 'btn primary', onclick: (e) => fillBtn(e.currentTarget) }, iconEl('download', 13), 'Wypełnij i zapisz DOCX')),
    h('div', { class: 'page wide' },
      h('div', { class: 'fill-grid' },
        h('div', null,
          studentCard(() => { prefillOwn(); }),
          h('div', { class: 'card' },
            h('div', { class: 'card-title' }, iconEl('edit', 16), `Pola we wzorze (${O.fields.length})`),
            O.fields.length ? h('table', { class: 'tbl fields' }, h('tbody', null, rows)) : h('p', { class: 'muted small' }, 'Nie znalazłem pól do wypełnienia. Dopisz we wzorze znaczniki, np. {{UCZEN}}, {{KLASA}}, albo etykiety z kropkami.'),
            isDocx && !O.saved ? h('label', { class: 'check-row small' }, h('input', { type: 'checkbox', checked: O.saveAsMine, onchange: (e) => { O.saveAsMine = e.target.checked; } }), ' Zapisz ten wzór w „Moich wzorach”') : null,
            !isDocx ? h('p', { class: 'muted xsmall' }, 'Wzór z PDF lub skanu: dokument powstanie w uproszczonym układzie (tekst bez oryginalnej grafiki).') : null)),
        h('div', { class: 'preview-col' }, h('div', { class: 'preview-head muted small' }, iconEl('eye', 13), ' Tekst wzoru'), h('pre', { class: 'paper mono' }, O.text || '')))));
}

function fillTextTemplate(text, fields, values) {
  const re = /([A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż][A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż0-9 ()/,\-–]{1,60}?)(\s*:?\s*)((?:[._…]\s?){4,}|_{3,})/g;
  return String(text).replace(re, (m, label, sep, dots) => {
    const key = keyFor(label.trim());
    const gid = key ? 'k:' + key : 'l:' + label.trim().toLowerCase();
    const v = values[gid];
    return v ? `${label}${sep}${v} ` : m;
  });
}

// ─────────── odczyt plików (lokalnie): PDF z tekstem, PDF skan, obraz, DOCX, TXT ───────────
let pdfjs = null;
async function pdfText(file) {
  if (!pdfjs) {
    pdfjs = await import(new URL('vendor/pdfjs/pdf.min.js', location.href).href);
    pdfjs.GlobalWorkerOptions.workerSrc = new URL('vendor/pdfjs/pdf.worker.min.js', location.href).href;
  }
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const pages = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const tc = await (await doc.getPage(i)).getTextContent();
    let line = '', lastY = null;
    const lines = [];
    for (const it of tc.items) {
      const y = it.transform ? Math.round(it.transform[5]) : 0;
      if (lastY != null && Math.abs(y - lastY) > 3) { lines.push(line.trim()); line = ''; }
      line += it.str + (it.hasEOL ? '\n' : '');
      lastY = y;
    }
    lines.push(line.trim());
    pages.push(lines.filter(Boolean).join('\n'));
  }
  return pages.join('\n\n');
}

async function readText(file, onProgress) {
  const ext = (file.name.split('.').pop() || '').toLowerCase();
  if (ext === 'txt') return file.text();
  if (ext === 'docx') return api.docxText(await fileToBase64(file));
  if (ext === 'pdf') {
    onProgress && onProgress('Czytam tekst PDF…');
    const t = await pdfText(file).catch(() => '');
    if (t.replace(/\s/g, '').length > 80) return t;
  }
  // skan lub zdjęcie → OCR (Tesseract, język polski) na tym komputerze
  const pages = await OCR.fileToPages(file);
  const out = [];
  for (let i = 0; i < pages.length; i++) {
    onProgress && onProgress(`OCR: strona ${i + 1} z ${pages.length}…`);
    out.push(await OCR.recognize(pages[i], (p) => onProgress && onProgress(`OCR: strona ${i + 1} z ${pages.length} – ${Math.round(p * 100)}%`)));
  }
  return out.join('\n\n');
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
    S.text = S.files.filter((x) => x.status === 'ok').map((x) => `=== ${x.name} ===\n${x.text}`).join('\n\n');
    rerender();
  }
}

function anonymize(text) {
  const st = state.student ? { personal: state.student.personal } : { personal: {} };
  const extra = [];
  if (state.settings.szkola && state.settings.szkola.length >= 6) extra.push({ value: state.settings.szkola, ph: 'SZKOLA' });
  return PRIV.pseudonymize(text, st, extra);
}

function viewSource() {
  if (!state.src) state.src = newSrc();
  const S = state.src;
  const anon = S.text ? anonymize(S.text) : { text: '', hits: [] };
  const st = state.student ? { personal: state.student.personal } : null;
  const leaks = st && anon.text ? PRIV.findLeaks(anon.text, PRIV.secretsFor(st)) : [];
  const dz = h('div', { class: 'dropzone compact', onclick: () => document.getElementById('file-source').click() },
    h('div', { class: 'dz-ic', html: icon('upload', 26) }),
    h('h2', null, 'Dodaj dokumenty źródłowe'),
    h('p', { class: 'muted' }, 'Opinia lub orzeczenie PPP, poprzedni IPET lub WOPFU, notatki, obserwacje – PDF, Word, zdjęcie. Odczyt na tym komputerze.'));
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
            dz,
            S.files.length ? h('ul', { class: 'flist' }, S.files.map((f) => h('li', { 'data-file': f.id },
              f.status === 'reading' ? spinner(13) : iconEl(f.status === 'ok' ? 'checkCircle' : 'warn', 15),
              h('b', null, f.name), h('span', { class: 'muted small fprog' }, f.status === 'ok' ? `${f.text.length.toLocaleString('pl-PL')} znaków` : f.progress),
              h('button', { class: 'icon-btn', title: 'Usuń', onclick: () => { S.files = S.files.filter((x) => x.id !== f.id); S.text = S.files.filter((x) => x.status === 'ok').map((x) => `=== ${x.name} ===\n${x.text}`).join('\n\n'); rerender(); }, html: icon('x', 13) })))) : null),
          h('div', { class: 'card' }, h('div', { class: 'card-title' }, iconEl('flag', 16), 'Jaki dokument przygotować?'), tsel,
            h('div', { class: 'gen-actions' },
              h('button', { class: 'btn primary lg', disabled: !ready || !state.ai.ok, title: state.ai.ok ? '' : 'Wybierz model w Centrum AI (kafelek na ekranie Djina)', onclick: (e) => busy(e.currentTarget, () => generate(true), 'Djin pisze…') }, iconEl('sparkles', 15), 'Napisz z AI'),
              h('button', { class: 'btn lg', disabled: !ready, onclick: (e) => busy(e.currentTarget, () => generate(false), 'Wybieram…') }, iconEl('list', 15), 'Bez AI – wybierz zdania')),
            !state.ai.ok ? h('p', { class: 'muted xsmall' }, 'Konto AI nie jest połączone – Djin może wybrać pasujące zdania z dokumentu bez AI. Model wybierzesz w Centrum AI (kafelek na ekranie Djina).') : null,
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

// ─────────── moje dokumenty ───────────
async function refreshDrafts() { const st = await api.getState(); state.drafts = st.drafts; renderSidebar(); }

function viewDrafts() {
  return h('div', null,
    toolbar('Moje dokumenty'),
    h('div', { class: 'page' },
      state.drafts.length ? h('div', { class: 'card', style: { padding: 0, overflow: 'hidden' } }, h('table', { class: 'tbl list' },
        h('thead', null, h('tr', null, h('th', null, 'Dokument'), h('th', null, 'Uczeń'), h('th', null, 'Zmieniono'), h('th', null, ''))),
        h('tbody', null, state.drafts.map((d) => h('tr', { class: 'clickable', onclick: () => openDraft(d.id) },
          h('td', null, h('b', null, d.title), ' ', h('span', { class: 'chip' }, d.kind === 'source' ? 'z dokumentu' : 'wzór')),
          h('td', null, d.studentName || '—'),
          h('td', null, new Date(d.updatedAt).toLocaleString('pl-PL', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })),
          h('td', { style: { textAlign: 'right' } }, h('button', { class: 'icon-btn', title: 'Usuń', onclick: async (e) => { e.stopPropagation(); await api.deleteDraft(d.id); await refreshDrafts(); rerender(); }, html: icon('trash', 15) }))))))) :
        h('div', { class: 'card' }, h('div', { class: 'empty' }, h('p', null, 'Zapisane dokumenty pojawią się tutaj – możesz do nich wrócić i zapisać ponownie.')))));
}

async function openDraft(id) {
  const d = await api.getDraft(id);
  if (!d) return;
  state.student = state.pool.find((s) => s.key === d.studentKey) || state.student;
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
        f('rokSzkolny', 'Rok szkolny', schoolYear()))));
}

window.addEventListener('DOMContentLoaded', () => init().catch(errToast));
