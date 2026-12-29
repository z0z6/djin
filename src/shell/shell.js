'use strict';
/* global djin, dIcon, Scene, ROLE, DANE */
// Powłoka Djina: okładka z dżinem → wybór roli (raz) → kafelki → „Dla kogo?” → moduł (z przyciskiem „Kafelki” u góry).
// Role, grupy i kafelki: role.js. Każdy kafelek otwiera moduł od razu w odpowiednim miejscu (start → src/main/bridges.js).

const S = {
  info: null, settings: null, ai: null,
  view: 'home', // home | role | module | ai | data
  current: null, // { group, module, title }
  edit: false, // „Dostosuj kafelki”
  data: null, // uczniowie i arkusze KSzOF (djin.pupils)
  school: null, // dane szkoły (djin.school)
  maximized: false
};
const role = () => ROLE.roleOf(S.settings && S.settings.role);
const pion = () => ROLE.pionOf(role(), S.settings && S.settings.pion);
const PION_LABEL = { b: 'Pion B', wf: 'WF' };

// ─────────── narzędzia ───────────
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') { for (const [sk, sv] of Object.entries(v)) { if (sk.startsWith('--')) e.style.setProperty(sk, sv); else e.style[sk] = sv; } }
    else if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(3)) if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(String(c)));
  return e;
}
const ic = (name, size, sw) => h('span', { class: 'ic', html: dIcon(name, size, sw) });

function toast(text, kind = 'info', ms = 4500) {
  const t = h('div', { class: 'toast ' + kind }, ic(kind === 'error' ? 'info' : 'sparkles', 16), h('span', null, text));
  document.getElementById('toast-root').append(t);
  requestAnimationFrame(() => t.classList.add('show'));
  setTimeout(() => { t.classList.remove('show'); setTimeout(() => t.remove(), 300); }, ms);
}

function aiShort() {
  const a = S.ai || {};
  if (a.mode === 'none') return 'bez AI';
  return a.connected ? a.label : `${a.label} – niepołączone`;
}

// ─────────── pasek górny ───────────
function renderTopbar() {
  const tb = document.getElementById('topbar');
  const inModule = ['module', 'ai', 'data'].includes(S.view) && S.current;
  const a = S.ai || {};
  const aiClass = a.mode === 'none' ? 'off' : a.connected ? 'on' : 'warn';
  tb.replaceChildren(...[
    h('div', { class: 'tb-brand', title: 'Kafelki', onclick: goHome },
      S.coverOk ? h('span', { class: 'tb-avatar' }) : h('span', { class: 'tb-lamp', html: Scene.lamp() }), h('span', { class: 'tb-name' }, 'Djin')),
    inModule ? h('button', { class: 'tb-home', onclick: goHome, title: 'Wróć do kafelków' }, ic('grid', 16), 'Kafelki') : null,
    h('div', { class: 'tb-crumbs' },
      inModule ? [h('span', { class: 'crumb dim' }, S.current.group), ic('chevron', 13), h('span', { class: 'crumb' }, S.current.title)]
        : S.view === 'home' && role() ? h('span', { class: 'crumb dim' }, role().name) : null),
    h('div', { class: 'tb-spacer' }),
    h('div', { class: 'tb-data' },
      h('button', { id: 'tb-save', title: 'Zapisz wszystkie dane do jednego zaszyfrowanego pliku', onclick: () => fromHome(window.saveSheet) }, ic('save', 16), 'Zapisz'),
      h('button', { id: 'tb-load', title: 'Odczytaj dane z pliku – wybierzesz, co i których uczniów wczytać', onclick: () => fromHome(window.loadSheet) }, ic('load', 16), 'Odczytaj')),
    h('button', { class: 'tb-ai ' + aiClass, title: 'Centrum AI – wybór modelu', onclick: () => window.showAiCenter() },
      h('span', { class: 'dot' }), a.mode === 'none' ? 'Bez AI' : `AI: ${aiShort()}`),
    h('button', { class: 'tb-gear', title: 'Ustawienia', 'aria-label': 'Ustawienia', onclick: openSettings, html: dIcon('gear', 19, 1.6) }),
    h('div', { class: 'tb-win' },
      h('button', { class: 'wbtn', title: 'Minimalizuj', onclick: () => djin.windowControl('minimize'), html: dIcon('min', 14, 1.8) }),
      h('button', { class: 'wbtn', title: S.maximized ? 'Przywróć' : 'Maksymalizuj', onclick: async () => { S.maximized = await djin.windowControl('maximize'); renderTopbar(); }, html: dIcon('max', 13, 1.8) }),
      h('button', { class: 'wbtn close', title: 'Zamknij', onclick: () => djin.windowControl('close'), html: dIcon('close', 14, 1.8) }))
  ].filter(Boolean));
}

