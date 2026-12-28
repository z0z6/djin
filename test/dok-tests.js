'use strict';
// Uczniowie z dokumentów i Moje szablony (src/modules/wzory/renderer/lib/dok). Wszystkie osoby w test/fixtures są zmyślone.
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const JSZip = require('jszip');
const L = path.join(__dirname, '..', 'src', 'modules', 'wzory', 'renderer', 'lib', 'dok');
const READ = require(path.join(L, 'readers.js'));
const UCZ = require(path.join(L, 'uczniowie.js'));
const SZ = require(path.join(L, 'szablony.js'));
const DOCX = require(path.join(L, 'docx.js'));
const LISTA = require(path.join(L, 'lista.js'));
const PRIV = require('../src/modules/ipet/renderer/lib/privacy.js');

const fx = (n) => new Uint8Array(fs.readFileSync(path.join(__dirname, 'fixtures', 'wzory', n)));
const orz = fs.readFileSync(path.join(__dirname, 'modules', 'ipet', 'fixtures', 'orzeczenie-przyklad.txt'), 'utf8');
const extract = (blocks, fileName = 'dokument.docx') => UCZ.extractPeople({ rows: READ.rowsOf(blocks), text: READ.textOf(blocks), fileName });
const fromText = (t, n) => extract(READ.readTxt(t), n);
const fromFile = async (n) => extract((await READ.readDocument(n, fx(n))).blocks, n);
const brief = (p) => [p.fields.name.value.lastName, p.fields.name.value.firstName, p.fields.birthDate.value, p.fields.klasa.value, p.fields.kind.value.join('+')].join('|');
const items = async (...names) => { const out = []; for (const n of names) { const r = n === 'orzeczenie.txt' ? fromText(orz, n) : await fromFile(n); r.people.forEach((person) => out.push({ file: n, type: r.type, person })); } return out; };
const row = (r) => ({ ...r, v: { firstName: r.fields.name.value.firstName, lastName: r.fields.name.value.lastName, birthDate: r.fields.birthDate.value, klasa: r.fields.klasa.value, codes: r.fields.kind.value } });
const editsOf = (parts) => Object.fromEntries(SZ.paragraphs(parts).map((q) => [q.i, q.removed ? { removed: true } : { segs: q.segs }]));
const make = async (name, others = []) => { const r = await SZ.analyze({ name, data: fx(name) }, others.map((n) => ({ name: n, data: fx(n) }))); const c = await SZ.compose({ buffer: r.buffer, edits: editsOf(r.parts), fields: r.fields, tables: r.tables }); return { r, c, tpl: { id: 't1', name: r.name, scope: r.scope, fields: c.fields, tables: c.tables }, bytes: await DOCX.save(c.pkg, { template: true }) }; };
const textOf = (pkg) => pkg.paras.map(DOCX.paraText).join('\n');

