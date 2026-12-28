'use strict';
/* global djin, dIcon, Scene */
// Powłoka Djina: okładka z dżinem → kafelki zadań → moduł (z paskiem „Kafelki” u góry).

const S = {
  info: null, settings: null, ai: null,
  view: 'home', // home | module
  current: null, // { group, tile, module, title }
  pion: 'b',
  maximized: false
};

// ─────────── zadania (kafelki) ───────────
// Każdy kafelek otwiera moduł od razu w odpowiednim miejscu (start → src/main/bridges.js).
const GROUPS = [
  {
    id: 'scan', title: 'Ze skanu orzeczenia', icon: 'scroll', module: 'ipet', acc: ['#6d4fe0', '#9b7dff', 'rgba(109, 79, 224, .08)', 'rgba(109, 79, 224, .28)'],
    sub: 'Zdjęcie, skan albo PDF orzeczenia PPP. Djin odczyta dane ucznia na tym komputerze i przygotuje dokument.',
    tiles: [
      { id: 'ipet', title: 'IPET', icon: 'map', desc: 'Indywidualny program edukacyjno-terapeutyczny', start: { action: 'new-scan', doc: 'ipet' } },
      { id: 'wopfu', title: 'WOPFU', icon: 'compass', desc: 'Wielospecjalistyczna ocena poziomu funkcjonowania', start: { action: 'new-scan', doc: 'wopfu' } },
      { id: 'wstepna', title: 'Ocena wstępna', icon: 'eye', desc: 'Pierwsza ocena funkcjonalna nowego ucznia (9 obszarów ICF)', start: { action: 'new-scan', doc: 'ocena_icf' } }
    ]
  },
  {
    id: 'kszof', title: 'Z kwestionariusza KSzOF', icon: 'clipboard', pion: true, acc: ['#0b8f83', '#22c3b0', 'rgba(11, 143, 131, .08)', 'rgba(11, 143, 131, .28)'],
    sub: 'Zaznaczasz obserwacje w skali 1–5, a Djin pisze opis funkcjonowania i składa dokument.',
    tiles: [
      { id: 'wopfu-k', title: 'Informacja do WOPFU', icon: 'compass', desc: 'Wkład nauczyciela do oceny zespołu i zalecenia do IPET', start: { action: 'new', docType: 'wopfu', period: 'okresowa (WOPFU)' } },
      { id: 'srodroczna', title: 'Ocena śródroczna', icon: 'half', desc: 'Opisowa ocena po pierwszym półroczu', start: { action: 'new', docType: 'ocena', period: 'śródroczna' } },
      { id: 'roczna', title: 'Ocena roczna', icon: 'sun', desc: 'Opisowa ocena na koniec roku szkolnego', start: { action: 'new', docType: 'ocena', period: 'roczna' } }
    ]
  },
  {
    id: 'wzory', title: 'Wzory i inne dokumenty', icon: 'books', module: 'wzory', acc: ['#d9622b', '#f59e3d', 'rgba(217, 98, 43, .08)', 'rgba(217, 98, 43, .28)'],
    sub: 'Wzory na podstawie przepisów i materiałów MEN, ORE i kuratoriów – albo Twój własny szablon.',
    tiles: [
      { id: 'lib', title: 'Wzory urzędowe', icon: 'books', desc: 'Zawiadomienia, protokoły, informacje dla rodziców i poradni', start: { action: 'library' } },
      { id: 'own', title: 'Moje szablony', icon: 'stamp', desc: 'Zrób szablon z druku, którego używasz – Word, skan, zdjęcie', start: { action: 'own' } },
      { id: 'source', title: 'Z dokumentu źródłowego', icon: 'flask', desc: 'Opinia PPP, poprzedni IPET, notatki → nowy dokument', start: { action: 'source' } },
      { id: 'batch', title: 'Komplet dla kilku uczniów', icon: 'users', desc: 'Kilka dokumentów naraz – Djin wpisze dane i zapisze do folderów uczniów', desktop: true, start: { action: 'batch' } }
    ]
  }
];

