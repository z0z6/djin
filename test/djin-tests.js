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

(async () => {
  await require('./dok-tests.js')(test);
  for (const [name, fn] of tests) {
    try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed++; console.log('  ✗ ' + name + '\n    ' + (e.stack || e).toString().split('\n').slice(0, 3).join('\n    ')); }
  }
  console.log(`\n${passed} zaliczonych, ${failed} niezaliczonych`);
  process.exit(failed ? 1 : 0);
})();
