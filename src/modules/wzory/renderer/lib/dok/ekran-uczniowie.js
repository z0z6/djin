'use strict';
/* global UI, icon, api, state, go, render, rerender, errToast, toolbar, loadState, OCR, Layout, DOK, IPET */
// Uczniowie z dokumentów: wrzucasz wiele plików naraz (orzeczenia, opinie, IPET-y, oceny, wykazy klas – Word, PDF,
// skany, zdjęcia, Excel), a Djin odczytuje imię i nazwisko, datę urodzenia, klasę i rodzaj niepełnosprawności, łączy
// pliki tego samego ucznia i pokazuje jedną tabelę do sprawdzenia. Wszystko na tym urządzeniu, bez AI.

const TEXT_EXT = /\.(docx|docm|dotx|doc|dot|odt|ott|rtf|txt|html?|xlsx|csv|tsv|xml|xls)$/i;
const SCAN_EXT = /\.(jpe?g|png|webp|bmp|gif|tiff?|pdf|heic)$/i;
const ANY_ACCEPT = '.docx,.docm,.dotx,.doc,.dot,.odt,.ott,.rtf,.txt,.html,.htm,.xlsx,.csv,.xml,image/*,application/pdf';
const isTextFile = (f) => TEXT_EXT.test(f.name);
const bytesOf = async (f) => new Uint8Array(await f.arrayBuffer());
const b64File = (im) => { const bin = atob(im.data); const a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new File([a], im.name, { type: im.mime }); };
const isMobile = () => document.body.classList.contains('mobile');
const plural = (n, a, b, c) => (n === 1 ? a : n % 10 >= 2 && n % 10 <= 4 && !(n % 100 >= 12 && n % 100 <= 14) ? b : c);
const formField = (label, el, style) => UI.h('div', { class: 'field', style: style || {} }, UI.h('label', null, label), el);
const inputEl = (attrs, value) => { const i = UI.h('input', attrs); i.value = value == null ? '' : value; return i; };

// pliki z upuszczenia (także całe foldery)
async function filesFromDrop(dt) {
  const entries = [...(dt.items || [])].map((i) => (i.webkitGetAsEntry ? i.webkitGetAsEntry() : null)).filter(Boolean);
  if (!entries.some((e) => e.isDirectory)) return [...dt.files];
  const out = [];
  const walk = async (e, depth) => {
    if (out.length > 500 || depth > 6) return;
    if (e.isFile) { out.push(await new Promise((res, rej) => e.file(res, rej))); return; }
    const rd = e.createReader(); let part;
    do { part = await new Promise((res, rej) => rd.readEntries(res, rej)); for (const x of part) await walk(x, depth + 1); } while (part.length);
  };
  for (const e of entries) await walk(e, 0);
  return out;
}
function dropArea(el, onFiles) {
  el.addEventListener('dragover', (e) => { e.preventDefault(); el.classList.add('over'); });
  el.addEventListener('dragleave', () => el.classList.remove('over'));
  el.addEventListener('drop', async (e) => { e.preventDefault(); el.classList.remove('over'); try { onFiles(await filesFromDrop(e.dataTransfer)); } catch (er) { errToast(er); } });
  return el;
}
function pickFiles(onFiles, attrs = {}) {
  const inp = UI.h('input', { type: 'file', accept: ANY_ACCEPT, multiple: true, style: { display: 'none' }, ...attrs });
  inp.addEventListener('change', () => { onFiles([...inp.files]); inp.remove(); });
  document.body.append(inp); inp.click();
}

const KIND_SHORT = { NI_LEKKI: 'NI lekka', NI_UMIARKOWANY: 'NI umiarkowana', NI_ZNACZNY: 'NI znaczna', NI_GLEBOKI: 'NI głęboka', AUTYZM: 'autyzm', ASPERGER: 'zespół Aspergera', DOWN: 'zespół Downa', SPRZEZONE: 'sprzężone', RUCHOWA: 'ruchowa', AFAZJA: 'afazja', SLABOWIDZACY: 'wzrok', SLABOSLYSZACY: 'słuch', EPILEPSJA: 'padaczka' };
const newIntake = () => ({ files: [], rows: null, running: false });
let intakeSeq = 0;
const intakeDraw = () => { if (state.view === 'people') rerender(); };
const knownNames = () => state.pool.map((s) => ({ firstName: s.personal.imie, lastName: s.personal.nazwisko, gender: s.personal.plec === 'K' ? 'k' : 'm' })).filter((p) => p.lastName);

