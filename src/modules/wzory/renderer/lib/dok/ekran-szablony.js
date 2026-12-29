'use strict';
/* global UI, icon, api, state, go, render, errToast, toolbar, loadState, fullName, manualStudent, refreshDrafts, viewOwnFill, useOwnTemplate, Layout, DOK, dropArea, pickFiles, isTextFile, bytesOf, isMobile, plural, formField, inputEl, knownNames */
// Moje szablony: z dotychczasowego dokumentu szkoły (Word, skan, zdjęcie, PDF) powstaje szablon z polami.
// 1) viewOwnNew – wczytanie dokumentu (i opcjonalnie drugiego egzemplarza do porównania),
// 2) viewOwnEdit – poprawianie pól wprost na podglądzie dokumentu,
// 3) viewOwnDoc – wypełnianie: dane ucznia i szkoły wpisują się same. Wszystko na tym urządzeniu, bez AI.

const ownBytes = async (id) => Uint8Array.from(atob(await api.ownTemplateFile(id)), (c) => c.charCodeAt(0));
const ownB64 = (bytes) => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };
const ownKeep = (fn) => { const c = document.getElementById('content'); const y = c.scrollTop; const l = document.querySelector('.own-side .card'); const ly = l ? l.scrollTop : 0; fn(); c.scrollTop = y; const n = document.querySelector('.own-side .card'); if (n) n.scrollTop = ly; };
const ownArea = (attrs, value) => { const t = UI.h('textarea', attrs); t.value = value == null ? '' : value; return t; };
// kartka z podglądem (treść z DOCX.toHtml – tekst jest tam już zabezpieczony)
const ownSheetEl = (r) => UI.h('div', { class: 'own-view' + (r.landscape ? ' landscape' : ''), style: { fontFamily: r.fontCss }, html: r.body });
const ownMarkLeaks = (E, leaks) => { const all = ownParas(E); E.leaks = {}; for (const l of leaks) { const key = l.text.replace(/\s+/g, ''); const p = all.find((q) => !q.removed && q.segs.map((s) => s.t || '').join('').replace(/\s+/g, '').slice(0, 60) === key.slice(0, 60)) || all.find((q) => q.i === l.i); if (p) E.leaks[p.i] = l.what; } };

const ownNewState = () => ({ main: null, others: [], busy: null });
function openOwnNew(file) { state.ownNew = ownNewState(); if (file) state.ownNew.main = file; return go('ownNew'); }

// plik → { name, data } albo { name, blocks } (skan po OCR; nieczytelne odręczne wpisy zamieniają się w kropki)
async function ownRead(f, onProgress) {
  if (isTextFile(f)) return { name: f.name, data: await bytesOf(f) };
  const r = await Layout.readFile(f, { onProgress, blankLow: true });
  if (!r.blocks.length) throw new Error(`${f.name}: nie widzę tekstu na obrazie. Zrób wyraźniejsze zdjęcie – całą kartkę, z góry, przy dobrym świetle.`);
  return { name: f.name, blocks: r.blocks, landscape: r.landscape, confidence: r.confidence };
}

function viewOwnNew() {
  const { h, iconEl, spinner } = UI;
  const S = state.ownNew || (state.ownNew = ownNewState());
  const ok = (f) => { if (/\.(xlsx|xls|csv)$/i.test(f.name)) { UI.toast('Arkusza Excela nie zamienię na szablon – zapisz go jako PDF albo Word.', 'error', 6000); return false; } return true; };
  const zone = (title, text, files, onFiles, multiple, ic) => dropArea(h('div', { class: 'dropzone own-zone' + (files.length ? ' has' : ''), onclick: () => pickFiles((fs) => onFiles(fs.filter(ok)), { multiple }) },
    h('div', { class: 'dz-ic', html: icon(files.length ? 'check' : ic, 28) }), h('h2', null, title), h('p', { class: 'muted' }, text),
    files.map((f, i) => h('div', { class: 'own-file' }, iconEl('doc', 14), h('span', null, f.name), h('button', { class: 'icon-btn', title: 'Usuń', onclick: (e) => { e.stopPropagation(); files.splice(i, 1); if (files === S.others) S.others = files; else S.main = null; render(); }, html: icon('x', 12) })))), (fs) => onFiles(fs.filter(ok)));
  const run = async () => {
    S.busy = 'Czytam dokument…'; render();
    try {
      const tick = (p) => { const b = document.getElementById('own-bar'); if (b) b.style.width = `${Math.round(p * 100)}%`; };
      const main = await ownRead(S.main, tick); const others = [];
      for (const f of S.others) { S.busy = `Porównuję z: ${f.name}`; render(); others.push(await ownRead(f, tick)); }
      const r = await DOK.szablony.analyze(main, others, knownNames());
      openOwnEdit({ ...r, confidence: main.confidence });
    } catch (e) { errToast(e); S.busy = null; render(); }
  };
  return h('div', null,
    toolbar('Nowy szablon z dokumentu', h('button', { class: 'btn', onclick: () => go('own') }, iconEl('chevronL', 13), 'Moje szablony')),
    h('div', { class: 'page' },
      S.busy ? h('div', { class: 'card', style: { display: 'flex', gap: '12px', alignItems: 'center' } }, spinner(20), h('div', { style: { flex: 1 } }, h('b', null, S.busy), h('div', { class: 'muted small' }, 'Odczyt działa na tym urządzeniu – dokument nie jest nigdzie wysyłany.'), h('div', { class: 'progress' }, h('div', { id: 'own-bar', style: { width: '0%' } })))) : [
        h('div', { class: 'own-zones' },
          zone('1. Dokument, z którego korzystasz', 'Word (.docx, .doc), LibreOffice, RTF, PDF, skan albo zdjęcie. Może być wypełniony – dane ucznia zamienią się na pola.', S.main ? [S.main] : [], (fs) => { if (fs[0]) { S.main = fs[0]; if (fs.length > 1) S.others.push(...fs.slice(1, 4)); render(); } }, true, 'doc'),
          zone('2. Drugi taki sam druk (opcjonalnie)', 'Ten sam dokument innego ucznia. Porównanie pokaże dokładnie, co jest stałe, a co się zmienia.', S.others, (fs) => { S.others = [...S.others, ...fs].slice(0, 4); render(); }, true, 'copy')),
        h('div', { class: 'action-bar' }, h('div', { class: 'muted small', style: { flex: 1 } }, iconEl('info', 13), ' Najwierniejszy szablon powstaje z pliku Word (.docx): zostają czcionki, tabele, logo i stopki. Ze skanu odtwarzam tekst, tabele i miejsca do wpisania.'),
          h('button', { class: 'btn primary lg', id: 'own-run', disabled: !S.main, onclick: run }, iconEl('wand', 16), 'Utwórz szablon'))]));
}

