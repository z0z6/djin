'use strict';
// Testy Djina bez Electrona: wzory, własny wzór DOCX, wybór zdań bez AI, strażnik Wzorów, mosty do modułów, ustawienia powłoki.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const docx = require('docx');

const ROOT = path.join(__dirname, '..', 'src');
const TPL = require(path.join(ROOT, 'modules', 'wzory', 'renderer', 'lib', 'templates.js'));
const EX = require(path.join(ROOT, 'modules', 'wzory', 'renderer', 'lib', 'extract.js'));
const F = require(path.join(ROOT, 'modules', 'wzory', 'main', 'docx-fields.js'));
const G = require(path.join(ROOT, 'modules', 'wzory', 'main', 'guard.js'));
const PRIV = require(path.join(ROOT, 'modules', 'ipet', 'renderer', 'lib', 'privacy.js'));
const CAT = require(path.join(ROOT, 'modules', 'ipet', 'renderer', 'lib', 'catalog.js'));
const { bridgeFor } = require(path.join(ROOT, 'main', 'bridges.js'));
const ROLE = require(path.join(ROOT, 'shell', 'role.js'));
const DANE = require(path.join(ROOT, 'shell', 'dane.js'));
const ZBIOR = require(path.join(ROOT, 'shell', 'zbior.js'));
const SKARBIEC = require(path.join(ROOT, 'shell', 'skarbiec.js'));
const { DjinStore } = require(path.join(ROOT, 'main', 'djin-store.js'));
let HUBLIB = null;
try { HUBLIB = require(path.join(ROOT, 'main', 'ai-hub.js')); } catch (_) { /* wymaga Electrona (safeStorage) – testy funkcji czystych niżej przez kopię */ }

let passed = 0, failed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

const student = { personal: { imie: 'Jakub', nazwisko: 'Zieliński', dataUrodzenia: '2015-03-14', klasa: 'V b', pesel: '15231401234', rodzice: 'Anna i Marek Zielińscy', nrOrzeczenia: 'PPP-3/412/2025', dataOrzeczenia: '2025-05-20' } };
const sv = PRIV.valuesFor(student, { szkola: 'SOSW nr 3', rokSzkolny: '2026/2027', dyrektor: 'Ewa Malinowska', miejscowosc: 'Kraków' });

test('wzory: każdy wzór ma poprawne pola, sekcje i podstawę', () => {
  const ids = new Set();
  for (const t of TPL.TEMPLATES) {
    assert(!ids.has(t.id), 'powtórzony id ' + t.id); ids.add(t.id);
    assert(TPL.CATEGORIES.some((c) => c.id === t.category), t.id + ': kategoria');
    assert(t.basis && t.basis.length > 30, t.id + ': podstawa');
    assert(t.sections.length >= 2, t.id + ': sekcje');
    const used = new Set(t.sections.flatMap((s) => [...s.content.matchAll(/\{\{([A-Z_]+)\}\}/g)].map((m) => m[1])));
    for (const f of t.fields || []) assert(used.has(f.key), `${t.id}: pole ${f.key} nie występuje w treści`);
    const known = new Set([...Object.keys(sv), ...(t.fields || []).map((f) => f.key)]);
    for (const k of used) assert(known.has(k), `${t.id}: nieznany znacznik {{${k}}}`);
  }
});

