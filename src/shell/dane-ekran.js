'use strict';
/* global djin, dIcon, h, ic, toast, sheet, S, SKARBIEC, renderTopbar, showHome, role, renderRole, loadData, renderHome */
// Ekrany danych w powłoce: usuwanie zbiorcze oraz Zapisz / Odczytaj (zaszyfrowany plik .djin).

const mnoga = (n, a, b, c) => { const d = n % 10, t = n % 100; return n === 1 ? a : d >= 2 && d <= 4 && !(t >= 12 && t <= 14) ? b : c; };
const ile = (n, w) => `${n} ${mnoga(n, ...w)}`;
const data = (iso) => (/^\d{4}-\d{2}-\d{2}/.test(iso || '') ? iso.slice(0, 10).split('-').reverse().join('.') : '');

const DANE_KAT = [
  { id: 'uczniowie', icon: 'users', title: 'Uczniowie', sub: 'razem ze wszystkim, co ich dotyczy', w: ['uczeń', 'uczniów', 'uczniów'] },
  { id: 'dokumenty', icon: 'map', title: 'IPET, WOPFU i dokumenty zespołu', w: ['dokument zespołu', 'dokumenty zespołu', 'dokumentów zespołu'] },
  { id: 'oceny', icon: 'clipboard', title: 'Oceny z kwestionariusza KSzOF', w: ['ocena KSzOF', 'oceny KSzOF', 'ocen KSzOF'] },
  { id: 'pisma', icon: 'books', title: 'Pisma ze wzorów i szablonów', w: ['pismo', 'pisma', 'pism'] },
  { id: 'skany', icon: 'scroll', title: 'Skany orzeczeń', sub: 'karta ucznia zostaje', w: ['strona skanu', 'strony skanów', 'stron skanów'] },
  { id: 'szablony', icon: 'stamp', title: 'Moje szablony', w: ['szablon', 'szablony', 'szablonów'] },
  { id: 'wysylki', icon: 'sparkles', title: 'Dziennik wysyłek do AI', w: ['wpis w dzienniku AI', 'wpisy w dzienniku AI', 'wpisów w dzienniku AI'] },
  { id: 'kopie', icon: 'folder', title: 'Kopie automatyczne', sub: 'Djin robi je sam przy zapisie ocen', w: ['kopia automatyczna', 'kopie automatyczne', 'kopii automatycznych'] }
];

// ─────────── usuwanie zbiorcze ───────────
const U = { list: null, sel: {}, open: {}, last: {} };
const zazn = (id) => U.sel[id] || (U.sel[id] = new Set());

async function showClean() {
  S.view = 'data'; S.edit = false; S.current = { title: 'Usuwanie danych', group: 'Uczniowie' };
  Object.assign(U, { list: null, sel: {}, open: { uczniowie: true }, last: {} });
  renderTopbar(); renderClean();
  try { U.list = await djin.data.list(); } catch (e) { toast(e.message, 'error', 8000); return showHome(); }
  if (S.view === 'data') renderClean();
}