module.exports = async function run(t) {
  await t('odczyt plików: .docx i stary .doc dają te same tabele, a biblioteki nie używają Buffera', async () => {
    const a = await READ.readDocument('a.docx', fx('informacja-1.docx')), b = await READ.readDocument('a.doc', fx('informacja-1.doc'));
    assert.strictEqual(b.kind, 'doc');
    const tables = (r) => r.blocks.filter((x) => x.k === 't').map((x) => READ.textOf([x]).replace(/\s+/g, ' '));
    assert.deepStrictEqual(tables(b), tables(a)); assert.strictEqual(tables(a).length, 2); assert(READ.textOf(b.blocks).includes('• stosowanie planu aktywności'), 'punktory w .doc');
    for (const f of fs.readdirSync(L).filter((x) => x.endsWith('.js'))) assert(!/\bBuffer\b(?!a)/.test(fs.readFileSync(path.join(L, f), 'utf8').replace(/\/\/.*$/gm, '')), f);
  });
  await t('uczeń z orzeczenia i z informacji nauczyciela: dane osobowe, klasa, rodzaj niepełnosprawności', async () => {
    const o = fromText(orz, 'skan.jpg'); assert.strictEqual(o.type, 'orzeczenie');
    assert.strictEqual(brief(o.people[0]), 'Nowakowski|Jakub|2014-09-03|V|NI_UMIARKOWANY+AUTYZM+SPRZEZONE');
    assert.strictEqual(o.people[0].extra.pesel, '14290301233'); assert(/diagnoza/i.test(Object.keys(o.people[0].sections).join()));
    for (const n of ['informacja-1.docx', 'informacja-1.doc']) {
      const p = (await fromFile(n)).people[0];
      assert.strictEqual(brief(p), 'Nowakowski|Jakub|2014-09-03|V b|NI_UMIARKOWANY+AUTYZM+SPRZEZONE');
      assert.deepStrictEqual([p.extra.nrOrzeczenia, p.extra.dataOrzeczenia, p.extra.rodzice, p.extra.wychowawca], ['245/2024/2025', '2025-05-14', 'Katarzyna i Paweł Nowakowscy', 'Anna Lipa']);
    }
  });
  await t('uczeń w zwykłym zdaniu; nauczyciele, dyrektor i rodzice nie są brani za ucznia', () => {
    const cases = [
      ['Uczennica Hanna Zawada (ur. 21 listopada 2016 r.) klasa III a posiada orzeczenie nr 88/2023/2024 z dnia 02.04.2024 r. ze względu na słabosłyszenie.', 'Zawada|Hanna|2016-11-21|III a|SLABOSLYSZACY'],
      ['Dyrektor: Marek Wilk\nWychowawca: Anna Lipa\nImię i nazwisko ucznia: Leon Sikora\nData urodzenia: 30.06.2013\nMatka: Ewa Sikora', 'Sikora|Leon|2013-06-30||'],
      ['OPINIA\nNazwisko i imię: WRÓBEL OLIWIA\nur. 12.02.2013 r.\nKlasa: 6b\nDiagnoza: zespół Downa', 'Wróbel|Oliwia|2013-02-12|6b|DOWN']
    ];
    for (const [text, want] of cases) assert.strictEqual(brief(fromText(text).people[0]), want);
    const t1 = fromText(cases[0][0]).people[0]; assert.strictEqual(t1.extra.dataOrzeczenia, '2024-04-02'); assert(t1.fields.kind.conf < 0.7, 'rodzaj z opisu wymaga sprawdzenia');
  });
  await t('wykaz klasy: każdy wiersz tabeli to osobny uczeń; lista CSV z nazwami kolumn', async () => {
    const w = await fromFile('wykaz.docx'); assert.deepStrictEqual(w.people.map(brief), ['Wróbel|Oliwia|2013-02-12|VI|AUTYZM', 'Sikora|Leon|2013-06-30|VI|NI_ZNACZNY']);
    const csv = await LISTA.parsePeopleFile(new TextEncoder().encode('Nazwisko;Imię;Data urodzenia;Klasa;Nr orzeczenia\nLis;Zofia;01.02.2015;IV;5/2024\n'));
    const p = UCZ.fromList(csv[0]); assert.strictEqual(brief(p), 'Lis|Zofia|2015-02-01|IV|'); assert.strictEqual(p.extra.nrOrzeczenia, '5/2024');
  });
  await t('łączenie plików jednego ucznia: orzeczenie ma pierwszeństwo, „V” i „V b” to ta sama klasa', async () => {
    const rows = UCZ.groupPeople(await items('informacja-1.docx', 'informacja-2.docx', 'wykaz.docx', 'orzeczenie.txt'), [{ key: 'ipet:9', personal: { imie: 'Hanna', nazwisko: 'Zawada' } }]);
    assert.strictEqual(rows.length, 4); const j = rows[0];
    assert.strictEqual(j.files.length, 2); assert.strictEqual(j.fields.klasa.value, 'V b'); assert(!j.fields.klasa.note); assert.strictEqual(j.extra.pesel, '14290301233'); assert(j.sections);
    assert.strictEqual(rows[1].existingKey, 'ipet:9'); assert.strictEqual(j.existingKey, '');
    const bad = await items('informacja-2.docx', 'informacja-2.docx'); bad[1] = JSON.parse(JSON.stringify(bad[1])); bad[1].person.fields.birthDate.value = '2015-11-21';
    const r = UCZ.groupPeople(bad)[0]; assert(r.fields.birthDate.conf < 0.7 && /innym dokumencie/.test(r.fields.birthDate.note));
  });
  await t('zapis uczniów: karta IPET bez AI, treść dla AI bez danych osobowych, uzupełnianie istniejących, kartoteka KSzOF', async () => {
    const rows = UCZ.groupPeople(await items('informacja-1.docx', 'informacja-2.docx', 'orzeczenie.txt')).map(row);
    const list = rows.map((r) => UCZ.toStudent(r, [{ name: 'plik', text: 'treść', scans: ['AAAA'] }])); let n = 0;
    const cur = { id: 'h1', personal: { imie: 'Hanna', nazwisko: 'Zawada', klasa: 'II a' }, codes: [], documents: { ipet: { x: 1 } }, scans: [{ id: 's' }] };
    list[1].existingKey = 'ipet:h1';
    const plan = UCZ.planImport(list, [cur], [], { privacy: PRIV, settings: { team: [{ name: 'Joanna Wierzba' }] }, newId: () => 'n' + ++n });
    assert.deepStrictEqual([plan.added, plan.updated], [1, 1]);
    const [a, b] = plan.items.map((x) => x.student);
    assert(a.djinNew && !a.agent && !('agent' in a)); assert.strictEqual(a.personal.dataUrodzenia, '2014-09-03'); assert.strictEqual(a.personal.plec, 'M');
    for (const s of [a, b]) { assert(s.anonText.length > 100); assert.deepStrictEqual(PRIV.findLeaks(s.anonText, PRIV.secretsFor(s)), []); assert(!/Wierzba|Maria Kot|Wiśniewska/.test(s.anonText)); }
    assert.strictEqual(b.id, 'h1'); assert.strictEqual(b.personal.klasa, 'II a', 'wypełnione pole zostaje'); assert.strictEqual(b.personal.nrOrzeczenia, '88/2023/2024'); assert(!b.djinNew && b.documents.ipet);
    assert.deepStrictEqual(plan.people[0], { id: a.id, firstName: 'Jakub', lastName: 'Nowakowski', gender: 'm', birthDate: '2014-09-03', pesel: '14290301233', address: a.personal.adres, klass: 'V b' });
    const twice = UCZ.planImport([{ ...list[0], existingKey: 'ipet:' + a.id }], [a], [], { privacy: PRIV, settings: {}, newId: () => 'x' }).items[0];
    assert.strictEqual(twice.scans.length, 0, 'ten sam dokument nie dubluje skanów'); assert.strictEqual(twice.student.ocrText, a.ocrText);
    const again = UCZ.mergePeople(UCZ.mergePeople([], plan.people), plan.people); assert.strictEqual(again.length, 2);
    const moved = UCZ.planImport([{ ...list[1], existingKey: 'wzory:1' }], [], [{ key: 'wzory:1', personal: { imie: 'Hanna', nazwisko: 'Zawada', adres: 'ul. Długa 1' } }], { privacy: PRIV, settings: {}, newId: () => 'm1' });
    assert.deepStrictEqual(moved.moved, { 'wzory:1': 'ipet:m1' }); assert.strictEqual(moved.items[0].student.personal.adres, 'ul. Długa 1');
    assert.throws(() => UCZ.planImport([{ personal: { imie: 'A', nazwisko: '' } }], [], [], { privacy: PRIV }), /imię i nazwisko/);
  });

  await t('szablon z wypełnionego Worda: pola ucznia, szkoły i dokumentu; w pliku nie zostają dane dziecka', async () => {
    const { r, c, tpl, bytes } = await make('informacja-1.docx');
    assert.strictEqual(r.name, 'Informacja nauczyciela o funkcjonowaniu ucznia'); assert.strictEqual(r.scope, 'participant');
    const src = tpl.fields.map((f) => f.source).filter(Boolean);
    for (const s of ['doc.date', 'doc.schoolYear', 'doc.half', 'person.fullName', 'person.birthDate', 'person.klass', 'person.orzNumber', 'person.orzDate', 'person.poradnia', 'person.kind', 'person.parents', 'person.tutor', 'school.author']) assert(src.includes(s), s);
    assert.deepStrictEqual(tpl.fields.filter((f) => f.type === 'long').map((f) => f.label), ['Mocne strony i zainteresowania', 'Trudności w funkcjonowaniu', 'Zalecenia do pracy']);
    assert.strictEqual(tpl.fields.filter((f) => f.type === 'table').length, 1); assert.strictEqual(tpl.fields.filter((f) => f.type === 'check').length, 2);
    assert.deepStrictEqual(SZ.leaks(c.pkg, r.person, []), []);
    const zip = await JSZip.loadAsync(bytes); let all = '';
    for (const f of Object.values(zip.files)) if (/\.(xml|rels)$/.test(f.name)) all += await f.async('string');
    for (const w of ['Jakub', 'Nowakowsk', 'Kuba', '2014', '245/2024', 'Katarzyna', 'Joanna Wierzba', 'umiarkowan', 'autyzm']) assert(!all.includes(w), w);
    assert(all.includes('9 sierpnia 2017 r.'), 'podstawa prawna zostaje');
  });
  await t('wypełnianie szablonu: dane ucznia, ręczne poprawki, akapity, wiersze tabeli i kratki', async () => {
    const { tpl, bytes } = await make('informacja-1.docx'); const id = (l) => tpl.fields.find((f) => f.label === l).id;
    const ctx = { person: { personal: { imie: 'Hanna', nazwisko: 'Zawada', dataUrodzenia: '2016-11-21', klasa: 'III a' }, codes: ['NI_LEKKI', 'SLABOSLYSZACY', 'SPRZEZONE'] }, settings: { autor: 'Ewa Sowa' } };
    const d = SZ.refresh({ date: '2026-05-20', data: {} }, tpl, ctx);
    d.data[id('Klasa')] = { text: 'IV a', auto: false }; d.data[id('Mocne strony i zainteresowania')] = { text: 'Rysuje.\nPomaga <innym> & sobie.', auto: false };
    d.data[id('Formy pomocy')].rows = [['', 'logopedia', '1 godz.', 'E. S.'], ['', 'SI', '2 godz.', ''], ['', '', '', '']]; d.data[id('Zgoda rodziców na zajęcia: tak')].on = true;
    SZ.refresh(d, tpl, ctx);
    const out = await DOCX.save(SZ.fill(await DOCX.load(bytes), tpl, d.data)); const pkg = await DOCX.load(out); const text = textOf(pkg);
    for (const s of ['Kielce, dnia 20.05.2026 r.', 'rok szkolny 2025/2026, II półrocze', 'Hanna Zawada', '21.11.2016 r.', 'IV a', 'Rysuje.\nPomaga <innym> & sobie.', '☒ tak   ☐ nie', 'Sporządziła: Ewa Sowa', 'niepełnosprawności sprzężone: niepełnosprawność intelektualna w stopniu lekkim']) assert(text.includes(s), s);
    assert.strictEqual(DOCX.rowsOf(pkg.tables[1]).length, 3); assert(!text.includes('{{'));
    const html = (await DOCX.toHtml(pkg)).body; assert(html.includes('&lt;innym&gt;') && !html.includes('<innym>'));
  });
  await t('drugi egzemplarz druku: stałe wiersze tabeli zostają, różnice stają się polami', async () => {
    const { r, c } = await make('informacja-1.docx', ['informacja-2.docx']);
    assert.strictEqual(r.compared, 1); assert.strictEqual(r.tables.length, 0); assert(textOf(c.pkg).includes('zajęcia rewalidacyjne'));
    assert.deepStrictEqual(SZ.leaks(c.pkg, r.person, [{ personal: { nazwisko: 'Zawada' } }]), []);
  });
  await t('ponowna edycja szablonu, eksport z czytelnymi polami i znaczniki {{…}}, [[…]], «…»', async () => {
    const { tpl, bytes } = await make('informacja-1.docx');
    const o = await SZ.open(tpl, bytes); const c = await SZ.compose({ buffer: o.buffer, edits: editsOf(o.parts), fields: o.fields, tables: o.tables });
    assert.deepStrictEqual(c.fields.map((f) => f.id), tpl.fields.map((f) => f.id)); assert.deepStrictEqual(c.tables, tpl.tables);
    const readable = await DOCX.save(SZ.readable(await DOCX.load(bytes), tpl)); const again = await SZ.analyze({ name: 'szablon.docx', data: readable });
    assert(again.fields.some((f) => f.source === 'person.fullName') && again.fields.some((f) => f.source === 'doc.schoolYear'));
    const m = await SZ.analyze({ name: 'm.txt', data: new TextEncoder().encode('ZGODA\n\nUczeń {{UCZEN}}, klasa [[klasa]], rok szkolny {{ROK_SZKOLNY}}, «data»\nImię i nazwisko ucznia: ..............\nPodpis: ..............') });
    assert.deepStrictEqual(m.fields.map((f) => f.source), ['person.fullName', 'person.klass', 'doc.schoolYear', 'doc.date']);
  });
  await t('strażnik szablonu: ostrzega przed imieniem, zdrobnieniem, rozpoznaniem i nazwiskiem innego ucznia', async () => {
    const r = await SZ.analyze({ name: 'informacja-1.docx', data: fx('informacja-1.docx') }); const e = editsOf(r.parts);
    for (const p of SZ.paragraphs(r.parts)) if (/Kuba|umiarkowanym/.test(p.text)) e[p.i] = { segs: [{ t: p.text, n: p.text.length }] };
    const c = await SZ.compose({ buffer: r.buffer, edits: e, fields: r.fields, tables: r.tables });
    const what = SZ.leaks(c.pkg, r.person, [{ personal: { nazwisko: 'Kot' } }]).flatMap((l) => l.what).join();
    assert(/imię ucznia/.test(what) && /rodzaj niepełnosprawności/.test(what), what);
  });
  await t('ekrany używają tylko istniejących ikon Asystenta IPET', () => {
    const icons = fs.readFileSync(path.join(__dirname, '../src/modules/ipet/renderer/icons.js'), 'utf8');
    for (const f of ['ekran-uczniowie.js', 'ekran-szablony.js']) for (const m of fs.readFileSync(path.join(L, f), 'utf8').matchAll(/icon(?:El)?\('([a-zA-Z]+)'/g)) assert(new RegExp(`(^|[\\s{,'])${m[1]}'?:`, 'm').test(icons), `${f}: ${m[1]}`);
  });
};