test('wzory: wypełnienie bez pozostawionych znaczników; braki jako „……”', () => {
  for (const t of TPL.TEMPLATES) {
    const vals = Object.fromEntries((t.fields || []).map((f) => [f.key, f.type === 'date' ? '2027-01-12' : f.type === 'rows' ? 'a; b; c' : 'X']));
    const doc = TPL.build(t, vals, sv);
    const all = doc.sections.map((s) => s.content).join('\n');
    assert(!/\{\{/.test(all), t.id + ': zostały znaczniki');
    assert(all.includes('Jakub Zieliński') || all.includes('Jakub'), t.id + ': brak ucznia');
    if ((t.fields || []).some((f) => f.type === 'date')) assert(all.includes('12.01.2027'), t.id + ': data w formacie dd.mm.rrrr');
  }
  const empty = TPL.build(TPL.byId('zawiadomienie_zespol'), {}, {});
  assert(empty.sections[0].content.includes('……'));
});

test('wzory: wiersze „a; b; c” → tabela z nagłówkiem', () => {
  const t = TPL.rowsToTable('zajęcia rewalidacyjne; cały rok; 2 godz.\nlogopedia; I półrocze', ['Forma', 'Okres', 'Wymiar']);
  const rows = t.split('\n');
  assert.strictEqual(rows.length, 3);
  assert(rows[0].startsWith('| Forma | Okres | Wymiar |'));
  assert(rows[2].includes('| logopedia | I półrocze |  |'));
});

test('wzory: dokumenty z Asystenta IPET dostępne jako cele dokumentu źródłowego', () => {
  for (const id of TPL.IPET_TARGETS) assert(CAT.byId(id), 'brak typu ' + id);
});

async function sampleDocx() {
  const P = (...runs) => new docx.Paragraph({ children: runs.map((r) => new docx.TextRun(r)) });
  const cell = (t) => new docx.TableCell({ children: [P(t)] });
  const d = new docx.Document({ sections: [{ children: [
    P({ text: 'Imię i nazwisko ucznia: ', bold: true }, '…………………………'),
    P('Klasa: ........  Rok szkolny: ________'),
    P('Szanowni Państwo {{RODZICE}}, spotkanie [[termin spotkania]] w sprawie «uczen».'),
    P('Uwagi wychowawcy: ……………………'),
    new docx.Table({ rows: [new docx.TableRow({ children: [cell('PESEL'), cell('')] }), new docx.TableRow({ children: [cell('Numer orzeczenia'), cell('.......')] })] })
  ] }] });
  return docx.Packer.toBuffer(d);
}

test('własny wzór DOCX: rozpoznaje znaczniki, etykiety z kropkami i tabele', async () => {
  const a = await F.analyzeDocx(await sampleDocx());
  const keys = a.fields.map((f) => f.key);
  for (const k of ['UCZEN', 'KLASA', 'ROK_SZKOLNY', 'RODZICE', 'PESEL', 'NR_ORZECZENIA']) assert(keys.includes(k), 'brak ' + k);
  const uczen = a.fields.find((f) => f.key === 'UCZEN');
  assert.strictEqual(uczen.count, 2, '{{UCZEN}}-owe pole i etykieta = jedno pole wypełniane dwa razy');
  assert(a.fields.some((f) => f.key === 'TERMIN_SPOTKANIA'));
  assert(a.fields.some((f) => f.label === 'Uwagi wychowawcy' || f.key === 'WYCHOWAWCA'));
  assert(a.text.includes('KLASA') === false && a.text.includes('Klasa'));
});

test('własny wzór DOCX: wypełnia pola, zachowuje formatowanie i tabelę', async () => {
  const buf = await sampleDocx();
  const a = await F.analyzeDocx(buf);
  const vals = {};
  for (const f of a.fields) if (f.key && sv[f.key]) vals[f.gid] = sv[f.key];
  vals['k:TERMIN_SPOTKANIA'] = '12.01.2027';
  vals['k:KLASA'] = 'V b';
  const out = await F.fillDocx(buf, vals);
  const text = await F.docxText(out);
  assert(text.includes('Imię i nazwisko ucznia: Jakub Zieliński'), text);
  assert(text.includes('Klasa: V b'));
  assert(text.includes('Szanowni Państwo Anna i Marek Zielińscy, spotkanie 12.01.2027 w sprawie Jakub Zieliński.'));
  assert(text.includes('15231401234') && text.includes('PPP-3/412/2025'), 'komórki tabeli');
  const xml = await (await require('jszip').loadAsync(out)).file('word/document.xml').async('string');
  assert(/<w:b\/>[\s\S]*Imię i nazwisko ucznia/.test(xml), 'pogrubiona etykieta zostaje pogrubiona');
});

test('bez AI: zdania z dokumentu źródłowego trafiają do pasujących sekcji', () => {
  const src = 'Kuba chętnie uczestniczy w zajęciach plastycznych i lubi układać puzzle.\nJakub ma trudności z koncentracją uwagi na dłuższych zadaniach.\nKomunikuje się mową prostymi zdaniami i rozumie polecenia jednoetapowe.\nZaleca się kontynuowanie zajęć logopedycznych oraz plan dnia w formie piktogramów.\nNależy stosować wzmocnienia pozytywne i dzielić zadania na etapy.';
  const t = TPL.byId('informacja_ppp');
  const out = EX.draft(src, t.sections.filter((s) => s.ai));
  assert(out.mocne.includes('chętnie'), out.mocne);
  assert(!out.mocne.includes('wzmocnienia'), 'wzmocnienia ≠ mocne strony');
  assert(out.trudnosci.includes('koncentracją'));
  assert(!out.funkcjonowanie.includes('Zaleca się'), 'zalecenia nie trafiają do opisu funkcjonowania');
  const eff = EX.draft(src, TPL.byId('ocena_efektywnosci').sections.filter((s) => s.ai));
  assert(eff.wnioski.includes('Zaleca się'));
});

test('strażnik Wzorów: blokuje dane ucznia, szkołę i dyrektora; przepuszcza tekst po pseudonimizacji', () => {
  const settings = { szkola: 'Specjalny Ośrodek Szkolno-Wychowawczy nr 3', dyrektor: 'Ewa Malinowska' };
  assert.throws(() => G.check('Uczeń Jakub ma trudności.', student, settings), /Strażnik prywatności/);
  assert.throws(() => G.check('Zielińskiego oceniono…', student, settings), /Strażnik/);
  assert.throws(() => G.check('PESEL 15231401234', student, settings), /Strażnik/);
  assert.throws(() => G.check('Dyrektor Malinowska zaprasza', student, settings), /Strażnik/);
  const anon = PRIV.pseudonymize('Jakub Zieliński (kl. V b) chętnie rysuje. Kuba lubi puzzle.', student).text;
  assert(anon.includes('{{UCZEN}}') && anon.includes('{{IMIE}}'), anon);
  assert.strictEqual(G.check(anon, student, settings), true);
});

test('mosty do modułów: poprawny kod dla każdego kafelka', () => {
  const starts = [
    ['ipet', { action: 'new-scan', doc: 'ipet' }], ['ipet', { action: 'new-scan', doc: 'wopfu' }], ['ipet', { action: 'new-scan', doc: 'ocena_icf' }], ['ipet', { action: 'students' }], ['ipet', { action: 'refresh' }],
    ['kszof-b', { action: 'new', docType: 'ocena', period: 'roczna' }], ['kszof-wf', { action: 'new', docType: 'wopfu', period: 'okresowa (WOPFU)' }], ['kszof-b', { action: 'settings-ai' }], ['kszof-b', { action: 'forms' }], ['kszof-wf', { action: 'list' }]
  ];
  for (const [id, st] of starts) {
    const js = bridgeFor(id, st);
    assert(js.length > 50, id);
    assert.doesNotThrow(() => new Function(js), `${id} ${st.action}: błąd składni`);
  }
  assert.strictEqual(bridgeFor('wzory', { action: 'x' }), '');
  // dokumenty wybierane z kafelków istnieją w Asystencie IPET
  for (const d of ['ipet', 'wopfu', 'ocena_icf']) assert(CAT.byId(d));
});

test('kafelki KSzOF: rodzaje dokumentów i okresy istnieją w obu kwestionariuszach', () => {
  for (const id of ['kszof-b', 'kszof-wf']) {
    const O = require(path.join(ROOT, 'modules', id, 'renderer', 'lib', 'ocena.js'));
    for (const d of ['ocena', 'wopfu']) assert(O.DOC_TYPES.some((x) => x.id === d), `${id}: ${d}`);
    const src = fs.readFileSync(path.join(ROOT, 'modules', id, 'renderer', 'lib', 'ocena.js'), 'utf8');
    for (const p of ['śródroczna', 'roczna', 'okresowa (WOPFU)']) assert(src.includes(`'${p}'`), `${id}: okres ${p}`);
  }
});

test('ustawienia powłoki: okładka domyślnie włączona, zapis i scalanie', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'djin-'));
  const s = new DjinStore(dir);
  assert.strictEqual(s.data.cover.show, true);
  s.update({ cover: { show: false }, pion: 'wf' });
  const s2 = new DjinStore(dir);
  assert.strictEqual(s2.data.cover.show, false);
  assert.strictEqual(s2.data.pion, 'wf');
  assert.strictEqual(s2.data.hints, true, 'zmiana jednego ustawienia nie kasuje pozostałych');
});