async function intakeAdd(files) {
  const S = state.intake || (state.intake = newIntake());
  const list = files.filter((f) => !/^(~\$|\.)/.test(f.name) && (TEXT_EXT.test(f.name) || SCAN_EXT.test(f.name) || /^image\//.test(f.type)));
  const skipped = files.length - list.length;
  if (skipped) UI.toast(`Pominięto ${skipped} ${plural(skipped, 'plik', 'pliki', 'plików')} innego rodzaju.`, 'info', 4000);
  for (const f of list) if (!S.files.some((x) => x.name === f.name && x.size === f.size)) S.files.push({ id: ++intakeSeq, name: f.name, size: f.size, file: f, status: 'wait', msg: '', people: [], scans: [] });
  intakeDraw();
  if (!S.running) await intakeRun(S);
}

// jeden plik: Word, LibreOffice, RTF i listy czytane wprost; skany, zdjęcia i PDF-y – OCR; obrazy wklejone do Worda też
async function intakeRead(x, onProgress) {
  const { readers: READ, uczniowie: UCZ, lista: LISTA } = DOK;
  const extract = (blocks, confidence) => { const text = READ.textOf(blocks); const r = UCZ.extractPeople({ rows: READ.rowsOf(blocks), text, fileName: x.name, known: knownNames(), confidence: confidence == null ? 1 : confidence < 55 ? 0.6 : confidence < 75 ? 0.85 : 1 }); return { ...r, text, list: r.people.length > 1, scans: [] }; };
  const scanned = async (files, before, kind) => {
    const blocks = [...before]; let conf = 0; const scans = [];
    for (const f of files) { const r = await Layout.readFile(f, { onProgress }); blocks.push(...r.blocks); conf += r.confidence; if (r.confidence < 99) for (const c of r.pages) if (scans.length < 20) scans.push(OCR.toJpeg(c, 1800, 0.82).split(',')[1]); }
    return { ...extract(blocks, conf / Math.max(1, files.length)), kind, scans };
  };
  if (!isTextFile(x.file)) return scanned([x.file], [], 'skan');
  const data = await bytesOf(x.file);
  if (READ.isSheet(x.name)) return { type: 'inny', kind: 'lista', list: true, text: '', scans: [], people: (await LISTA.parsePeopleFile(data)).map(UCZ.fromList) };
  const r = await READ.readDocument(x.name, data); const out = { ...extract(r.blocks), kind: r.kind };
  const p = out.people[0];
  // skan wklejony do Worda: za mało tekstu albo brak danych – czytamy obrazy
  if ((r.images || []).length && (out.text.trim().length < 300 || !p || !p.fields.name.value.lastName)) return scanned(r.images.map(b64File), r.blocks, r.kind);
  return out;
}

async function intakeRun(S) {
  S.running = true;
  for (let x = S.files.find((f) => f.status === 'wait'); x; x = S.files.find((f) => f.status === 'wait')) {
    x.status = 'work'; intakeDraw();
    try {
      const r = await intakeRead(x, (p) => { x.progress = p; const b = document.querySelector(`[data-bar="${x.id}"]`); if (b) b.style.width = `${Math.round(p * 100)}%`; });
      Object.assign(x, r, { file: null });
      const named = r.people.some((p) => p.fields.name.value.lastName);
      x.status = r.people.length ? 'ok' : 'empty';
      x.msg = !r.people.length ? 'nie znalazłem danych ucznia' : r.list ? `lista: ${r.people.length} ${plural(r.people.length, 'uczeń', 'uczniów', 'uczniów')}` : named ? '' : 'brak nazwiska – wpisz je w tabeli';
    } catch (e) { x.status = 'error'; x.msg = e.message || String(e); }
    intakeDraw();
  }
  S.running = false;
  intakeGroup(S);
}

function intakeGroup(S) {
  const items = S.files.flatMap((x) => x.people.map((person) => ({ file: x.id, type: x.type, person })));
  const kept = new Map((S.rows || []).filter((r) => r.touched).map((r) => [r.files.join(), r])); // poprawione ręcznie wiersze zostają
  const known = state.pool.map((s) => ({ key: s.key, personal: s.personal }));
  const rows = DOK.uczniowie.groupPeople(items, known);
  const old = S.rows || [];
  S.rows = rows.map((r) => {
    const k = kept.get(r.files.join()); if (k && old.filter((q) => q.files.join() === r.files.join()).length === 1) return k;
    const f = r.fields, n = f.name.value;
    return { ...r, on: !!(n.lastName && n.firstName), overwrite: false, v: { firstName: n.firstName, lastName: n.lastName, birthDate: f.birthDate.value, klasa: f.klasa.value, codes: [...f.kind.value] } };
  });
  intakeDraw();
}

const FILE_KIND = { docx: 'Word', doc: 'Word 97–2003', odt: 'LibreOffice', rtf: 'RTF', txt: 'tekst', html: 'HTML', lista: 'lista', skan: 'skan / PDF' };

function viewPeople() {
  const { h, iconEl, spinner } = UI;
  const S = state.intake || (state.intake = newIntake());
  const empty = !S.files.length;
  const dz = dropArea(h('div', { class: 'dropzone' + (empty ? '' : ' slim'), onclick: () => pickFiles(intakeAdd) },
    empty ? h('div', { class: 'dz-ic', html: icon('people', 30) }) : null,
    h('h2', null, empty ? (isMobile() ? 'Dodaj dokumenty uczniów' : 'Upuść tutaj dokumenty uczniów') : 'Dorzuć kolejne pliki'),
    empty ? h('p', { class: 'muted' }, 'Orzeczenia, opinie, IPET-y, oceny, wykazy klas – wiele plików naraz: Word (.docx, .doc), LibreOffice, PDF, skany, zdjęcia, Excel. Djin odczyta imię i nazwisko, datę urodzenia, klasę i rodzaj niepełnosprawności.') : null,
    h('div', { class: 'dz-actions' },
      h('button', { class: 'btn primary', onclick: (e) => { e.stopPropagation(); pickFiles(intakeAdd); } }, iconEl('upload', 15), 'Wybierz pliki'),
      isMobile() ? h('button', { class: 'btn', onclick: (e) => { e.stopPropagation(); pickFiles(intakeAdd, { accept: 'image/*', capture: 'environment', multiple: null }); } }, iconEl('camera', 15), 'Zrób zdjęcie')
        : h('button', { class: 'btn', onclick: (e) => { e.stopPropagation(); pickFiles(intakeAdd, { webkitdirectory: true }); } }, iconEl('folder', 15), 'Wybierz folder'))), intakeAdd);

  const stat = (x, i) => h('div', { class: 'in-file st-' + x.status, title: x.msg || x.name },
    h('span', { class: 'in-ic' }, x.status === 'work' ? spinner(14) : iconEl(x.status === 'ok' ? 'checkCircle' : x.status === 'wait' ? 'clock' : x.status === 'empty' ? 'info' : 'warn', 15)),
    h('span', { class: 'in-name' }, x.name, x.msg ? h('small', null, x.msg) : x.kind ? h('small', null, [FILE_KIND[x.kind] || x.kind, DOK.uczniowie.DOC_TYPES[x.type]].filter(Boolean).join(' · ')) : x.status === 'work' ? h('span', { class: 'progress' }, h('span', { 'data-bar': x.id, style: { width: `${Math.round((x.progress || 0) * 100)}%` } })) : null),
    h('button', { class: 'icon-btn', title: 'Usuń z listy', disabled: x.status === 'work', onclick: () => { S.files.splice(i, 1); if (S.running) intakeDraw(); else intakeGroup(S); }, html: icon('x', 12) }));

  const rows = S.rows || [];
  const chosen = rows.filter((r) => r.on);
  const level = (f, val) => (!val || (Array.isArray(val) && !val.length) ? 'miss' : f && f.conf < 0.7 ? 'low' : 'ok');
  const tip = (f) => [f.note, f.quote ? `W dokumencie: „${f.quote}”` : ''].filter(Boolean).join('\n');
  const rowEl = (r) => {
    const F = r.fields, V = r.v; const ex = r.existingKey && state.pool.find((s) => s.key === r.existingKey);
    const cell = (k, val, el) => { const f = F[k]; el.classList.add('in-c', r.touched && r.touched[k] ? 'ok' : level(f, val)); if (tip(f)) el.title = tip(f); return el; };
    const touch = (k, el) => { (r.touched = r.touched || {})[k] = true; if (el) { el.classList.remove('low', 'miss'); el.classList.add('ok'); } };
    const inp = (k, key, attrs) => cell(key, key === 'name' ? V.lastName : V[k], inputEl({ class: 'input', ...attrs, oninput: (e) => { V[k] = e.target.value; touch(key, e.target); }, onchange: () => { if (key === 'name' && !r.on && V.firstName && V.lastName) { r.on = true; intakeDraw(); } } }, V[k]));
    const notes = Object.entries(F).filter(([k, f]) => f.note && !(r.touched && r.touched[k])).map(([, f]) => f.note);
    const td = (label, ...kids) => h('td', { 'data-l': label }, ...kids);
    return [h('tr', { class: r.on ? '' : 'off' },
      h('td', { class: 'in-on' }, h('input', { type: 'checkbox', checked: r.on, title: 'Dodaj ucznia', onchange: (e) => { r.on = e.target.checked; intakeDraw(); } })),
      td('Imię', inp('firstName', 'name', { placeholder: 'imię' })), td('Nazwisko', inp('lastName', 'name', { placeholder: 'nazwisko' })),
      td('Data urodzenia', inp('birthDate', 'birthDate', { type: 'date' })),
      td('Klasa', inp('klasa', 'klasa', { placeholder: 'klasa' })),
      td('Rodzaj niepełnosprawności', cell('kind', V.codes, h('button', { class: 'input in-kind', onclick: () => intakeKindSheet(r, touch) }, V.codes.length ? V.codes.map((c) => KIND_SHORT[c] || c).join(', ') : '— wybierz —'))),
      h('td', { class: 'in-src' }, ex ? h('span', { class: 'chip blue', title: `Ten uczeń jest już w Djinie (${ex.source}) – puste pola zostaną uzupełnione, a dokumenty dołączone` }, 'już jest') : h('span', { class: 'chip green' }, 'nowy'),
        h('button', { class: 'btn plain sm', onclick: () => intakeDetails(S, r) }, iconEl('eye', 13), `${r.files.length} ${plural(r.files.length, 'plik', 'pliki', 'plików')}`))),
    notes.length ? h('tr', { class: 'in-note' }, h('td', { class: 'in-on' }), h('td', { colspan: 6 }, iconEl('warn', 12), ' ', [...new Set(notes)].join(' · '))) : null];
  };
  const done = S.files.filter((x) => !['wait', 'work'].includes(x.status)).length;

  return h('div', null,
    toolbar('Uczniowie z dokumentów', S.files.length ? h('button', { class: 'btn', disabled: S.running, onclick: () => { state.intake = newIntake(); render(); } }, 'Wyczyść') : null),
    h('div', { class: 'page wide' },
      dz,
      S.files.length ? h('div', { class: 'in-files' }, S.files.map(stat)) : null,
      S.running ? h('p', { class: 'muted small in-run' }, `Odczytano ${done} z ${S.files.length}. Skan trwa kilka sekund na stronę; pliki nie opuszczają tego urządzenia.`) : null,
      rows.length ? h('div', { class: 'card in-card' }, h('table', { class: 'tbl intake' },
        h('thead', null, h('tr', null, h('th', null, h('input', { type: 'checkbox', checked: chosen.length === rows.length, onchange: (e) => { rows.forEach((r) => { r.on = e.target.checked && !!(r.v.firstName && r.v.lastName); }); intakeDraw(); } })), ['Imię', 'Nazwisko', 'Data urodzenia', 'Klasa', 'Rodzaj niepełnosprawności', 'Źródło'].map((t) => h('th', null, t)))),
        h('tbody', null, rows.map(rowEl)))) : null,
      rows.length ? h('p', { class: 'muted small in-legend' }, h('i', { class: 'low' }), 'sprawdź – odczyt niepewny', h('i', { class: 'miss' }), 'nie znaleziono w dokumencie. Podgląd plików i pozostałe dane (PESEL, rodzice, numer orzeczenia) – w kolumnie „Źródło”.') : null,
      rows.length ? h('div', { class: 'action-bar' },
        h('div', { class: 'muted small', style: { flex: 1 } }, iconEl('info', 13), ' Uczniowie trafią do Asystenta IPET (razem z dokumentami) i do kartotek KSzOF. Zapis nie uruchamia AI.'),
        h('button', { class: 'btn primary lg', id: 'intake-save', disabled: S.running || !chosen.length, onclick: (e) => UI.busy(e.currentTarget, () => intakeSave(S), 'Zapisuję…') }, iconEl('check', 16), `Zapisz ${chosen.length} ${plural(chosen.length, 'ucznia', 'uczniów', 'uczniów')}`)) : null,
      empty ? h('div', { class: 'in-steps' },
        intakeStep('1', 'upload', 'Wrzuć pliki', 'Takie, jakie masz. Kilka dokumentów jednego ucznia połączy się w jeden wiersz.'),
        intakeStep('2', 'eye', 'Sprawdź tabelę', 'Niepewne i brakujące dane są podświetlone. Zobaczysz też fragment dokumentu, z którego pochodzą.'),
        intakeStep('3', 'check', 'Zapisz', 'Uczniowie będą dostępni w całym Djinie: w IPET, ocenach KSzOF i we wzorach.')) : null));
}
function intakeStep(n, ic, title, text) { const { h } = UI; return h('div', { class: 'card in-step' }, h('div', { class: 'in-step-n' }, n), h('div', { class: 'in-step-ic', html: icon(ic, 20) }), h('h3', null, title), h('p', { class: 'muted small' }, text)); }

function intakeKindSheet(r, touch) {
  const { h } = UI; const set = new Set(r.v.codes); const names = IPET.orzeczenie.DISABILITIES;
  const list = Object.keys(names);
  UI.sheet({ title: 'Rodzaj niepełnosprawności', wide: true, subtitle: r.fields.kind.quote ? `W dokumencie: „${r.fields.kind.quote}”` : r.v.codes.length ? 'Ustalone z treści dokumentu.' : 'W dokumencie nie znalazłem rodzaju niepełnosprawności.',
    body: h('div', { class: 'in-codes' }, list.map((c) => h('label', { class: 'in-code' }, h('input', { type: 'checkbox', checked: set.has(c), onchange: (e) => { if (e.target.checked) set.add(c); else set.delete(c); } }), h('span', null, names[c])))),
    actions: [{ label: 'Anuluj' }, { label: 'Gotowe', kind: 'primary', onClick: () => { r.v.codes = list.filter((c) => set.has(c)); touch('kind'); intakeDraw(); } }] });
}

const EXTRA_LABEL = { pesel: 'PESEL', miejsceUrodzenia: 'Miejsce urodzenia', rodzice: 'Rodzice / opiekunowie', adres: 'Adres', szkola: 'Szkoła', nrOrzeczenia: 'Nr orzeczenia', dataOrzeczenia: 'Data orzeczenia', poradnia: 'Poradnia', okres: 'Okres orzeczenia', wychowawca: 'Wychowawca' };
function intakeDetails(S, r) {
  const { h, select } = UI; const F = r.fields; const fmtD = (s) => IPET.text.formatDate(s);
  const line = (label, f, val) => h('tr', null, h('td', null, h('b', null, label)), h('td', null, val || h('span', { class: 'muted' }, 'brak')), h('td', { class: 'muted small' }, f.quote ? `„${f.quote}”` : '—', f.note ? h('div', { class: 'in-warn' }, f.note) : null));
  let link = r.existingKey || '', over = !!r.overwrite; const ex = { ...r.extra };
  UI.sheet({ title: [r.v.firstName, r.v.lastName].filter(Boolean).join(' ') || 'Uczeń bez nazwiska', wide: true, subtitle: 'Skąd pochodzą odczytane dane',
    body: h('div', null,
      h('table', { class: 'tbl' }, h('tbody', null, line('Imię i nazwisko', F.name, `${F.name.value.firstName} ${F.name.value.lastName}`.trim()), line('Data urodzenia', F.birthDate, F.birthDate.value && fmtD(F.birthDate.value)), line('Klasa', F.klasa, F.klasa.value), line('Niepełnosprawność', F.kind, F.kind.value.map((c) => IPET.orzeczenie.DISABILITIES[c]).join(', ')))),
      F.name.others && F.name.others.length ? h('p', { class: 'muted small' }, `W dokumencie są też: ${F.name.others.join(', ')}.`) : null,
      h('div', { class: 'form-2 in-extra' }, Object.keys(EXTRA_LABEL).map((k) => formField(EXTRA_LABEL[k], inputEl({ class: 'input full', type: k === 'dataOrzeczenia' ? 'date' : 'text', oninput: (e) => { ex[k] = e.target.value; } }, ex[k])))),
      h('div', { class: 'form-2' },
        formField('Zapisz jako', select([{ value: '', label: '＋ nowy uczeń' }, ...state.pool.map((s) => ({ value: s.key, label: `${s.personal.nazwisko || ''} ${s.personal.imie || ''} · ${s.source}` }))], link, (v) => { link = v; }, { class: 'input full' })),
        formField('Gdy uczeń już jest', select([{ value: '', label: 'uzupełnij tylko puste pola' }, { value: '1', label: 'nadpisz dane z dokumentu' }], over ? '1' : '', (v) => { over = !!v; }, { class: 'input full' }))),
      r.files.map((id) => S.files.find((x) => x.id === id)).filter(Boolean).map((x) => h('details', { class: 'in-raw' }, h('summary', null, x.name), (x.scans || []).slice(0, 3).map((b) => h('img', { class: 'in-scan', src: `data:image/jpeg;base64,${b}`, alt: '' })), h('pre', { class: 'anon' }, x.text || '(lista uczniów)')))),
    actions: [{ label: 'Anuluj' }, { label: 'Gotowe', kind: 'primary', onClick: () => { r.existingKey = link; r.overwrite = over; r.extra = ex; (r.touched = r.touched || {}).link = true; intakeDraw(); } }] });
}

async function intakeSave(S) {
  const { h, iconEl } = UI; const rows = (S.rows || []).filter((r) => r.on);
  try {
    if (rows.some((r) => !r.v.firstName.trim() || !r.v.lastName.trim())) throw new Error('Uzupełnij imię i nazwisko w zaznaczonych wierszach.');
    const male = (n) => !/a$/i.test(n) || /^(kuba|barnaba|kosma|bonawentura|sasza|nikita|ilia|jarema)$/i.test(n);
    const list = rows.map((r) => {
      if (r.touched && r.touched.name && !r.extra.pesel) r.plec = male(r.v.firstName.trim()) ? 'M' : 'K';
      // wykazy z danymi wielu uczniów nie są dołączane do żadnego z nich
      return DOK.uczniowie.toStudent(r, r.files.map((id) => S.files.find((x) => x.id === id)).filter((x) => x && !x.list));
    });
    const r = await api.importStudents(list);
    state.intake = null; await loadState(); render();
    const n = r.added + r.updated; const first = state.pool.find((s) => s.key === r.keys[0]);
    let close = () => {};
    const next = (ic, title, text, fn) => h('button', { class: 'in-next', onclick: () => { close(); fn(); } }, h('span', { class: 'in-step-ic', html: icon(ic, 18) }), h('span', null, h('b', null, title), h('small', null, text)));
    const s = UI.sheet({ title: `Zapisano ${n} ${plural(n, 'ucznia', 'uczniów', 'uczniów')}`, subtitle: [r.added ? `nowych: ${r.added}` : '', r.updated ? `uzupełnionych: ${r.updated}` : ''].filter(Boolean).join(', '),
      body: h('div', { class: 'in-nexts' },
        next('person', 'IPET, WOPFU i inne dokumenty', 'Asystent IPET – wersje wzorcowe czekają przy każdym uczniu', () => api.openModule('ipet', { action: 'students' })),
        next('doc', 'Wypełnij swój szablon', 'dane uczniów wpiszą się same', () => { state.student = first || null; go('own'); }),
        next('book', 'Wypełnij wzór urzędowy', 'zawiadomienia, protokoły, informacje', () => { state.student = first || null; go('library'); }),
        h('p', { class: 'muted small' }, iconEl('info', 13), ' Na kafelkach wybierasz dokument, a potem ucznia z listy.')),
      actions: [{ label: 'Zamknij' }] });
    close = () => { if (s && s.close) s.close(); };
  } catch (e) { errToast(e); }
}