// ─────────── wybór roli ───────────
function renderRole() {
  S.view = 'role'; S.edit = false;
  const home = document.getElementById('home');
  const cur = role();
  home.replaceChildren(h('div', { class: 'home-inner role-wrap' },
    h('div', { class: 'role-head' }, h('h1', null, 'Kim jesteś w ośrodku?'),
      h('p', null, 'Djin pokaże dokumenty, z których korzystasz. Rolę zmienisz w Ustawieniach.')),
    h('div', { class: 'role-tiles' }, ROLE.ROLES.map((r) => h('button', { class: 'role-tile' + (cur && cur.id === r.id ? ' on' : ''), 'data-role': r.id, style: { '--rc': r.color }, onclick: () => chooseRole(r.id) },
      h('span', { class: 'tile-ic', html: dIcon(r.icon, 34, 1.4) }), h('span', null, h('b', null, r.name), h('small', null, r.sub))))),
    cur ? h('div', { class: 'role-foot' }, h('button', { class: 'btn', onclick: () => showHome() }, 'Bez zmian')) : h('div', { class: 'role-foot' }, h('button', { class: 'btn plain', onclick: () => window.loadSheet() }, ic('load', 16), 'Mam plik z danymi z innego urządzenia'))));
  home.scrollTop = 0;
  renderTopbar();
}
async function chooseRole(id) {
  S.settings = await djin.setSettings({ role: id });
  await showHome();
}

// ─────────── kafelki ───────────
const moduleOf = (t) => t.module || (pion() === 'wf' ? 'kszof-wf' : 'kszof-b');
const customTiles = () => ((S.settings.tiles || {})[role().id]) || {};
const isPhoneApp = () => S.info.platform === 'android';
const tilesOf = (groupId) => ROLE.TILES.filter((t) => t.group === groupId && ROLE.available(t, pion(), isPhoneApp()));
const tileOn = (t) => ROLE.isOn(t, role(), customTiles());

function tileEl(t) {
  const on = tileOn(t);
  const n = t.id === 'students' && S.data ? S.data.students.length : 0;
  return h('button', {
    class: 'tile' + (S.edit && !on ? ' off' : ''), 'data-tile': t.id, title: t.hint, 'aria-pressed': S.edit ? String(on) : null,
    onclick: async () => {
      if (!S.edit) return runTile(t);
      S.settings = await djin.setSettings({ tiles: { [role().id]: { [t.id]: !on } } });
      renderHome();
    }
  }, h('span', { class: 'tile-ic', html: dIcon(t.icon, 28, 1.5) }), h('b', null, t.title),
  S.edit ? h('span', { class: 'tile-eye', html: dIcon(on ? 'check' : 'plus', 14, 2.4) }) : n ? h('span', { class: 'tile-badge' }, n) : null);
}

function groupEl(g) {
  const tiles = tilesOf(g.id).filter((t) => S.edit || tileOn(t));
  if (!tiles.length) return null;
  // przełącznik tylko wtedy, gdy rola nie rozstrzyga, z którego kwestionariusza korzysta
  const seg = g.pion && !role().pion ? h('div', { class: 'seg', role: 'tablist' }, ['b', 'wf'].map((p) => h('button', {
    class: 'seg-btn' + (pion() === p ? ' on' : ''), role: 'tab', onclick: async () => { S.settings = await djin.setSettings({ pion: p }); renderHome(); }
  }, PION_LABEL[p]))) : null;
  const n = tiles.length;
  return h('section', { class: 'tile-group', 'data-group': g.id, style: { '--acc': g.acc, '--acc2': g.acc2, '--n': String(n < 4 ? n : n === 4 ? 2 : 3) } },
    h('div', { class: 'group-head' }, h('h2', null, g.title), seg),
    h('div', { class: 'tiles' }, tiles.map(tileEl)));
}