function renderClean() {
  const home = document.getElementById('home'), y = home.scrollTop;
  const cats = !U.list ? [] : DANE_KAT.map((c) => ({ ...c, items: U.list[c.id] || [] })).filter((c) => c.items.length);
  const total = cats.reduce((n, c) => n + c.items.length, 0), picked = cats.reduce((n, c) => n + zazn(c.id).size, 0), all = total > 0 && picked === total;
  const box = (attrs, on, some) => { const e = h('input', { type: 'checkbox', class: 'box', ...attrs }); e.checked = on; e.indeterminate = !on && some; return e; };
  // Shift + klik zaznacza cały zakres
  const toggle = (c, id, shift) => {
    const ids = c.items.map((x) => x.id), Z = zazn(c.id), on = !Z.has(id), a = ids.indexOf(U.last[c.id]), b = ids.indexOf(id);
    for (const x of shift && a >= 0 ? ids.slice(Math.min(a, b), Math.max(a, b) + 1) : [id]) { if (on) Z.add(x); else Z.delete(x); }
    U.last[c.id] = id; redraw(`[data-row="${CSS.escape(id)}"]`);
  };
  const redraw = (sel) => { renderClean(); const e = document.querySelector(sel); if (e) e.focus({ preventScroll: true }); };
  const extra = (c, x) => [x.klasa && `klasa ${x.klasa}`, x.what, c.id === 'uczniowie' && x.docs ? ile(x.docs, ['dokument', 'dokumenty', 'dokumentów']) : '', x.n && c.id !== 'uczniowie' ? String(x.n) : '', data(x.date)].filter(Boolean).join(' · ');
  const cat = (c) => {
    const Z = zazn(c.id), n = Z.size, full = n === c.items.length;
    return h('section', { class: 'clean-cat', 'data-clean': c.id },
      h('div', { class: 'clean-head' },
        box({ 'data-all': c.id, 'aria-label': `Zaznacz: ${c.title}`, onclick: () => { U.sel[c.id] = new Set(full ? [] : c.items.map((x) => x.id)); redraw(`[data-all="${c.id}"]`); } }, full, n > 0),
        h('button', { class: 'clean-open', 'aria-expanded': String(!!U.open[c.id]), onclick: () => { U.open[c.id] = !U.open[c.id]; renderClean(); } },
          h('span', { class: 'set-ic', html: dIcon(c.icon, 20, 1.5) }), h('span', { class: 'who-txt' }, h('b', null, c.title), c.sub ? h('small', null, c.sub) : null),
          h('span', { class: 'clean-n' + (n ? ' on' : '') }, n ? `${n} z ${c.items.length}` : c.items.length), h('span', { class: 'clean-chev' + (U.open[c.id] ? ' on' : ''), html: dIcon('chevron', 16, 2) }))),
      U.open[c.id] ? h('div', { class: 'clean-rows' }, c.items.map((x) => h('label', { class: 'clean-row' }, box({ 'data-row': x.id, onclick: (e) => toggle(c, x.id, e.shiftKey) }, Z.has(x.id)), h('b', null, x.name), h('small', null, extra(c, x))))) : null);
  };
  home.replaceChildren(h('div', { class: 'home-inner clean' }, ...[
    h('div', { class: 'clean-top' }, h('div', { class: 'setup-txt' }, h('h1', null, 'Usuwanie danych'), h('p', null, 'Zaznacz pojedyncze pozycje, całe grupy albo wszystko. Rozwiń grupę, żeby wybrać kilka.')),
      h('button', { class: 'btn', onclick: () => saveSheet() }, ic('save', 16), 'Najpierw zapisz kopię')),
    !U.list ? h('p', { class: 'empty' }, 'Liczę dane…') : !total ? h('p', { class: 'empty' }, 'Nie ma tu żadnych wprowadzonych danych. Dane szkoły i ustawienia zostają.') : null,
    total ? h('label', { class: 'clean-cat clean-everything' }, box({ id: 'clean-all', onclick: () => { cats.forEach((c) => { U.sel[c.id] = new Set(all ? [] : c.items.map((x) => x.id)); }); redraw('#clean-all'); } }, all, picked > 0), h('span', { class: 'who-txt' }, h('b', null, 'Wszystkie wprowadzone dane'), h('small', null, 'Dane szkoły, ustawienia i konta AI zostają.'))) : null,
    ...cats.map(cat),
    total ? h('p', { class: 'note dim' }, 'Nie obejmuje plików Word i PDF, zapisanych wcześniej na dysku.') : null,
    total ? h('div', { class: 'clean-foot' }, h('b', null, picked ? `Zaznaczono ${picked} z ${total}` : 'Nic nie jest zaznaczone'), h('button', { class: 'btn danger', id: 'clean-run', disabled: !picked, onclick: () => confirmClean(all) }, ic('trash', 17), all ? 'Usuń wszystko' : 'Usuń zaznaczone')) : null
  ].filter(Boolean)));
  home.scrollTop = y;
}

