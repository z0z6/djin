/* KSzOF-B – pusty arkusz kwestionariusza do druku (model dokumentu dla render.js). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./kszof-data.js'));
  else (root.KS = root.KS || {}).questionnaire = factory(root.KS.data);
})(typeof self !== 'undefined' ? self : this, function (D) {
  'use strict';

  const TERM_COLS = 4; // kolumny terminów na wydruku (w aplikacji – dowolnie wiele)

  function buildModel({ version = 'all', manual = false, settings } = {}) {
    const T = (settings && settings.template) || {};
    const P = (settings && settings.profile) || {};
    const blocks = [];
    const p = (text, kind = 'body', o = {}) => blocks.push({ kind, align: 'left', runs: [{ text }], ...o });
    const sh = (text, o = {}) => blocks.push({ kind: 'subheading', align: 'left', runs: [{ text, bold: true }], ...o });
    const note = (text) => blocks.push({ kind: 'note', align: 'left', keepNext: true, runs: [{ text, italic: true }] });
    const versions = version === 'all' ? D.VERSIONS : D.VERSIONS.filter((v) => v.id === version);
    const header = String(T.header || P.institution || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const termHead = Array.from({ length: TERM_COLS }, () => '……/……');
    const tw = 10;
    const widths = [100 - tw * TERM_COLS, ...termHead.map(() => tw)];

    if (manual) {
      blocks.push({ kind: 'title', align: 'center', runs: [{ text: D.META.name.toLocaleUpperCase('pl'), bold: true }] });
      blocks.push({ kind: 'subtitle', align: 'center', runs: [{ text: `${D.META.short} · ${D.META.edition}`, italic: true }] });
      blocks.push({ kind: 'heading', align: 'left', runs: [{ text: 'Instrukcja', bold: true }] });
      p('Kwestionariusz wypełnia nauczyciel (wychowawca) wspólnie z zespołem nauczycieli i specjalistów na podstawie obserwacji ucznia podczas zajęć i w sytuacjach codziennych, w kilku terminach w ciągu roku szkolnego (np. wrzesień, styczeń, czerwiec). W nagłówku kolumny wpisuje się miesiąc i rok obserwacji.', 'body', { align: 'both' });
      p(D.META.rule, 'body', { align: 'both' });
      sh('Skala oceny');
      for (const s of D.SCALE) blocks.push({ kind: 'bullet', align: 'left', runs: [{ text: `${s.value} – ${s.label}: `, bold: true }, { text: s.long }] });
      blocks.push({ kind: 'bullet', align: 'left', runs: [{ text: 'N/O – ', bold: true }, { text: D.NA.long }] });
      p('Wynik obszaru to średnia z ocenionych wskaźników (1–5): 4,5–5 – wykonuje samodzielnie; 3,5–4,49 – potrzebuje niewielkiej pomocy; 2,5–3,49 – znacznej pomocy; 1,5–2,49 – pełnego wsparcia; poniżej 1,5 – etap świadomego uczestnictwa. Porównanie kolejnych terminów pokazuje postępy ucznia.', 'body', { align: 'both' });
      sh('Zasady formułowania opisu funkcjonowania');
      for (const r of D.WRITING_RULES) blocks.push({ kind: 'bullet', align: 'both', runs: [{ text: r }] });
    }

    for (const v of versions) {
      blocks.push({ kind: 'title', align: 'center', pageBreak: blocks.length > 0, runs: [{ text: 'KWESTIONARIUSZ SZKOLNEJ OCENY FUNKCJONALNEJ', bold: true }] });
      blocks.push({ kind: 'subtitle', align: 'center', runs: [{ text: D.META.target, italic: true }] });
      blocks.push({ kind: 'subtitle', align: 'center', runs: [{ text: v.sheet, bold: true }] });
      if (header.length) header.forEach((l) => p(l, 'meta'));
      for (const f of ['Imię i nazwisko ucznia', 'Klasa / oddział', 'Rok szkolny']) p(`${f}: ………………………………………………………………………………`, 'field');
      sh('Skala oceny');
      blocks.push({ kind: 'table', widths: [20, 20, 20, 20, 20], header: true, rows: [D.SCALE.map((s) => String(s.value)).reverse(), [...D.SCALE].reverse().map((s) => s.long)] });
      blocks.push({ kind: 'note', align: 'left', runs: [{ text: 'N/O – ' + D.NA.long + '. ' + D.META.rule, italic: true }] });
      for (const a of D.itemsFor(v.id)) {
        if (!a.items.length) continue;
        sh(`OBSZAR ${a.roman} – ${a.name} (${a.pp})`);
        note(a.observe);
        const rows = [['Wskaźnik obserwacji  ·  termin: miesiąc / rok →', ...termHead]];
        let group = '';
        a.items.forEach((x, i) => {
          if (x.group && x.group !== group) { group = x.group; rows.push([group, ...termHead.map(() => '')]); }
          rows.push([`${i + 1}. ${x.text}`, ...termHead.map(() => '')]);
        });
        rows.push(['Średnia obszaru', ...termHead.map(() => '')]);
        blocks.push({ kind: 'table', widths, header: true, lastBold: true, rows });
      }
      sh('BARIERY W FUNKCJONOWANIU');
      note('Zaznacz „x” w terminie obserwacji. Kontekst, nasilenie i sytuacje opisz w części „Czynniki środowiskowe: bariery i ułatwienia”.');
      blocks.push({ kind: 'table', widths, header: true, rows: [['Bariera', ...termHead], ...D.BARRIERS.map((b) => [b.name, ...termHead.map(() => '')]), ['inne: ……………………………', ...termHead.map(() => '')]] });
      sh('SKUTECZNE FORMY WSPARCIA');
      note('Zaznacz „x” przy formach wsparcia, które w danym okresie rzeczywiście ułatwiają uczniowi funkcjonowanie i uczestnictwo.');
      blocks.push({ kind: 'table', widths, header: true, rows: [['Forma wsparcia', ...termHead], ...D.SUPPORTS.map((b) => [b.name, ...termHead.map(() => '')]), ['inne: ……………………………', ...termHead.map(() => '')]] });
      sh('Czynniki środowiskowe: bariery i ułatwienia');
      for (let i = 0; i < 3; i++) p('……………………………………………………………………………………………………………………', 'field');
      blocks.push({ kind: 'sign', align: 'center', runs: [{ text: '…………………………………………' }], first: true });
      blocks.push({ kind: 'sign', align: 'center', runs: [{ text: 'podpis nauczyciela (w imieniu zespołu nauczycieli i specjalistów)' }] });
    }

    if (manual) {
      blocks.push({ kind: 'heading', align: 'left', pageBreak: true, runs: [{ text: 'Podstawy prawne i merytoryczne', bold: true }] });
      for (const l of D.LAW) blocks.push({ kind: 'bullet', align: 'both', runs: [{ text: l }] });
    }
    return { blocks, format: { font: T.font || 'Times New Roman', size: 11, lineSpacing: 1.15, marginCm: 1.8, indent: false } };
  }

  const fileBase = (version) => {
    const v = D.VERSIONS.find((x) => x.id === version);
    return v ? `KSzOF-B - arkusz ${v.short}` : 'KSzOF-B - kwestionariusz';
  };

  return { buildModel, fileBase, TERM_COLS };
});