// ───────── edytor szablonu ─────────
function openOwnEdit(r) { state.ownEdit = { ...r, sel: null, leaks: {}, dirty: true }; state.ownNew = null; state.view = 'ownEdit'; render(); document.getElementById('content').scrollTop = 0; }
async function editOwn(t) { try { openOwnEdit(await DOK.szablony.open(t, await ownBytes(t.id))); } catch (e) { errToast(e); } }

const TYPE_LABEL = { text: 'krótki tekst', long: 'dłuższy opis', check: 'kratka', table: 'wiersze tabeli' };
const ownParas = (E) => { const out = []; const walk = (bs) => bs.forEach((b) => { if (b.k === 'p') out.push(b); else b.rows.forEach((r) => r.forEach((c) => walk(c.blocks))); }); E.parts.forEach((p) => walk(p.blocks)); return out; };
const ownTables = (E) => { const out = []; const walk = (bs) => bs.forEach((b) => { if (b.k === 't') { out.push(b); b.rows.forEach((r) => r.forEach((c) => walk(c.blocks))); } }); E.parts.forEach((p) => walk(p.blocks)); return out; };
const ownField = (E, id) => E.fields.find((f) => f.id === id);
function ownAddField(E, o) { const n = Math.max(0, ...E.fields.map((f) => Number(f.id.slice(1)) || 0)) + 1; const f = { id: 'f' + n, label: 'Pole', type: 'text', source: '', ...o }; E.fields.push(f); return f; }
// sąsiednie fragmenty stałego tekstu łączą się w jeden
function ownMerge(p) { const out = []; for (const s of p.segs) { const l = out[out.length - 1]; if (l && l.f == null && s.f == null && !l.edited && !s.edited) { l.t += s.t; l.n += s.n; } else if (s.f != null || s.n || s.t) out.push(s); } p.segs = out; }
function ownPrune(E) { const used = new Set(ownParas(E).flatMap((p) => p.segs.map((s) => s.f).filter(Boolean))); ownTables(E).forEach((t) => t.repeat && used.add(t.repeat)); E.fields = E.fields.filter((f) => used.has(f.id)); if (E.sel && !used.has(E.sel)) E.sel = null; }
// pole → stały tekst (z powrotem tekst z dokumentu)
function ownUnfield(E, id) {
  for (const p of ownParas(E)) { if (!p.segs.some((s) => s.f === id)) continue; p.segs = p.segs.map((s) => (s.f === id ? { t: s.o || '', n: s.n, edited: !s.o && s.n > 0 } : s)); p.removed = false; ownMerge(p); }
  ownPrune(E);
}
const ownNoNumber = (t) => t.replace(/^(?:[\s•*–—-]+|\(?(?:[IVX]{1,4}|\d{1,2}|[a-z])[.)]\s*)+(?=\S)/u, '').replace(/[:.\s]+$/, '').trim();
// podpowiedź nazwy pola: najbliższy wcześniejszy akapit ze stałym tekstem (etykieta albo nagłówek)
const paraHint = (E, p) => { const all = ownParas(E); for (let i = all.indexOf(p) - 1; i >= 0; i--) { if (all[i].segs.some((s) => s.f)) continue; const t = all[i].segs.map((s) => s.t || '').join('').trim(); if (t) return ownNoNumber(t).slice(0, 60); } return 'Pole'; };