// pierwsze kroki: znikają, gdy są już uczniowie i dane szkoły
function setupBar() {
  if (S.edit || !S.data || !S.school) return null;
  const noPupils = !S.data.students.length, noSchool = !S.school.nazwa;
  if (!noPupils && !noSchool) return null;
  return h('div', { class: 'setup-bar' },
    h('span', { class: 'setup-txt' }, h('b', null, noPupils ? 'Zacznij od dodania uczniów' : 'Uzupełnij dane szkoły'),
      h('small', null, noPupils ? 'Wrzuć orzeczenia, opinie albo wykaz klasy – Djin sam założy karty.' : 'Raz, dla wszystkich dokumentów: nagłówek, dyrektor, Twój podpis.')),
    noSchool ? h('button', { class: 'btn' + (noPupils ? '' : ' gold'), 'data-setup': 'school', onclick: schoolSheet }, ic('school', 17), 'Dane szkoły') : null,
    noPupils ? h('button', { class: 'btn gold', 'data-setup': 'people', onclick: () => runTile(ROLE.tileOf('people')) }, ic('userPlus', 17), 'Dodaj uczniów') : null);
}

function renderHome(animate = false) {
  if (!role()) return renderRole();
  const home = document.getElementById('home');
  const y = home.scrollTop;
  home.classList.toggle('animate', !!animate);
  const groups = ROLE.GROUPS.map(groupEl).filter(Boolean);
  home.replaceChildren(
    h('div', { class: 'home-bg', html: Scene.backdrop() }),
    h('div', { class: 'home-inner' }, ...[
      S.edit ? h('div', { class: 'tiles-bar' },
        h('span', { class: 'setup-txt' }, h('b', null, 'Kliknij kafelek, żeby go pokazać albo ukryć'), h('small', null, `Kafelki dla roli: ${role().name}`)),
        h('button', { class: 'btn', onclick: async () => { S.settings = await djin.setSettings({ tiles: { [role().id]: Object.fromEntries(ROLE.TILES.map((t) => [t.id, null])) } }); renderHome(); } }, 'Przywróć domyślne'),
        h('button', { class: 'btn gold', id: 'tiles-done', onclick: () => { S.edit = false; renderHome(); } }, 'Gotowe'))
        : h('div', { class: 'hero' + (S.coverOk ? ' banner' : '') },
          S.coverOk ? null : h('div', { class: 'mini-genie', html: Scene.lamp() }),
          h('div', { class: 'hero-txt' }, h('h1', null, 'Jakie masz ', h('em', null, 'życzenie'), '?'), h('p', null, 'Wybierz dokument. Djin zapyta tylko, dla którego ucznia.'))),
      setupBar(),
      groups.length ? h('div', { class: 'groups' + (groups.length === 1 ? ' one' : '') }, groups) : h('p', { class: 'empty' }, 'Wszystkie kafelki są ukryte. Włącz potrzebne w „Dostosuj kafelki”.'),
      S.edit ? null : h('div', { class: 'home-foot' }, h('button', { class: 'btn plain', id: 'tiles-edit', onclick: () => { S.edit = true; renderHome(); document.getElementById('home').scrollTop = 0; } }, ic('tune', 16), 'Dostosuj kafelki'), ...phoneData())
    ].filter(Boolean)));
  home.scrollTop = y;
}

// na telefonie w górnym pasku nie ma miejsca na Zapisz / Odczytaj
const phoneData = () => [h('button', { class: 'btn plain phone-only', onclick: () => window.saveSheet() }, ic('save', 16), 'Zapisz dane'), h('button', { class: 'btn plain phone-only', id: 'ph-load', onclick: () => window.loadSheet() }, ic('load', 16), 'Odczytaj dane')];