const PIONS = [
  { id: 'b', module: 'kszof-b', label: 'Pion B', long: 'Pion B – 8 obszarów (NI umiarkowana i znaczna)' },
  { id: 'wf', module: 'kszof-wf', label: 'Wychowanie fizyczne', long: 'Wychowanie fizyczne – 7 obszarów' }
];
const pionDef = () => PIONS.find((p) => p.id === S.pion) || PIONS[0];

const MORE = [
  { id: 'intake', acc: '#1f8a4c', icon: 'users', label: 'Dodaj uczniów z dokumentów', hint: 'skany, zdjęcia, Word', run: () => openTask({ module: 'wzory', title: 'Uczniowie z dokumentów', group: 'Uczniowie', start: { action: 'people' } }) },
  { id: 'students', acc: '#6d4fe0', icon: 'users', label: 'Moi uczniowie', hint: 'orzeczenia i dokumenty', run: () => openTask({ module: 'ipet', title: 'Moi uczniowie', group: 'Uczniowie', start: { action: 'students' } }) },
  { id: 'oceny', acc: '#0b8f83', icon: 'clipboard', label: 'Oceny z kwestionariusza', hint: () => pionDef().label, run: () => openTask({ module: pionDef().module, title: 'Oceny uczniów', group: 'KSzOF · ' + pionDef().label, start: { action: 'list' } }) },
  { id: 'blank', acc: '#2f7be0', icon: 'sheet', label: 'Pusty kwestionariusz', hint: 'do druku', run: () => openTask({ module: pionDef().module, title: 'Kwestionariusz do druku', group: 'KSzOF · ' + pionDef().label, start: { action: 'forms' } }) },
  { id: 'ai', acc: '#c2410c', icon: 'key', label: 'Centrum AI', hint: () => (S.ai ? aiShort() : ''), run: () => window.showAiCenter() },
  { id: 'settings', acc: '#5b5675', icon: 'gear', label: 'Ustawienia Djina', hint: 'okładka, dane', run: () => settingsSheet() }
];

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
  const inModule = (S.view === 'module' || S.view === 'ai') && S.current;
  const a = S.ai || {};
  const aiClass = a.mode === 'none' ? 'off' : a.connected ? 'on' : 'warn';
  tb.replaceChildren(...[
    h('div', { class: 'tb-brand', title: 'Kafelki', onclick: goHome },
      S.coverOk ? h('span', { class: 'tb-avatar' }) : h('span', { class: 'tb-lamp', html: Scene.lamp() }), h('span', { class: 'tb-name' }, 'Djin')),
    inModule ? h('button', { class: 'tb-home', onclick: goHome, title: 'Wróć do kafelków' }, ic('grid', 16), 'Kafelki') : null,
    h('div', { class: 'tb-crumbs' },
      inModule ? [h('span', { class: 'crumb dim' }, S.current.group), ic('chevron', 13), h('span', { class: 'crumb' }, S.current.title)]
        : h('span', { class: 'crumb dim' }, 'Wybierz zadanie')),
    h('div', { class: 'tb-spacer' }),
    h('button', { class: 'tb-ai ' + aiClass, title: 'Centrum AI', onclick: () => MORE.find((m) => m.id === 'ai').run() },
      h('span', { class: 'dot' }), a.mode === 'none' ? 'Bez AI – wzorce Djina' : `Agent AI: ${aiShort()}`),
    h('div', { class: 'tb-win' },
      h('button', { class: 'wbtn', title: 'Minimalizuj', onclick: () => djin.windowControl('minimize'), html: dIcon('min', 14, 1.8) }),
      h('button', { class: 'wbtn', title: S.maximized ? 'Przywróć' : 'Maksymalizuj', onclick: async () => { S.maximized = await djin.windowControl('maximize'); renderTopbar(); }, html: dIcon('max', 13, 1.8) }),
      h('button', { class: 'wbtn close', title: 'Zamknij', onclick: () => djin.windowControl('close'), html: dIcon('close', 14, 1.8) }))
  ].filter(Boolean));
}