async function confirmClean(all) {
  const sel = Object.fromEntries(Object.entries(U.sel).map(([k, v]) => [k, [...v]]));
  let P; try { P = await djin.data.preview(sel); } catch (e) { return toast(e.message, 'error', 8000); }
  const C = P.counts, rows = DANE_KAT.filter((c) => C[c.id]), total = ['uczniowie', 'dokumenty', 'oceny', 'pisma', 'szablony'].reduce((n, k) => n + (C[k] || 0), 0);
  const strict = all || C.uczniowie >= 5 || total >= 25; // dużo naraz: trzeba wpisać słowo
  const word = h('input', { class: 'inp', id: 'del-word', autocomplete: 'off' });
  const names = P.names.slice(0, 12).join(', ') + (P.names.length > 12 ? ` i ${P.names.length - 12} więcej` : '');
  sheet(all ? 'Usunąć wszystkie dane?' : 'Usunąć zaznaczone?', h('div', null,
    h('ul', { class: 'del-list' }, rows.map((c) => h('li', null, h('b', null, C[c.id]), ' ', mnoga(C[c.id], ...c.w)))),
    names ? h('p', { class: 'note' }, `Uczniowie: ${names}.`) : null,
    h('p', { class: 'note' }, 'Tego nie da się cofnąć. Te same dane znikną też z kopii automatycznych Djina.'),
    strict ? h('div', { class: 'field' }, h('label', { for: 'del-word' }, 'Wpisz USUŃ, żeby potwierdzić'), word) : null),
  [{ label: 'Anuluj' }, { label: 'Usuń na zawsze', danger: true, run: async () => {
    if (strict && word.value.trim().toLocaleUpperCase('pl') !== 'USUŃ') { toast('Wpisz słowo USUŃ, żeby potwierdzić.', 'error'); word.focus(); return false; }
    const r = await djin.data.remove(sel);
    U.sel = {}; U.last = {}; S.data = null; U.list = await djin.data.list();
    if (S.view === 'data') renderClean();
    if (r.failed.length) toast(`Usunięto dane, ale nie udało się skasować plików: ${r.failed.slice(0, 3).join(', ')}. Zamknij je w innym programie i spróbuj ponownie.`, 'error', 9000);
    else if (r.unread) toast(`Usunięto. ${ile(r.unread, ['uszkodzonej kopii', 'uszkodzonych kopii', 'uszkodzonych kopii'])} nie dało się sprawdzić – usuń je w grupie „Kopie automatyczne”.`, 'error', 9000);
    else toast('Usunięto');
    return true;
  } }]);
  if (strict) setTimeout(() => word.focus(), 120);
}

// ─────────── Zapisz ───────────
const pole = (label, oninput) => {
  const i = h('input', { class: 'inp', type: 'password', autocomplete: 'off', oninput });
  const eye = h('button', { class: 'pw-eye', type: 'button', title: 'Pokaż albo ukryj hasło', onclick: () => { i.type = i.type === 'password' ? 'text' : 'password'; }, html: dIcon('eye', 18, 1.5) });
  return { i, el: h('div', { class: 'field' }, h('label', null, label), h('div', { class: 'pw' }, i, eye)) };
};

