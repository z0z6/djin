'use strict';
/* global djin, dIcon, Intro, GenieSVG, Scene */
// Powłoka Djina: intro → kafelki zadań → moduł (z paskiem „Kafelki” u góry).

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
    id: 'scan', title: 'Ze skanu orzeczenia', icon: 'scroll', module: 'ipet',
    sub: 'Zdjęcie, skan albo PDF orzeczenia PPP. Djin odczyta dane ucznia na tym komputerze i przygotuje dokument.',
    tiles: [
      { id: 'ipet', title: 'IPET', icon: 'map', desc: 'Indywidualny program edukacyjno-terapeutyczny', start: { action: 'new-scan', doc: 'ipet' } },
      { id: 'wopfu', title: 'WOPFU', icon: 'compass', desc: 'Wielospecjalistyczna ocena poziomu funkcjonowania', start: { action: 'new-scan', doc: 'wopfu' } },
      { id: 'wstepna', title: 'Ocena wstępna', icon: 'eye', desc: 'Pierwsza ocena funkcjonalna nowego ucznia (9 obszarów ICF)', start: { action: 'new-scan', doc: 'ocena_icf' } }
    ]
  },
  {
    id: 'kszof', title: 'Z kwestionariusza KSzOF', icon: 'clipboard', pion: true,
    sub: 'Zaznaczasz obserwacje w skali 1–5, a Djin pisze opis funkcjonowania i składa dokument.',
    tiles: [
      { id: 'wopfu-k', title: 'Informacja do WOPFU', icon: 'compass', desc: 'Wkład nauczyciela do oceny zespołu i zalecenia do IPET', start: { action: 'new', docType: 'wopfu', period: 'okresowa (WOPFU)' } },
      { id: 'srodroczna', title: 'Ocena śródroczna', icon: 'half', desc: 'Opisowa ocena po pierwszym półroczu', start: { action: 'new', docType: 'ocena', period: 'śródroczna' } },
      { id: 'roczna', title: 'Ocena roczna', icon: 'sun', desc: 'Opisowa ocena na koniec roku szkolnego', start: { action: 'new', docType: 'ocena', period: 'roczna' } }
    ]
  },
  {
    id: 'wzory', title: 'Wzory i inne dokumenty', icon: 'books', module: 'wzory',
    sub: 'Wzory na podstawie przepisów i materiałów MEN, ORE i kuratoriów – albo Twój własny wzór.',
    tiles: [
      { id: 'lib', title: 'Wzory urzędowe', icon: 'books', desc: 'Zawiadomienia, protokoły, informacje dla rodziców i poradni', start: { action: 'library' } },
      { id: 'own', title: 'Mój wzór', icon: 'stamp', desc: 'Wczytaj wzór ze szkoły lub kuratorium – Djin go wypełni', start: { action: 'own' } },
      { id: 'source', title: 'Z dokumentu źródłowego', icon: 'flask', desc: 'Opinia PPP, poprzedni IPET, notatki → nowy dokument', start: { action: 'source' } }
    ]
  }
];

const PIONS = [
  { id: 'b', module: 'kszof-b', label: 'Pion B', long: 'Pion B – 8 obszarów (NI umiarkowana i znaczna)' },
  { id: 'wf', module: 'kszof-wf', label: 'Wychowanie fizyczne', long: 'Wychowanie fizyczne – 7 obszarów' }
];
const pionDef = () => PIONS.find((p) => p.id === S.pion) || PIONS[0];

const MORE = [
  { id: 'students', icon: 'users', label: 'Moi uczniowie', hint: 'orzeczenia i dokumenty', run: () => openTask({ module: 'ipet', title: 'Moi uczniowie', group: 'Uczniowie', start: { action: 'students' } }) },
  { id: 'oceny', icon: 'clipboard', label: 'Oceny z kwestionariusza', hint: () => pionDef().label, run: () => openTask({ module: pionDef().module, title: 'Oceny uczniów', group: 'KSzOF · ' + pionDef().label, start: { action: 'list' } }) },
  { id: 'blank', icon: 'sheet', label: 'Pusty kwestionariusz', hint: 'do druku', run: () => openTask({ module: pionDef().module, title: 'Kwestionariusz do druku', group: 'KSzOF · ' + pionDef().label, start: { action: 'forms' } }) },
  { id: 'ai', icon: 'key', label: 'Konto AI', hint: () => (S.ai ? aiShort() : ''), run: () => openTask({ module: 'kszof-b', title: 'Konto AI', group: 'Ustawienia', start: { action: 'settings-ai' } }) },
  { id: 'settings', icon: 'gear', label: 'Ustawienia Djina', hint: 'intro, dane', run: () => settingsSheet() }
];