// ─────────── kafelki ───────────
function miniGenie() {
  // twarz dżina z okładki (gdy brak zdjęcia – lampa)
  return h('div', { class: 'mini-genie' + (S.coverOk ? ' photo' : ''), html: S.coverOk ? '' : Scene.lamp() });
}

function tileEl(t, group, i) {
  const pion = group.pion ? pionDef() : null;
  const module = group.module || (pion && pion.module);
  return h('button', {
    class: 'tile', style: { '--d': (i * 70 + 160) + 'ms' },
    onclick: () => openTask({ module, title: t.title, group: group.title + (pion ? ' · ' + pion.label : ''), start: t.start })
  },
  h('span', { class: 'tile-ic', html: dIcon(t.icon, 24, 1.5) }),
  h('span', { class: 'tile-txt' }, h('b', null, t.title), h('small', null, t.desc)),
  h('span', { class: 'tile-go', html: dIcon('chevron', 16, 2) }));
}

function groupEl(g, gi) {
  const pionSeg = g.pion ? h('div', { class: 'seg', role: 'tablist' }, PIONS.map((p) => h('button', {
    class: 'seg-btn' + (S.pion === p.id ? ' on' : ''), role: 'tab', title: p.long,
    onclick: async () => { S.pion = p.id; await djin.setSettings({ pion: p.id }); renderHome(false); }
  }, p.label))) : null;
  const [acc, acc2, tint, shadow] = g.acc;
  return h('section', { class: 'group', style: { '--d': (gi * 110) + 'ms', '--acc': acc, '--acc2': acc2, '--tint': tint, '--shadow': shadow } },
    h('div', { class: 'group-ic', html: dIcon(g.icon, 26, 1.4) }),
    h('h2', null, g.title),
    h('p', { class: 'group-sub' }, g.sub),
    pionSeg,
    h('div', { class: 'tiles' }, g.tiles.filter((t) => !t.desktop || S.info.platform !== 'android').map((t, i) => tileEl(t, g, gi * 3 + i))));
}

function renderHome(animate = true) {
  const home = document.getElementById('home');
  home.classList.toggle('animate', !!animate);
  const firstTime = S.settings && !S.settings.usedTiles;
  home.replaceChildren(
    h('div', { class: 'home-bg', html: Scene.backdrop() }),
    h('canvas', { id: 'home-stars', class: 'home-stars' }),
    h('div', { class: 'home-inner' },
      h('div', { class: 'hero' + (S.coverOk ? ' banner' : '') },
        S.coverOk ? null : miniGenie(),
        h('div', { class: 'hero-txt' },
          h('h1', null, 'Jakie masz ', h('em', null, 'życzenie'), '?'),
          h('p', null, 'Wybierz, od czego zaczynasz – resztę Djin poprowadzi krok po kroku.'),
          h('ol', { class: 'steps' },
            h('li', null, h('span', null, '1'), 'Wybierz kafelek'),
            h('li', null, h('span', null, '2'), 'Dodaj orzeczenie, kwestionariusz lub wzór'),
            h('li', null, h('span', null, '3'), 'Pobierz gotowy dokument: Word, PDF, druk')))),
      h('div', { class: 'groups' }, GROUPS.map(groupEl)),
      h('div', { class: 'more' }, MORE.map((m, i) => h('button', { class: 'more-btn', style: { '--d': (600 + i * 60) + 'ms', '--acc': m.acc, '--tint': m.acc + '14', '--shadow': m.acc + '33' }, onclick: m.run },
        ic(m.icon, 18, 1.6), h('span', null, h('b', null, m.label), h('small', null, typeof m.hint === 'function' ? m.hint() : m.hint))))),
      firstTime ? h('div', { class: 'hint' }, ic('info', 15), 'Pierwszy raz? Masz orzeczenie ucznia – zacznij od kafelka „IPET”. Prowadzisz obserwację z kwestionariuszem – wybierz ocenę w środkowej kolumnie.') : null)
  );
  startHomeStars();
}