function viewOwnEdit() {
  const { h, iconEl, segmented, select } = UI;
  const E = state.ownEdit;
  const redraw = () => ownKeep(render);
  const change = (fn) => { fn(); redraw(); };
  const pick = (id) => { E.sel = E.sel === id ? null : id; redraw(); };

  // ── dokument ──
  const segEl = (p, s, si) => {
    if (s.f) { const f = ownField(E, s.f) || { label: '?' }; return h('span', { class: `fchip t-${f.type}${E.sel === s.f ? ' on' : ''}${f.source ? ' auto' : ''}`, 'data-field': s.f, title: `${TYPE_LABEL[f.type] || ''}${f.source ? ' · wypełnia się samo' : ' · do wpisania'}${s.o ? `\nW dokumencie było: ${s.o.slice(0, 200)}` : ''}`, onclick: (e) => { e.stopPropagation(); pick(s.f); } }, f.type === 'check' ? '☐' : f.label); }
    return h('span', { 'data-p': p.i, 'data-s': si }, s.t);
  };
  const act = (title, ic, fn) => h('button', { class: 'pa', title, onclick: (e) => { e.stopPropagation(); fn(); }, html: icon(ic, 12) });
  const paraEl = (p, inRepeat) => {
    if (p.removed) return null;
    const text = p.segs.map((s) => s.t || '').join('');
    const whole = p.segs.length === 1 && p.segs[0].f;
    return h('div', { class: `op${p.align ? ' a-' + p.align : ''}${p.bold ? ' b' : ''}${E.leaks[p.i] ? ' leak' : ''}${!p.segs.length ? ' blank' : ''}`, style: { fontSize: `${Math.min(16, p.size)}pt` }, title: E.leaks[p.i] ? `Dane osobowe: ${E.leaks[p.i].join(', ')}` : null },
      p.segs.length ? p.segs.map((s, i) => segEl(p, s, i)) : '\u00a0',
      inRepeat ? null : h('span', { class: 'pacts' },
        !whole ? act('Cały akapit jako pole', 'edit', () => change(() => { const n = p.segs.reduce((a, s) => a + s.n, 0); const o = p.segs.map((s) => s.t || s.o || '').join(''); const f = ownAddField(E, { label: paraHint(E, p), type: o.length > 60 || !o ? 'long' : 'text' }); p.segs = [{ f: f.id, n, o }]; ownPrune(E); E.sel = f.id; })) : null,
        text ? act('Popraw stały tekst', 'doc', () => ownTextSheet(E, p, redraw)) : null,
        act('Usuń z szablonu', 'trash', () => change(() => { p.removed = true; p.segs = [{ t: '', n: p.segs.reduce((a, s) => a + s.n, 0), edited: true }]; ownPrune(E); }))));
  };
  const blockEl = (b, inRepeat) => {
    if (b.k === 'p') return paraEl(b, inRepeat);
    const simple = b.rows.length >= 2 && b.rows.every((r) => r.length === b.rows[0].length && r.every((c) => c.span === 1 && !c.merged)) && b.rows[0].length >= 2;
    const rep = !!b.repeat; const rows = rep ? b.rows.slice(0, 1) : b.rows;
    const saved = rep && E.id && b.rows.length <= 2; // w zapisanym szablonie zostaje jeden wiersz ze znacznikami
    return h('div', { class: 'ot-wrap' },
      simple && !saved ? h('div', { class: 'ot-bar' }, 'Wiersze tabeli: ', segmented([{ value: 'form', label: 'stałe, jak w druku' }, { value: 'rep', label: 'dowolna liczba' }], rep ? 'rep' : 'form', (v) => change(() => ownRepeat(E, b, v === 'rep')))) : null,
      h('table', { class: 'ot' }, h('tbody', null, rows.map((r) => h('tr', null, r.map((c) => (c.merged ? h('td', { class: 'merged' }) : h('td', { colspan: c.span > 1 ? c.span : null }, c.blocks.map((x) => blockEl(x, inRepeat))))))),
        rep ? h('tr', { class: 'ot-rep' + (E.sel === b.repeat ? ' on' : ''), onclick: () => pick(b.repeat) }, b.rows[0].map((c, i) => h('td', null, h('span', { class: 'fchip t-table' }, ((ownField(E, b.repeat) || {}).cols || [])[i] && ownField(E, b.repeat).cols[i].auto ? '1., 2., …' : 'wpis')))) : null)));
  };
  const paper = h('div', { class: 'own-paper', onmouseup: () => setTimeout(() => ownSelection(E, redraw), 0), ontouchend: () => setTimeout(() => ownSelection(E, redraw), 350) },
    E.parts.map((part) => h('div', { class: 'opart ' + part.part }, part.part !== 'body' ? h('div', { class: 'opart-l' }, part.part === 'header' ? 'nagłówek strony' : 'stopka strony') : null, part.blocks.map((b) => blockEl(b)))));

  // ── pola ──
  const srcSelect = (f) => { const groups = [...new Set(DOK.szablony.SOURCES.map((s) => s.group))]; const el = h('select', { class: 'input full', onchange: (e) => { f.source = e.target.value; redraw(); } }, h('option', { value: '' }, '— wpisuję ręcznie —'), groups.map((g) => h('optgroup', { label: g }, DOK.szablony.SOURCES.filter((s) => s.group === g).map((s) => h('option', { value: s.id }, s.label))))); el.value = f.source || ''; return el; };
  const fieldRow = (f) => {
    const on = E.sel === f.id;
    return h('div', { class: 'of' + (on ? ' on' : ''), 'data-of': f.id },
      h('div', { class: 'of-head', onclick: () => { pick(f.id); const el = document.querySelector(`[data-field="${f.id}"]`); if (el && E.sel) el.scrollIntoView({ block: 'center' }); } }, h('span', { class: `of-dot t-${f.type}${f.source ? ' auto' : ''}` }), h('span', { class: 'of-name' }, f.label), h('span', { class: 'muted small' }, f.source ? 'samo' : TYPE_LABEL[f.type])),
      on ? h('div', { class: 'of-body' },
        formField('Nazwa pola', inputEl({ class: 'input full', onchange: (e) => { f.label = e.target.value.trim() || f.label; redraw(); } }, f.label)),
        f.type === 'table' ? formField('Kolumny', h('div', { class: 'muted small' }, f.cols.map((c) => c.label + (c.auto ? ' (numer sam)' : '')).join(' · '))) : null,
        f.type === 'text' || f.type === 'long' ? [formField('Skąd wartość?', srcSelect(f)), formField('Rodzaj', segmented([{ value: 'text', label: 'krótki tekst' }, { value: 'long', label: 'dłuższy opis' }], f.type, (v) => { f.type = v; redraw(); }))] : null,
        f.inflected ? h('p', { class: 'muted small' }, 'W dokumencie to słowo było odmienione – przy wypełnianiu popraw końcówkę (np. „Jakuba Nowaka”).') : null,
        f.type !== 'table' ? h('button', { class: 'btn plain sm', onclick: () => change(() => ownUnfield(E, f.id)) }, iconEl('x', 12), 'To nie pole – przywróć stały tekst') : null) : null);
  };
  const auto = E.fields.filter((f) => f.source).length;
  const scopeSeg = segmented([{ value: 'participant', label: 'jednego ucznia' }, { value: 'group', label: 'klasy, zespołu' }], E.scope, (v) => { E.scope = v; });
  const save = async (force) => {
    try {
      const name = String(E.name || '').trim(); if (!name) throw new Error('Nadaj szablonowi nazwę.');
      const c = await DOK.szablony.compose({ buffer: E.buffer, ...ownPayload(E) });
      const leaks = DOK.szablony.leaks(c.pkg, E.person, state.pool);
      if (leaks.length && !force) { ownMarkLeaks(E, leaks); redraw(); ownLeaksSheet(leaks, () => save(true)); return; }
      if (!c.fields.length) throw new Error('Szablon nie ma żadnego pola do wypełnienia. Zaznacz w dokumencie tekst, który się zmienia.');
      await api.saveOwnTemplate({ id: E.id || undefined, kind: 'szablon', name, scope: E.scope, fields: c.fields, tables: c.tables, base64: ownB64(await DOK.docx.save(c.pkg, { template: true })) });
      UI.toast('Szablon gotowy', 'success', 2500); state.ownEdit = null; await loadState(); go('own');
    } catch (e) { errToast(e); }
  };
  return h('div', null,
    toolbar(E.id ? 'Popraw szablon' : 'Sprawdź szablon',
      h('button', { class: 'btn', onclick: () => UI.sheet({ title: 'Wyjść bez zapisywania?', body: h('p', null, 'Zmiany w szablonie przepadną.'), actions: [{ label: 'Zostań' }, { label: 'Wyjdź', kind: 'danger', onClick: () => { state.ownEdit = null; go('own'); } }] }) }, iconEl('x', 13), 'Anuluj'),
      h('button', { class: 'btn', onclick: async () => { try { ownPreviewSheet(await ownPreview(E)); } catch (e) { errToast(e); } } }, iconEl('eye', 14), 'Podgląd'),
      h('button', { class: 'btn primary', id: 'own-save', onclick: (e) => UI.busy(e.currentTarget, () => save(false), 'Zapisuję…') }, iconEl('check', 14), 'Zapisz szablon')),
    h('div', { class: 'page own-page' },
      E.confidence && E.confidence < 70 ? h('div', { class: 'note-box warn' }, iconEl('warn', 16), h('div', null, 'Skan jest słabo czytelny – sprawdź tekst uważnie. Ołówek przy akapicie pozwala poprawić pomyłki.')) : null,
      E.people > 1 ? h('div', { class: 'note-box warn' }, iconEl('warn', 16), h('div', null, 'W dokumencie są dane kilku uczniów. Upewnij się, że żadne nazwisko nie zostało w stałym tekście.')) : null,
      E.pictures ? h('div', { class: 'note-box' }, iconEl('photo', 16), h('div', null, `Dokument zawiera ${E.pictures} ${plural(E.pictures, 'obraz, który zostanie', 'obrazy, które zostaną', 'obrazów, które zostaną')} w szablonie (np. logo). Jeśli to zdjęcie albo podpis ucznia, usuń je najpierw w Wordzie.`)) : null,
      h('div', { class: 'own-grid' },
        h('div', null, h('p', { class: 'muted small own-help' }, h('span', { class: 'fchip auto' }, 'wypełni się samo'), h('span', { class: 'fchip' }, 'do wpisania'), isMobile() ? ' Dotknij pola, żeby je zmienić. Przytrzymaj i zaznacz tekst, żeby zrobić z niego pole.' : ' Kliknij pole, żeby je zmienić. Zaznacz myszką tekst, żeby zrobić z niego pole.'), paper),
        h('div', { class: 'own-side' }, h('div', { class: 'card' },
          formField('Nazwa szablonu', inputEl({ class: 'input full', id: 'own-name', oninput: (e) => { E.name = e.target.value; } }, E.name)),
          formField('Dokument dotyczy', scopeSeg),
          h('div', { class: 'of-title' }, `Pola (${E.fields.length})`, h('span', { class: 'muted small' }, ` ${auto} ${plural(auto, 'wypełni się samo', 'wypełnią się same', 'wypełni się samo')}`)),
          h('div', { class: 'of-list' }, E.fields.length ? E.fields.map(fieldRow) : h('p', { class: 'muted small' }, 'Brak pól. Zaznacz w dokumencie tekst, który się zmienia.')))))));
}