// ─────────── narzędzia ───────────
function h(tag, attrs, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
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
  const inModule = S.view === 'module' && S.current;
  const a = S.ai || {};
  const aiClass = a.mode === 'none' ? 'off' : a.connected ? 'on' : 'warn';
  tb.replaceChildren(...[
    h('div', { class: 'tb-brand', title: 'Kafelki', onclick: goHome },
      h('span', { class: 'tb-lamp', html: Scene.lamp() }), h('span', { class: 'tb-name' }, 'Djin')),
    inModule ? h('button', { class: 'tb-home', onclick: goHome, title: 'Wróć do kafelków' }, ic('grid', 16), 'Kafelki') : null,
    h('div', { class: 'tb-crumbs' },
      inModule ? [h('span', { class: 'crumb dim' }, S.current.group), ic('chevron', 13), h('span', { class: 'crumb' }, S.current.title)]
        : h('span', { class: 'crumb dim' }, 'Wybierz zadanie')),
    h('div', { class: 'tb-spacer' }),
    h('button', { class: 'tb-ai ' + aiClass, title: 'Konto AI', onclick: () => MORE.find((m) => m.id === 'ai').run() },
      h('span', { class: 'dot' }), a.mode === 'none' ? 'Bez AI – wzorce Djina' : `Agent AI: ${aiShort()}`),
    h('div', { class: 'tb-win' },
      h('button', { class: 'wbtn', title: 'Minimalizuj', onclick: () => djin.windowControl('minimize'), html: dIcon('min', 14, 1.8) }),
      h('button', { class: 'wbtn', title: S.maximized ? 'Przywróć' : 'Maksymalizuj', onclick: async () => { S.maximized = await djin.windowControl('maximize'); renderTopbar(); }, html: dIcon('max', 13, 1.8) }),
      h('button', { class: 'wbtn close', title: 'Zamknij', onclick: () => djin.windowControl('close'), html: dIcon('close', 14, 1.8) }))
  ].filter(Boolean));
}

// ─────────── kafelki ───────────
function miniGenie() {
  // popiersie dżina (głowa i ramiona) – ten sam rysunek co w intro
  return h('div', { class: 'mini-genie', html: GenieSVG({ id: 'gm' }).replace('viewBox="0 0 420 660"', 'viewBox="60 24 300 290"') });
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
  return h('section', { class: 'group', style: { '--d': (gi * 110) + 'ms' } },
    h('div', { class: 'group-ic', html: dIcon(g.icon, 26, 1.4) }),
    h('h2', null, g.title),
    h('p', { class: 'group-sub' }, g.sub),
    pionSeg,
    h('div', { class: 'tiles' }, g.tiles.map((t, i) => tileEl(t, g, gi * 3 + i))));
}