test('Centrum AI: wybór modelu OpenRouter – darmowy na planie darmowym, najnowszy płatny po wykryciu kredytów', () => {
  const { pickModel } = HUBLIB;
  const models = [
    { id: 'deepseek/deepseek-v4-flash:free', created: 300, pricing: { prompt: '0', completion: '0' } },
    { id: 'deepseek/deepseek-v4-pro', created: 400, pricing: { prompt: '0.000001', completion: '0.000002' } },
    { id: 'deepseek/deepseek-r1:free', created: 100, pricing: { prompt: '0', completion: '0' } },
    { id: 'qwen/qwen4-max', created: 500, pricing: { prompt: '0.000002', completion: '0.000006' } },
    { id: 'openai/gpt-x', created: 900, pricing: { prompt: '0', completion: '0' } }
  ];
  assert.deepStrictEqual(pickModel(models, 'deepseek', 'free'), { model: 'deepseek/deepseek-v4-flash:free', free: true });
  assert.deepStrictEqual(pickModel(models, 'deepseek', 'paid'), { model: 'deepseek/deepseek-v4-pro', free: false });
  assert.strictEqual(pickModel(models, 'qwen', 'free'), null, 'brak darmowego Qwen → null (Djin przejdzie do innego konta)');
  assert.deepStrictEqual(pickModel(models, 'qwen', 'paid'), { model: 'qwen/qwen4-max', free: false });
});

test('Centrum AI: odpowiedź Grok Build (json) i rozpoznanie planu', () => {
  const { grokText, grokPlan } = HUBLIB;
  assert.strictEqual(grokText('{"result":"{\\"ok\\":true}","session_id":"x"}'), '{"ok":true}');
  assert.strictEqual(grokText('{"type":"start"}\n{"type":"result","response":"Gotowe"}'), 'Gotowe');
  assert.strictEqual(grokText('zwykły tekst'), 'zwykły tekst');
  assert.strictEqual(grokPlan('Plan: SuperGrok\ngrok-4.7').tier, 'paid');
  assert.strictEqual(grokPlan('Plan: Free\ngrok-4.7-mini').tier, 'free');
});