const ownPayload = (E) => ({ fields: E.fields, tables: ownTables(E).filter((t) => t.repeat).map((t) => ({ t: t.t, field: t.repeat, header: 1 })), edits: Object.fromEntries(ownParas(E).filter((p) => p.removed || p.segs.some((s) => s.f || s.edited)).map((p) => [p.i, p.removed ? { removed: true } : { segs: p.segs.map((s) => (s.f ? { f: s.f, n: s.n } : { t: s.t, n: s.n })) }])) });

// tabela o stałych wierszach ↔ tabela z dowolną liczbą wierszy
function ownRepeat(E, b, on) {
  const head = b.rows[0].map((c) => c.blocks.map((p) => (p.segs || []).map((s) => s.t || '').join('')).join(' ').trim());
  const cells = b.rows.slice(1).flatMap((r) => r.map((c, ci) => ({ r, c, ci })));
  if (on) {
    cells.forEach(({ c }) => c.blocks.forEach((p) => { if (p.k !== 'p') return; const o = p.segs.map((s) => s.t || s.o || '').join(''); p.removed = false; p.segs = p.text ? [{ t: o, n: p.text.length }] : []; }));
    ownPrune(E);
    const f = ownAddField(E, { label: head.find((x) => x && !/^l\.?\s?p/i.test(x)) || 'Tabela', type: 'table', cols: head.map((x) => ({ label: x, auto: /^l\.?\s?p\.?$/i.test(x) })) }); b.repeat = f.id; E.sel = f.id;
  } else {
    b.repeat = null; const lp = /^l\.?\s?p\.?$/i.test(head[0]) ? 1 : 0;
    cells.forEach(({ r, c, ci }) => { if (ci <= lp) return; const ps = c.blocks.filter((p) => p.k === 'p'); if (!ps.length) return; const row = r[lp].blocks.map((p) => p.text || '').join(' ').trim(); const f = ownAddField(E, { label: [row.slice(0, 50), head[ci]].filter(Boolean).join(' – ') }); ps.forEach((p, i) => { p.segs = [{ f: f.id, n: p.text.length, o: p.text }]; p.removed = i > 0; }); });
    ownPrune(E);
  }
}