function renderHome(animate = true) {
  const home = document.getElementById('home');
  home.classList.toggle('animate', !!animate);
  const firstTime = S.settings && !S.settings.usedTiles;
  home.replaceChildren(
    h('div', { class: 'home-bg', html: Scene.backdrop() }),
    h('canvas', { id: 'home-stars', class: 'home-stars' }),
    h('div', { class: 'home-inner' },
      h('div', { class: 'hero' },
        miniGenie(),
        h('div', { class: 'hero-txt' },
          h('h1', null, 'Jakie masz życzenie?'),
          h('p', null, 'Wybierz, od czego zaczynasz – resztę Djin poprowadzi krok po kroku.'),
          h('ol', { class: 'steps' },
            h('li', null, h('span', null, '1'), 'Wybierz kafelek'),
            h('li', null, h('span', null, '2'), 'Dodaj orzeczenie, kwestionariusz lub wzór'),
            h('li', null, h('span', null, '3'), 'Pobierz gotowy dokument: Word, PDF, druk')))),
      h('div', { class: 'groups' }, GROUPS.map(groupEl)),
      h('div', { class: 'more' }, MORE.map((m, i) => h('button', { class: 'more-btn', style: { '--d': (600 + i * 60) + 'ms' }, onclick: m.run },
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
  const modeSeg = (mode) => h('div', { class: 'seg wide' }, [['full', 'Pełne'], ['short', 'Krótkie'], ['off', 'Wyłączone']].map(([v, l]) =>
    h('button', { class: 'seg-btn' + (mode === v ? ' on' : ''), onclick: async (e) => { S.settings = await djin.setSettings({ intro: { mode: v } }); e.currentTarget.parentElement.replaceWith(modeSeg(v)); } }, l)));
  const soundRow = () => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: st.intro.sound, onchange: async (e) => { S.settings = await djin.setSettings({ intro: { sound: e.target.checked } }); } }), 'Dźwięk w intro (cichy dzwoneczek)');
  const mig = (S.info.startInfo.migrated || []).filter((m) => !m.error);
  let closeFn = null;
  const body = h('div', null,
    h('div', { class: 'field' }, h('label', null, 'Intro z dżinem przy starcie'), modeSeg(st.intro.mode),
      h('p', { class: 'note' }, 'Pełne – baśniowy prolog i scena z lampą (ok. 18 s, zawsze można pominąć). Krótkie – dżin wita się w 3 sekundy.')),
    h('div', { class: 'field' }, soundRow()),
    h('div', { class: 'field' }, h('button', { class: 'btn', onclick: () => { closeFn && closeFn(); playIntro('full'); } }, ic('play', 15), 'Obejrzyj intro teraz')),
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

// ─────────── intro ───────────
let intro = null, raf = null;
function playIntro(mode, { first = false } = {}) {
  return new Promise((resolve) => {
    document.body.classList.add('intro-on');
    const host = document.getElementById('intro-root');
    intro = new Intro(host, { mode, sound: S.settings.intro.sound });
    const t0 = performance.now();
    let skipTo = 0;
    const finish = () => {
      cancelAnimationFrame(raf);
      document.removeEventListener('keydown', onKey);
      intro.destroy(); intro = null;
      document.body.classList.remove('intro-on');
      resolve();
    };
    const exit = (fast) => {
      if (intro.exitAt != null) return;
      const now = performance.now() - t0 + skipTo;
      intro.exitAt = fast ? now - 300 : now;
      if (!fast && intro.audio.on) intro.audio.chime();
      document.body.classList.add('home-enter');
      renderHome(true);
      setTimeout(finish, fast ? 700 : 1000);
    };
    const onKey = (e) => { if (e.key === 'Escape') exit(true); if (e.key === 'Enter' && intro.t > intro.S.cta) exit(false); };
    document.addEventListener('keydown', onKey);
    intro.ctaBtn.addEventListener('click', () => exit(false));
    intro.skipBtn.addEventListener('click', () => exit(true));
    const drawSound = () => { intro.soundBtn.innerHTML = dIcon(intro.audio.on ? 'sound' : 'mute', 18, 1.6); intro.soundBtn.title = intro.audio.on ? 'Wycisz' : 'Włącz dźwięk'; };
    drawSound();
    intro.soundBtn.addEventListener('click', async () => { intro.audio.on = !intro.audio.on; drawSound(); S.settings = await djin.setSettings({ intro: { sound: intro.audio.on } }); if (intro.audio.on) intro.audio.chime(); });
    const drawMode = () => {
      intro.modeBox.replaceChildren(h('span', null, 'Przy starcie:'), ...[['full', 'pełne intro'], ['short', 'krótkie'], ['off', 'bez intro']].map(([v, l]) =>
        h('button', { class: S.settings.intro.mode === v ? 'on' : '', onclick: async () => { S.settings = await djin.setSettings({ intro: { mode: v } }); drawMode(); } }, l)));
    };
    drawMode();
    // krótkie intro przechodzi samo do kafelków
    const autoAt = mode === 'short' ? 4200 : null;
    const loop = () => {
      const t = performance.now() - t0 + skipTo;
      intro.frame(t);
      if (autoAt && t > autoAt && intro.exitAt == null) exit(false);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    if (first) djin.setSettings({ introSeen: (S.settings.introSeen || 0) + 1 }).then((s) => { S.settings = s; });
  });
}

// ─────────── start ───────────
async function init() {
  const params = new URLSearchParams(location.search);
  // tryb nagrywania filmu z intro: klatki ustawia skrypt (window.__introFrame)
  if (params.has('video')) {
    document.body.classList.add('intro-on', 'video');
    S.settings = { intro: { sound: false, mode: params.get('video') || 'full' } };
    const it = new Intro(document.getElementById('intro-root'), { mode: params.get('video') || 'full', video: true });
    window.__introFrame = (t) => { it.frame(t); return true; };
    window.__introExit = (t) => { it.exitAt = t; return true; };
    window.__introTimes = window.INTRO_TIMES;
    window.__introCta = it.S.cta;
    return;
  }
  [S.info, S.settings] = await Promise.all([djin.info(), djin.settings()]);
  S.ai = S.info.ai;
  S.pion = S.settings.pion || 'b';
  document.body.classList.add('platform-' + S.info.platform);
  djin.on('djin:window', (s) => { S.maximized = s.maximized; renderTopbar(); });
  djin.on('djin:nav', (n) => { S.current = { module: n.module, title: ({ ipet: 'Asystent IPET', 'kszof-b': 'KSzOF – pion B', 'kszof-wf': 'KSzOF – WF', wzory: 'Wzory' })[n.module] || n.module, group: 'Djin' }; S.view = 'module'; document.body.classList.add('in-module'); renderTopbar(); });
  djin.on('djin:ai', (a) => { S.ai = a; renderTopbar(); if (S.view === 'home') { const m = document.querySelector('.more'); if (m) renderHome(false); } });
  document.getElementById('topbar').addEventListener('dblclick', (e) => { if (!e.target.closest('button')) djin.windowControl('maximize').then((m) => { S.maximized = m; renderTopbar(); }); });
  renderTopbar();
  const mode = params.get('intro') || S.settings.intro.mode;
  if (mode !== 'off') {
    await playIntro(S.settings.introSeen ? mode : 'full', { first: true });
  } else renderHome(true);
  for (const m of (S.info.startInfo.migrated || [])) {
    if (m.error) toast(`Nie udało się przenieść danych z ${m.from}: ${m.error}`, 'error', 9000);
    else toast(`Djin przeniósł Twoje dane z aplikacji ${m.from} – znajdziesz je w module „${m.module}”.`, 'info', 9000);
  }
}

window.addEventListener('DOMContentLoaded', init);
