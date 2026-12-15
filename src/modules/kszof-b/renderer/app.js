'use strict';
/* global UI, KS, icon, api, h, iconEl, toast, sheet, toggle, segmented, select, spinner, group, row, busy, settingsAi, refreshAccounts, refreshLocal, bindAiEvents, ACCOUNTS */
// KSzOF-B – interfejs (fork KSzOF-WF: szkolna ocena funkcjonalna, pion B – uczniowie z niepełnosprawnością intelektualną w stopniu umiarkowanym lub znacznym). window.api: Electron (preload.js) albo Android (platform-android.js).
// Logika oceny (kwestionariusz, profil, generator ocen, dokument) pochodzi z lib/ i działa tak samo na obu platformach.

const { data: D, score: S, ocena: O, diag: G } = KS;

const state = {
  info: null, settings: null, hasApiKey: false, claudePath: null,
  view: 'opinions', list: [], library: [], recs: {}, people: [], search: '',
  op: null, termId: null, genScope: 'all', edTab: 'dane', collapsed: {}, libCat: null, libTab: 'zalecenia', settingsTab: 'general',
  accounts: {}, acc: {}, local: { status: null, pulling: null, installing: false, log: '', gguf: null, importing: false }, aiView: null, aiAdvanced: false
};

// ───────────────────────── narzędzia ─────────────────────────
const fmtDate = (iso) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[3]}.${m[2]}.${m[1]}` : '—'; };
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const plural = (n, a, b, c) => { if (n === 1) return a; const d = n % 10, t = n % 100; return d >= 2 && d <= 4 && !(t >= 12 && t <= 14) ? b : c; };
const num = (x) => String(x).replace('.', ',');
function errToast(e) { toast(e.message || String(e), 'error', 7000); }
const isAndroid = () => state.info && state.info.platform === 'android';
const aiOn = () => state.settings.ai.provider !== 'none';
function aiReady() {
  const ai = state.settings.ai;
  if (ai.provider === 'none') return false;
  if (ai.provider === 'api') return state.hasApiKey;
  if (ai.provider === 'local') {
    const engine = ai.local.engine === 'lmstudio' || (ai.local.engine !== 'ollama' && ai.local.lmsModel) ? 'lmstudio' : 'ollama';
    const model = engine === 'lmstudio' ? ai.local.lmsModel : ai.local.model;
    const L = state.local.status;
    if (!model) return false;
    if (!L || !L.ollama) return true;
    const E = engine === 'lmstudio' ? L.lms : L.ollama;
    return (engine === 'lmstudio' ? E.cli || E.running : E.running) && E.models.some((m) => m.name === model);
  }
  const st = state.accounts[ai.provider];
  if (st && st.loggedIn && ai.provider === 'claude-code' && st.tier !== 'paid') return false;
  return st ? !!st.loggedIn : !!(ai.connected || {})[ai.provider];
}
function aiName() {
  const ai = state.settings.ai;
  if (ai.provider === 'local') return 'Lokalny model';
  if (ai.provider === 'api') return 'Klucz API Claude';
  const d = (typeof ACCOUNTS !== 'undefined' ? ACCOUNTS : []).find((x) => x.id === ai.provider);
  return d ? d.name : 'AI';
}
function autoGrow(ta) {
  const fit = () => { ta.style.height = 'auto'; ta.style.height = Math.max(ta.scrollHeight + 2, 34) + 'px'; };
  ta.addEventListener('input', fit);
  requestAnimationFrame(fit);
  return ta;
}
function debounce(fn, ms) {
  let timer = null, pending = null;
  const run = () => { timer = null; pending = Promise.resolve(fn()).catch(errToast); return pending; };
  const d = () => { clearTimeout(timer); timer = setTimeout(run, ms); };
  d.flush = async () => { if (timer) { clearTimeout(timer); await run(); } else if (pending) await pending; };
  return d;
}
const keepScroll = (fn) => { const c = document.getElementById('content'); const y = c.scrollTop; fn(); c.scrollTop = y; };
const rerenderKeep = () => keepScroll(render);
// Kolory wyłącznie w interfejsie (dokument DOCX/PDF powstaje z osobnego modelu i jest czarno-biały)
const AREA_COLOR = { o1: '#0a84ff', o2: '#34c759', o3: '#ff9f0a', o4: '#ff375f', o5: '#bf5af2', o6: '#00b3a8', o7: '#5e5ce6', o8: '#d4a300' };
const areaColor = (id) => AREA_COLOR[id] || '#8e8e93';
const LEVEL_COLOR = { 5: 'var(--green)', 4: 'var(--teal)', 3: 'var(--orange)', 2: 'var(--red)', 1: 'var(--purple)' };
const levelColor = (l) => (l == null ? 'var(--text-3)' : LEVEL_COLOR[l]);
const DIAG_COLOR = { orzeczenie: '#5e5ce6', dodatkowe: '#ff9f0a', funkcjonalne: '#00b3a8' };
const areaNo = (id, no) => h('span', { class: 'area-no', style: { '--c': areaColor(id) } }, String(no != null ? no : (D.AREAS.find((a) => a.id === id) || {}).roman || '•'));
const qColor = (q) => (q == null ? 'var(--text-3)' : ['var(--green)', 'var(--teal)', 'var(--orange)', 'var(--red)', 'var(--purple)'][q]);

// ───────────────────────── start ─────────────────────────
// Motywy graficzne: jasny/ciemny/systemowy + kolor przewodni (działają też na Androidzie)
const ACCENTS = [
  { value: 'fiolet', label: 'Fiolet', color: '#7048e8' },
  { value: 'klasyczny', label: 'Klasyczny', color: '#007aff' },
  { value: 'morski', label: 'Morski', color: '#0c8599' },
  { value: 'zielony', label: 'Zielony', color: '#2f9e44' },
  { value: 'pomarancz', label: 'Pomarańcza', color: '#e8590c' },
  { value: 'malina', label: 'Malina', color: '#d6336c' }
];
function applyTheme() { applyThemeUi((state.settings && state.settings.ui) || {}); }
function applyThemeUi(ui) {
  const root = document.documentElement;
  if (ui.theme === 'light' || ui.theme === 'dark') root.dataset.theme = ui.theme; else delete root.dataset.theme;
  root.dataset.accent = ACCENTS.some((a) => a.value === ui.accent) ? ui.accent : 'fiolet';
}

async function init() {
  state.info = await api.info();
  document.body.classList.add('platform-' + state.info.platform);
  if (isAndroid()) document.body.classList.add('mobile');
  bindWindowControls();
  if (api.on) api.on('app:flush', async () => { await flushAll(); if (api.flushed) api.flushed(); });
  await loadSettings();
  applyTheme();
  [state.list, state.library, state.people, state.recs] = await Promise.all([api.listOpinions(), api.getLibrary(), api.listPeople(), api.getRecs()]);
  state.libCat = state.library[0] ? state.library[0].id : null;

  window.addEventListener('blur', () => document.body.classList.add('window-blur'));
  window.addEventListener('focus', () => document.body.classList.remove('window-blur'));
  // upuszczenie pliku poza strefą importu nie może przełączyć okna na podgląd pliku
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('drop', (e) => e.preventDefault());
  document.getElementById('content').addEventListener('scroll', (e) => e.target.classList.toggle('scrolled', e.target.scrollTop > 4));

  if (!isAndroid()) { bindAiEvents(); refreshAccounts(); if (state.settings.ai.provider === 'local') refreshLocal(); }
  render();
  // Komunikaty o danych: odtworzenie z kopii po uszkodzeniu pliku, scalenie kont z wersji 1.1–1.2
  try {
    const st = (api.dataStatus && await api.dataStatus()) || {};
    if (st.restoredFrom) toast(st.restoredFrom === 'brak kopii' ? 'Plik danych był uszkodzony i nie znaleziono kopii – uszkodzony plik zachowano w folderze danych.' : 'Plik danych był uszkodzony – odtworzono dane z ostatniej kopii.', 'error', 10000);
    if (st.merged && st.merged.users) toast(`Konta użytkowników zostały połączone w jedno (oceny: ${st.merged.opinions}). Logowanie nie jest już potrzebne.`, 'info', 8000);
    if (st.mergeError) toast('Nie udało się połączyć danych kont: ' + st.mergeError, 'error', 10000);
  } catch (_) { /* ignore */ }
}

function bindWindowControls() {
  document.querySelectorAll('#traffic .tl').forEach((b) => b.addEventListener('click', async () => {
    const maximized = await api.windowControl(b.dataset.act);
    if (b.dataset.act === 'maximize') setMaxTitle(maximized);
  }));
  if (api.on) api.on('window:state', (s) => setMaxTitle(s.maximized));
  const tb = document.querySelector('.titlebar');
  if (tb) tb.addEventListener('dblclick', (e) => { if (!e.target.closest('.traffic')) api.windowControl('maximize'); });
}

// Zapis przed zamknięciem okna (Alt+F4, pasek zadań, przycisk zamknięcia) – proces główny czeka na potwierdzenie
async function flushAll() {
  try { await saveOpinionSoon.flush(); } catch (_) { /* błąd pokazany przy zapisie */ }
  try { await saveLibrarySoon.flush(); } catch (_) { /* ignore */ }
  try { if (typeof saveRecsSoon !== 'undefined') await saveRecsSoon.flush(); } catch (_) { /* ignore */ }
}

function setMaxTitle(maximized) { const b = document.querySelector('#traffic .tl.max'); if (b) b.title = maximized ? 'Przywróć' : 'Maksymalizuj'; }
async function loadSettings() { const r = await api.getSettings(); state.settings = r.settings; state.hasApiKey = r.hasApiKey; state.claudePath = r.claudePath; }
async function saveSettings(patch, quiet) {
  try { state.settings = await api.setSettings(patch); if (!quiet) toast('Zapisano ustawienia', 'success', 1600); } catch (e) { errToast(e); }
}
async function go(view) {
  await saveOpinionSoon.flush();
  await saveLibrarySoon.flush();
  if (view === 'opinions') state.list = await api.listOpinions();
  state.view = view;
  render();
  document.getElementById('content').scrollTop = 0;
}

// ───────────────────────── pasek boczny ─────────────────────────
function renderSidebar() {
  const sb = document.getElementById('sidebar');
  const items = [['opinions', 'doc', 'Oceny uczniów', state.list.length || null], ['forms', 'table', 'Kwestionariusz']];
  const ai = state.settings.ai;
  const ok = aiReady();
  const acc = state.accounts[ai.provider];
  const checking = !isAndroid() && ACCOUNTS.some((d) => d.id === ai.provider) && !acc;
  const dot = ai.provider === 'none' ? 'off' : ok ? '' : checking ? 'busy' : 'off';
  const t1 = ai.provider === 'none' ? 'Bez AI' : ok ? `Agent AI: ${aiName()}` : checking ? 'Sprawdzam połączenie…' : `${aiName()} – niepołączone`;
  const t2 = ai.provider === 'none' ? 'Ocena z kwestionariusza'
    : ai.provider === 'local' ? String((ai.local.engine === 'lmstudio' || (ai.local.engine !== 'ollama' && ai.local.lmsModel) ? ai.local.lmsModel : ai.local.model) || 'Wybierz model').split('/').pop()
      : ai.provider === 'api' ? 'Rozliczany za zużycie'
        : acc && acc.loggedIn ? (acc.tier === 'paid' ? `Plan płatny${acc.planName && acc.planName !== 'darmowy' ? ' · ' + acc.planName : ''}` : 'Plan darmowy – tryb próbny') : 'Opcjonalnie – agent AI';
  const active = (v) => state.view === v || (v === 'opinions' && state.view === 'editor');
  sb.replaceChildren(
    h('div', { class: 'brand' },
      h('div', { class: 'brand-logo', html: icon('kszof', 20) }),
      h('div', null, h('div', { class: 'brand-name' }, 'KSzOF-B'), h('div', { class: 'brand-sub' }, 'Ocena funkcjonalna · pion B'))),
    h('div', { class: 'nav-section' }, 'Praca'),
    ...items.map(([v, ic, label, badge]) => h('div', { class: 'nav-item' + (active(v) ? ' active' : ''), onclick: () => go(v) },
      h('span', { html: icon(ic, 17) }), label, badge ? h('span', { class: 'nav-count' }, badge) : null)),
    h('div', { class: 'nav-section' }, 'Aplikacja'),
    h('div', { class: 'nav-item' + (state.view === 'settings' ? ' active' : ''), onclick: () => go('settings') }, h('span', { html: icon('gear', 17) }), 'Ustawienia'),
    h('div', { class: 'sidebar-spacer' }),
h('div', { class: 'agent-pill', title: 'Ustawienia AI', onclick: () => { state.settingsTab = 'ai'; go('settings'); } },
      h('span', { class: 'agent-dot ' + dot }),
      h('div', { style: { minWidth: 0 } }, h('div', { class: 't1' }, t1), h('div', { class: 't2' }, t2)))
  );
}

function render() {
  renderSidebar();
  const c = document.getElementById('content');
  const views = { opinions: viewOpinions, editor: viewEditor, forms: viewForms, settings: viewSettings };
  const el = views[state.view]();
  el.classList.add('fade-in');
  c.replaceChildren(el);
  const title = { opinions: 'Oceny uczniów', editor: opName(state.op) || 'Nowa ocena', forms: 'Kwestionariusz', library: 'Bank zaleceń', settings: 'Ustawienia' }[state.view];
  const wt = document.getElementById('window-title');
  if (wt) wt.textContent = title + ' — KSzOF-B';
}

const opName = (op) => (op ? [op.person.firstName, op.person.lastName].filter(Boolean).join(' ').trim() : '');
const docShort = { funkcjonalna: 'Ocena funkcjonalna', ocena: 'Ocena opisowa', wyniki: 'Wyniki badania', wopfu: 'Do WOPFU' };
const DOC_MENU = () => O.DOC_TYPES.filter((d) => d.id !== 'wyniki');
const verShort = (id) => (D.VERSIONS.find((v) => v.id === id) || {}).short || id;

// ───────────────────────── LISTA OCEN ─────────────────────────
function viewOpinions() {
  const search = h('input', { class: 'input', style: { width: '220px' }, placeholder: 'Szukaj ucznia lub klasy…', value: state.search, oninput: (e) => { state.search = e.target.value; body.replaceChildren(listBody()); } });
  const listBody = () => {
    const qq = state.search.trim().toLowerCase();
    const rr = state.list.filter((o) => !qq || `${o.name} ${o.className}`.toLowerCase().includes(qq));
    if (!state.list.length) {
      return h('div', { class: 'card card-pad' }, h('div', { class: 'empty big' },
        h('div', { class: 'empty-ic', html: icon('kszof', 30) }),
        h('h2', null, 'Pierwsza ocena funkcjonalna'),
        h('p', null, 'Obserwujesz ucznia w kolejnych terminach (skala 1–5, 8 obszarów kwestionariusza pionu B), a aplikacja z zaznaczonych odpowiedzi generuje opis funkcjonowania i składa ocenę funkcjonalną, ocenę opisową, informację do WOPFU lub wydruk wyników badania (DOCX, PDF, druk).'),
        h('button', { class: 'btn primary lg', onclick: createOpinion }, iconEl('plus', 15), 'Nowa ocena')));
    }
    if (!rr.length) return h('div', { class: 'card card-pad' }, h('div', { class: 'empty' }, 'Brak ocen pasujących do wyszukiwania.'));
    return h('div', { class: 'card', style: { overflow: 'hidden' } }, h('table', { class: 'tbl list' },
      h('thead', null, h('tr', null, h('th', null, 'Uczeń'), h('th', null, 'Dokument'), h('th', null, 'Data'), h('th', { style: { width: '220px' } }, 'Ostatni termin'), h('th', null, ''))),
      h('tbody', null, rr.map((o) => {
        const pct = o.progress.total ? Math.round(100 * o.progress.filled / o.progress.total) : 0;
        return h('tr', { class: 'clickable', onclick: () => openOpinion(o.id) },
          h('td', null, h('div', { class: 'who' }, h('span', { class: 'avatar' }, (o.name || '?').trim().charAt(0).toUpperCase()), h('b', null, o.name || 'Bez nazwiska'), o.className ? h('span', { class: 'chip' }, o.className) : null)),
          h('td', null, docShort[o.docType] || '', ' ', h('span', { class: 'chip blue' }, verShort(o.version))),
          h('td', null, fmtDate(o.date)),
          h('td', null, h('div', { class: 'prog-cell' }, h('div', { class: 'progress' }, h('div', { style: { width: pct + '%' } })), h('span', { class: 'muted small' }, `${o.progress.filled}/${o.progress.total}`), o.progress.terms > 1 ? h('span', { class: 'chip', title: 'Liczba terminów obserwacji' }, `${o.progress.terms} ${plural(o.progress.terms, 'termin', 'terminy', 'terminów')}`) : null)),
          h('td', { style: { textAlign: 'right', whiteSpace: 'nowrap' } },
            h('button', { class: 'icon-btn', title: 'Powiel (np. jako kolejną ocenę okresową)', onclick: (e) => { e.stopPropagation(); duplicateOpinion(o.id); }, html: icon('copy', 15) }),
            h('button', { class: 'icon-btn', title: 'Usuń', onclick: (e) => { e.stopPropagation(); confirmRemove(o); }, html: icon('trash', 15) })));
      }))));
  };
  const body = h('div', null, listBody());
  return h('div', null,
    h('div', { class: 'toolbar' }, h('h1', null, 'Oceny uczniów'), h('div', { class: 'spacer' }), state.list.length ? search : null,
      h('button', { class: 'btn primary', onclick: createOpinion }, iconEl('plus', 14), 'Nowa ocena')),
    h('div', { class: 'page' }, body));
}

function showEditor(op) { state.op = O.normalize(op); state.termId = null; state.collapsed = {}; state.view = 'editor'; render(); document.getElementById('content').scrollTop = 0; }

function createOpinion() {
  const presets = state.settings.presets;
  const opts = { presetId: presets[0] ? presets[0].id : null, docType: state.settings.template.defaultDocType || 'ocena' };
  const docSeg = segmented(DOC_MENU().map((d) => ({ value: d.id, label: docShort[d.id] })), opts.docType, (v) => { opts.docType = v; hint.textContent = O.DOC_TYPES.find((d) => d.id === v).hint; });
  const hint = h('p', { class: 'muted small', style: { marginTop: '6px' } }, O.DOC_TYPES.find((d) => d.id === opts.docType).hint);
  const cards = h('div', { class: 'preset-grid' });
  const drawCards = () => cards.replaceChildren(...presets.map((x) => h('button', { class: 'preset-card' + (opts.presetId === x.id ? ' on' : ''), type: 'button', onclick: () => { opts.presetId = x.id; drawCards(); } },
    h('b', null, x.name), h('span', { class: 'muted small' }, x.fullName || ''), h('span', { class: 'chip blue' }, 'arkusz ' + verShort(x.version)))));
  drawCards();
  sheet({
    title: 'Nowa ocena', subtitle: 'Wybierz szkołę (ustawia arkusz kwestionariusza: I–III, IV–VIII lub SPdP) i rodzaj dokumentu. Oba wybory zmienisz później w edytorze.', wide: true,
    body: h('div', null, h('div', { class: 'field' }, h('label', null, 'Szkoła'), cards), h('div', { class: 'field' }, h('label', null, 'Rodzaj dokumentu'), docSeg, hint)),
    actions: [{ label: 'Anuluj' }, { label: 'Utwórz', kind: 'primary', onClick: async () => { try { showEditor(await api.createOpinion(opts)); } catch (e) { errToast(e); } } }]
  });
}
async function openOpinion(id) { try { showEditor(await api.getOpinion(id)); } catch (e) { errToast(e); } }
async function duplicateOpinion(id) { try { await api.duplicateOpinion(id); state.list = await api.listOpinions(); render(); toast('Utworzono kopię oceny', 'success'); } catch (e) { errToast(e); } }
function confirmRemove(o) {
  sheet({
    title: 'Usunąć ocenę?',
    body: h('p', null, `Ocena ucznia „${o.name || 'bez nazwiska'}” z dnia ${fmtDate(o.date)} – wraz ze wszystkimi terminami obserwacji – zostanie trwale usunięta z aplikacji. Zapisane wcześniej pliki DOCX i PDF pozostaną na dysku.`),
    actions: [{ label: 'Anuluj' }, { label: 'Usuń', kind: 'danger', onClick: async () => { try { await api.removeOpinion(o.id); state.list = await api.listOpinions(); render(); } catch (e) { errToast(e); } } }]
  });
}

// ───────────────────────── EDYTOR ─────────────────────────
let saveErrorShown = false, saveRetry = null;
const saveOpinionSoon = debounce(async () => {
  if (!state.op) return;
  const el = () => document.getElementById('save-state');
  try {
    await api.saveOpinion(state.op);
    saveErrorShown = false;
    if (el()) { el().textContent = 'Zapisano'; el().classList.remove('dirty', 'error'); }
  } catch (e) {
    if (el()) { el().textContent = 'Nie zapisano – ponawiam…'; el().classList.add('error'); }
    if (!saveErrorShown) { saveErrorShown = true; toast(e.message || String(e), 'error', 9000); }
    clearTimeout(saveRetry);
    saveRetry = setTimeout(() => saveOpinionSoon(), 3000);
  }
}, 500);
function touch() {
  const el = document.getElementById('save-state');
  if (el) { el.textContent = 'Zapisuję…'; el.classList.add('dirty'); }
  saveOpinionSoon();
}
function section(op, catId) {
  if (!op.sections[catId]) op.sections[catId] = { items: {}, extra: '' };
  if (!op.sections[catId].items) op.sections[catId].items = {};
  return op.sections[catId];
}
const field = (label, control, style) => h('div', { class: 'field', style }, h('label', null, label), control);
const presetOfOp = (op) => state.settings.presets.find((x) => x.id === op.presetId) || null;
const textOf = (obj, key, rows, placeholder) => autoGrow(h('textarea', { class: 'input', rows, placeholder: placeholder || '', value: obj[key] || '', oninput: (e) => { obj[key] = e.target.value; touch(); } }));

// ── daty: „dd.mm.rrrr” (kropki dopisują się same) i terminy: miesiąc + rok z listy ──
const DT = KS.dates;
function dateInput(iso, onChange, { required = false } = {}) {
  const el = h('input', { class: 'input full date-in', inputmode: 'numeric', placeholder: 'dd.mm.rrrr', maxlength: '10', value: DT.format(iso), autocomplete: 'off', spellcheck: 'false' });
  const commit = () => {
    const v = DT.parse(el.value);
    if (v === null || (required && !v)) { el.classList.add('invalid'); el.title = 'Wpisz datę w formacie dd.mm.rrrr, np. 15.12.2026'; return; }
    el.classList.remove('invalid'); el.title = '';
    el.value = DT.format(v);
    if (v !== (iso || '')) { iso = v; onChange(v); }
  };
  el.addEventListener('input', (e) => {
    if (e.inputType && e.inputType.startsWith('delete')) return;
    const m = DT.mask(el.value);
    if (m !== el.value) el.value = m;
    if (el.value.length === 10 && DT.parse(el.value)) commit();
  });
  el.addEventListener('blur', commit);
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter') commit(); });
  return el;
}
function monthYearInput(value, onChange) {
  const cur = /^\d{4}-\d{2}$/.test(value || '') ? value : O.thisMonth();
  let y = cur.slice(0, 4), m = cur.slice(5, 7);
  const emit = () => onChange(`${y}-${m}`);
  return h('span', { class: 'month-year' },
    select(DT.MONTHS.map((name, i) => ({ value: String(i + 1).padStart(2, '0'), label: name })), m, (v) => { m = v; emit(); }),
    select(DT.yearOptions(cur).map((n) => ({ value: String(n), label: String(n) })), y, (v) => { y = v; emit(); }));
}

// Termin edytowany w zakładce Obserwacja (domyślnie termin dokumentu, czyli ostatni)
function editTerm(op) {
  op = op || state.op;
  return op.terms.find((t) => t.id === state.termId) || O.currentTerm(op);
}

function viewEditor() {
  const op = state.op;
  const tabs = [
    { value: 'dane', label: '1. Uczeń', icon: 'person' },
    { value: 'kwest', label: '2. Obserwacja i opis funkcjonowania', icon: 'table' },
    { value: 'wnioski', label: '3. Wnioski i wskazania', icon: 'flag' }
  ];
  if (!tabs.some((t) => t.value === state.edTab)) state.edTab = 'kwest';
  const cur = O.currentTerm(op);
  const comp = S.completion(op.version, O.answersOf(op));
  const body = { dane: tabDane, kwest: tabKwest, wnioski: tabWnioski }[state.edTab]();
  return h('div', null,
    h('div', { class: 'toolbar' },
      h('button', { class: 'icon-btn', title: 'Wróć do listy ocen', onclick: () => go('opinions'), html: icon('chevronL', 18) }),
      h('h1', null, opName(op) || 'Nowa ocena'),
      h('span', { class: 'save-state', id: 'save-state' }, 'Zapisano'),
      h('div', { class: 'spacer' }),
      h('button', { class: 'btn', onclick: () => openPreview() }, iconEl('eye', 14), 'Podgląd'),
      h('button', { class: 'btn', title: 'Drukuj dokument', onclick: (e) => printOpinion(e.currentTarget) }, iconEl('print', 14), 'Drukuj'),
      h('button', { class: 'btn primary', title: 'Zapisz jako PDF (DOCX – w podglądzie)', onclick: (e) => exportOpinion(e.currentTarget, 'pdf') }, iconEl('arrowDown', 14), 'PDF')),
    h('div', { class: 'page editor' },
      h('div', { class: 'ed-head' },
        segmented(tabs, state.edTab, (v) => { state.edTab = v; render(); document.getElementById('content').scrollTop = 0; }),
        h('div', { class: 'spacer' }),
        h('span', { class: 'muted small' }, `Arkusz ${verShort(op.version)} · termin ${O.termLabel(cur)}: ${comp.filled}/${comp.total}`),
        select(DOC_MENU().map((d) => ({ value: d.id, label: d.label })), op.docType, (v) => { op.docType = v; touch(); rerenderKeep(); }, { title: 'Rodzaj dokumentu' })),
      body));
}

// ── 1. Uczeń i orzeczenie ──
function tabDane() {
  const op = state.op;
  const P = op.person;
  const Sc = op.school;
  const personChanged = async () => {
    try { await saveOpinionSoon.flush(); state.op = O.normalize(await api.saveOpinion(state.op, true)); rerenderKeep(); } catch (e) { errToast(e); }
  };
  const pInput = (key, attrs = {}) => h('input', { class: 'input full', value: P[key] || '', ...attrs, onchange: (e) => { P[key] = e.target.value.trim(); personChanged(); } });
  const sInput = (key, attrs = {}) => h('input', { class: 'input full', value: Sc[key] || '', ...attrs, onchange: (e) => { Sc[key] = e.target.value.trim(); touch(); } });
  const preset = presetOfOp(op);
  const refStyles = Object.entries(O.REF_STYLES).map(([value, v]) => ({ value, label: v.label }));

  const personCard = h('div', { class: 'card card-pad ed-card' },
    h('div', { class: 'card-title' }, iconEl('person', 16), 'Uczeń', h('div', { class: 'spacer' }),
      h('button', { class: 'btn sm', title: 'Wypełnij danymi ucznia zaimportowanego z Vulcana lub innego pliku', onclick: pickFromRegistry }, iconEl('people', 13), 'Z kartoteki')),
    h('div', { class: 'form-grid' },
      field('Imię', pInput('firstName', { placeholder: 'np. Jan' })),
      field('Nazwisko', pInput('lastName', { placeholder: 'np. Kowalski' })),
      field('Płeć (formy gramatyczne)', segmented([{ value: 'm', label: 'Chłopiec' }, { value: 'k', label: 'Dziewczyna' }], P.gender, (v) => { P.gender = v; personChanged(); })),
      field('PESEL', pInput('pesel', { placeholder: 'opcjonalnie', maxlength: 11 })),
      field('Klasa / oddział', sInput('className', { placeholder: 'np. V b' })),
      field('W opisach nazywaj ucznia', select(refStyles, P.refStyle, (v) => { P.refStyle = v; personChanged(); }, { style: 'width:100%' })),
      ...((preset && preset.extraFields) || []).map((label) => field(label, h('input', { class: 'input full', value: P.extra[label] || '', onchange: (e) => { P.extra[label] = e.target.value.trim(); touch(); } })))));

  const ver = O.versionOf(op);
  const schoolCard = h('div', { class: 'card card-pad ed-card' },
    h('div', { class: 'card-title' }, iconEl('home', 16), 'Szkoła i ocena'),
    h('div', { class: 'form-grid' },
      field('Szkoła', select([{ value: '', label: '—' }, ...state.settings.presets.map((x) => ({ value: x.id, label: x.name }))], op.presetId || '', (v) => {
        const pr = state.settings.presets.find((x) => x.id === v) || null;
        op.presetId = pr ? pr.id : null;
        if (pr) { op.version = pr.version || op.version; P.refStyle = pr.refStyle || P.refStyle; P.place = pr.place || ''; }
        touch(); rerenderKeep();
      }, { style: 'width:100%' })),
      field('Arkusz kwestionariusza', select(D.VERSIONS.map((v) => ({ value: v.id, label: `${v.short} – ${v.name}` })), op.version, (v) => { op.version = v; touch(); rerenderKeep(); }, { style: 'width:100%' }), { gridColumn: 'span 2' }),
      field('Rodzaj oceny', select(O.PERIODS.map((p) => ({ value: p, label: p })), Sc.period, (v) => { Sc.period = v; touch(); }, { style: 'width:100%' })),
      field('Rok szkolny', sInput('schoolYear', { placeholder: '2026/2027' })),
      field('Data dokumentu', dateInput(op.date, (v) => { op.date = v; touch(); }, { required: true }))),
    h('p', { class: 'muted small' }, ver.hint));

  const orzCard = h('div', { class: 'card card-pad ed-card' },
    h('div', { class: 'card-title' }, iconEl('doc', 16), 'Orzeczenie o potrzebie kształcenia specjalnego', h('div', { class: 'spacer' }), h('span', { class: 'muted small' }, 'drukowane w wynikach badania i informacji do WOPFU')),
    h('div', { class: 'form-grid' },
      field('Numer', sInput('orzeczenieNo', { placeholder: 'np. 123/2025/2026' })),
      field('Data wydania', dateInput(Sc.orzeczenieDate, (v) => { Sc.orzeczenieDate = v; touch(); })),
      field('Poradnia', sInput('orzeczeniePpp', { placeholder: 'np. PPP nr 1 w …' })),
      field('Okres', sInput('orzeczenieOkres', { placeholder: 'np. etap edukacyjny' }))));

  const srcCard = h('div', { class: 'card card-pad ed-card' },
    h('div', { class: 'card-title' }, iconEl('list', 16), 'Podstawa oceny – źródła informacji'),
    h('div', { class: 'checks col' }, D.SOURCES.map((s) => h('label', { class: 'check box' + ((op.sources || []).includes(s.id) ? ' on' : '') }, h('input', { type: 'checkbox', checked: (op.sources || []).includes(s.id), onchange: (e) => { op.sources = (op.sources || []).filter((x) => x !== s.id); if (e.target.checked) op.sources.push(s.id); e.target.parentElement.classList.toggle('on', e.target.checked); touch(); } }), s.text))),
    field('Uzupełnienie (np. zalecenia lekarskie, zwolnienia z części ćwiczeń)', textOf(op, 'basisExtra', 1)));

  const teamCard = h('div', { class: 'card card-pad ed-card' },
    h('div', { class: 'card-title' }, iconEl('people', 16), 'Podpisy i notatki'),
    h('div', { class: 'form-grid two' },
      field('Osoby podpisujące (każda w osobnej linii; puste = podpis z Ustawień)', textOf(op, 'team', 3, 'np. Anna Nowak – wychowawca\nJan Lis – pedagog specjalny')),
      field('Notatki zespołu (nie trafiają do dokumentu; agent AI może je uwzględnić bez danych osobowych)', textOf(op, 'notes', 3))));

  const Dg = op.diagnosis || {};
  const filled = [Sc.orzeczenieNo || Sc.orzeczenieDate || Sc.orzeczeniePpp ? 'orzeczenie' : '', ['orzeczenie', 'dodatkowe', 'funkcjonalne'].some((k) => (Dg[k] || []).length) ? 'kategorie diagnostyczne' : '', String(op.team || '').trim() ? 'podpisy' : '', String(op.notes || '').trim() ? 'notatki' : ''].filter(Boolean);
  const open = !!state.collapsed.more;
  const more = h('div', { class: 'more-box' + (open ? ' open' : '') },
    h('button', { class: 'more-head', type: 'button', onclick: () => { state.collapsed.more = !open; rerenderKeep(); } },
      h('span', { class: 'cat-chev', html: icon('chevronR', 14) }), h('b', null, 'Więcej szczegółów (opcjonalnie)'),
      h('span', { class: 'muted small' }, filled.length ? 'uzupełniono: ' + filled.join(', ') : 'orzeczenie, kategorie diagnostyczne, źródła informacji, podpisy, notatki')),
    open ? h('div', null, orzCard, diagnosisCard(op), srcCard, teamCard) : null);
  return h('div', null, personCard, schoolCard, more);
}

function diagnosisCard(op) {
  const Dg = op.diagnosis;
  const block = (kind) => {
    const def = G.DIAGNOSTICS[kind];
    const wrap = h('div', { class: 'sub diag', style: { '--c': DIAG_COLOR[kind] } });
    const otherKey = kind + 'Other';
    const draw = () => {
      const sel = Dg[kind] || [];
      wrap.replaceChildren(h('div', { class: 'sub-head' }, h('div', { class: 'sub-name diag-kind' }, h('span', { class: 'diag-dot' }), def.title, sel.length ? h('span', { class: 'diag-count' }, String(sel.length)) : null),
        h('div', { class: 'diag-groups' }, def.groups.map((grp) => h('div', { class: 'diag-group' },
          grp.title ? h('span', { class: 'diag-title' }, grp.title + ':') : null,
          grp.items.map((it) => h('button', { class: 'pick' + (sel.includes(it.id) ? ' on' : ''), type: 'button', onclick: () => { Dg[kind] = G.toggle(kind, Dg[kind], it.id); draw(); touch(); } }, it.label)))),
          h('input', { class: 'input full', placeholder: 'Inne – dopisz własnymi słowami', value: Dg[otherKey] || '', oninput: (e) => { Dg[otherKey] = e.target.value; touch(); } }))));
      wrap.classList.toggle('filled', sel.length > 0 || !!Dg[otherKey]);
    };
    draw();
    return wrap;
  };
  return h('div', { class: 'card ed-card cat' },
    h('div', { class: 'cat-head' }, iconEl('flag', 16), h('h3', null, 'Kategorie diagnostyczne'), h('div', { class: 'spacer' }), h('span', { class: 'muted small' }, 'opcjonalnie · do wyników badania i informacji do WOPFU')),
    h('div', { class: 'cat-body' }, block('orzeczenie'), block('dodatkowe'), block('funkcjonalne'),
      h('div', { class: 'sub' }, h('div', { class: 'sub-head' }, h('div', { class: 'sub-name' }, 'Uwagi')),
        autoGrow(h('textarea', { class: 'input', rows: 1, placeholder: 'np. informacje z opinii PPP, zalecenia z orzeczenia…', value: Dg.note || '', oninput: (e) => { Dg.note = e.target.value; touch(); } })))));
}

// ── 2. Obserwacja (kwestionariusz w terminach) ──
const deltaText = (d) => (d == null ? '' : (d > 0 ? '+' : d < 0 ? '−' : '±') + num(Math.abs(d)));
const deltaColor = (d) => (d == null ? 'var(--text-3)' : d >= 0.25 ? 'var(--green)' : d <= -0.25 ? 'var(--red)' : 'var(--text-2)');

function profileCard(op) {
  const term = editTerm(op);
  const prof = S.areaProfile(op.version, term.answers);
  const ov = S.overall(prof);
  // porównanie z wcześniejszym wypełnionym terminem
  const prev = op.terms.filter((t) => t.id !== term.id && String(t.month) < String(term.month) && O.hasAnswers(t));
  const base = prev.find((t) => t.id === op.compareTerm) || prev[0] || null;
  const cmp = base ? S.compare(op.version, base.answers, term.answers) : null;
  const bars = prof.map((a, i) => {
    const c = cmp && cmp.areas[i];
    return h('div', { class: 'pbar', title: a.mean == null ? 'brak ocen' : `${a.name}: średnia ${num(a.mean)} – ${a.qualifierLabel}` },
      h('div', { class: 'pbar-name' }, areaNo(a.id, a.roman), ' ', a.name),
      h('div', { class: 'pbar-track' },
        c && c.from != null ? h('div', { class: 'pbar-ghost', style: { width: S.percentOf(c.from) + '%' }, title: `${O.termLabel(base)}: ${num(c.from)}` }) : null,
        h('div', { class: 'pbar-fill', style: { width: (a.percent || 0) + '%', background: qColor(a.qualifier) } })),
      h('div', { class: 'pbar-val' }, a.mean == null ? '—' : num(a.mean), c && c.delta != null ? h('span', { class: 'pbar-delta', style: { color: deltaColor(c.delta) } }, ' ' + deltaText(c.delta)) : null));
  });
  return h('div', { class: 'card card-pad ed-card', id: 'profile-card' },
    h('div', { class: 'card-title' }, iconEl('trend', 16), `Profil wykonania – ${O.termLabel(term)}`, h('div', { class: 'spacer' }),
      ov ? h('span', { class: 'chip', style: { background: qColor(ov.qualifier), color: '#fff' } }, `ogółem ${num(ov.mean)} · ${ov.label}`) : h('span', { class: 'muted small' }, 'Zaznaczaj odpowiedzi – profil liczy się na bieżąco'),
      cmp && cmp.overall ? h('span', { class: 'chip', style: { color: deltaColor(cmp.overall.delta) }, title: `Zmiana od ${O.termLabel(base)}` }, `${deltaText(cmp.overall.delta)} od ${O.termLabel(base)}`) : null),
    h('div', { class: 'pbars' }, bars),
    h('div', { class: 'legend' }, D.LEVELS.map((l) => h('span', null, h('i', { style: { background: qColor(D.MAX - l.value) } }), l.label)),
      base ? h('span', null, h('i', { class: 'ghost' }), `wynik z ${O.termLabel(base)}`) : null));
}
function refreshProfile() { const el = document.getElementById('profile-card'); if (el) el.replaceWith(profileCard(state.op)); }

function nextMonth(op) {
  const used = new Set(op.terms.map((t) => t.month));
  let m = O.thisMonth();
  if (!used.has(m)) return m;
  const last = op.terms[op.terms.length - 1].month;
  let [y, mo] = last.split('-').map(Number);
  do { mo += 4; if (mo > 12) { mo -= 12; y++; } m = `${y}-${String(mo).padStart(2, '0')}`; } while (used.has(m));
  return m;
}

function termsCard(op) {
  const term = editTerm(op);
  const docT = O.currentTerm(op);
  const chips = op.terms.map((t) => {
    const c = S.completion(op.version, t.answers);
    return h('button', { class: 'term-chip' + (t.id === term.id ? ' on' : ''), type: 'button', onclick: () => { state.termId = t.id; rerenderKeep(); } },
      h('b', null, O.termLabel(t)), h('span', { class: 'small' }, `${c.filled}/${c.total}`),
      t.id === docT.id ? h('span', { class: 'term-doc', title: 'Termin, z którego powstaje dokument' }, 'w dokumencie') : null);
  });
  const addSheet = () => {
    const opts = { month: nextMonth(op), copy: false };
    const monthIn = monthYearInput(opts.month, (v) => { opts.month = v; });
    sheet({
      title: 'Nowy termin obserwacji', subtitle: 'Np. wrzesień (obserwacja wstępna), styczeń (śródroczna), czerwiec (roczna). Każdy termin ma własne odpowiedzi, bariery i formy wsparcia.',
      body: h('div', null, field('Miesiąc i rok', monthIn),
        h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => { opts.copy = e.target.checked; } }), `Skopiuj odpowiedzi z terminu ${O.termLabel(op.terms[op.terms.length - 1])} jako punkt wyjścia`)),
      actions: [{ label: 'Anuluj' }, { label: 'Dodaj termin', kind: 'primary', onClick: () => {
        if (!/^\d{4}-\d{2}$/.test(opts.month)) { toast('Wybierz miesiąc i rok', 'error'); return false; }
        if (op.terms.some((t) => t.month === opts.month)) { toast('Ten termin już istnieje', 'error'); return false; }
        const last = op.terms[op.terms.length - 1];
        const t = O.addTerm(op, opts.month, last);
        if (opts.copy) t.answers = { ...last.answers };
        // nowy, najpóźniejszy termin staje się terminem dokumentu
        if (op.docTerm && op.terms[op.terms.length - 1].id === t.id) op.docTerm = null;
        state.termId = t.id; touch(); rerenderKeep();
      } }]
    });
  };
  const removeTerm = () => sheet({
    title: `Usunąć termin ${O.termLabel(term)}?`, body: h('p', null, 'Odpowiedzi, bariery i formy wsparcia z tego terminu zostaną usunięte z oceny.'),
    actions: [{ label: 'Anuluj' }, { label: 'Usuń', kind: 'danger', onClick: () => { op.terms = op.terms.filter((t) => t.id !== term.id); if (op.docTerm === term.id) op.docTerm = null; if (op.compareTerm === term.id) op.compareTerm = null; state.termId = null; touch(); rerenderKeep(); } }]
  });
  const others = op.terms.filter((t) => t.id !== docT.id && O.hasAnswers(t));
  return h('div', { class: 'card card-pad ed-card terms-card' },
    h('div', { class: 'card-title' }, iconEl('calendar', 16), 'Terminy obserwacji', h('div', { class: 'spacer' }),
      h('button', { class: 'btn sm', onclick: addSheet }, iconEl('plus', 13), 'Nowy termin')),
    h('div', { class: 'term-chips' }, chips),
    h('div', { class: 'term-tools' },
      h('label', { class: 'muted small' }, 'Edytujesz termin:'),
      monthYearInput(term.month, (v) => {
        if (op.terms.some((t) => t.id !== term.id && t.month === v)) { toast('Ten termin już istnieje', 'error'); rerenderKeep(); return; }
        term.month = v; O.sortTerms(op); touch(); rerenderKeep();
      }),
      term.id !== docT.id ? h('button', { class: 'btn plain sm', title: 'Dokument (ocena, opisy, wnioski) powstanie z odpowiedzi tego terminu', onclick: () => { op.docTerm = term.id; touch(); rerenderKeep(); } }, 'Użyj w dokumencie') : null,
      op.docTerm ? h('button', { class: 'btn plain sm', onclick: () => { op.docTerm = null; touch(); rerenderKeep(); } }, 'Dokument z ostatniego wypełnionego terminu') : null,
      h('div', { class: 'spacer' }),
      others.length ? h('label', { class: 'muted small' }, 'Postępy względem:') : null,
      others.length ? select([{ value: '', label: 'najwcześniejszego terminu' }, ...others.map((t) => ({ value: t.id, label: O.termLabel(t) }))], op.compareTerm || '', (v) => { op.compareTerm = v || null; touch(); rerenderKeep(); }) : null,
      op.terms.length > 1 ? h('button', { class: 'icon-btn', title: 'Usuń ten termin', onclick: removeTerm, html: icon('trash', 15) }) : null,
      h('button', { class: 'btn sm plain danger-text', title: 'Wyczyść odpowiedzi, bariery, formy wsparcia i opis funkcjonowania', onclick: () => clearStudySheet(op, term) }, 'Usuń dane badania…')));
}

// Usuwanie danych badania: jednego terminu albo całego badania (dane osobowe ucznia zostają)
function clearStudySheet(op, term) {
  let scope = 'term';
  const opt = (value, title, desc) => h('label', { class: 'radio-opt' }, h('input', { type: 'radio', name: 'clear-scope', checked: value === scope, onchange: () => { scope = value; } }), h('div', null, h('b', null, title), h('div', { class: 'muted small' }, desc)));
  sheet({
    title: 'Usunąć dane badania?', subtitle: `Uczeń: ${O.fullName(op.person) || 'bez nazwiska'}. Dane osobowe, szkoła i orzeczenie zostają.`,
    body: h('div', { class: 'radio-list' },
      opt('term', `Tylko termin ${O.termLabel(term)}`, 'Odpowiedzi kwestionariusza, bariery, formy wsparcia i opis funkcjonowania wygenerowany z tego terminu.'),
      opt('all', 'Całe badanie – wszystkie terminy', 'Wszystkie terminy obserwacji, uwagi do pozycji, czynniki środowiskowe, mocne strony, opis funkcjonowania, postępy, potrzeby, podsumowanie i wskazania.')),
    actions: [{ label: 'Anuluj' }, { label: 'Usuń dane', kind: 'danger', onClick: () => {
      O.clearStudy(op, scope === 'all' ? null : term.id);
      state.termId = null; touch(); rerenderKeep();
      toast(scope === 'all' ? 'Usunięto dane całego badania' : `Wyczyszczono termin ${O.termLabel(term)}`, 'success');
    } }]
  });
}

function resultsCard(op) {
  return h('div', { class: 'card card-pad ed-card results-card' },
    h('div', { class: 'card-title' }, iconEl('print', 16), 'Wyniki przeprowadzonego badania', h('div', { class: 'spacer' }), h('span', { class: 'muted small' }, 'wszystkie terminy, pozycje, średnie, zmiana, bariery i formy wsparcia')),
    h('div', { class: 'row-actions', style: { margin: 0 } },
      h('button', { class: 'btn', onclick: () => openPreview('wyniki') }, iconEl('eye', 14), 'Podgląd'),
      h('button', { class: 'btn primary', onclick: (e) => printOpinion(e.currentTarget, 'wyniki') }, iconEl('print', 14), 'Drukuj wyniki'),
      h('button', { class: 'btn', onclick: (e) => exportOpinion(e.currentTarget, 'pdf', 'wyniki') }, iconEl('arrowDown', 14), 'PDF'),
      h('button', { class: 'btn', onclick: (e) => exportOpinion(e.currentTarget, 'docx', 'wyniki') }, iconEl('doc', 14), 'DOCX'),
      h('div', { class: 'spacer' }),
      h('button', { class: 'btn sm', title: 'Pusty arkusz tej wersji do wypełnienia odręcznie', onclick: (e) => exportBlank(e.currentTarget, op.version, 'docx') }, iconEl('doc', 13), `Pusty arkusz ${verShort(op.version)}`)));
}

function tabKwest() {
  const op = state.op;
  const term = editTerm(op);
  const A = term.answers;
  const VALUES = [...D.SCALE.map((s) => s.value), 'N'];
  const scaleBtns = (item, onChange) => {
    const wrap = h('div', { class: 'scale' });
    const draw = () => wrap.replaceChildren(...VALUES.map((v) => {
      const sc = D.SCALE.find((s) => s.value === v);
      return h('button', { type: 'button', class: 'sbtn' + (A[item.id] === v ? ' on v' + v : ''), title: sc ? `${v} – ${sc.label}: ${sc.long}` : D.NA.label, onclick: () => { if (A[item.id] === v) delete A[item.id]; else A[item.id] = v; draw(); onChange(); } }, String(v));
    }));
    draw();
    return wrap;
  };
  const prevTerm = op.terms.filter((t) => String(t.month) < String(term.month) && O.hasAnswers(t)).pop() || null;
  const areaCard = (a) => {
    const card = h('div', { class: 'card ed-card cat area' + (state.collapsed['q' + a.id] ? ' collapsed' : ''), style: { '--c': areaColor(a.id) } });
    const badge = h('span', { class: 'chip' });
    const upd = () => {
      const p = S.areaProfile(op.version, A).find((x) => x.id === a.id);
      badge.textContent = p.mean == null ? `${p.answered + p.na}/${p.total}` : `${num(p.mean)} · ${p.qualifierLabel}`;
      badge.style.background = p.mean == null ? '' : qColor(p.qualifier);
      badge.style.color = p.mean == null ? '' : '#fff';
    };
    const rows = [];
    let group = '';
    a.items.forEach((x, i) => {
      if (x.group && x.group !== group) { group = x.group; rows.push(h('div', { class: 'q-group' }, group)); }
      const noteOpen = !!(op.itemNotes || {})[x.id];
      const noteWrap = h('div', { class: 'q-note' });
      const drawNote = (open) => noteWrap.replaceChildren(...(open ? [h('input', { class: 'input full', placeholder: 'Uwagi, przykłady zachowań, skuteczne wsparcie…', value: (op.itemNotes || {})[x.id] || '', oninput: (e) => { op.itemNotes = op.itemNotes || {}; op.itemNotes[x.id] = e.target.value; touch(); } })] : []));
      drawNote(noteOpen);
      const rowEl = h('div', { class: 'q-row' });
      const tint = () => { const v = A[x.id]; rowEl.classList.toggle('answered', v !== undefined); rowEl.style.setProperty('--lv', typeof v === 'number' ? levelColor(v) : 'var(--text-3)'); };
      tint();
      const pv = prevTerm ? prevTerm.answers[x.id] : undefined;
      rowEl.append(
        h('div', { class: 'q-text' }, h('span', { class: 'q-no' }, `${a.roman}.${i + 1}`), h('span', null, x.text),
          pv !== undefined ? h('span', { class: 'q-prev', title: `Odpowiedź z terminu ${O.termLabel(prevTerm)}` }, `${O.termLabel(prevTerm)}: ${pv}`) : null,
          h('button', { class: 'icon-btn sm', title: 'Dodaj uwagę do pozycji', onclick: () => { drawNote(true); const inp = noteWrap.querySelector('input'); if (inp) inp.focus(); }, html: icon('pen', 12) })),
        scaleBtns(x, () => { tint(); upd(); refreshProfile(); touch(); }),
        noteWrap);
      rows.push(rowEl);
    });
    card.append(h('div', { class: 'cat-head', onclick: () => { state.collapsed['q' + a.id] = !state.collapsed['q' + a.id]; card.classList.toggle('collapsed'); } },
      h('span', { class: 'cat-chev', html: icon('chevronR', 14) }), areaNo(a.id, a.roman), h('h3', null, a.name), badge, h('div', { class: 'spacer' }),
      h('span', { class: 'muted small', title: 'Powiązanie z wymaganiami podstawy programowej' }, a.pp)),
    h('div', { class: 'cat-body' }, h('div', { class: 'q-observe muted small' }, a.observe), rows));
    upd();
    return card;
  };
  const legend = h('div', { class: 'note-box' }, iconEl('info', 16), h('div', null,
    h('b', null, 'Skala: '), D.SCALE.map((s) => `${s.value} – ${s.label}`).join(' · '), ' · N – N/O: nie nauczano lub nie zaobserwowano (nie wlicza się do wyniku). ',
    D.META.rule));

  const pickSet = (title, list, key, otherKey, ph) => {
    const wrap = h('div', { class: 'sub' });
    const draw = () => {
      const sel = term[key] || [];
      wrap.replaceChildren(h('div', { class: 'sub-head' }, h('div', { class: 'sub-name' }, title, sel.length ? h('span', { class: 'diag-count' }, String(sel.length)) : null),
        h('div', { class: 'picks' }, list.map((b) => h('button', { class: 'pick' + (sel.includes(b.id) ? ' on' : ''), type: 'button', onclick: () => { term[key] = sel.includes(b.id) ? sel.filter((x) => x !== b.id) : [...sel, b.id]; draw(); touch(); } }, b.name)))),
        h('input', { class: 'input full', placeholder: ph, value: term[otherKey] || '', oninput: (e) => { term[otherKey] = e.target.value; touch(); } }));
    };
    draw();
    return wrap;
  };
  const bsCard = h('div', { class: 'card ed-card cat' },
    h('div', { class: 'cat-head' }, iconEl('flag', 16), h('h3', null, `Bariery i skuteczne formy wsparcia – ${O.termLabel(term)}`), h('div', { class: 'spacer' }), h('span', { class: 'muted small' }, 'zaznacz to, co występuje w tym terminie')),
    h('div', { class: 'cat-body' },
      pickSet('Bariery w funkcjonowaniu', D.BARRIERS, 'barriers', 'barrierOther', 'Inne bariery (oddziel średnikiem)'),
      pickSet('Skuteczne formy wsparcia', D.SUPPORTS, 'supports', 'supportOther', 'Inne formy wsparcia (oddziel średnikiem), np. podpowiedź wizualna, tor z oznaczeniami'),
      h('div', { class: 'sub' }, h('div', { class: 'sub-head' }, h('div', { class: 'sub-name' }, 'Czynniki środowiskowe: bariery i ułatwienia', h('div', { class: 'muted small' }, 'kontekst, nasilenie i sytuacje – wspólne dla wszystkich terminów'))),
        textOf(op, 'envNote', 1, 'np. hałas w dużej sali nasila niepokój; ćwiczenia przy muzyce i stałe miejsce zbiórki pomagają'))));

  const strCard = h('div', { class: 'card card-pad ed-card' },
    h('div', { class: 'card-title' }, iconEl('crown', 16), 'Mocne strony i zainteresowania'),
    h('div', { class: 'form-grid two' },
      field('Mocne strony i umiejętności', textOf(op, 'strengths', 2, 'np. chętnie śpiewa i rysuje, samodzielnie je i korzysta z toalety')),
      field('Zainteresowania, ulubione aktywności i wzmocnienia', textOf(op, 'interests', 2))));

  return h('div', null,
    termsCard(op), profileCard(op), legend,
    D.itemsFor(op.version).filter((a) => a.items.length).map(areaCard),
    bsCard, strCard, generatorPanel(term), resultsCard(op));
}

// ── 4. Wnioski i wskazania ──
function tabWnioski() {
  const op = state.op;
  const dt = op.docType;
  const recsBank = () => {
    const chosen = new Set();
    const list = h('div', null, Object.entries(state.recs).map(([areaId, recs]) => h('div', { class: 'rec-group' },
      h('div', { class: 'diff-name' }, (state.library.find((c) => c.id === areaId) || {}).name || areaId),
      recs.map((r) => h('label', { class: 'check' }, h('input', { type: 'checkbox', onchange: (e) => { if (e.target.checked) chosen.add(r); else chosen.delete(r); } }), r)))));
    sheet({ title: 'Bank zaleceń', subtitle: 'Zaznacz wskazania – zostaną dopisane na końcu listy.', wide: true, body: list,
      actions: [{ label: 'Anuluj' }, { label: 'Dopisz', kind: 'primary', onClick: () => { if (!chosen.size) return; op.recommendations = [String(op.recommendations || '').trim(), ...[...chosen].map((r) => '– ' + r)].filter(Boolean).join('\n'); touch(); rerenderKeep(); } }] });
  };
  const cmp = O.comparisonOf(op);
  const cmpTable = cmp ? h('table', { class: 'tbl small-tbl cmp-tbl' },
    h('thead', null, h('tr', null, h('th', null, 'Obszar'), h('th', { class: 'c' }, O.termLabel(cmp.from)), h('th', { class: 'c' }, O.termLabel(cmp.to)), h('th', { class: 'c' }, 'Zmiana'))),
    h('tbody', null, cmp.areas.map((a) => h('tr', null, h('td', null, `${a.roman}. ${a.name}`), h('td', { class: 'c' }, a.from == null ? '—' : num(a.from)), h('td', { class: 'c' }, a.to == null ? '—' : num(a.to)),
      h('td', { class: 'c', style: { color: deltaColor(a.delta), fontWeight: 650 } }, a.delta == null ? '—' : deltaText(a.delta)))))) : null;
  return h('div', null,
    h('div', { class: 'note-box' }, iconEl('info', 16), h('div', null, 'Opis funkcjonowania powstaje w zakładce ', h('button', { class: 'btn plain sm', onclick: () => { state.edTab = 'kwest'; render(); } }, '2. Obserwacja i opis funkcjonowania'), ' – z zaznaczonych odpowiedzi kwestionariusza. Tutaj uzupełniasz pozostałe części dokumentu.')),
    h('div', { class: 'card card-pad ed-card' },
      h('div', { class: 'card-title' }, iconEl('trend', 16), 'Postępy'),
      cmp ? cmpTable : h('p', { class: 'muted small' }, 'Porównanie pojawi się, gdy dodasz drugi termin obserwacji (zakładka Obserwacja → Nowy termin).'),
      textOf(op, 'progress', 2, 'Co uczeń robi teraz samodzielniej niż wcześniej, co się utrzymuje, gdzie potrzebuje więcej wsparcia')),
    dt === 'wopfu' ? h('div', { class: 'card card-pad ed-card' },
      h('div', { class: 'card-title' }, iconEl('list', 16), 'Indywidualne potrzeby rozwojowe i edukacyjne'),
      textOf(op, 'needs', 2, 'np. potrzeba stałej asekuracji przy ćwiczeniach równoważnych, krótkich zadań i zapowiadania zmian')) : null,
    h('div', { class: 'card card-pad ed-card' },
      h('div', { class: 'card-title' }, iconEl('checkCircle', 16), dt === 'wopfu' ? 'Wnioski' : 'Podsumowanie (opcjonalnie)'),
      textOf(op, 'summary', 2, 'Własne uwagi końcowe – drukowane po opisie funkcjonowania')),
    h('div', { class: 'card card-pad ed-card' },
      h('div', { class: 'card-title' }, iconEl('flag', 16), dt === 'wopfu' ? 'Zalecenia do IPET' : 'Wskazania do dalszej pracy', h('div', { class: 'spacer' }),
        h('button', { class: 'btn sm', title: 'Wskazania z banku dla obszarów z najniższym wynikiem i skuteczne formy wsparcia', onclick: () => { op.recommendations = O.autoRecommendations(op, state.recs); touch(); rerenderKeep(); } }, iconEl('wand', 13), 'Dobierz do profilu'),
        h('button', { class: 'btn sm', onclick: recsBank }, iconEl('book', 13), 'Z banku zaleceń')),
      textOf(op, 'recommendations', 4, 'Każde wskazanie w osobnej linii; linia zaczynająca się od „–” będzie punktem listy.')));
}

// ── generator ocen opisowych (z zaznaczonych odpowiedzi; opcjonalnie wygładzenie AI) ──
const GEN = KS.generator;
const genPrefs = () => ({ length: 'normal', dash: true, ...((state.settings && state.settings.generator) || {}) });
const scopeOptions = (op) => [{ value: 'all', label: 'Całość – wszystkie obszary' },
  ...D.itemsFor(op.version).filter((a) => a.items.length).map((a) => ({ value: a.id, label: `${a.roman}. ${a.name}` }))];

// Podpis stanu odpowiedzi – po zmianie zaznaczeń panel ostrzega, że ocena jest nieaktualna
const termSig = (t) => JSON.stringify([t.id, t.answers, t.barriers, t.supports, t.barrierOther || '', t.supportOther || '']);

function generatorPanel(term) {
  const op = state.op;
  const prefs = genPrefs();
  const st = { scope: state.genScope || 'all', length: prefs.length, dash: true };
  if (!scopeOptions(op).some((o) => o.value === st.scope)) st.scope = 'all';
  op.generated = op.generated || {};
  const out = h('textarea', { class: 'input full gen-out', rows: 6, placeholder: 'Kliknij „Generuj opis” – opis powstanie z odpowiedzi zaznaczonych powyżej, barier i skutecznych form wsparcia. Wygenerowany tekst możesz poprawiać; trafia do dokumentu (podgląd, druk, DOCX, PDF).', oninput: (e) => { op.generated[st.scope] = { ...(op.generated[st.scope] || {}), text: e.target.value }; touch(); autosize(); } });
  const meta = h('span', { class: 'muted small' });
  const stale = h('div', { class: 'note-box warn gen-stale' });
  const autosize = () => { out.style.height = 'auto'; out.style.height = Math.max(120, out.scrollHeight + 4) + 'px'; };
  const fill = () => {
    const g = op.generated[st.scope];
    out.value = (g && g.text) || '';
    const tt = g && g.term ? op.terms.find((x) => x.id === g.term) : null;
    meta.textContent = g && g.text ? [(GEN.LENGTHS.find((l) => l.value === g.length) || {}).label, tt ? 'termin ' + O.termLabel(tt) : '', g.ai ? 'wygładzone przez AI' : ''].filter(Boolean).join(' · ') : '';
    const old = g && g.text && g.sig && (g.term !== term.id || g.sig !== termSig(term));
    stale.style.display = old ? '' : 'none';
    stale.replaceChildren(iconEl('info', 16), h('div', null, g && g.term !== term.id ? `Opis powstał z terminu ${tt ? O.termLabel(tt) : 'innego'}, a edytujesz ${O.termLabel(term)}. ` : 'Odpowiedzi zmieniły się po wygenerowaniu opisu. ', 'Kliknij „Generuj opis”, aby ją odświeżyć (ręczne poprawki zostaną zastąpione).'));
    autosize();
  };
  const store = (text, ai) => { op.generated[st.scope] = { text, length: st.length, ai: !!ai, term: term.id, sig: termSig(term), at: new Date().toISOString() }; touch(); fill(); };
  const viewOp = () => ({ ...op, docTerm: term.id }); // ocena z terminu, który właśnie edytujesz
  const generate = () => {
    try { store(GEN.generate(viewOp(), { scope: st.scope, length: st.length, dash: st.dash, recs: state.recs })); } catch (e) { toast(e.message, 'error', 5000); }
  };
  const generateAi = (btn) => busy(btn, async () => {
    try {
      await saveOpinionSoon.flush(); await api.saveOpinion(op);
      const r = await api.aiAssessment(op.id, { scope: st.scope, length: st.length, dash: st.dash, term: term.id });
      store(r.text, true); toast(`Wygładzono (${r.provider})`, 'success', 2200);
    } catch (e) { errToast(e); }
  }, 'AI pisze…');
  const savePrefs = () => saveSettings({ generator: { length: st.length } }, true);
  const copy = async () => { try { await navigator.clipboard.writeText(out.value); toast('Skopiowano do schowka', 'success', 1600); } catch (_) { out.select(); document.execCommand('copy'); toast('Skopiowano', 'success', 1600); } };
  const clear = () => { delete op.generated[st.scope]; touch(); fill(); };
  const lenHint = h('div', { class: 'muted small' }, GEN.LENGTHS.find((l) => l.value === st.length).hint);
  out.addEventListener('input', autosize);
  setTimeout(fill, 0);
  return h('div', { class: 'card card-pad ed-card gen-card', id: 'gen-card' },
    h('div', { class: 'card-title' }, iconEl('pen', 16), `Opis funkcjonowania – ${O.termLabel(term)}`, h('div', { class: 'spacer' }), h('span', { class: 'muted small' }, 'z zaznaczonych odpowiedzi, barier i form wsparcia')),
    h('div', { class: 'gen-panel' },
      h('div', { class: 'gen-controls' },
        h('div', { class: 'gen-ctl' }, h('label', { class: 'muted small' }, 'Zakres'), select(scopeOptions(op), st.scope, (v) => { st.scope = v; state.genScope = v; fill(); })),
        h('div', { class: 'gen-ctl' }, h('label', { class: 'muted small' }, 'Rozbudowanie'), segmented(GEN.LENGTHS.map((l) => ({ value: l.value, label: l.label })), st.length, (v) => { st.length = v; savePrefs(); lenHint.textContent = GEN.LENGTHS.find((l) => l.value === v).hint; }))),
      lenHint,
      h('div', { class: 'row-actions', style: { margin: '10px 0 8px' } },
        h('button', { class: 'btn primary', onclick: generate }, iconEl('wand', 14), 'Generuj opis'),
        aiOn() ? h('button', { class: 'btn ai', title: 'AI wygładza wygenerowany opis w tym samym stylu – bez dodawania faktów', onclick: (e) => generateAi(e.currentTarget) }, iconEl('sparkles', 14), 'Generuj z AI') : null,
        h('div', { class: 'spacer' }), meta),
      stale, out,
      h('div', { class: 'row-actions', style: { margin: '8px 0 0' } },
        h('button', { class: 'btn sm', onclick: copy }, iconEl('doc', 13), 'Kopiuj'),
        h('button', { class: 'btn sm plain', onclick: clear }, 'Wyczyść'),
        h('div', { class: 'spacer' }),
        h('span', { class: 'muted small' }, 'Tekst trafia do dokumentu (Podgląd, Drukuj, PDF)'))));
}

// ── kartoteka ──
function pickFromRegistry() {
  const people = state.people;
  if (!people.length) {
    return sheet({
      title: 'Kartoteka jest pusta',
      body: h('p', null, 'Zaimportuj listę uczniów z pliku wyeksportowanego z Vulcana (lub innego programu), a dane ucznia wpiszesz jednym kliknięciem.'),
      actions: [{ label: 'Nie teraz' }, { label: 'Przejdź do importu', kind: 'primary', onClick: () => { state.settingsTab = 'people'; go('settings'); } }]
    });
  }
  let s;
  const list = h('div', { class: 'pick-people' });
  const fill = async (p) => {
    const P = state.op.person;
    Object.assign(P, { firstName: p.firstName, lastName: p.lastName, gender: p.gender || P.gender, birthDate: p.birthDate || P.birthDate, pesel: p.pesel || P.pesel, address: p.address || P.address });
    if (p.klass) state.op.school.className = p.klass;
    s.close();
    try { await saveOpinionSoon.flush(); state.op = O.normalize(await api.saveOpinion(state.op, true)); render(); toast('Wpisano dane z kartoteki', 'success', 2000); } catch (e) { errToast(e); }
  };
  const draw = (q) => {
    const qq = q.trim().toLowerCase();
    const rows = people.filter((p) => !qq || `${p.lastName} ${p.firstName} ${p.klass}`.toLowerCase().includes(qq)).slice(0, 60);
    list.replaceChildren(...rows.map((p) => h('div', { class: 'person-row', onclick: () => fill(p) },
      h('span', { class: 'avatar' }, p.lastName.charAt(0)), h('b', null, `${p.lastName} ${p.firstName}`), p.klass ? h('span', { class: 'chip' }, p.klass) : null,
      h('span', { class: 'spacer' }), h('span', { class: 'muted small' }, fmtDate(p.birthDate)))),
    ...(rows.length ? [] : [h('div', { class: 'empty' }, 'Brak pasujących uczniów.')]));
  };
  const search = h('input', { class: 'input full', placeholder: 'Szukaj po nazwisku, imieniu lub klasie…', oninput: (e) => draw(e.target.value) });
  draw('');
  s = sheet({ title: 'Wybierz ucznia z kartoteki', subtitle: `${people.length} ${plural(people.length, 'uczeń', 'uczniów', 'uczniów')} zaimportowanych z pliku`, body: h('div', null, search, list), actions: [{ label: 'Anuluj' }] });
  setTimeout(() => search.focus(), 100);
}

// ───────────────────────── AI ─────────────────────────
function needAi() {
  if (aiReady()) return true;
  sheet({
    title: state.settings.ai.provider === 'local' ? 'Lokalny model nie jest gotowy' : 'Połącz aplikację z AI',
    body: h('p', null, state.settings.ai.provider === 'local'
      ? 'Wybierz model w Ustawieniach → AI → Lokalny model – z listy modeli LM Studio lub Ollama albo przeciągając pobrany plik .gguf.'
      : 'Agent AI wymaga połączenia z kontem AI – na start wystarczy darmowe konto ChatGPT lub Google – albo modelu lokalnego. To opcjonalne: opis funkcjonowania wygenerujesz też bez AI, z kwestionariusza.'),
    actions: [{ label: 'Nie teraz' }, { label: 'Przejdź do ustawień', kind: 'primary', onClick: () => { state.settingsTab = 'ai'; go('settings'); } }]
  });
  return false;
}

// ───────────────────────── podgląd i eksport ─────────────────────────
async function openPreview(kind) {
  try {
    await saveOpinionSoon.flush();
    await api.saveOpinion(state.op);
    const r = await api.previewOpinion(state.op.id, kind);
    const paper = h('div', { class: 'paper', style: { fontFamily: r.fontCss, fontSize: r.format.size + 'pt', padding: `${r.format.marginCm}cm` }, html: r.html });
    const label = kind ? (O.DOC_TYPES.find((d) => d.id === kind) || {}).label : O.docTypeOf(state.op).label;
    const s = sheet({ title: `Podgląd: ${label}`, subtitle: 'Tak będzie wyglądał dokument. Podział na strony może się nieznacznie różnić.', wide: true, body: h('div', { class: 'paper-wrap' }, paper),
      actions: [{ label: 'Zamknij' }, { label: 'Drukuj', onClick: () => { printOpinion(null, kind); } }, { label: 'Zapisz DOCX', onClick: () => { exportOpinion(null, 'docx', kind); } }, { label: 'Zapisz PDF', kind: 'primary', onClick: () => { exportOpinion(null, 'pdf', kind); } }] });
    s.panel.classList.add('preview-sheet');
  } catch (e) { errToast(e); }
}

function savedToast(r, format) {
  if (!r) return;
  const root = document.getElementById('toast-root');
  const el = h('div', { class: 'toast success show' }, iconEl('checkCircle', 18), h('span', null, `Zapisano ${format.toUpperCase()}`),
    r.path ? h('button', { class: 'btn sm', onclick: () => api.openFile(r.path) }, 'Otwórz') : null,
    r.path && !isAndroid() ? h('button', { class: 'btn sm', onclick: () => api.showFile(r.path) }, 'Pokaż w folderze') : null);
  root.appendChild(el);
  setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 9000);
}

async function exportOpinion(btn, format, kind) {
  const work = async () => {
    try { await saveOpinionSoon.flush(); await api.saveOpinion(state.op); savedToast(await api.exportOpinion(state.op.id, format, kind), format); } catch (e) { errToast(e); }
  };
  if (btn) await busy(btn, work, 'Zapisuję…'); else await work();
}
function printedToast(r) {
  if (!r) return;
  if (r.printed) toast('Wysłano do drukarki', 'success', 2600);
  else if (r.fallback) toast('Drukowanie przez system nie powiodło się – otworzyłem PDF, wydrukuj go z przeglądarki PDF (Ctrl+P).', 'info', 7000);
}
async function printOpinion(btn, kind) {
  const work = async () => {
    try { await saveOpinionSoon.flush(); await api.saveOpinion(state.op); printedToast(await api.printOpinion(state.op.id, kind)); } catch (e) { errToast(e); }
  };
  if (btn) await busy(btn, work, 'Drukuję…'); else await work();
}
async function exportBlank(btn, version, format) {
  await busy(btn, async () => { try { savedToast(await api.exportBlank(version, format), format); } catch (e) { errToast(e); } }, 'Zapisuję…');
}
async function printBlank(btn, version) {
  await busy(btn, async () => { try { printedToast(await api.printBlank(version)); } catch (e) { errToast(e); } }, 'Drukuję…');
}

// ───────────────────────── KWESTIONARIUSZ (narzędzie) ─────────────────────────
function viewForms() {
  const versions = D.VERSIONS.map((v) => {
    const areas = D.itemsFor(v.id).filter((a) => a.items.length);
    const n = areas.reduce((s, a) => s + a.items.length, 0);
    return h('div', { class: 'card card-pad form-card' },
      h('div', { class: 'card-title' }, h('span', { class: 'chip blue' }, v.short), v.name),
      h('p', { class: 'muted small' }, v.hint),
      h('p', { class: 'small' }, `${n} pozycji w ${areas.length} obszarach: ${areas.map((a) => `${a.roman} (${a.items.length})`).join(', ')}; bariery, formy wsparcia i terminy obserwacji.`),
      h('div', { class: 'row-actions' },
        h('button', { class: 'btn sm', onclick: (e) => printBlank(e.currentTarget, v.id) }, iconEl('print', 13), 'Drukuj'),
        h('button', { class: 'btn sm', onclick: (e) => exportBlank(e.currentTarget, v.id, 'docx') }, iconEl('doc', 13), 'DOCX'),
        h('button', { class: 'btn sm', onclick: (e) => exportBlank(e.currentTarget, v.id, 'pdf') }, iconEl('arrowDown', 13), 'PDF')));
  });
  const areaRows = D.AREAS.map((a) => row(h('span', null, areaNo(a.id, a.roman), ' ', h('b', null, a.name)), h('span', { class: 'muted small' }, a.pp), { hint: a.observe }));
  return h('div', null,
    h('div', { class: 'toolbar' }, h('h1', null, 'Kwestionariusz KSzOF – pion B'), h('div', { class: 'spacer' }),
      h('button', { class: 'btn', onclick: (e) => printBlank(e.currentTarget, 'all') }, iconEl('print', 14), 'Drukuj komplet'),
      h('button', { class: 'btn', onclick: (e) => exportBlank(e.currentTarget, 'all', 'pdf') }, iconEl('arrowDown', 14), 'Komplet z instrukcją (PDF)'),
      h('button', { class: 'btn primary', onclick: (e) => exportBlank(e.currentTarget, 'all', 'docx') }, iconEl('doc', 14), 'Komplet z instrukcją (DOCX)')),
    h('div', { class: 'page' },
      h('div', { class: 'note-box' }, iconEl('info', 16), h('div', null,
        h('b', null, `${D.META.name} – ${D.META.edition}. `),
        'Arkusze pionu B dla uczniów z niepełnosprawnością intelektualną w stopniu umiarkowanym lub znacznym: SP klasy I–III, SP klasy IV–VIII i szkoła specjalna przysposabiająca do pracy (klasy I–III). Osiem obszarów przekrojowych z działami; terminy obserwacji zamiast stałych kolumn. Wynik obszaru to średnia z ocenionych wskaźników (1–5); porównanie terminów pokazuje postępy. ', D.META.rule)),
      h('div', { class: 'forms-grid' }, versions),
      group('Obszary obserwacji', areaRows, 'Obszary przekrojowe (porozumiewanie się, funkcjonowanie poznawcze, regulacja) i obszary podstawy programowej (edukacje i etyka).'),
      group('Skala oceny', D.SCALE.map((s) => row(`${s.value} – ${s.label}`, h('span', { class: 'muted small' }, s.long), { stack: true })), 'N/O – umiejętność nie była jeszcze nauczana albo nie została zaobserwowana; nie wlicza się do średniej.'),
      group('Poziom wykonania obszaru (ze średniej)', D.LEVELS.map((l, i) => row(l.label, h('span', { class: 'muted small' }, i === 0 ? `od ${num(l.from)}` : `${num(l.from)} – ${num(D.LEVELS[i - 1].from - 0.01)}`))) ),
      group('Bariery i skuteczne formy wsparcia', [row('Bariery', h('span', { class: 'muted small' }, D.BARRIERS.map((b) => b.name).join(', ') + ', inne'), { stack: true }), row('Formy wsparcia', h('span', { class: 'muted small' }, D.SUPPORTS.map((b) => b.name).join(', ') + ', inne'), { stack: true })]),
      group('Zasady pisania opisu funkcjonowania', D.WRITING_RULES.map((r) => row(h('span', { class: 'small' }, r), h('span'), { stack: true }))),
      group('Podstawy prawne i merytoryczne', D.LAW.map((l) => row(h('span', { class: 'small' }, l), h('span'), { stack: true })))));
}

// ───────────────────────── BANK OPISÓW I ZALECEŃ ─────────────────────────
const saveLibrarySoon = debounce(async () => { await api.setLibrary(state.library); }, 500);
const saveRecsSoon = debounce(async () => { await api.setRecs(state.recs); }, 500);
function move(arr, i, d) { const j = i + d; if (j < 0 || j >= arr.length) return false; [arr[i], arr[j]] = [arr[j], arr[i]]; return true; }

function settingsRecs() {
  const reset = () => sheet({ title: 'Przywrócić domyślne zalecenia?', body: h('p', null, 'Twoje zmiany zostaną zastąpione zestawem startowym. Zapisane oceny zachowają swoje teksty.'),
    actions: [{ label: 'Anuluj' }, { label: 'Przywróć', kind: 'danger', onClick: async () => { try { await saveRecsSoon.flush(); state.recs = await api.resetRecs(); render(); } catch (e) { errToast(e); } } }] });
  return h('div', null, h('div', { class: 'row-actions' }, h('div', { class: 'spacer' }), h('button', { class: 'btn sm', onclick: reset }, iconEl('refresh', 13), 'Przywróć domyślne')), libRecs());
}

function libRecs() {
  const R = state.recs;
  return h('div', null,
    h('div', { class: 'note-box' }, iconEl('info', 16), h('div', null, 'Wskazania dobierane przyciskiem „Dobierz do profilu” dla obszarów, w których średnia w kwestionariuszu jest niższa niż 4. Pierwsze wskazanie z listy trafia do oceny zawsze, drugie – przy średniej poniżej 3.')),
    state.library.map((c) => {
      R[c.id] = R[c.id] || [];
      return h('div', { class: 'card card-pad ed-card' }, h('div', { class: 'card-title' }, c.name),
        R[c.id].map((r, i) => h('div', { class: 'lib-var' }, autoGrow(h('textarea', { class: 'input', rows: 1, value: r, oninput: (e) => { R[c.id][i] = e.target.value; saveRecsSoon(); } })),
          h('button', { class: 'icon-btn', title: 'Usuń', onclick: () => { R[c.id].splice(i, 1); saveRecsSoon(); render(); }, html: icon('x', 13) }))),
        h('button', { class: 'btn plain sm', onclick: () => { R[c.id].push(''); saveRecsSoon(); render(); } }, iconEl('plus', 12), 'Dodaj zalecenie'));
    }));
}

// ───────────────────────── USTAWIENIA ─────────────────────────
function viewSettings() {
  const tabs = [
    { value: 'general', label: 'Ogólne', icon: 'person' },
    { value: 'template', label: 'Dokument', icon: 'doc' },
    { value: 'presets', label: 'Szkoły', icon: 'home' },
    { value: 'recs', label: 'Zalecenia', icon: 'flag' },
    { value: 'people', label: 'Kartoteka', icon: 'people' },
    { value: 'ai', label: 'AI', icon: 'sparkles' }
  ];
  const aiTab = isAndroid() ? settingsAiAndroid : settingsAi;
  const body = { general: settingsGeneral, template: settingsTemplate, presets: settingsPresets, recs: settingsRecs, people: settingsPeople, ai: aiTab }[state.settingsTab]();
  return h('div', null,
    h('div', { class: 'toolbar' }, h('h1', null, 'Ustawienia')),
    h('div', { class: 'page' }, h('div', { class: 'settings-tabs' }, segmented(tabs, state.settingsTab, (v) => { state.settingsTab = v; render(); })), body));
}
const textInput = (value, onSave, attrs = {}) => h('input', { class: 'input', style: { width: attrs.width || '280px' }, value: value || '', placeholder: attrs.placeholder || '', type: attrs.type || 'text', onchange: (e) => onSave(e.target.value) });
const textArea = (value, onSave, attrs = {}) => autoGrow(h('textarea', { class: 'input', rows: attrs.rows || 2, placeholder: attrs.placeholder || '', value: value || '', onchange: (e) => onSave(e.target.value) }));

function settingsGeneral() {
  const s = state.settings;
  return h('div', null,
    group('Szkoła i nauczyciel', [
      row('Szkoła (nagłówek dokumentu)', textArea(s.profile.institution, (v) => saveSettings({ profile: { institution: v } }), { rows: 3, placeholder: 'Specjalny Ośrodek Szkolno-Wychowawczy nr …\nulica i numer\nkod pocztowy, miejscowość' }), { icon: 'home', color: 'var(--indigo)', stack: true }),
      row('Miejscowość', textInput(s.profile.city, (v) => saveSettings({ profile: { city: v } }), { placeholder: 'np. Kraków' }), { icon: 'globe', color: 'var(--teal)' }),
      row('Imię i nazwisko', textInput(s.profile.name, (v) => saveSettings({ profile: { name: v } }), { placeholder: 'np. mgr Anna Nowak' }), { icon: 'person', color: 'var(--accent)', hint: 'Podpis, gdy w ocenie nie wpisano osób podpisujących' }),
      row('Funkcja', textInput(s.profile.title, (v) => saveSettings({ profile: { title: v } }), { placeholder: 'np. wychowawca, pedagog specjalny' }), { icon: 'flag', color: 'var(--purple)' })
    ], 'Te dane trafiają do nagłówka i podpisu dokumentów.'),
    group('Motyw graficzny', [
      row('Tryb', segmented([{ value: 'system', label: 'Systemowy' }, { value: 'light', label: 'Jasny' }, { value: 'dark', label: 'Ciemny' }], s.ui.theme, async (v) => { await saveSettings({ ui: { theme: v } }, true); applyTheme(); }), { icon: 'moon', color: 'var(--indigo)' }),
      row('Kolor przewodni', h('div', { class: 'accent-picks' }, ACCENTS.map((a) => h('button', { class: 'accent-pick' + ((s.ui.accent || 'fiolet') === a.value ? ' on' : ''), type: 'button', title: a.label, style: { '--c': a.color }, onclick: async () => { await saveSettings({ ui: { accent: a.value } }, true); applyTheme(); rerenderKeep(); } }, h('i'), a.label))), { icon: 'paint', color: 'var(--pink)', stack: true })
    ], 'Kolory dotyczą tylko aplikacji – dokumenty DOCX, PDF i wydruki są czarno-białe.'),
    group('Dane i kopia zapasowa', [
      row('Folder danych aplikacji', h('span', { class: 'path', style: { maxWidth: '380px' } }, state.info.dataDir), { icon: 'folder', color: 'var(--orange)', hint: state.info.portable ? 'Wersja przenośna – dane leżą obok pliku .exe.' : 'Oceny są przechowywane wyłącznie na tym urządzeniu.' }),
      row('Zapisz kopię zapasową', h('button', { class: 'btn sm', onclick: (e) => busy(e.currentTarget, async () => { try { const r = await api.backupData(); if (r) toast('Zapisano kopię: ' + r.path, 'success', 4000); } catch (err) { errToast(err); } }, 'Zapisuję…') }, iconEl('arrowDown', 13), 'Zapisz kopię…'),
        { icon: 'doc', color: 'var(--green)', hint: 'Jeden plik .json ze wszystkimi ocenami, kartoteką i ustawieniami – np. na pendrive lub do przeniesienia na inny komputer.' }),
      row('Odtwórz dane z kopii', h('button', { class: 'btn sm', onclick: restoreSheet }, iconEl('refresh', 13), 'Odtwórz…'),
        { icon: 'refresh', color: 'var(--purple)', hint: 'Zastępuje bieżące dane danymi z pliku kopii. Bieżące dane zostaną wcześniej zachowane w folderze kopii.' }),
      isAndroid() ? null : row('Kopie automatyczne', h('button', { class: 'btn sm', onclick: () => api.openBackups() }, iconEl('folder', 13), 'Otwórz folder kopii'),
        { icon: 'clock', color: 'var(--teal)', hint: 'Aplikacja codziennie zachowuje kopię danych (14 ostatnich dni) oraz poprzednią wersję pliku przy każdym zapisie.' }),
      row('Wersja', h('span', { class: 'muted' }, state.info.version), { icon: 'info', color: 'var(--text-3)' })
    ]));
}

function restoreSheet() {
  const input = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' } });
  const pick = () => new Promise((resolve) => { input.onchange = () => resolve(input.files[0] || null); input.click(); });
  sheet({
    title: 'Odtworzyć dane z kopii?', subtitle: 'Wszystkie bieżące oceny, kartoteka i ustawienia zostaną zastąpione zawartością pliku kopii. Bieżące dane aplikacja najpierw zachowa w folderze kopii.',
    body: h('div', null, input, h('p', { class: 'muted small' }, 'Wybierz plik „KSzOF-B kopia RRRR-MM-DD.json” albo plik z folderu kopii automatycznych.')),
    actions: [{ label: 'Anuluj' }, { label: 'Wybierz plik i odtwórz', kind: 'danger', onClick: async () => {
      try {
        await flushAll();
        const f = await pick();
        if (!f) return false;
        const r = await api.restoreData(await f.text());
        toast(`Odtworzono: ocen ${r.opinions}, osób w kartotece ${r.people}`, 'success', 4000);
        await loadSettings(); applyTheme();
        state.list = await api.listOpinions(); state.view = 'opinions'; state.op = null; render();
      } catch (e) { errToast(e); return false; }
    } }]
  });
}

function settingsTemplate() {
  const T = state.settings.template;
  const save = (patch, quiet) => saveSettings({ template: patch }, quiet);
  const refStyles = Object.entries(O.REF_STYLES).map(([value, v]) => ({ value, label: v.label }));
  return h('div', null,
    group('Nagłówek i podpis', [
      row('Nagłówek', textArea(T.header, (v) => save({ header: v }), { rows: 2, placeholder: 'Puste = dane ośrodka z zakładki Ogólne' }), { stack: true }),
      row('Podpis (gdy w ocenie nie wpisano osób podpisujących)', textArea(T.signature, (v) => save({ signature: v }), { rows: 2, placeholder: 'Puste = imię, nazwisko i funkcja z zakładki Ogólne' }), { stack: true }),
      row('Dopisek na końcu', textArea(T.footnote, (v) => save({ footnote: v }), { rows: 2, placeholder: 'np. Rodzic otrzymał kopię dokumentu w dniu …' }), { stack: true })
    ]),
    group('Treść', [
      row('Domyślny rodzaj dokumentu', select(DOC_MENU().map((d) => ({ value: d.id, label: d.label })), T.defaultDocType || 'ocena', (v) => save({ defaultDocType: v }))),
      row('Domyślny sposób nazywania ucznia', select(refStyles, T.defaultRefStyle, (v) => save({ defaultRefStyle: v }))),
      row('Numerowanie nagłówków', toggle(T.numberSections !== false, (v) => save({ numberSections: v }, true))),
      row('Powiązanie obszarów z podstawą programową w wynikach badania', toggle(!!T.ppCodes, (v) => save({ ppCodes: v }, true)), { hint: 'Domyślnie wyłączone – dokument ma być zrozumiały dla rodziców.' })
    ]),
    group('Wygląd dokumentu', [
      row('Czcionka', select(['Times New Roman', 'Cambria', 'Calibri', 'Arial'].map((f) => ({ value: f, label: f })), T.font, (v) => save({ font: v }))),
      row('Rozmiar tekstu', select([10, 11, 12, 13].map((n) => ({ value: String(n), label: n + ' pt' })), String(T.fontSize), (v) => save({ fontSize: Number(v) }))),
      row('Interlinia', select([{ value: '1', label: 'Pojedyncza' }, { value: '1.15', label: '1,15' }, { value: '1.5', label: '1,5' }], String(T.lineSpacing), (v) => save({ lineSpacing: Number(v) }))),
      row('Marginesy', select([{ value: '2', label: '2 cm' }, { value: '2.5', label: '2,5 cm' }, { value: '3', label: '3 cm' }], String(T.marginCm), (v) => save({ marginCm: Number(v) }))),
      row('Tekst wyjustowany', toggle(T.justify, (v) => save({ justify: v }, true))),
      row('Wcięcie pierwszego wiersza akapitu', toggle(T.firstLineIndent, (v) => save({ firstLineIndent: v }, true)))
    ], 'Wzór dotyczy wszystkich dokumentów – także już zapisanych ocen, gdy wyeksportujesz je ponownie.'));
}

async function savePresets() { await saveSettings({ presets: state.settings.presets }, true); }
function settingsPresets() {
  const presets = state.settings.presets;
  const rows = presets.map((x) => row(h('span', null, h('b', null, x.name), x.fullName ? h('span', { class: 'muted' }, ' – ' + x.fullName) : null),
    h('button', { class: 'btn sm', onclick: () => editPreset(x) }, 'Edytuj'), { icon: 'home', color: 'var(--indigo)', hint: [`arkusz ${verShort(x.version)}`, x.institution ? x.institution.split('\n')[0] : 'nagłówek z zakładki Ogólne'].join(' · ') }));
  return h('div', null,
    group('Szkoły i arkusze', rows.length ? rows : [row('Brak szkół', h('span'))], 'Szkołę wybierasz przy tworzeniu oceny. Ustawia arkusz kwestionariusza (I–III, IV–VIII, SPdP), nagłówek dokumentu, sposób nazywania ucznia i dodatkowe rubryki.'),
    h('div', { class: 'group' }, h('button', { class: 'btn', onclick: () => { const x = { id: 's-' + newId(), name: 'Nowa szkoła', fullName: '', institution: '', city: '', signature: '', version: 'k48', refStyle: 'imie', place: 'na zajęciach', extraFields: [] }; presets.push(x); savePresets().then(() => { render(); editPreset(x); }); } }, iconEl('plus', 14), 'Dodaj szkołę')));
}
function editPreset(x) {
  const d = JSON.parse(JSON.stringify(x));
  const inp = (key, ph) => h('input', { class: 'input full', value: d[key] || '', placeholder: ph || '', oninput: (e) => { d[key] = e.target.value; } });
  const area = (key, rows, ph) => autoGrow(h('textarea', { class: 'input', rows, placeholder: ph || '', value: d[key] || '', oninput: (e) => { d[key] = e.target.value; } }));
  const body = h('div', null,
    h('div', { class: 'form-grid two' }, field('Skrót', inp('name', 'np. SP IV–VIII')), field('Pełna nazwa', inp('fullName'))),
    field('Nagłówek dokumentu (nazwa i adres szkoły, każda linia osobno)', area('institution', 3, 'Puste = dane ośrodka z zakładki Ogólne')),
    h('div', { class: 'form-grid two' },
      field('Arkusz kwestionariusza', select(D.VERSIONS.map((v) => ({ value: v.id, label: `${v.short} – ${v.name}` })), d.version, (v) => { d.version = v; }, { style: 'width:100%' })),
      field('Miejscowość', inp('city', 'Puste = z zakładki Ogólne')),
      field('W opisach nazywaj ucznia', select(Object.entries(O.REF_STYLES).map(([value, v]) => ({ value, label: v.label })), d.refStyle, (v) => { d.refStyle = v; }, { style: 'width:100%' })),
      field('Dodatkowe rubryki danych ucznia (po przecinku)', h('input', { class: 'input full', value: (d.extraFields || []).join(', '), placeholder: 'np. Zawód', oninput: (e) => { d.extraFields = e.target.value.split(',').map((t) => t.trim()).filter(Boolean); } }))));
  const presets = state.settings.presets;
  sheet({
    title: `Szkoła: ${x.name}`, wide: true, body,
    actions: [
      { label: 'Usuń', kind: 'danger', onClick: async () => { state.settings.presets = presets.filter((y) => y.id !== x.id); await savePresets(); render(); } },
      { label: 'Anuluj' },
      { label: 'Zapisz', kind: 'primary', onClick: async () => { if (!String(d.name || '').trim()) { toast('Podaj skrót szkoły', 'error'); return false; } Object.assign(x, d); await savePresets(); toast('Zapisano', 'success', 1600); render(); } }
    ]
  });
}

function settingsPeople() {
  const people = state.people;
  const done = async (r) => { if (!r) return; state.people = await api.listPeople(); toast(`Zaimportowano: ${r.added} ${plural(r.added, 'nowy uczeń', 'nowych uczniów', 'nowych uczniów')}, zaktualizowano: ${r.updated}`, 'success', 5000); render(); };
  const pasteSheet = () => {
    const ta = h('textarea', { class: 'input', rows: 9, placeholder: 'Zaznacz tabelę z nagłówkami w Vulcanie, Excelu lub przeglądarce, skopiuj i wklej tutaj.' });
    sheet({ title: 'Wklej skopiowaną tabelę', subtitle: 'Pierwszy wiersz powinien zawierać nagłówki, np. Nazwisko, Imię, Data urodzenia, Oddział.', wide: true, body: ta,
      actions: [{ label: 'Anuluj' }, { label: 'Importuj', kind: 'primary', onClick: async () => { try { await done(await api.importPeopleText(ta.value)); } catch (e) { errToast(e); return false; } } }] });
    setTimeout(() => ta.focus(), 100);
  };
  return h('div', null,
    h('div', { class: 'group', style: { maxWidth: '900px' } }, h('h3', { class: 'group-title' }, 'Import danych uczniów'),
      h('div', { class: 'group-body', style: { padding: '14px' } },
        h('div', { class: 'note-box' }, iconEl('info', 16), h('div', null,
          h('b', null, 'Vulcan: '), 'wyeksportuj listę uczniów z modułu Sekretariat (Excel, CSV lub XML) i wczytaj plik poniżej albo wklej tabelę skopiowaną z ekranu. Aplikacja rozpoznaje kolumny po nagłówkach: nazwisko, imię, data urodzenia, PESEL, oddział/klasa, adres.')),
        h('div', { style: { display: 'flex', gap: '8px', alignItems: 'center' } },
          isAndroid() ? null : h('button', { class: 'btn primary', onclick: (e) => busy(e.currentTarget, async () => { try { await done(await api.importPeopleFile()); } catch (er) { errToast(er); } }, 'Wczytuję…') }, iconEl('upload', 14), 'Wczytaj plik…'),
          h('button', { class: 'btn', onclick: pasteSheet }, iconEl('doc', 14), 'Wklej tabelę'),
          h('div', { class: 'spacer', style: { flex: 1 } }),
          people.length ? h('button', { class: 'btn danger', onclick: () => sheet({ title: 'Wyczyścić kartotekę?', body: h('p', null, `Z aplikacji zostaną usunięte dane ${people.length} ${plural(people.length, 'ucznia', 'uczniów', 'uczniów')}. Zapisane oceny pozostaną bez zmian.`), actions: [{ label: 'Anuluj' }, { label: 'Wyczyść', kind: 'danger', onClick: async () => { await api.clearPeople(); state.people = []; render(); } }] }) }, 'Wyczyść kartotekę') : null)),
      h('p', { class: 'group-footer' }, 'Dane z kartoteki są przechowywane wyłącznie na tym urządzeniu i nie są wysyłane do AI.')),
    people.length ? h('div', { class: 'card', style: { overflow: 'hidden', maxWidth: '900px' } }, h('table', { class: 'tbl list' },
      h('thead', null, h('tr', null, h('th', null, `Uczeń (${people.length})`), h('th', null, 'Klasa'), h('th', null, 'Data urodzenia'), h('th', null, ''))),
      h('tbody', null, people.slice(0, 300).map((p) => h('tr', null,
        h('td', null, h('b', null, `${p.lastName} ${p.firstName}`)), h('td', null, p.klass || '—'), h('td', null, fmtDate(p.birthDate)),
        h('td', { style: { textAlign: 'right' } }, h('button', { class: 'icon-btn', title: 'Usuń z kartoteki', onclick: async () => { await api.removePerson(p.id); state.people = await api.listPeople(); render(); }, html: icon('x', 13) }))))))) : null);
}

// Android: agent AI przez klucz API Claude (konta CLI i Ollama działają tylko na komputerze)
function settingsAiAndroid() {
  const ai = state.settings.ai;
  const key = h('input', { class: 'input full', type: 'password', placeholder: state.hasApiKey ? 'Klucz zapisany – wpisz nowy, aby zmienić' : 'sk-ant-…' });
  return h('div', null,
    group('Agent AI na telefonie', [
      row('Sposób pracy', segmented([{ value: 'none', label: 'Bez AI' }, { value: 'api', label: 'Klucz API Claude' }], ai.provider === 'api' ? 'api' : 'none', async (v) => { await api.setAiMode(v); await loadSettings(); render(); })),
      row('Klucz API', h('div', { style: { display: 'flex', gap: '8px', width: '100%' } }, key, h('button', { class: 'btn', onclick: async () => { state.hasApiKey = await api.setApiKey(key.value); toast(state.hasApiKey ? 'Zapisano klucz' : 'Usunięto klucz', 'success'); render(); } }, 'Zapisz')), { stack: true }),
      row('Model', textInput(ai.apiModel, (v) => saveSettings({ ai: { apiModel: v.trim() || 'claude-sonnet-5-5' } }), { placeholder: 'claude-sonnet-5-5' })),
      row('Test połączenia', h('button', { class: 'btn', onclick: (e) => busy(e.currentTarget, async () => { try { await api.testAi('api'); toast('Połączenie działa', 'success'); } catch (er) { errToast(er); } }, 'Sprawdzam…') }, 'Sprawdź'))
    ], 'Na Androidzie agent AI korzysta z klucza API Claude (rozliczanie za zużycie, console.anthropic.com). Konta ChatGPT, Gemini i Claude oraz model lokalny Ollama działają w wersji na komputer. Do AI trafia wyłącznie materiał oceny bez danych osobowych ucznia – sprawdza to strażnik prywatności.'));
}

init().catch((e) => { document.getElementById('content').textContent = 'Błąd uruchamiania: ' + e.message; console.error(e); });