test('Claude startuje w planie darmowym (KSzOF): Claude Code nie jest używany bez wykrytego planu płatnego', () => {
  for (const id of ['kszof-b', 'kszof-wf']) {
    const P = require(path.join(ROOT, 'modules', id, 'main', 'ai', 'providers.js'));
    assert.strictEqual(P.effectiveTier({ plans: {}, detected: {} }, 'claude-code'), 'free', id);
    assert.strictEqual(P.effectiveTier({ plans: {}, detected: { 'claude-code': { tier: 'paid' } } }, 'claude-code'), 'paid', id);
    const chain = P.providerChain({ provider: 'codex', fallback: true, connected: { codex: true, 'claude-code': true } });
    assert(!chain.includes('claude-code'), id + ': darmowy Claude nie jest zastępstwem');
  }
});

test('kafelki: stałe, niepowtarzalne id, grupa, ikona, opis; role używają istniejących kafelków', () => {
  const icons = fs.readFileSync(path.join(ROOT, 'shell', 'icons.js'), 'utf8');
  const has = (n) => new RegExp(`^    ${n}: '`, 'm').test(icons);
  const ids = ROLE.TILES.map((t) => t.id);
  assert.strictEqual(new Set(ids).size, ids.length, 'powtórzone id kafelka');
  for (const t of ROLE.TILES) assert(ROLE.GROUPS.some((g) => g.id === t.group) && has(t.icon) && t.title && t.hint && t.start.action, t.id);
  assert.strictEqual(new Set(ROLE.ROLES.map((r) => r.id)).size, ROLE.ROLES.length);
  for (const r of ROLE.ROLES) {
    assert(has(r.icon) && r.tiles.includes('people') && r.tiles.includes('students'), r.id);
    for (const id of r.tiles) assert(ids.includes(id), `${r.id}: ${id}`);
    assert.strictEqual(new Set(r.tiles).size, r.tiles.length, r.id);
  }
  // nic nie jest niedostępne: każdy kafelek da się włączyć, a koordynator ma wszystkie
  assert.strictEqual(ROLE.roleOf('koordynator').tiles.length, ids.length);
});

test('kafelki: biały napis ma kontrast co najmniej 4,5:1', () => {
  const lum = (c) => { const v = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2]; };
  for (const c of [...ROLE.GROUPS.flatMap((g) => [g.acc, g.acc2]), ...ROLE.ROLES.map((r) => r.color)]) assert(1.05 / (lum(c) + 0.05) >= 4.5, `${c}: ${(1.05 / (lum(c) + 0.05)).toFixed(2)}`);
});

test('kafelki dokumentów zespołu i KSzOF prowadzą do ustalonych druków modułów', () => {
  for (const t of ROLE.TILES.filter((x) => x.doc)) { assert(CAT.byId(t.doc), t.id); assert.strictEqual(t.module, 'ipet'); assert.strictEqual(t.start.doc, t.doc); }
  for (const id of ['kszof-b', 'kszof-wf']) {
    const O = require(path.join(ROOT, 'modules', id, 'renderer', 'lib', 'ocena.js'));
    for (const t of ROLE.TILES.filter((x) => x.opinion && ROLE.available(x, id.slice(6)))) { assert(O.DOC_TYPES.some((d) => d.id === t.start.docType), `${id}: ${t.id}`); assert(O.PERIODS.includes(t.start.period), t.id); }
  }
  assert(!ROLE.available(ROLE.tileOf('ks-funkcjonalna'), 'wf'));
  assert(!ROLE.available(ROLE.tileOf('komplet'), 'b', true), 'komplet tylko na komputerze');
});

test('ukrywanie kafelków: zmiana dotyczy jednej roli, null przywraca domyślne', () => {
  const wf = ROLE.roleOf('wf'), t = ROLE.tileOf('ipet');
  assert(!ROLE.isOn(t, wf, {})); assert(ROLE.isOn(t, wf, { ipet: true })); assert(!ROLE.isOn(t, wf, { ipet: null }));
  assert(!ROLE.isOn(ROLE.tileOf('people'), wf, { people: false }));
  assert.strictEqual(ROLE.pionOf(wf, 'b'), 'wf'); assert.strictEqual(ROLE.pionOf(ROLE.roleOf('koordynator'), 'wf'), 'wf'); assert.strictEqual(ROLE.pionOf(ROLE.roleOf('logopeda'), undefined), 'b');
});