// zaznaczenie tekstu na podglądzie → przycisk „Zrób pole”
function ownSelection(E, redraw) {
  document.querySelectorAll('.own-float').forEach((x) => x.remove());
  const sel = window.getSelection(); if (!sel || sel.isCollapsed || !sel.rangeCount) return;
  const rg = sel.getRangeAt(0); const span = rg.startContainer.parentElement && rg.startContainer.parentElement.closest('[data-p]');
  if (!span) return;
  const same = rg.endContainer.parentElement && rg.endContainer.parentElement.closest('[data-p]') === span;
  const p = ownParas(E).find((x) => x.i === Number(span.dataset.p)); const s = p && p.segs[Number(span.dataset.s)];
  if (!s || s.t == null) return;
  let a = rg.startOffset, z = same ? rg.endOffset : s.t.length;
  while (a < z && /\s/.test(s.t[a])) a++; while (z > a && /\s/.test(s.t[z - 1])) z--;
  if (z <= a) return;
  const box = rg.getBoundingClientRect();
  const btn = UI.h('button', { class: 'btn primary sm own-float', style: { left: `${Math.max(8, box.left)}px`, top: `${Math.max(60, box.top - 32)}px` }, onclick: () => { btn.remove(); ownMakeField(E, p, s, a, z); redraw(); } }, 'Zrób pole z zaznaczenia');
  document.body.append(btn);
  const off = (e) => { if (e.target !== btn) { btn.remove(); document.removeEventListener('mousedown', off); document.removeEventListener('touchstart', off); } }; document.addEventListener('mousedown', off); document.addEventListener('touchstart', off, { passive: true });
}
function ownMakeField(E, p, s, a, z) {
  const text = s.t.slice(a, z); const before = p.segs.slice(0, p.segs.indexOf(s)).map((x) => x.t || '').join('') + s.t.slice(0, a);
  const label = (/([^:.;\n\t]{2,60})[:\s]*$/.exec(before) || [])[1]; const f = ownAddField(E, { label: ownNoNumber(label || '') || paraHint(E, p), type: text.length > 60 ? 'long' : 'text' });
  // tekst poprawiony ręcznie ma inną długość niż w pliku – wtedy cały fragment zamienia się na nowe kawałki
  const parts = s.edited ? [{ t: s.t.slice(0, a), n: 0, edited: true }, { f: f.id, n: s.n, o: text }, { t: s.t.slice(z), n: 0, edited: true }] : [{ t: s.t.slice(0, a), n: a }, { f: f.id, n: z - a, o: text }, { t: s.t.slice(z), n: s.t.length - z }];
  p.segs.splice(p.segs.indexOf(s), 1, ...parts.filter((x) => x.f || x.t)); E.sel = f.id;
}
function ownTextSheet(E, p, redraw) {
  const { h } = UI; const vals = p.segs.map((s) => s.t);
  UI.sheet({ title: 'Popraw stały tekst', wide: true, body: h('div', null, p.segs.map((s, i) => (s.f ? h('div', { style: { margin: '6px 0' } }, h('span', { class: 'fchip' }, (ownField(E, s.f) || {}).label)) : ownArea({ class: 'input full ta', rows: Math.min(6, 1 + Math.floor(s.t.length / 80)), oninput: (e) => { vals[i] = e.target.value; } }, s.t)))),
    actions: [{ label: 'Anuluj' }, { label: 'Zapisz', kind: 'primary', onClick: () => { p.segs.forEach((s, i) => { if (!s.f && vals[i] !== s.t) { s.t = vals[i]; s.edited = true; } }); delete E.leaks[p.i]; redraw(); } }] });
}
function ownLeaksSheet(leaks, force) {
  const { h, iconEl } = UI;
  UI.sheet({ title: 'W stałym tekście zostały dane osobowe', wide: true, subtitle: 'Szablon posłuży wielu uczniom, więc nie powinno w nim być danych konkretnego dziecka. Te miejsca są zaznaczone w dokumencie na czerwono.',
    body: h('div', null, leaks.map((l) => h('div', { class: 'note-box warn' }, iconEl('warn', 15), h('div', null, h('b', null, l.what.join(', ')), h('div', null, `„${l.text}”`))))),
    actions: [{ label: 'To nie są dane ucznia – zapisz', onClick: () => { force(); } }, { label: 'Wróć i popraw', kind: 'primary' }] });
}
async function ownPreview(E) {
  const c = await DOK.szablony.compose({ buffer: E.buffer, ...ownPayload(E) });
  return DOK.docx.toHtml(DOK.szablony.fill(c.pkg, { fields: c.fields }, DOK.szablony.sample(c.fields)));
}
function ownPreviewSheet(r) {
  const s = UI.sheet({ title: 'Podgląd szablonu', subtitle: 'W nawiasach kwadratowych – miejsca, które wypełnisz.', wide: true, body: ownSheetEl(r), actions: [{ label: 'Zamknij', kind: 'primary' }] });
  s.panel.classList.add('own-preview-sheet');
}