// świeże dane z modułów (uczniowie, dane szkoły) → kafelki
async function loadData() {
  try { [S.data, S.school] = await Promise.all([djin.pupils(), djin.school()]); } catch (e) { S.data = S.data || { students: [], presets: {} }; toast(e.message || String(e), 'error', 8000); }
}
async function showHome(animate = false) {
  S.view = 'home'; S.current = null;
  if (!role()) return renderRole();
  renderTopbar();
  renderHome(animate);
  await loadData();
  if (S.view === 'home') renderHome(false);
}

// ─────────── „Dla kogo?” ───────────
// IPET, WOPFU, oceny i programy oraz dokumenty KSzOF to ustalone druki ośrodka: Djin nie pyta o wzór ani układ, tylko o ucznia.
async function runTile(t) {
  if (t.screen === 'usuwanie') return window.showClean();
  const g = ROLE.GROUPS.find((x) => x.id === t.group);
  const task = { module: moduleOf(t), title: t.title, group: g.title + (g.pion ? ' · ' + PION_LABEL[pion()] : ''), start: t.start };
  if (!t.doc && !t.opinion) return openTask(task);
  await loadData();
  if (!S.data.students.length) return openTask(task);
  return whoSheet(t, task);
}

function whoSheet(t, task) {
  const pupilName = (s) => `${s.nazwisko} ${s.imie}`.trim();
  const run = (s, start) => { close(); openTask({ ...task, title: `${task.title} – ${`${s.imie} ${s.nazwisko}`.trim()}`, start }); };
  const fresh = (s, presetId) => run(s, { ...t.start, presetId, ...DANE.toOpinion(s) });
  // arkusz (klasy I–III, IV–VIII, przysposabiająca do pracy) wynika z klasy; pytanie tylko wtedy, gdy nie da się go ustalić
  const newOpinion = (s) => {
    const presets = S.data.presets[task.module] || [];
    const id = DANE.sheetFor(s, presets) || (presets.length === 1 ? presets[0].id : null);
    if (id || !presets.length) return fresh(s, id);
    body.replaceChildren(h('p', { class: 'note' }, `Do jakiej szkoły chodzi ${`${s.imie} ${s.nazwisko}`.trim()}${s.klasa ? ` (klasa ${s.klasa})` : ''}?`),
      h('div', { class: 'who-presets' }, presets.map((p) => h('button', { class: 'who-row', 'data-preset': p.id, onclick: () => fresh(s, p.id) }, h('span', { class: 'who-txt' }, h('b', null, p.name), h('small', null, p.fullName || '')), ic('chevron', 15, 2)))));
    return null;
  };
  const rowOf = (s) => {
    const cur = t.opinion ? DANE.openOpinion(s, task.module, t.start, S.data.schoolYear) : null;
    const has = t.doc ? s.docs.includes(t.doc) : !!cur;
    const tag = t.doc && !s.ipetId ? 'dodaj orzeczenie' : has ? 'otwórz' : 'utwórz';
    const go = () => {
      if (t.doc) return s.ipetId ? run(s, { action: 'doc', studentId: s.ipetId, doc: t.doc }) : run(s, t.start);
      return cur ? run(s, { action: 'open', id: cur.id }) : newOpinion(s);
    };
    return h('div', { class: 'who-item' },
      h('button', { class: 'who-row', 'data-who': pupilName(s), onclick: go },
        h('span', { class: 'who-av' }, (s.imie || s.nazwisko).charAt(0)), h('span', { class: 'who-txt' }, h('b', null, pupilName(s)), s.klasa ? h('small', null, `klasa ${s.klasa}`) : null),
        h('span', { class: 'who-tag' + (has ? ' on' : '') }, tag), ic('chevron', 15, 2)),
      cur ? h('button', { class: 'who-new', title: 'Utwórz kolejną ocenę tego rodzaju', onclick: () => newOpinion(s) }, ic('plus', 14, 2.2), 'kolejna') : null);
  };
  const listEl = h('div', { class: 'who-list' });
  const draw = (q) => {
    const qq = q.trim().toLowerCase();
    const rows = S.data.students.filter((s) => !qq || `${pupilName(s)} ${s.imie} ${s.klasa || ''}`.toLowerCase().includes(qq));
    listEl.replaceChildren(...(rows.length ? rows.map(rowOf) : [h('p', { class: 'note' }, 'Nie ma takiego ucznia.')]));
  };
  const many = S.data.students.length > 7;
  const search = many ? h('input', { class: 'inp wide', placeholder: 'Szukaj po nazwisku, imieniu lub klasie…', oninput: (e) => draw(e.target.value) }) : null;
  const body = h('div', null, search, listEl);
  draw('');
  const close = sheet(`${t.title} – dla kogo?`, body, [
    { label: t.doc ? 'Nowy uczeń – dodaj orzeczenie' : 'Bez wyboru – wpiszę dane', run: () => openTask(task) },
    { label: 'Anuluj' }]);
  if (search) setTimeout(() => search.focus(), 120);
}