const RAW = {
  ipet: [{ id: 'a', personal: { imie: 'Jakub', nazwisko: 'Zieliński', dataUrodzenia: '2015-03-14', klasa: 'V b', nrOrzeczenia: '412' }, etap: 'SP2', documents: { ipet: { source: 'offline', sections: [{ title: 'Dane ucznia', local: true, content: 'Jakub Zieliński' }, { title: 'Cele', content: 'samodzielność' }] } } }],
  wzory: [{ key: 'wzory:1', personal: { imie: 'Ola', nazwisko: 'Kot' } }],
  'kszof-b': { people: [{ id: 'p1', firstName: 'Jakub', lastName: 'Zieliński', gender: 'm', birthDate: '2015-03-14', pesel: '15231401234' }, { id: 'p2', firstName: 'Jakub', lastName: 'Zieliński', gender: 'm', birthDate: '2010-01-01', klass: 'II PdP' }],
    opinions: [{ id: 'o1', docType: 'ocena', date: '2026-06-10', updatedAt: '2026-06-10', person: { firstName: 'Jakub', lastName: 'Zieliński', birthDate: '2015-03-14' }, school: { period: 'roczna', schoolYear: '2025/2026' }, generated: { all: { text: 'Opis funkcjonowania.' } }, recommendations: 'Dalsza praca.' }] },
  'kszof-wf': {}
};
test('„Dla kogo?”: jeden wpis na ucznia ze wszystkich modułów, imiennik z inną datą urodzenia osobno', () => {
  const p = DANE.pupils(RAW);
  assert.deepStrictEqual(p.map((s) => [s.nazwisko, s.dataUrodzenia || '', s.docs.length, s.ops['kszof-b'].length]), [['Kot', '', 0, 0], ['Zieliński', '2015-03-14', 1, 1], ['Zieliński', '2010-01-01', 0, 0]]);
  assert.strictEqual(p[1].pesel, '15231401234'); // uzupełnione z kartoteki KSzOF
  const roczna = { docType: 'ocena', period: 'roczna' };
  assert.strictEqual(DANE.openOpinion(p[1], 'kszof-b', roczna, '2025/2026').id, 'o1');
  assert.strictEqual(DANE.openOpinion(p[1], 'kszof-b', roczna, '2026/2027'), null); // nowy rok szkolny = nowa ocena
  assert.strictEqual(DANE.openOpinion(p[1], 'kszof-b', { docType: 'ocena', period: 'śródroczna' }, '2025/2026'), null);
  const o = DANE.toOpinion(p[1]); assert.strictEqual(o.person.gender, 'm'); assert.strictEqual(o.school.className, 'V b'); assert.strictEqual(o.school.orzeczenieNo, '412');
  assert.strictEqual(DANE.toOpinion(p[0]).person.gender, 'k');
});

test('arkusz KSzOF z klasy: pewny – od razu, niejednoznaczny – pytanie', () => {
  for (const id of ['kszof-b', 'kszof-wf']) {
    const { PRESETS } = require(path.join(ROOT, 'modules', id, 'main', 'presets-default.js'));
    const day = new Date('2026-12-29'); const f = (s) => DANE.sheetFor(s, PRESETS, day);
    assert.strictEqual(f({ klasa: 'V b' }), 'k48'); assert.strictEqual(f({ klasa: 'VIII' }), 'k48'); assert.strictEqual(f({ klasa: '4a' }), 'k48');
    assert.strictEqual(f({ klasa: 'III a', dataUrodzenia: '2017-01-01' }), 'k13'); assert.strictEqual(f({ klasa: 'II', dataUrodzenia: '2008-01-01' }), 'pdp');
    assert.strictEqual(f({ klasa: 'II', etap: 'SPdP' }), 'pdp'); assert.strictEqual(f({ klasa: 'I PdP' }), 'pdp'); assert.strictEqual(f({ klasa: 'II' }), null); assert.strictEqual(f({}), null);
    assert.strictEqual(DANE.sheetFor({ klasa: 'V' }, [...PRESETS, { id: 'x', version: 'k48' }], day), null); // dwie szkoły z tym arkuszem
  }
});

test('nowe pismo z dokumentów ucznia w Djinie: bez części z danymi osobowymi i bez cudzych dokumentów', () => {
  const d = DANE.pupilDocs(RAW, { imie: 'Jakub', nazwisko: 'Zieliński', dataUrodzenia: '2015-03-14' });
  assert.deepStrictEqual(d.map((x) => x.id), ['ipet:ipet', 'kszof-b:o1']);
  assert(d[0].draft && d[0].text === 'Cele\nsamodzielność', d[0].text); assert(/Opis funkcjonowania/.test(d[1].text) && /Dalsza praca/.test(d[1].text));
  assert.strictEqual(DANE.pupilDocs(RAW, { imie: 'Ola', nazwisko: 'Kot' }).length, 0);
});