// ───────── lista szablonów ─────────
const isSzablon = (t) => t.kind === 'szablon';
function viewOwn() {
  if (state.own) return viewOwnFill();
  const { h, iconEl } = UI; const list = state.myTemplates;
  const menu = (t) => {
    const s = UI.sheet({ title: t.name, body: h('div', { class: 'own-menu' },
      h('button', { class: 'btn', onclick: () => { s.close(); editOwn(t); } }, iconEl('edit', 14), 'Popraw pola i tekst'),
      h('button', { class: 'btn', onclick: async () => { try { const pkg = await DOK.docx.load(await ownBytes(t.id)); const r = await api.saveFile({ name: `Szablon – ${t.name}.docx`, base64: ownB64(await DOK.docx.save(DOK.szablony.readable(pkg, t))) }); if (r) UI.toast('Zapisano: ' + r.path, 'success', 5000); } catch (e) { errToast(e); } } }, iconEl('download', 14), 'Zapisz szablon jako plik Word'),
      h('p', { class: 'muted small' }, 'Plik z polami w podwójnych klamrach, np. {{Imię i nazwisko}}, możesz przerobić w Wordzie i wczytać ponownie jako nowy szablon.'),
      h('button', { class: 'btn danger', onclick: () => { s.close(); remove(t); } }, iconEl('trash', 14), 'Usuń szablon')), actions: [{ label: 'Zamknij' }] });
  };
  const remove = (t) => UI.sheet({ title: 'Usunąć szablon?', body: h('p', null, `„${t.name}” zniknie z listy. Pliki Word już z niego zapisane zostaną, ale zapisanych w Djinie dokumentów z tego szablonu nie da się już otworzyć.`), actions: [{ label: 'Anuluj' }, { label: 'Usuń', kind: 'danger', onClick: async () => { try { await api.deleteOwnTemplate(t.id); await loadState(); render(); } catch (e) { errToast(e); } } }] });
  const card = (t) => {
    const n = (t.fields || []).length, a = (t.fields || []).filter((f) => f.source).length;
    return h('div', { class: 'tpl-card static', 'data-own': t.id }, h('span', { class: 'tpl-ic', style: { background: 'var(--accent)' }, html: icon('doc', 18) }),
      h('span', { class: 'tpl-txt' }, h('b', null, t.name), h('small', null, `${n} ${plural(n, 'pole', 'pola', 'pól')}${isSzablon(t) ? `, ${a} ${plural(a, 'wypełni się samo', 'wypełnią się same', 'wypełni się samo')}${t.scope === 'group' ? ' · dla klasy lub zespołu' : ''}` : ''}`)),
      h('button', { class: 'btn sm primary', onclick: () => (isSzablon(t) ? ownDocSheet(t) : useOwnTemplate(t)) }, 'Użyj'),
      isSzablon(t) ? h('button', { class: 'icon-btn', title: 'Popraw, zapisz jako Word, usuń', onclick: () => menu(t), html: icon('edit', 15) }) : h('button', { class: 'icon-btn', title: 'Usuń', onclick: () => remove(t), html: icon('trash', 15) }));
  };
  return h('div', null,
    toolbar('Moje szablony', list.length ? h('button', { class: 'btn primary', id: 'own-new', onclick: () => openOwnNew() }, iconEl('plus', 13), 'Nowy szablon z dokumentu') : null),
    h('div', { class: 'page' },
      dropArea(h('div', { class: 'dropzone' + (list.length ? ' slim' : ''), onclick: () => openOwnNew() },
        list.length ? null : h('div', { class: 'dz-ic', html: icon('doc', 30) }),
        h('h2', null, list.length ? 'Upuść tu kolejny dokument, żeby zrobić z niego szablon' : 'Masz swoje druki? Zrób z nich szablony.'),
        list.length ? null : h('p', { class: 'muted' }, 'Wczytaj dokument, którego używasz – plik Word, PDF, skan albo zdjęcie. Może być pusty albo wypełniony: dane ucznia zamienią się na pola, a układ, tabele i logo zostaną.'),
        list.length ? null : h('div', { class: 'dz-actions' }, h('button', { class: 'btn primary lg', id: 'own-new', onclick: (e) => { e.stopPropagation(); openOwnNew(); } }, iconEl('upload', 15), 'Nowy szablon z dokumentu'))), (fs) => openOwnNew(fs[0])),
      list.length ? h('div', { class: 'tpl-grid own-list' }, list.map(card)) : null,
      h('div', { class: 'tips muted small' }, iconEl('info', 13), ' Możesz też wczytać druk ze znacznikami {{Imię i nazwisko}}, [[klasa]] lub «data» – Djin rozpozna je jako pola.'),
      h('div', { class: 'tips muted small' }, iconEl('info', 13), ' IPET, WOPFU i oceny z kwestionariusza KSzOF mają ustalone druki – tworzysz je z kafelków, bez szablonu.')));
}

// ───────── nowy dokument z szablonu ─────────
const ownSettings = () => ({ ...state.settings });
const ownCtx = (d) => ({ person: d.student || null, settings: ownSettings() });
const ownTitle = (d, t) => [t.name, d.student ? fullName(d.student.personal) : '', d.date ? DOK.szablony.fmt(d.date, false) : ''].filter(Boolean).join(' – ');
const ownDraft = (d, t) => ({ id: d.id || undefined, kind: 'szablon', templateId: t.id, title: t.name, studentName: d.student ? fullName(d.student.personal) : '', studentKey: d.student ? d.student.key : '', doc: d });