// ─────────── nawigacja ───────────
async function openTask(task) {
  S.current = task;
  S.view = 'module';
  renderTopbar();
  document.body.classList.add('in-module');
  if (!S.settings.usedTiles) { S.settings = await djin.setSettings({ usedTiles: true }); }
  try {
    await djin.open(task.module, task.start || null);
  } catch (e) {
    toast(e.message || String(e), 'error', 8000);
    goHome();
  }
}

async function goHome() {
  if (S.view === 'home' && !S.edit) return;
  S.edit = false;
  if (S.view === 'module') { document.body.classList.remove('in-module'); await djin.home(); }
  await showHome();
}

// ─────────── ustawienia Djina ───────────
function sheet(title, body, actions, cls, onClose) {
  const root = document.getElementById('sheet-root');
  let working = false; // podwójne kliknięcie nie uruchamia akcji drugi raz
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  const close = () => { if (onClose) { onClose(); onClose = null; } document.removeEventListener('keydown', onKey); ov.classList.remove('show'); setTimeout(() => ov.remove(), 220); };
  const ov = h('div', { class: 'sheet-ov', onmousedown: (e) => { if (e.target === ov) close(); } },
    h('div', { class: 'sheet' + (cls ? ' ' + cls : ''), role: 'dialog', 'aria-label': title },
      h('div', { class: 'sheet-head' }, h('h2', null, title), h('button', { class: 'x', title: 'Zamknij', onclick: close, html: dIcon('close', 16, 1.8) })),
      h('div', { class: 'sheet-body' }, body),
      h('div', { class: 'sheet-actions' }, (actions || [{ label: 'Gotowe', primary: true }]).map((a) => h('button', { class: 'btn' + (a.primary ? ' gold' : a.danger ? ' danger' : ''), onclick: async (e) => {
        if (working) return;
        working = true;
        const btn = e.currentTarget;
        if (a.busy) { btn.textContent = a.busy; btn.disabled = true; }
        try { if (a.run && (await a.run()) === false) return; close(); } catch (e) { toast(e.message || String(e), 'error', 8000); } finally { working = false; if (a.busy) { btn.textContent = a.label; btn.disabled = false; } }
      } }, a.label)))));
  root.append(ov);
  document.addEventListener('keydown', onKey);
  requestAnimationFrame(() => ov.classList.add('show'));
  return close;
}

// Dane szkoły: jedno okno dla wszystkich modułów (Asystent IPET, KSzOF, Wzory)
async function schoolSheet() {
  const form = { ...(await djin.school()) };
  const f = (key, label, ph, area) => {
    const el = h(area ? 'textarea' : 'input', { class: 'inp', 'data-school': key, placeholder: ph || '', rows: area ? 2 : null, oninput: (e) => { form[key] = e.target.value; } });
    el.value = form[key] || '';
    return h('div', { class: 'field' + (area || key === 'nazwa' ? ' full' : '') }, h('label', null, label), el);
  };
  sheet('Dane szkoły', h('div', null,
    h('p', { class: 'note' }, 'Trafią do nagłówków i podpisów wszystkich dokumentów. Zostają na tym urządzeniu.'),
    h('div', { class: 'form-2' },
      f('nazwa', 'Nazwa ośrodka', 'np. Specjalny Ośrodek Szkolno-Wychowawczy nr 1'), f('adres', 'Adres', 'ulica i numer\nkod pocztowy, miejscowość', true),
      f('miejscowosc', 'Miejscowość'), f('dyrektor', 'Dyrektor', 'imię i nazwisko'), f('rokSzkolny', 'Rok szkolny', DANE.schoolYear()),
      f('autor', 'Twoje imię i nazwisko', 'do podpisu'), role() && role().id === 'wf' ? null : f('funkcja', 'Twoja funkcja', 'np. wychowawca'))),
  [{ label: 'Anuluj' }, { label: 'Zapisz', primary: true, run: async () => { S.school = await djin.setSchool(form); toast('Zapisano dane szkoły'); if (S.view === 'home') renderHome(); } }]);
}