test('dane szkoły: jedno okno wypełnia wszystkie moduły, a nieruszone pola nie nadpisują innych wpisów', () => {
  const empty = { ipet: { school: { rokSzkolny: '2026/2027' } }, 'kszof-b': { profile: { title: 'nauczyciel' } }, 'kszof-wf': { profile: { title: 'nauczyciel wychowania fizycznego' } }, wzory: {} };
  const form = { nazwa: 'SOSW nr 1', adres: 'ul. Długa 1\n00-001 Brzozowo', miejscowosc: 'Brzozowo', dyrektor: 'Maria Lis', rokSzkolny: '2026/2027', autor: 'Anna Nowak', funkcja: 'wychowawca' };
  const p = DANE.schoolPatches(empty, form);
  assert.deepStrictEqual(p.ipet, { school: { nazwa: 'SOSW nr 1', miejscowosc: 'Brzozowo', dyrektor: 'Maria Lis' } });
  assert.deepStrictEqual(p['kszof-b'].profile, { institution: 'SOSW nr 1\nul. Długa 1\n00-001 Brzozowo', city: 'Brzozowo', name: 'Anna Nowak', title: 'wychowawca' });
  assert(!('title' in p['kszof-wf'].profile)); assert.strictEqual(p.wzory.szkola, 'SOSW nr 1');
  assert(!(DANE.schoolPatches(empty, { nazwa: 'SOSW nr 1' }).ipet.school.rokSzkolny === ''), 'pominięte pole nie kasuje wpisu');
  const set = { ...empty, 'kszof-b': { profile: { institution: 'Inny nagłówek\nkod', city: 'Brzozowo', name: 'A. N.', title: 'nauczyciel' } } };
  const same = DANE.schoolPatches(set, DANE.readSchool(set));
  assert(!same['kszof-b'], JSON.stringify(same)); // bez zmian w oknie = bez zmian w wypełnionym module
});

// ── Zapisz / Odczytaj i usuwanie zbiorcze ──
const copy = (x) => JSON.parse(JSON.stringify(x));
const doc1 = (text, o = {}) => ({ sections: [{ title: 'Treść', content: text }], source: 'offline', updatedAt: '2026-10-01', ...o });
const DB = () => ({
  ipet: { settings: { school: { nazwa: 'SOSW nr 1' }, team: [], ai: { provider: 'codex' } }, outbox: [{ at: 'x' }], students: {
    a: { id: 'a', personal: { imie: 'Jakub', nazwisko: 'Zieliński', dataUrodzenia: '2015-03-14', klasa: 'V b' }, codes: ['AUTYZM'], documents: { ipet: doc1('Jakub – cele', { edited: true }), wopfu: doc1('wzorzec') }, scans: [{ id: 's1.jpg', name: 'orzeczenie' }], agent: { status: 'done' } },
    b: { id: 'b', personal: { imie: 'Ola', nazwisko: 'Kot' }, documents: {}, scans: [] } } },
  'kszof-b': { settings: { profile: {}, ai: { provider: 'api' } }, people: [{ id: 'p1', firstName: 'Jakub', lastName: 'Zieliński', birthDate: '2015-03-14' }, { id: 'p2', firstName: 'Ola', lastName: 'Kot' }], opinions: [{ id: 'o1', docType: 'ocena', date: '2026-06-10', updatedAt: '2026-06-10', person: { firstName: 'Jakub', lastName: 'Zieliński' }, school: { period: 'roczna' } }, { id: 'o2', docType: 'wopfu', updatedAt: '2026-06-11', person: { firstName: 'Ola', lastName: 'Kot' }, school: {} }] },
  'kszof-wf': { settings: { profile: {} }, people: [], opinions: [] },
  wzory: { settings: {}, students: [], drafts: [{ id: 'd1', kind: 'szablon', templateId: 't1', title: 'Notatka', studentKey: 'ipet:a', studentName: 'Jakub Zieliński', updatedAt: '2026-10-02' }, { id: 'd2', kind: 'template', title: 'Odbiór', studentKey: 'ipet:b', studentName: 'Ola Kot', updatedAt: '2026-10-02' }, { id: 'd3', kind: 'szablon', templateId: 't1', title: 'Lista', studentKey: '', studentName: '' }], myTemplates: [{ id: 't1', name: 'Notatka', file: 't1.docx' }] }
});
const EMPTY = () => ({ ipet: { settings: { ai: { provider: 'codex' } }, students: {} }, 'kszof-b': { settings: { ai: { provider: 'local' } }, opinions: [], people: [] }, 'kszof-wf': { settings: {}, opinions: [], people: [] }, wzory: { settings: {}, students: [], drafts: [], myTemplates: [] } });
const FILE = (D) => ({ app: '0', created: '2026-12-29', data: ZBIOR.collect(D), scans: { 'a/s1.jpg': 'U0tBTg==' }, templates: { 't1.docx': 'RE9DWA==' } });
const ctxId = () => ({ newId: ((n) => () => 'nowy' + (++n))(0) });

test('usuwanie: uczeń znika ze wszystkich modułów i z kopii zapasowych, inni zostają', () => {
  const D = DB(), bak = copy(D['kszof-b']); bak.opinions.push({ id: 'stara', person: { firstName: 'Jakub', lastName: 'Zieliński' }, school: {} });
  const key = ZBIOR.listAll(D).uczniowie.find((s) => /Zieliński/.test(s.name)).id;
  const R = ZBIOR.remove(D, { uczniowie: [key] });
  assert.deepStrictEqual(R.counts, { uczniowie: 1, dokumenty: 2, oceny: 1, pisma: 1, skany: 1, szablony: 0, wysylki: 0 });
  assert.deepStrictEqual(R.scanDirs, ['a']);
  assert(!/Zieli|Jakub/.test(JSON.stringify(D)), 'zostały dane'); assert(D.ipet.students.b && D['kszof-b'].opinions.length === 1 && D.wzory.drafts.length === 2 && D.wzory.myTemplates.length === 1);
  assert(ZBIOR.strip({ 'kszof-b': bak }, R.X) && !/Zieli/.test(JSON.stringify(bak)) && bak.opinions.length === 1, JSON.stringify(bak));
});