let starsRaf = null;
function startHomeStars() {
  cancelAnimationFrame(starsRaf);
  const c = document.getElementById('home-stars');
  if (!c) return;
  const fit = () => { const r = c.getBoundingClientRect(); c.width = r.width * (devicePixelRatio || 1); c.height = r.height * (devicePixelRatio || 1); };
  fit();
  let seed = 3;
  const R = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const stars = Array.from({ length: 140 }, () => ({ x: R(), y: Math.pow(R(), 1.5) * 0.7, r: 0.4 + Math.pow(R(), 3) * 1.8, p: R() * 6.28, s: 900 + R() * 2200 }));
  const draw = (t) => {
    if (!document.body.contains(c)) return;
    if (c.width !== Math.round(c.getBoundingClientRect().width * (devicePixelRatio || 1))) fit();
    const g = c.getContext('2d');
    g.clearRect(0, 0, c.width, c.height);
    const k = devicePixelRatio || 1;
    for (const s of stars) {
      g.globalAlpha = 0.25 + 0.6 * (0.5 + 0.5 * Math.sin(t / s.s + s.p));
      g.fillStyle = '#fff';
      g.beginPath(); g.arc(s.x * c.width, s.y * c.height, s.r * k, 0, 6.283); g.fill();
    }
    // w tle oszczędnie: ~20 klatek/s wystarcza do migotania
    starsRaf = setTimeout(() => requestAnimationFrame(draw), 50);
  };
  requestAnimationFrame(draw);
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
  if (S.view === 'home') return;
  if (S.view === 'ai') { S.view = 'home'; S.current = null; renderTopbar(); renderHome(false); return; }
  S.view = 'home';
  S.current = null;
  document.body.classList.remove('in-module');
  await djin.home();
  renderTopbar();
  renderHome(false);
}

// ─────────── ustawienia Djina ───────────
function sheet(title, body, actions) {
  const root = document.getElementById('sheet-root');
  const close = () => { ov.classList.remove('show'); setTimeout(() => ov.remove(), 220); };
  const ov = h('div', { class: 'sheet-ov', onmousedown: (e) => { if (e.target === ov) close(); } },
    h('div', { class: 'sheet' },
      h('div', { class: 'sheet-head' }, h('h2', null, title), h('button', { class: 'x', onclick: close, html: dIcon('close', 16, 1.8) })),
      h('div', { class: 'sheet-body' }, body),
      h('div', { class: 'sheet-actions' }, (actions || [{ label: 'Gotowe', primary: true }]).map((a) => h('button', { class: 'btn' + (a.primary ? ' gold' : ''), onclick: async () => { if (a.run) await a.run(); close(); } }, a.label)))));
  root.append(ov);
  requestAnimationFrame(() => ov.classList.add('show'));
  return close;
}