// z modułu: najpierw kafelki (okno powłoki leży pod widokiem modułu), potem ustawienia
async function fromHome(fn) {
  if (S.view === 'module' || S.view === 'ai') await goHome();
  fn();
}
const openSettings = () => fromHome(settingsSheet);

function settingsSheet() {
  const st = S.settings;
  const mig = (S.info.startInfo.migrated || []).filter((m) => !m.error);
  const bad = S.info.modules.filter((m) => !m.ok);
  let closeFn = null;
  const go = (fn) => () => { if (closeFn) closeFn(); fn(); };
  const line = (icon, title, sub, label, run, id) => h('div', { class: 'set-row' }, h('span', { class: 'set-ic', html: dIcon(icon, 20, 1.5) }), h('span', { class: 'who-txt' }, h('b', null, title), sub ? h('small', null, sub) : null), h('button', { class: 'btn', id, onclick: run }, label));
  const body = h('div', null,
    line('users', 'Twoja rola', role() ? role().name : 'nie wybrano', 'Zmień', go(renderRole), 'role-change'),
    line('school', 'Dane szkoły', (S.school && S.school.nazwa) || 'nagłówki i podpisy dokumentów', 'Otwórz', go(schoolSheet), 'school-open'),
    line('sparkles', 'Centrum AI', aiShort(), 'Otwórz', go(() => window.showAiCenter())),
    line('save', 'Zapisz dane', 'zaszyfrowany plik do przeniesienia lub na zapas', 'Zapisz', go(() => window.saveSheet())),
    line('load', 'Odczytaj dane', 'wybierzesz, co i których uczniów', 'Odczytaj', go(() => window.loadSheet())),
    line('trash', 'Usuń dane', 'wybrane albo wszystkie', 'Otwórz', go(() => window.showClean())),
    isPhoneApp() ? null : line('folder', 'Dane uczniów', 'Zostają na tym komputerze.', 'Folder', () => djin.openData()),
    h('label', { class: 'check set-row' }, h('input', { type: 'checkbox', checked: st.cover.show, onchange: async (e) => { S.settings = await djin.setSettings({ cover: { show: e.target.checked } }); } }), 'Pokazuj okładkę z dżinem przy starcie'),
    mig.length ? h('p', { class: 'note ok' }, ic('check', 14), ' Przeniesiono dane z: ' + mig.map((m) => m.from).join(', ')) : null,
    bad.length ? h('p', { class: 'note err' }, 'Nie uruchomiły się: ' + bad.map((m) => m.title).join(', ')) : null,
    h('p', { class: 'note dim' }, `Djin ${S.info.version}`));
  closeFn = sheet('Ustawienia', body);
}

// ─────────── okładka ───────────
// Statyczna okładka: fotorealistyczny dżin zapraszający gestem, obok – zaproszenie i przycisk.
const COVER = 'assets/okladka.jpg';
function coverAvailable() {
  return new Promise((r) => { const im = new Image(); im.onload = () => r(true); im.onerror = () => r(false); im.src = COVER; });
}