test('usuwanie: imiennik z inną datą urodzenia nie znika przy okazji', () => {
  const D = DB(); D.ipet.students.c = { id: 'c', personal: { imie: 'Jakub', nazwisko: 'Zieliński', dataUrodzenia: '2010-01-01' }, documents: {}, scans: [] };
  D.wzory.drafts.push({ id: 'd4', title: 'x', studentKey: 'ipet:c', studentName: 'Jakub Zieliński' });
  const R = ZBIOR.remove(D, { uczniowie: ['ipet:c'] });
  assert.strictEqual(R.counts.uczniowie, 1); assert(D.ipet.students.a && !D.ipet.students.c); assert.strictEqual(D['kszof-b'].opinions.length, 2); assert.deepStrictEqual(D.wzory.drafts.map((d) => d.id), ['d1', 'd2', 'd3']);
});

test('usuwanie: pojedyncze pozycje i wszystko naraz (ustawienia zostają)', () => {
  const D = DB(); ZBIOR.remove(D, { dokumenty: ['a|wopfu'], oceny: ['kszof-b|o2'], pisma: ['d3'], skany: ['a'] });
  assert.deepStrictEqual(Object.keys(D.ipet.students.a.documents), ['ipet']); assert.deepStrictEqual(D.ipet.students.a.scans, []); assert.deepStrictEqual(D['kszof-b'].opinions.map((o) => o.id), ['o1']); assert.strictEqual(D.wzory.drafts.length, 2);
  const L = ZBIOR.listAll(D); ZBIOR.remove(D, Object.fromEntries(Object.entries(L).map(([k, v]) => [k, v.map((x) => x.id)])));
  assert(Object.values(ZBIOR.listAll(D)).every((x) => !x.length)); assert(!/Zieli|Kot|Jakub/.test(JSON.stringify(D))); assert.strictEqual(D.ipet.settings.school.nazwa, 'SOSW nr 1');
});

test('plik: bez kont AI, dziennika wysyłek i pracy agenta', () => { const t = JSON.stringify(FILE(DB())); assert(!/"ai"|codex|outbox|"agent"/.test(t), t.slice(0, 200)); });

test('odczyt na pustym urządzeniu: wszystko wraca, skany i szablony do zapisania, konta AI nietknięte', () => {
  const D = EMPTY(), F = FILE(DB()), C = ZBIOR.contents(F, D);
  assert(C.people.length === 2 && C.people.every((p) => !p.match) && C.cats.every((c) => c.on), JSON.stringify(C));
  const R = ZBIOR.merge(D, F, { cats: C.cats.map((c) => c.id), people: C.people.map((p) => p.id) }, ctxId());
  assert.deepStrictEqual(R.counts, { nowi: 2, uzupelnieni: 0, dokumenty: 2, oceny: 2, pisma: 3, skany: 1, szablony: 1, ustawienia: 1, zostaly: 0 });
  assert.deepStrictEqual(Object.keys(R.scans), ['a/s1.jpg']); assert.deepStrictEqual(Object.keys(R.files), ['t1.docx']);
  assert.strictEqual(D.ipet.settings.ai.provider, 'codex'); assert.strictEqual(D['kszof-b'].settings.ai.provider, 'local'); assert.strictEqual(D.ipet.settings.school.nazwa, 'SOSW nr 1');
});

test('odczyt: karty i oceny bez wpisanego nazwiska też wracają', () => {
  const G = DB(); G.ipet.students.z = { id: 'z', personal: {}, documents: { ipet: doc1('x') }, scans: [] }; G['kszof-wf'].opinions.push({ id: 'o9', person: {}, school: {} });
  const D = EMPTY(), F = FILE(G), C = ZBIOR.contents(F, D); assert.strictEqual(C.cats.find((c) => c.id === 'inne').count, 3);
  ZBIOR.merge(D, F, { cats: ['inne'], people: [] }, ctxId()); assert.deepStrictEqual(Object.keys(D.ipet.students), ['z']); assert.strictEqual(D['kszof-wf'].opinions.length, 1); assert.strictEqual(D.wzory.drafts.length, 1);
});