function ownDocSheet(t) {
  const { h, iconEl } = UI; const people = state.pool; const one = t.scope !== 'group';
  if (one && !people.length) {
    const s = UI.sheet({ title: 'Nie ma jeszcze uczniów', body: h('div', { class: 'own-menu' }, h('p', null, 'Najszybciej dodasz ich z dokumentów, które już masz.'), h('button', { class: 'btn primary', onclick: () => { s.close(); go('people'); } }, iconEl('people', 14), 'Uczniowie z dokumentów'), h('button', { class: 'btn', onclick: () => { s.close(); manualStudent(() => ownDocSheet(t)); } }, iconEl('plus', 14), 'Wpisz ręcznie')), actions: [{ label: 'Anuluj' }] });
    return s;
  }
  const v = { date: DOK.szablony.today(), who: new Set(state.student && people.some((p) => p.key === state.student.key) ? [state.student.key] : []) };
  const name = (s) => `${s.personal.nazwisko || ''} ${s.personal.imie || ''}`.trim();
  const list = [...people].sort((a, b) => name(a).localeCompare(name(b), 'pl'));
  return UI.sheet({ title: t.name, wide: true, subtitle: one ? 'Zaznacz jednego ucznia albo kilku – dla każdego powstanie osobny dokument.' : 'Dokument dla klasy lub zespołu',
    body: h('div', null, one ? formField('Uczniowie', h('div', { class: 'own-people' }, list.map((s) => h('label', { class: 'in-code' }, h('input', { type: 'checkbox', 'data-key': s.key, checked: v.who.has(s.key), onchange: (e) => { if (e.target.checked) v.who.add(s.key); else v.who.delete(s.key); } }), h('span', null, name(s), s.personal.klasa ? h('small', { class: 'muted' }, ` kl. ${s.personal.klasa}`) : null))))) : null,
      formField('Data dokumentu', inputEl({ class: 'input', type: 'date', onchange: (e) => { v.date = e.target.value; } }, v.date))),
    actions: [{ label: 'Anuluj' }, { label: 'Utwórz', kind: 'primary', onClick: async () => {
      const who = one ? list.filter((s) => v.who.has(s.key)) : [null];
      if (!who.length) { UI.toast('Zaznacz ucznia.', 'error'); return false; }
      try {
        const made = [];
        for (const s of who) { const d = { student: s ? { key: s.key, personal: s.personal, codes: s.codes || [] } : null, date: v.date, from: '', to: '', data: {} }; DOK.szablony.refresh(d, t, ownCtx(d)); const saved = await api.saveDraft(ownDraft(d, t)); d.id = saved.id; made.push(d); }
        await refreshDrafts();
        if (made.length === 1) { state.student = who[0] || state.student; await openOwnDoc(made[0], t); } else { UI.toast(`Utworzono ${made.length} ${plural(made.length, 'dokument', 'dokumenty', 'dokumentów')} – otwórz je i zapisz jako Word.`, 'success', 5000); go('drafts'); }
      } catch (e) { errToast(e); return false; }
    } }] });
}
async function openOwnDoc(d, t) {
  if (!t) throw new Error('Szablon tego dokumentu został usunięty.');
  state.ownDoc = { d, t, bytes: await ownBytes(t.id) };
  go('ownDoc');
}
async function openOwnDraft(x) { const t = state.myTemplates.find((y) => y.id === x.templateId); const cur = x.doc.student && state.pool.find((s) => s.key === x.doc.student.key); await openOwnDoc({ ...x.doc, id: x.id, student: cur ? { key: cur.key, personal: cur.personal, codes: cur.codes || [] } : x.doc.student }, t); }

const ownFilled = async (X) => DOK.szablony.fill(await DOK.docx.load(X.bytes), X.t, X.d.data);
let ownSaveTimer = null, ownPrevSeq = 0;
async function ownFlush() { clearTimeout(ownSaveTimer); ownSaveTimer = null; const X = state.ownDoc; if (!X) return; const s = await api.saveDraft(ownDraft(X.d, X.t)); X.d.id = s.id; }
async function ownRefreshPreview() {
  const X = state.ownDoc, seq = ++ownPrevSeq; if (!X) return;
  try { const r = await DOK.docx.toHtml(await ownFilled(X)); const box = document.getElementById('own-live'); if (box && seq === ownPrevSeq && state.ownDoc === X) box.replaceChildren(ownSheetEl(r)); } catch (e) { errToast(e); }
}
function ownTouch() { clearTimeout(ownSaveTimer); ownSaveTimer = setTimeout(() => { ownRefreshPreview(); ownFlush().catch(errToast); }, 500); }
async function ownExport(format) {
  const X = state.ownDoc; await ownFlush();
  const pkg = await ownFilled(X); const name = ownTitle(X.d, X.t);
  const r = format === 'pdf' ? await api.savePdf({ name, html: DOK.docx.htmlPage(await DOK.docx.toHtml(pkg), name) }) : await api.saveFile({ name: name + '.docx', base64: ownB64(await DOK.docx.save(pkg)) });
  if (r) UI.toast('Zapisano: ' + r.path, 'success', 6000);
  await refreshDrafts();
  return r;
}