function saveSheet() {
  const msg = h('p', { class: 'note', id: 'pw-msg' }, 'Co najmniej 14 znaków – na przykład kilka przypadkowych słów z cyframi.');
  const code = h('div');
  const check = () => { const r = SKARBIEC.passwordStrength(a.i.value); msg.className = 'note' + (!a.i.value ? '' : r.ok ? ' ok' : ' err'); msg.textContent = a.i.value ? r.reason : 'Co najmniej 14 znaków.'; return r; };
  const a = pole('Hasło do pliku', () => { code.replaceChildren(); check(); }), b = pole('Powtórz hasło');
  const known = h('input', { type: 'checkbox', id: 'pw-known' });
  const gen = h('button', { class: 'btn', type: 'button', id: 'pw-gen', onclick: () => {
    const pw = SKARBIEC.generatePassword(); a.i.value = b.i.value = pw; a.i.type = b.i.type = 'text'; check();
    code.replaceChildren(h('p', { class: 'note' }, 'Przepisz je albo zapisz w menedżerze haseł:'), h('code', { class: 'pw-code' }, pw));
  } }, ic('sparkles', 15), 'Wygeneruj silne hasło');
  sheet('Zapisz dane do pliku', h('div', null,
    h('p', { class: 'note' }, 'Djin zapisuje pracę sam. Ten zaszyfrowany plik to kopia – do przechowania albo przeniesienia na inne urządzenie. Są w nim uczniowie, dokumenty, oceny, skany i szablony, bez kont i kluczy AI.'),
    a.el, b.el, msg, gen, code,
    h('label', { class: 'check', style: { marginTop: '14px' } }, known, 'Hasło mam zapisane. Bez niego nikt nie odczyta pliku.')),
  [{ label: 'Anuluj' }, { label: 'Zapisz plik', primary: true, busy: 'Szyfruję…', run: async () => {
    if (!check().ok) { toast('Hasło jest za słabe.', 'error'); return false; }
    if (a.i.value !== b.i.value) { toast('Hasła się różnią.', 'error'); return false; }
    if (!known.checked) { toast('Potwierdź, że masz zapisane hasło.', 'error'); return false; }
    const r = await djin.vault.export(a.i.value); if (!r) return false;
    a.i.value = b.i.value = '';
    sheet('Zapisano', h('div', null, h('p', null, h('b', null, r.name)), h('p', { class: 'note' }, `${ile(r.uczniowie, ['uczeń', 'uczniów', 'uczniów'])} · ${r.size > 1048576 ? (r.size / 1048576).toFixed(1).replace('.', ',') + ' MB' : Math.max(1, Math.round(r.size / 1024)) + ' KB'}`),
      h('p', { class: 'note' }, 'Na drugim urządzeniu wybierz „Odczytaj”. Hasło przekaż inną drogą niż plik.')));
    return true;
  } }]);
  setTimeout(() => a.i.focus(), 120);
}

// ─────────── Odczytaj ───────────
async function loadSheet() {
  let f; try { f = await djin.vault.pick(); } catch (e) { return toast(e.message, 'error', 8000); }
  if (f) passwordSheet(f);
}
function passwordSheet(f) {
  const p = pole('Hasło do pliku'); let dalej = false;
  p.i.addEventListener('keydown', (e) => { if (e.key === 'Enter') document.querySelector('.sheet-ov:last-child .btn.gold').click(); });
  sheet('Odczytaj dane z pliku', h('div', null, h('p', null, h('b', null, f.name)), p.el, h('p', { class: 'note' }, 'Nic się jeszcze nie wczyta. Najpierw wybierzesz, co i których uczniów przenieść.')),
    [{ label: 'Anuluj' }, { label: 'Dalej', primary: true, busy: 'Otwieram…', run: async () => { const C = await djin.vault.open(f.token, p.i.value); p.i.value = ''; dalej = true; pickSheet(f, C); } }], '', () => { if (!dalej) djin.vault.cancel(f.token); }); // zamknięcie okna usuwa odczytany plik z pamięci
  setTimeout(() => p.i.focus(), 120);
}