test('odczyt wybiórczy: tylko wskazany uczeń i rodzaj danych; ten sam uczeń z innym id łączy się w jedną kartę', () => {
  const D = EMPTY(); D.ipet.students.x = { id: 'x', personal: { imie: 'Jakub', nazwisko: 'Zieliński', klasa: 'VI a' }, codes: [], documents: { ipet: doc1('wzorzec'), wopfu: doc1('moje', { edited: true }) }, scans: [] };
  const F = FILE(DB()), C = ZBIOR.contents(F, D), jakub = C.people.find((p) => /Zieliński/.test(p.name)); assert(jakub.match);
  const R = ZBIOR.merge(D, F, { cats: ['karty', 'dokumenty', 'pisma', 'skany'], people: [jakub.id] }, ctxId());
  assert.deepStrictEqual(Object.keys(D.ipet.students), ['x']); const s = D.ipet.students.x;
  assert.strictEqual(s.personal.klasa, 'VI a'); assert.strictEqual(s.personal.dataUrodzenia, '2015-03-14'); // tylko puste pola
  assert(/cele/.test(s.documents.ipet.sections[0].content) && s.documents.wopfu.sections[0].content === 'moje', 'opracowany dokument zastępuje wzorzec, wzorzec nie zastępuje mojego');
  assert.deepStrictEqual(Object.keys(R.scans), ['x/s1.jpg']); assert.strictEqual(D.wzory.drafts[0].studentKey, 'ipet:x'); assert.strictEqual(D.wzory.drafts.length, 1);
  assert.strictEqual(D.wzory.myTemplates.length, 1, 'pismo potrzebuje swojego szablonu'); assert(!/Kot/.test(JSON.stringify(D))); assert.strictEqual(D['kszof-b'].opinions.length, 0);
  const again = ZBIOR.merge(D, F, { cats: ['karty', 'dokumenty', 'pisma', 'skany'], people: [jakub.id] }, ctxId()).counts; assert.strictEqual(again.dokumenty + again.pisma + again.skany + again.szablony, 0, 'drugi odczyt niczego nie dubluje');
});

test('odczyt: różne wersje – nowsza wygrywa albo zostaje moja', () => {
  for (const mine of [false, true]) {
    const D = DB(); D['kszof-b'].opinions[0].summary = 'moje'; const G = DB(); Object.assign(G['kszof-b'].opinions[0], { summary: 'z pliku', updatedAt: '2026-07-01' }); Object.assign(G.ipet.students.a.documents.ipet, doc1('nowsze', { edited: true, updatedAt: '2026-11-01' }));
    const F = FILE(G), C = ZBIOR.contents(F, D); assert.strictEqual(C.people.reduce((n, p) => n + p.conflicts, 0), 2);
    const R = ZBIOR.merge(D, F, { cats: ['dokumenty', 'oceny'], people: C.people.map((p) => p.id), mine }, ctxId());
    assert.strictEqual(D['kszof-b'].opinions[0].summary, mine ? 'moje' : 'z pliku'); assert(new RegExp(mine ? 'cele' : 'nowsze').test(D.ipet.students.a.documents.ipet.sections[0].content)); assert.strictEqual(R.counts.zostaly, mine ? 2 : 0);
  }
});

test('zaszyfrowany plik: odczyt z hasłem; złe hasło, zmieniony bajt, obcy plik i słabe parametry są odrzucane', async () => {
  const pw = SKARBIEC.generatePassword(); assert(/^([A-Z2-9]{4}-){5}[A-Z2-9]{4}$/.test(pw), pw);
  const buf = await SKARBIEC.seal(FILE(DB()), pw);
  assert(!/Zieli|Jakub|2026|kszof/.test(Buffer.from(buf).toString('latin1')), 'jawne dane w pliku');
  const h = JSON.parse(Buffer.from(SKARBIEC.inspect(buf).head).toString('utf8').replace(/^[^{]*/, '')); assert.deepStrictEqual([h.kdf, h.m, h.t, h.p, h.cipher], ['argon2id', 131072, 3, 4, 'aes-256-gcm']);
  assert.strictEqual((await SKARBIEC.unseal(buf, pw)).data.ipet.students.a.personal.nazwisko, 'Zieliński');
  await assert.rejects(SKARBIEC.unseal(buf, pw.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A'))), /Nieprawidłowe hasło/);
  const bad = buf.slice(); bad[bad.length - 30] ^= 1; await assert.rejects(SKARBIEC.unseal(bad, pw), /zmieniony/);
  assert.throws(() => SKARBIEC.inspect(new Uint8Array(Buffer.from('SHZVAULT coś innego'))), /nie jest plik/);
  const weak = await SKARBIEC.seal({ data: {} }, pw, { kdf: { m: 1024 } }); assert.throws(() => SKARBIEC.inspect(weak), /niebezpieczne/);
  await assert.rejects(SKARBIEC.seal({}, 'krótkie'), /14 znaków/); assert(!SKARBIEC.passwordStrength('haslohaslohaslo').ok); assert(SKARBIEC.passwordStrength('Zielony 7 traktor pije kompot').ok);
});

(async () => {
  await require('./dok-tests.js')(test);
  for (const [name, fn] of tests) {
    try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.log('  ✗ ' + name + '\n    ' + (e.stack || e).toString().split('\n').slice(0, 3).join('\n    ')); }
  }
  console.log(`\n${passed} zaliczonych, ${failed} niezaliczonych`);
  process.exit(failed ? 1 : 0);
})();