// ───────── wypełnianie dokumentu ─────────
function viewOwnDoc() {
  const { h, iconEl } = UI; const X = state.ownDoc; if (!X) return viewOwn();
  const { d, t } = X; const D = d.data;
  const val = (f) => D[f.id] || (D[f.id] = f.type === 'check' ? { on: false } : f.type === 'table' ? { rows: [f.cols.map(() => '')] } : { text: '', auto: true });
  const srcLabel = (f) => (DOK.szablony.SOURCE.get(f.source) || {}).label || '';
  const set = (o) => (e) => { o.text = e.target.value; o.auto = false; e.target.classList.remove('in-c', 'miss'); ownTouch(); };
  const redate = (k) => (e) => { d[k] = e.target.value; DOK.szablony.refresh(d, t, ownCtx(d)); ownTouch(); ownKeep(render); };
  const short = t.fields.filter((f) => f.type === 'text' && !['doc.date', 'doc.from', 'doc.to'].includes(f.source)); // daty ustawia się osobno
  const uses = (s) => t.fields.some((f) => f.source === s);
  const auto = short.filter((f) => f.source), hand = short.filter((f) => !f.source), checks = t.fields.filter((f) => f.type === 'check');
  const inputs = (list) => h('div', { class: 'own-inputs' }, list.map((f) => { const o = val(f); return formField(f.label, inputEl({ class: 'input full' + (f.source && !o.text ? ' in-c miss' : ''), 'data-in': f.id, title: f.inflected ? 'W druku to słowo jest odmienione – popraw końcówkę' : f.source ? `Źródło: ${srcLabel(f)}` : '', placeholder: f.inflected ? 'odmień, np. Jakuba Nowaka' : f.blank ? 'puste = kropki' : '', oninput: set(o) }, o.text)); }));
  const missing = auto.filter((f) => !val(f).text).length;
  const inflected = short.some((f) => f.inflected && val(f).auto !== false);
  setTimeout(ownRefreshPreview, 0);
  return h('div', null,
    toolbar(d.student ? fullName(d.student.personal) : t.name,
      h('button', { class: 'btn', onclick: async () => { try { await ownFlush(); } catch (e) { errToast(e); } go('own'); } }, iconEl('chevronL', 13), 'Moje szablony'),
      api.savePdf ? h('button', { class: 'btn', id: 'own-pdf', onclick: (e) => UI.busy(e.currentTarget, () => ownExport('pdf').catch(errToast), 'Zapisuję…') }, iconEl('download', 13), 'PDF') : null,
      h('button', { class: 'btn primary', id: 'own-docx', onclick: (e) => UI.busy(e.currentTarget, () => ownExport('docx').catch(errToast), 'Zapisuję…') }, iconEl('download', 13), 'Zapisz DOCX')),
    h('div', { class: 'page wide' },
      h('div', { class: 'fill-grid' },
        h('div', null,
          inflected ? h('div', { class: 'note-box warn' }, iconEl('warn', 16), h('div', null, 'W tym druku imię i nazwisko (lub inne słowo) jest odmienione. Popraw końcówki w polach z dopiskiem „odmienione”.')) : null,
          h('div', { class: 'card' }, h('div', { class: 'card-title' }, iconEl('person', 16), 'Dane, które wpisały się same', h('div', { class: 'spacer' }), missing ? h('span', { class: 'chip orange' }, `${missing} do uzupełnienia`) : null),
            h('div', { class: 'own-inputs' }, formField('Data dokumentu', inputEl({ class: 'input full', type: 'date', onchange: redate('date') }, d.date)), uses('doc.from') ? formField('Okres od', inputEl({ class: 'input full', type: 'date', onchange: redate('from') }, d.from)) : null, uses('doc.to') ? formField('Okres do', inputEl({ class: 'input full', type: 'date', onchange: redate('to') }, d.to)) : null),
            auto.length ? inputs(auto) : null),
          hand.length ? h('div', { class: 'card' }, h('div', { class: 'card-title' }, iconEl('edit', 16), 'Do wpisania'), inputs(hand)) : null,
          t.fields.filter((f) => f.type === 'long').map((f) => { const o = val(f); return h('div', { class: 'card' }, h('div', { class: 'card-title' }, f.label), ownArea({ class: 'input full ta', rows: Math.min(12, Math.max(3, String(o.text || '').split('\n').length + 1)), 'data-in': f.id, placeholder: 'Każda linia będzie osobnym akapitem', oninput: set(o) }, o.text)); }),
          t.fields.filter((f) => f.type === 'table').map((f) => { const o = val(f); const cols = f.cols; const lp = cols.some((c) => c.auto);
            return h('div', { class: 'card' }, h('div', { class: 'card-title' }, f.label, h('div', { class: 'spacer' }), h('button', { class: 'btn sm', onclick: () => { o.rows.push(cols.map(() => '')); ownTouch(); ownKeep(render); } }, iconEl('plus', 12), 'Dodaj wiersz')),
              h('div', { class: 'own-tbl' }, h('table', { class: 'tbl' }, h('thead', null, h('tr', null, cols.map((c) => h('th', null, c.label)), h('th', null, ''))), h('tbody', null, o.rows.map((r, ri) => h('tr', null, cols.map((c, ci) => h('td', { class: lp && c.auto ? 'lp' : '' }, c.auto ? `${ri + 1}.` : ownArea({ class: 'input full ta', rows: 1, oninput: (e) => { r[ci] = e.target.value; ownTouch(); } }, r[ci]))), h('td', { class: 'lp' }, h('button', { class: 'icon-btn', title: 'Usuń wiersz', onclick: () => { o.rows.splice(ri, 1); ownTouch(); ownKeep(render); }, html: icon('x', 13) })))))))); }),
          checks.length ? h('div', { class: 'card' }, h('div', { class: 'card-title' }, iconEl('check', 16), 'Kratki do zaznaczenia'), h('div', { class: 'in-codes' }, checks.map((f) => { const o = val(f); return h('label', { class: 'in-code' }, h('input', { type: 'checkbox', checked: !!o.on, onchange: (e) => { o.on = e.target.checked; ownTouch(); } }), h('span', null, f.label)); }))) : null),
        h('div', { class: 'preview-col' }, h('div', { class: 'preview-head muted small' }, iconEl('eye', 13), ' Podgląd – plik Word ma dokładnie układ Twojego druku'), h('div', { id: 'own-live' })))));
}