function showCover() {
  return new Promise((resolve) => {
    const root = document.getElementById('cover-root');
    document.body.classList.add('cover-on');
    const close = () => {
      document.removeEventListener('keydown', onKey);
      cv.classList.add('leaving');
      document.body.classList.add('home-enter');
      showHome(true);
      setTimeout(() => { cv.remove(); document.body.classList.remove('cover-on', 'home-enter'); resolve(); }, 650);
    };
    const onKey = (e) => { if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') { e.preventDefault(); close(); } };
    const cv = h('div', { class: 'cover' + (S.coverOk ? '' : ' no-photo') },
      S.coverOk ? h('img', { class: 'cover-img', src: COVER, alt: 'Dżin zaprasza gestem do skorzystania z jego usług' }) : h('div', { class: 'cover-lamp', html: Scene.lamp() }),
      h('div', { class: 'cover-shade' }),
      h('div', { class: 'cover-panel' },
        h('div', { class: 'cover-logo' }, 'Djin'),
        h('div', { class: 'cover-tag' }, 'magiczny pomocnik od dokumentów'),
        h('blockquote', { class: 'cover-quote' }, '„Witaj! IPET, WOPFU, oceny i pisma przygotuję za Ciebie.”'),
        h('button', { class: 'cover-cta', onclick: close, autofocus: true }, h('span', { class: 'spark' }, '✦'), ' Wypowiedz życzenie ', h('span', { class: 'spark' }, '✦')),
        h('div', { class: 'cover-note' }, ic('shield', 14), ' Dane uczniów zostają na tym komputerze.')),
      h('label', { class: 'cover-skip' }, h('input', { type: 'checkbox', onchange: async (e) => { S.settings = await djin.setSettings({ cover: { show: !e.target.checked } }); } }), 'Nie pokazuj okładki przy starcie'),
      h('div', { class: 'cover-win' },
        h('button', { class: 'wbtn', title: 'Minimalizuj', onclick: () => djin.windowControl('minimize'), html: dIcon('min', 14, 1.8) }),
        h('button', { class: 'wbtn', title: 'Maksymalizuj', onclick: () => djin.windowControl('maximize'), html: dIcon('max', 13, 1.8) }),
        h('button', { class: 'wbtn close', title: 'Zamknij', onclick: () => djin.windowControl('close'), html: dIcon('close', 14, 1.8) })));
    root.append(cv);
    document.addEventListener('keydown', onKey);
    requestAnimationFrame(() => cv.classList.add('show'));
  });
}

// ─────────── start ───────────
async function init() {
  [S.info, S.settings, S.coverOk] = await Promise.all([djin.info(), djin.settings(), coverAvailable()]);
  S.ai = S.info.ai;
  document.body.classList.add('platform-' + S.info.platform);
  djin.on('djin:window', (s) => { S.maximized = s.maximized; renderTopbar(); });
  djin.on('djin:nav', (n) => { S.current = { module: n.module, title: ({ ipet: 'Asystent IPET', 'kszof-b': 'KSzOF – pion B', 'kszof-wf': 'KSzOF – WF', wzory: 'Wzory' })[n.module] || n.module, group: 'Djin' }; S.view = 'module'; document.body.classList.add('in-module'); renderTopbar(); });
  djin.on('djin:open-ai', () => window.showAiCenter());
  djin.on('djin:acc', (p) => { if (S.view === 'ai' && window.onAccEvent) window.onAccEvent(p); });
  djin.on('djin:ai', (a) => { S.ai = a; renderTopbar(); });
  document.getElementById('topbar').addEventListener('dblclick', (e) => { if (!e.target.closest('button')) djin.windowControl('maximize').then((m) => { S.maximized = m; renderTopbar(); }); });
  renderTopbar();
  if (location.hash === '#centrum-ai') { history.replaceState(null, '', location.pathname); window.showAiCenter(); } // Android: „Centrum AI” z modułu
  else if (S.settings.cover.show) await showCover();
  else await showHome(true);
  for (const m of (S.info.startInfo.migrated || [])) {
    if (m.error) toast(`Nie udało się przenieść danych z ${m.from}: ${m.error}`, 'error', 9000);
    else toast(`Djin przeniósł Twoje dane z aplikacji ${m.from} – znajdziesz je w module „${m.module}”.`, 'info', 9000);
  }
}

window.addEventListener('DOMContentLoaded', init);