function settingsSheet() {
  const st = S.settings;
  const mig = (S.info.startInfo.migrated || []).filter((m) => !m.error);
  let closeFn = null;
  const body = h('div', null,
    h('div', { class: 'field' }, h('label', null, 'Okładka z dżinem'),
      h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: st.cover.show, onchange: async (e) => { S.settings = await djin.setSettings({ cover: { show: e.target.checked } }); } }), 'Pokazuj okładkę przy starcie'),
      h('button', { class: 'btn', style: { marginTop: '10px' }, onclick: () => { closeFn && closeFn(); showCover(); } }, ic('play', 15), 'Pokaż okładkę teraz')),
    h('div', { class: 'field' }, h('label', null, 'Dane'),
      h('p', { class: 'note' }, 'Wszystkie dane uczniów zostają w folderze danych Djina na tym komputerze. Każdy moduł ma własną kopię zapasową (Ustawienia modułu → Dane i kopia zapasowa).'),
      mig.length ? h('p', { class: 'note ok' }, ic('check', 14), ' Przeniesiono dane z: ' + mig.map((m) => m.from).join(', ')) : null,
      h('button', { class: 'btn', onclick: () => djin.openData() }, ic('folder', 15), 'Otwórz folder danych')),
    h('div', { class: 'field' }, h('label', null, 'Moduły'),
      h('ul', { class: 'mods' }, S.info.modules.map((m) => h('li', null, h('span', { class: 'dot ' + (m.ok ? 'on' : 'warn') }), m.title, m.ok ? '' : ' – błąd uruchomienia')),
        h('li', null, h('span', { class: 'dot on' }), 'Wzory (MEN / ORE / kuratoria)'))),
    h('p', { class: 'note dim' }, `Djin ${S.info.version} · ${S.info.platform}`));
  closeFn = sheet('Ustawienia Djina', body);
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
      renderHome(true);
      setTimeout(() => { cv.remove(); document.body.classList.remove('cover-on', 'home-enter'); resolve(); }, 650);
    };
    const onKey = (e) => { if (e.key === 'Enter' || e.key === 'Escape' || e.key === ' ') { e.preventDefault(); close(); } };
    const cv = h('div', { class: 'cover' + (S.coverOk ? '' : ' no-photo') },
      S.coverOk ? h('img', { class: 'cover-img', src: COVER, alt: 'Dżin zaprasza gestem do skorzystania z jego usług' }) : h('div', { class: 'cover-lamp', html: Scene.lamp() }),
      h('div', { class: 'cover-shade' }),
      h('div', { class: 'cover-panel' },
        h('div', { class: 'cover-logo' }, 'Djin'),
        h('div', { class: 'cover-tag' }, 'magiczny pomocnik od dokumentów'),
        h('blockquote', { class: 'cover-quote' }, '„Witaj! Powiedz tylko słowo – IPET, WOPFU, oceny i urzędowe pisma przygotuję za Ciebie.”'),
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
  S.pion = S.settings.pion || 'b';
  document.body.classList.add('platform-' + S.info.platform);
  djin.on('djin:window', (s) => { S.maximized = s.maximized; renderTopbar(); });
  djin.on('djin:nav', (n) => { S.current = { module: n.module, title: ({ ipet: 'Asystent IPET', 'kszof-b': 'KSzOF – pion B', 'kszof-wf': 'KSzOF – WF', wzory: 'Wzory' })[n.module] || n.module, group: 'Djin' }; S.view = 'module'; document.body.classList.add('in-module'); renderTopbar(); });
  djin.on('djin:open-ai', () => window.showAiCenter());
  djin.on('djin:acc', (p) => { if (S.view === 'ai' && window.onAccEvent) window.onAccEvent(p); });
  djin.on('djin:ai', (a) => { S.ai = a; renderTopbar(); if (S.view === 'home') { const m = document.querySelector('.more'); if (m) renderHome(false); } });
  document.getElementById('topbar').addEventListener('dblclick', (e) => { if (!e.target.closest('button')) djin.windowControl('maximize').then((m) => { S.maximized = m; renderTopbar(); }); });
  renderTopbar();
  if (location.hash === '#centrum-ai') { history.replaceState(null, '', location.pathname); renderHome(true); window.showAiCenter(); } // Android: „Centrum AI” z modułu
  else if (S.settings.cover.show) await showCover();
  else renderHome(true);
  for (const m of (S.info.startInfo.migrated || [])) {
    if (m.error) toast(`Nie udało się przenieść danych z ${m.from}: ${m.error}`, 'error', 9000);
    else toast(`Djin przeniósł Twoje dane z aplikacji ${m.from} – znajdziesz je w module „${m.module}”.`, 'info', 9000);
  }
}

window.addEventListener('DOMContentLoaded', init);