function pickSheet(f, C) {
  const P = { cats: new Set(C.cats.filter((c) => c.on).map((c) => c.id)), people: new Set(C.people.map((x) => x.id)), mine: false };
  const body = h('div', { class: 'pick-grid' });
  const count = (c) => (c.person ? C.people.filter((x) => P.people.has(x.id)).reduce((n, x) => n + x.counts[c.id], 0) : c.count);
  const draw = () => {
    const y = (body.querySelector('.pick-people') || {}).scrollTop || 0, all = P.people.size === C.people.length;
    const conflicts = C.people.filter((x) => P.people.has(x.id)).reduce((n, x) => n + x.conflicts, 0);
    const chk = (set, id, attrs) => { const e = h('input', { type: 'checkbox', ...attrs, onchange: () => { if (e.checked) set.add(id); else set.delete(id); draw(); } }); e.checked = set.has(id); return e; };
    body.replaceChildren(...[
      h('section', null, h('h3', null, 'Co wczytać?'), C.cats.map((c) => h('label', { class: 'pick-row' }, chk(P.cats, c.id, { 'data-cat': c.id }), h('span', { class: 'who-txt' }, h('b', null, c.label), c.sub ? h('small', null, c.sub) : null), c.id === 'ustawienia' ? null : h('span', { class: 'clean-n' }, count(c))))),
      C.people.length ? h('section', null, h('div', { class: 'pick-head' }, h('h3', null, `Których uczniów? (${P.people.size} z ${C.people.length})`), h('button', { class: 'btn plain', id: 'pick-all', onclick: () => { P.people = new Set(all ? [] : C.people.map((x) => x.id)); draw(); } }, all ? 'Odznacz' : 'Wszyscy')),
        h('div', { class: 'pick-people' }, C.people.map((x) => h('label', { class: 'pick-row' }, chk(P.people, x.id, { 'data-pick': x.name }), h('span', { class: 'who-txt' }, h('b', null, x.name), x.klasa ? h('small', null, `klasa ${x.klasa}`) : null), h('span', { class: 'who-tag' + (x.match ? ' on' : '') }, x.match ? 'uzupełni kartę' : 'nowy uczeń'))))) : null,
      conflicts ? h('section', { class: 'pick-wide' }, h('p', { class: 'note' }, `${ile(conflicts, ['dokument jest', 'dokumenty są', 'dokumentów jest'])} w obu miejscach w różnych wersjach:`), h('div', { class: 'seg' }, [[false, 'Weź nowsze'], [true, 'Zostaw moje']].map(([v, l]) => h('button', { class: 'seg-btn' + (P.mine === v ? ' on' : ''), onclick: () => { P.mine = v; draw(); } }, l)))) : null
    ].filter(Boolean));
    const pp = body.querySelector('.pick-people'); if (pp) pp.scrollTop = y;
  };
  draw();
  sheet('Wybierz, co wczytać', body, [{ label: 'Anuluj' }, { label: 'Wczytaj', primary: true, busy: 'Wczytuję…', run: async () => {
    const personal = C.cats.filter((c) => c.person).map((c) => c.id);
    if (!P.cats.size || ([...P.cats].every((id) => personal.includes(id)) && !P.people.size)) { toast('Zaznacz dane i co najmniej jednego ucznia.', 'error'); return false; }
    const r = await djin.vault.apply(f.token, { cats: [...P.cats], people: [...P.people], mine: P.mine });
    const W = [['nowi', ['nowy uczeń', 'nowych uczniów', 'nowych uczniów']], ['uzupelnieni', ['uczeń, który już tu był', 'uczniów, którzy już tu byli', 'uczniów, którzy już tu byli']], ['dokumenty', DANE_KAT[1].w], ['oceny', DANE_KAT[2].w], ['pisma', DANE_KAT[3].w], ['skany', DANE_KAT[4].w], ['szablony', DANE_KAT[5].w]].filter(([k]) => r[k]);
    sheet('Wczytano dane', h('div', null, h('ul', { class: 'del-list' }, W.map(([k, w]) => h('li', null, h('b', null, r[k]), ' ', mnoga(r[k], ...w))), r.ustawienia ? h('li', null, 'dane szkoły i ustawienia ocen') : null),
      r.zostaly ? h('p', { class: 'note' }, `W ${ile(r.zostaly, ['przypadku', 'przypadkach', 'przypadkach'])} została wersja, która już tu była.`) : null));
    if (role()) await showHome(); else renderRole();
    return true;
  } }], 'wide', () => djin.vault.cancel(f.token));
}
