'use strict';
// Test całej aplikacji w Electronie (na serwerze: xvfb-run -a node test/e2e-djin.js):
// start powłoki bez intro, każdy kafelek otwiera właściwy moduł i właściwe miejsce, Wzory składają DOCX.
const { spawnSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const assert = require('assert');

const electron = process.env.DJIN_ELECTRON || require('electron'); // ścieżka do binarki (DJIN_ELECTRON – np. Electron 22 dla wersji win7)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'djin-e2e-'));
const data = path.join(tmp, 'dane'), shots = path.join(tmp, 'zrzuty'), exp = path.join(tmp, 'eksport');
fs.mkdirSync(data, { recursive: true });
fs.writeFileSync(path.join(data, 'djin.json'), JSON.stringify({ cover: { show: false } }));

const enc = encodeURIComponent;
// powrót do kafelków i kliknięcie kafelka po stałym id (src/shell/role.js)
const tile = (id) => `document.querySelector('.tb-home') && document.querySelector('.tb-home').click(); new Promise(r => setTimeout(() => { document.querySelector('[data-tile="${id}"]').click(); r(true); }, 600))`;
const who = (name) => `document.querySelector('.who-row[data-who^="${name}"]').click(); true`;
const steps = [
  ['info.json', 'shell', 'djin.info()', 0],
  // pierwszy start: wybór roli → kafelki tej roli; dane szkoły jednym oknem dla wszystkich modułów
  ['rola.json', 'shell', "JSON.stringify({ view: S.view, roles: document.querySelectorAll('.role-tile').length, tiles: document.querySelectorAll('.tile').length })", 0],
  ['rola', 'shell', "document.querySelector('[data-role=wychowawca]').click(); true", 900],
  ['rola2.json', 'shell', "JSON.stringify({ role: S.settings.role, tiles: [...document.querySelectorAll('.tile')].map((t) => t.dataset.tile), setup: [...document.querySelectorAll('[data-setup]')].map((b) => b.dataset.setup) })", 0],
  ['szkola', 'shell', "document.querySelector('[data-setup=school]').click(); new Promise((r) => setTimeout(() => { for (const [k, v] of [['nazwa', 'SOSW nr 1'], ['miejscowosc', 'Brzozowo'], ['dyrektor', 'Maria Lis'], ['autor', 'Anna Nowak'], ['funkcja', 'wychowawca']]) { const e = document.querySelector(`[data-school=${k}]`); e.value = v; e.dispatchEvent(new Event('input')); } [...document.querySelectorAll('.sheet .btn')].pop().click(); r(true); }, 400))", 900],
  ['szkola.json', 'shell', "djin.school().then((s) => JSON.stringify({ s, setup: [...document.querySelectorAll('[data-setup]')].map((b) => b.dataset.setup) }))", 0],
  // „Dostosuj kafelki”: ukrycie jednego, włączenie drugiego, zapis dla roli
  ['dostosuj', 'shell', "document.getElementById('tiles-edit').click(); (async () => { const w = () => new Promise((r) => setTimeout(r, 250)); await w(); document.querySelector('[data-tile=ks-druk]').click(); await w(); document.querySelector('[data-tile=dla-rodzicow]').click(); await w(); document.getElementById('tiles-done').click(); return true; })()", 500],
  ['dostosuj.json', 'shell', "djin.settings().then((s) => JSON.stringify({ saved: s.tiles.wychowawca, tiles: [...document.querySelectorAll('.tile')].map((t) => t.dataset.tile) }))", 0],
  ['home', 'shell', '1', 800],
  ['t-ipet', 'shell', tile('ipet'), 3500],
  ['ipet.json', 'ipet', 'JSON.stringify({ view: state.view, want: window.__djinWant })', 0],
  ['t-roczna', 'shell', tile('ks-roczna'), 3000],
  ['b-sheet.json', 'kszof-b', "JSON.stringify({ sheet: !!document.querySelector('#sheet-root .sheet'), doc: (document.querySelector('#sheet-root .segmented .on, #sheet-root .seg .on, #sheet-root [aria-selected=true]') || {}).textContent || '' })", 0],
  ['b-create', 'kszof-b', "document.querySelector('#sheet-root .btn.primary').click(); true", 2000],
  ['b-op.json', 'kszof-b', 'JSON.stringify({ view: state.view, docType: state.op && state.op.docType, period: state.op && state.op.school.period })', 0],
  ['b-export.json', 'kszof-b', "(async () => { state.op.person.firstName = 'Ala'; state.op.person.lastName = 'Testowa'; await api.saveOpinion(state.op); const a = await api.exportOpinion(state.op.id, 'docx'); const b = await api.exportOpinion(state.op.id, 'pdf'); return JSON.stringify({ a: a && a.path, b: b && b.path }); })()", 0],
  ['b-settings', 'kszof-b', "Promise.resolve(go('settings')).then(() => true)", 700],
  ['b-tabs.json', 'kszof-b', "JSON.stringify({ tabs: [...document.querySelectorAll('.settings-tabs .segmented > button')].map((b) => b.textContent.trim()) })", 0],
  ['b-pill', 'kszof-b', "state.settingsTab = 'ai'; go('settings'); true", 1500],
  ['b-pill.json', 'shell', "JSON.stringify({ view: S.view, api: !!document.getElementById('ai-api'), local: !!document.getElementById('ai-local') })", 0],
  ['b-local', 'shell', "window.openTask({ module: 'kszof-b', title: 'Model lokalny', group: 'Centrum AI', start: { action: 'settings-ai' } }); true", 2500],
  ['b-local.json', 'kszof-b', "JSON.stringify({ panel: document.body.classList.contains('djin-ai-panel'), tabsHidden: getComputedStyle(document.querySelector('.settings-tabs')).display === 'none', ai: state.view === 'settings' && state.settingsTab === 'ai' })", 0],
  ['i-tabs.json', 'ipet', "go('settings'); new Promise((r) => setTimeout(() => r(JSON.stringify({ tabs: [...document.querySelectorAll('.settings-tabs .segmented > button')].map((b) => b.textContent.trim()), banner: !!document.querySelector('.connect-banner') })), 600))", 0],
  ['ipet-guard.json', 'ipet', "api.aiRun({ task: 'test', system: 'x', prompt: 'PESEL ucznia 44051401359' }).then(() => JSON.stringify({ blocked: false }), (e) => JSON.stringify({ blocked: /Strażnik/.test(e.message), msg: e.message }))", 0],
  ['hub-claude.json', 'shell', "djin.aiCenter.use('claude-code').then(() => JSON.stringify({ ok: true }), (e) => JSON.stringify({ blocked: /Pro/.test(e.message) }))", 0],
  ['hub-use.json', 'shell', "djin.aiCenter.use('deepseek').then((s) => JSON.stringify(s))", 0],
  ['hub-run.json', 'ipet', "api.aiRun({ task: 'test', system: 'Test.', prompt: 'Opisz krótko funkcjonowanie ucznia {{UCZEN}}.' }).then(() => JSON.stringify({ routed: false }), (e) => JSON.stringify({ routed: /OpenRouter/.test(e.message), msg: e.message }))", 0],
  ['hub-run-b.json', 'kszof-b', "api.testAi ? api.testAi('deepseek').then(() => JSON.stringify({ routed: false }), (e) => JSON.stringify({ routed: /OpenRouter/.test(e.message), msg: e.message })) : JSON.stringify({ routed: 'n/a' })", 0],
  ['hub-none.json', 'shell', "djin.aiCenter.use('none').then(() => '{}')", 0],
  ['t-wzory', 'shell', tile('wzory'), 3000],
  ['wz-doc', 'wzory', "state.student = { key: 'x', personal: { imie: 'Ala', nazwisko: 'Testowa', klasa: 'II a' } }; openTemplate('kopia_potwierdzenie'); exportDocx(currentDoc(), 'test').then(() => true)", 1500],
  // uczniowie z dokumentów: Word, stary Word, wykaz klasy i zdjęcie orzeczenia (OCR)
  ['u-dodaj', 'shell', "document.querySelector('.tb-home').click(); new Promise(r => setTimeout(() => { document.querySelector('[data-tile=people]').click(); r(true); }, 500))", 1500],
  ['u-tabela', 'wzory', "intakeAdd(['informacja-1.docx', 'informacja-2.docx', 'wykaz.docx', 'orzeczenie-zdjecie.jpg'].map(__F)).then(() => true)", 800],
  ['u-tabela.json', 'wzory', "JSON.stringify({ view: state.view, files: state.intake.files.map((x) => x.status), rows: state.intake.rows.map((r) => [r.v.lastName, r.v.firstName, r.v.birthDate, r.v.klasa, r.v.codes.join('+'), r.files.length, r.extra.pesel]) })", 0],
  ['u-zapis', 'wzory', "document.getElementById('intake-save').click(); true", 2500],
  ['u-pool.json', 'wzory', "document.querySelector('.sheet-overlay .icon-btn').click(); JSON.stringify(state.pool.map((s) => [s.personal.nazwisko, s.source, (s.codes || []).length]))", 0],
  // szablon z dokumentu → dokument innego ucznia → Word i PDF → poprawka szablonu
  ['s-nowy', 'wzory', "go('own'); openOwnNew(__F('informacja-1.doc')); document.getElementById('own-run').click(); true", 2500],
  ['s-szkic.json', 'wzory', "JSON.stringify({ view: state.view, name: state.ownEdit.name, fields: state.ownEdit.fields.length, auto: state.ownEdit.fields.filter((f) => f.source).length, chips: document.querySelectorAll('.own-paper .fchip').length })", 0],
  ['s-zapis', 'wzory', "document.getElementById('own-save').click(); true", 1800],
  ['s-utworz', 'wzory', "document.querySelector('[data-own] .btn.primary').click(); [...document.querySelectorAll('.own-people input')].find((i) => /Zawada/.test(i.parentElement.textContent)).click(); [...document.querySelectorAll('.sheet-overlay .btn.primary')].pop().click(); true", 1800],
  ['s-doc.json', 'wzory', "(async () => { const a = await ownExport('docx'), b = await ownExport('pdf'); return JSON.stringify({ docx: a.path, pdf: b.path, live: document.getElementById('own-live').textContent, drafts: state.drafts.filter((d) => d.kind === 'szablon').length }); })()", 0],
  ['s-popraw.json', 'wzory', "(async () => { go('own'); await editOwn(state.myTemplates[0]); const n = state.ownEdit.fields.length; document.getElementById('own-save').click(); for (let i = 0; i < 50 && state.view !== 'own'; i++) await new Promise((r) => setTimeout(r, 100)); await openDraft(state.drafts.find((d) => d.kind === 'szablon').id); return JSON.stringify({ n, after: state.myTemplates[0].fields.length, count: state.myTemplates.length, view: state.view }); })()", 0],
  ['s-zdjecie.json', 'wzory', "(async () => { openOwnNew(__F('informacja-zdjecie.jpg')); document.getElementById('own-run').click(); for (let i = 0; i < 240 && !state.ownEdit; i++) await new Promise((r) => setTimeout(r, 500)); const E = state.ownEdit; return JSON.stringify({ name: E.name, sources: E.fields.map((f) => f.source).filter(Boolean), tables: E.tables.length, text: E.parts.length }); })()", 0],
  ['s-dawny.json', 'wzory', "(async () => { state.ownEdit = null; const b = await DocxExport.build({ title: 'Dawny wzór', school: '', sections: [{ key: 'a', content: 'Imię i nazwisko ucznia: ..........\\nKlasa: ..........' }] }); await api.saveOwnTemplate({ name: 'Dawny wzór', base64: b, fields: [{ label: 'x' }] }); await loadState(); go('own'); const card = !!document.querySelector('[data-own]'); await useOwnTemplate(state.myTemplates.find((t) => t.name === 'Dawny wzór')); return JSON.stringify({ card, fields: state.own.fields.length, table: !!document.querySelector('.tbl.fields') }); })()", 0],
  // komplet: szablon z druku, dawny wzór i wzór urzędowy dla dwojga uczniów
  ['k-tile', 'shell', tile('komplet'), 2000],
  ['k-komplet.json', 'wzory', `(async () => { const view = state.view; const docs = batchDocs(); const sz = docs.find((d) => d.own && d.own.kind === 'szablon'), dw = docs.find((d) => d.title === 'Dawny wzór');
    for (const d of [sz, dw, docs.find((x) => x.id === 'tpl:kopia_potwierdzenie')]) await batchToggle(d, true);
    state.pool.filter((s) => ['Zawada', 'Sikora'].includes(s.personal.nazwisko)).forEach((s) => B.who.add(s.key)); rerender(); const label = document.getElementById('batch-run').textContent;
    const r = await batchRun(); return JSON.stringify({ view, first: !!docs[0].own, label, saved: r.saved, errors: r.errors, path: r.path, sz: sz.title }); })()`, 700],
  // dodani uczniowie w Asystencie IPET (wzorcowe dokumenty bez AI) i w kartotece KSzOF
  ['u-ipet', 'shell', "window.openTask({ module: 'ipet', title: 'Moi uczniowie', group: 'Uczniowie', start: { action: 'students' } }); true", 2000],
  ['u-ipet2', 'ipet', "go('student', { studentId: state.students.find((s) => s.personal.nazwisko === 'Nowakowski').id, tab: 'docs' }); true", 2000],
  ['u-ipet.json', 'ipet', "JSON.stringify(state.students.map((s) => ({ n: s.personal.nazwisko, docs: Object.keys(s.documents || {}).length, scans: s.scans.length, agent: !!s.agent, anon: s.anonText || '' })))", 0],
  // „Dla kogo?”: uczeń z listy → od razu ocena z jego danymi, właściwy arkusz; drugi raz otwiera tę samą
  ['u-kszof', 'shell', tile('ks-roczna'), 900],
  ['kto', 'shell', who('Nowakowski'), 3000],
  ['u-kszof.json', 'kszof-b', "JSON.stringify(state.people.map((p) => [p.lastName, p.firstName, p.gender, p.birthDate]))", 0],
  ['kto-op.json', 'kszof-b', "JSON.stringify({ id: state.op.id, name: opName(state.op), docType: state.op.docType, period: state.op.school.period, klasa: state.op.school.className, version: state.op.version, tab: state.edTab, inst: state.settings.profile.institution, title: state.settings.profile.title })", 0],
  ['kto-tekst', 'kszof-b', "state.op.recommendations = 'Jakub potrzebuje przerw.'; api.saveOpinion(state.op).then(() => true)", 100],
  ['kto2', 'shell', tile('ks-roczna'), 900],
  ['kto2-b', 'shell', who('Nowakowski'), 2000],
  ['kto2.json', 'kszof-b', "JSON.stringify({ id: state.op.id, n: state.list.filter((o) => /Nowakowski/.test(o.name)).length })", 0],
  // ustalony druk, którego uczeń jeszcze nie ma: wersja wzorcowa bez AI
  ['kto3', 'shell', tile('dla-rodzicow'), 900],
  ['kto3-b', 'shell', who('Zawada'), 2500],
  ['kto3.json', 'ipet', "JSON.stringify({ view: state.view, doc: state.docType, name: student().personal.nazwisko, sections: student().documents.zalecenia_dom.sections.length, source: student().documents.zalecenia_dom.source, menu: getComputedStyle(document.getElementById('sidebar')).flexDirection })", 0],
  // nowe pismo na podstawie IPET-u i oceny, które są już w Djinie
  ['zrodlo', 'shell', tile('zrodlo'), 1500],
  ['zrodlo.json', 'wzory', "(async () => { state.student = state.pool.find((s) => s.personal.nazwisko === 'Nowakowski'); rerender(); for (let i = 0; i < 40 && !document.querySelector('[data-djin]'); i++) await new Promise((r) => setTimeout(r, 100)); const ids = [...document.querySelectorAll('[data-djin]')].map((b) => b.dataset.djin); document.querySelector('[data-djin=\"ipet:ipet\"]').click(); document.querySelector('[data-djin^=kszof-b]').click(); const anon = anonymize(state.src.text).text; const files = state.src.files.length; await generate(false); const view = state.view; state.view = 'source'; state.student = state.pool.find((s) => s.personal.nazwisko === 'Zawada'); dropDjinDocs(); return JSON.stringify({ ids, files, leak: /Jakub|Nowakowsk/.test(anon), prz: /potrzebuje przerw/.test(anon), view, after: state.src.files.length, sheets: document.querySelectorAll('#sheet-root > *').length }); })()", 0],
  // zmiana roli w Ustawieniach: inne kafelki, właściwy kwestionariusz
  ['wf', 'shell', "document.querySelector('.tb-gear').click(); new Promise((r) => setTimeout(() => { document.getElementById('role-change').click(); document.querySelector('[data-role=wf]').click(); r(true); }, 900))", 1200],
  ['wf.json', 'shell', "JSON.stringify({ role: S.settings.role, tiles: [...document.querySelectorAll('.tile')].map((t) => t.dataset.tile), module: moduleOf(ROLE.tileOf('ks-roczna')), seg: !!document.querySelector('.seg') })", 0],
  // Zapisz → usuń jednego ucznia (jego ocena jest otwarta w module) → Odczytaj tylko jego → usuń wszystko
  ['z-otworz', 'shell', "S.view === 'home' && openTask({ module: 'kszof-b', title: 'x', group: 'x', start: { action: 'list' } }); true", 1200],
  ['z-op', 'kszof-b', "openOpinion(state.list.find((o) => /Nowakowski/.test(o.name)).id).then(() => { state.op.summary = 'Zmiana tuż przed zapisem.'; touch(); return true; })", 50],
  ['z-zapisz', 'shell', "document.getElementById('tb-save').click(); new Promise((r) => setTimeout(() => { document.getElementById('pw-gen').click(); window.__pw = document.querySelector('.pw-code').textContent; document.getElementById('pw-known').click(); document.querySelector('.sheet .btn.gold').click(); r(true); }, 1500))", 6000],
  ['z-zapisz.json', 'shell', "JSON.stringify({ text: document.querySelector('.sheet').textContent })", 0],
  ['z-usun', 'shell', "document.querySelector('.sheet .btn.gold').click(); showClean(); new Promise((r) => setTimeout(() => { [...document.querySelectorAll('.clean-row')].find((x) => /Nowakowski/.test(x.textContent)).querySelector('input').click(); setTimeout(() => { document.getElementById('clean-run').click(); setTimeout(() => { document.querySelector('.sheet .btn.danger').click(); r(true); }, 500); }, 200); }, 900))", 5000],
  ['z-usun.json', 'shell', "djin.data.list().then((l) => JSON.stringify({ l: JSON.stringify(l), n: l.uczniowie.length }))", 0],
  ['z-odczyt', 'shell', "document.getElementById('tb-load').click(); new Promise((r) => setTimeout(() => { document.querySelector('.sheet input').value = window.__pw; document.querySelector('.sheet .btn.gold').click(); r(true); }, 700))", 5000],
  ['z-wybor', 'shell', "document.getElementById('pick-all').click(); document.querySelector('[data-pick^=Nowakowski]').click(); document.querySelector('[data-cat=skany]').click(); document.querySelector('.sheet.wide .btn.gold').click(); true", 4500],
  ['z-odczyt.json', 'shell', "djin.data.list().then((l) => JSON.stringify({ text: document.querySelector('.sheet').textContent, uczniowie: l.uczniowie.map((x) => x.name), skany: l.skany.length, oceny: l.oceny.filter((x) => /Nowakowski/.test(x.name)).length }))", 0],
  ['z-otworz2', 'shell', "document.querySelector('.sheet .btn.gold').click(); openTask({ module: 'kszof-b', title: 'x', group: 'x', start: { action: 'list' } }); true", 2500],
  ['z-op2.json', 'kszof-b', "openOpinion(state.list.find((o) => /Nowakowski/.test(o.name)).id).then(() => JSON.stringify({ summary: state.op.summary, menu: getComputedStyle(document.getElementById('sidebar')).flexDirection }))", 0],
  ['z-wszystko', 'shell', "goHome().then(() => showClean()).then(() => new Promise((r) => { document.getElementById('clean-all').click(); setTimeout(() => { document.getElementById('clean-run').click(); setTimeout(() => { document.querySelector('.sheet .btn.danger').click(); setTimeout(() => { window.__stop = !!document.querySelector('.sheet .btn.danger'); document.getElementById('del-word').value = 'usuń'; document.querySelector('.sheet .btn.danger').click(); r(true); }, 300); }, 600); }, 300); }))", 5000],
  ['z-wszystko.json', 'shell', "djin.data.list().then((l) => djin.school().then((s) => JSON.stringify({ stop: window.__stop, left: Object.values(l).reduce((n, x) => n + x.length, 0), school: s.nazwa })))", 0]
];
const env = { ...process.env, DJIN_NO_CAPTURE: process.env.DJIN_E2E_SHOTS ? '' : '1', DJIN_DATA_DIR: data, DJIN_SHOTS: shots, DJIN_EXPORT_DIR: exp, DJIN_VAULT_FILE: path.join(tmp, 'kopia.djin'), DJIN_TEST_DIR: path.join(__dirname, 'fixtures', 'wzory'), DJIN_STEPS: steps.map(([n, t, js, ms]) => `${n}@${t}=${enc(js)}=${ms}`).join(',') };
const r = spawnSync(electron, [path.join(__dirname, '..'), '--no-sandbox', '--disable-gpu'], { env, encoding: 'utf8', timeout: Number(process.env.DJIN_E2E_TIMEOUT) || 300000 });
if (r.status !== 0) console.log(`Electron: kod ${r.status}${r.error ? ' – ' + r.error.message : ''}\n${(r.stdout || '').slice(-3000)}\n${(r.stderr || '').split('\n').filter((l) => !/dbus|Fontconfig|gvt1/.test(l)).slice(-40).join('\n')}`);

const read = (f) => { const t = fs.readFileSync(path.join(shots, f), 'utf8'); try { return JSON.parse(JSON.parse(t)); } catch (_) { return JSON.parse(t); } };
let ok = 0;
const check = (name, fn) => { try { fn(); ok++; console.log('  ✓ ' + name); } catch (e) { console.log('  ✗ ' + name + '\n    ' + e.message); process.exitCode = 1; } };
check('powłoka startuje, wszystkie moduły działają', () => { const i = read('info.json'); assert(i.modules.length === 3 && i.modules.every((m) => m.ok), JSON.stringify(i.modules)); });
if (process.env.DJIN_E2E_SHOTS) check('zrzut ekranu kafelków', () => assert(fs.statSync(path.join(shots, 'home.png')).size > 20000));
check('pierwszy start: wybór roli, potem tylko kafelki tej roli', () => {
  const a = read('rola.json'); assert(a.view === 'role' && a.roles === 8 && a.tiles === 0, JSON.stringify(a));
  const b = read('rola2.json'); assert(b.role === 'wychowawca' && b.tiles.includes('ipet') && b.tiles.includes('ks-roczna') && !b.tiles.includes('oc-logopeda'), JSON.stringify(b)); assert.deepStrictEqual(b.setup, ['school', 'people']);
});
check('dane szkoły: jedno okno, potem znika przypomnienie', () => { const x = read('szkola.json'); assert.strictEqual(x.s.nazwa, 'SOSW nr 1'); assert.deepStrictEqual(x.setup, ['people']); });
check('„Dostosuj kafelki”: ukrywanie i włączanie zapisane dla roli', () => { const x = read('dostosuj.json'); assert.deepStrictEqual(x.saved, { 'ks-druk': false, 'dla-rodzicow': true }); assert(!x.tiles.includes('ks-druk') && x.tiles.includes('dla-rodzicow')); });
check('„Dla kogo?” → ocena roczna z danymi ucznia, arkuszem jego klasy i nagłówkiem szkoły', () => {
  const o = read('kto-op.json'); assert.strictEqual(o.name, 'Jakub Nowakowski'); assert.deepStrictEqual([o.docType, o.period, o.klasa, o.version, o.tab], ['ocena', 'roczna', 'V b', 'k48', 'kwest']); assert.strictEqual(o.inst, 'SOSW nr 1'); assert.strictEqual(o.title, 'wychowawca');
  const b = read('kto2.json'); assert.strictEqual(b.id, o.id, 'drugi raz otwiera tę samą ocenę'); assert.strictEqual(b.n, 1);
});
check('„Dla kogo?” → ustalony druk Asystenta IPET, wersja wzorcowa bez AI, menu jako zakładki', () => { const x = read('kto3.json'); assert(x.view === 'doc' && x.doc === 'zalecenia_dom' && x.name === 'Zawada' && x.sections > 1 && x.source === 'offline' && x.menu === 'row', JSON.stringify(x)); });
check('nowe pismo z IPET-u i oceny w Djinie: dane ucznia ukryte, po zmianie ucznia materiał znika', () => { const x = read('zrodlo.json'); assert(x.ids.includes('ipet:ipet') && x.files === 2 && !x.leak && x.prz && x.view === 'editor' && x.after === 0 && x.sheets === 0, JSON.stringify(x)); });
check('zmiana roli w Ustawieniach: nauczyciel WF ma kwestionariusz WF i swoje kafelki', () => { const x = read('wf.json'); assert(x.role === 'wf' && x.module === 'kszof-wf' && !x.seg && !x.tiles.includes('ipet') && x.tiles.includes('ks-roczna') && x.tiles.includes('ks-druk'), JSON.stringify(x)); });
check('kafelek IPET → Asystent IPET, nowe orzeczenie', () => { const s = read('ipet.json'); assert.strictEqual(s.view, 'add'); assert.strictEqual(s.want, 'ipet'); });
check('kafelek „Ocena roczna” → KSzOF-B, okno nowej oceny', () => assert(read('b-sheet.json').sheet));
check('nowa ocena: ocena opisowa, okres roczna', () => { const s = read('b-op.json'); assert.strictEqual(s.view, 'editor'); assert.strictEqual(s.docType, 'ocena'); assert.strictEqual(s.period, 'roczna'); });
check('KSzOF-B w Djinie: eksport DOCX i PDF', () => { const e = read('b-export.json'); assert(e.a && fs.existsSync(e.a) && e.b && fs.existsSync(e.b), JSON.stringify(e)); });
check('KSzOF-B: w ustawieniach modułu nie ma zakładki AI', () => { const t = read('b-tabs.json').tabs; assert(t.length >= 4 && !t.includes('AI'), JSON.stringify(t)); });
check('KSzOF-B: „Ustawienia AI” w module otwierają Centrum AI', () => { const s = read('b-pill.json'); assert(s.view === 'ai' && s.api && s.local, JSON.stringify(s)); });
check('Centrum AI → model lokalny: panel bez zakładek ustawień modułu', () => { const s = read('b-local.json'); assert(s.panel && s.tabsHidden && s.ai, JSON.stringify(s)); });
check('Asystent IPET: w ustawieniach modułu nie ma zakładki AI', () => { const t = read('i-tabs.json').tabs; assert(t.length >= 3 && !t.includes('AI'), JSON.stringify(t)); });
check('Asystent IPET w Djinie: strażnik prywatności blokuje PESEL', () => assert(read('ipet-guard.json').blocked));
check('Centrum AI: Claude na planie darmowym nie jest włączany do zadań', () => assert(read('hub-claude.json').blocked));
check('Centrum AI: wybrany DeepSeek obowiązuje we wszystkich modułach', () => { const s = read('hub-use.json'); assert.strictEqual(s.mode, 'deepseek'); });
check('Centrum AI: zadanie Asystenta IPET trafia do DeepSeek (OpenRouter)', () => { const r = read('hub-run.json'); assert(r.routed, JSON.stringify(r)); });
check('Centrum AI: test DeepSeek w KSzOF-B też idzie przez OpenRouter', () => { const r = read('hub-run-b.json'); assert(r.routed === true, JSON.stringify(r)); });
check('Wzory: zapis DOCX', () => assert(fs.readdirSync(exp).some((f) => f.endsWith('.docx')), 'brak pliku w ' + exp));
check('uczniowie z dokumentów: tabela z Worda, wykazu klasy i zdjęcia orzeczenia', () => {
  const r = read('u-tabela.json'); assert.strictEqual(r.view, 'people'); assert(r.files.every((x) => x === 'ok'), r.files.join());
  assert.deepStrictEqual(r.rows, [['Nowakowski', 'Jakub', '2014-09-03', 'V b', 'NI_UMIARKOWANY+AUTYZM+SPRZEZONE', 2, '14290301233'], ['Zawada', 'Hanna', '2016-11-21', 'III a', 'NI_LEKKI+SLABOSLYSZACY+SPRZEZONE', 1, ''], ['Wróbel', 'Oliwia', '2013-02-12', 'VI', 'AUTYZM', 1, ''], ['Sikora', 'Leon', '2013-06-30', 'VI', 'NI_ZNACZNY', 1, '']]);
});
check('zapisani uczniowie są w Wzorach, Asystencie IPET i kartotece KSzOF', () => {
  assert.deepStrictEqual(read('u-pool.json').filter((x) => x[1] === 'Asystent IPET').map((x) => x[0]).sort(), ['Nowakowski', 'Sikora', 'Wróbel', 'Zawada']);
  assert.deepStrictEqual(read('u-kszof.json').map((x) => x.join(' ')), ['Nowakowski Jakub m 2014-09-03', 'Sikora Leon m 2013-06-30', 'Wróbel Oliwia k 2013-02-12', 'Zawada Hanna k 2016-11-21']);
});
check('Asystent IPET: wzorcowe dokumenty przy otwarciu ucznia, skan dołączony, AI nie ruszyła, treść bez danych', () => {
  const j = read('u-ipet.json').find((s) => s.n === 'Nowakowski'); assert(j.docs >= 3 && j.scans === 1 && !j.agent, JSON.stringify({ ...j, anon: '' }));
  assert(j.anon.length > 200 && !/Jakub|Kuba|Nowakowsk|14290301233/.test(j.anon), j.anon.slice(0, 300));
});
check('szablon z dokumentu Word (.doc): pola, zapis, dokument innego ucznia, DOCX i PDF', () => {
  const s = read('s-szkic.json'); assert(s.view === 'ownEdit' && s.fields >= 15 && s.auto >= 11 && s.chips >= s.fields, JSON.stringify(s));
  const d = read('s-doc.json'); assert(fs.statSync(d.docx).size > 3000 && fs.readFileSync(d.pdf).subarray(0, 4).toString() === '%PDF', JSON.stringify(d));
  assert(/Hanna Zawada/.test(d.live) && /III a/.test(d.live) && !/Jakub|Nowakowsk/.test(d.live), d.live.slice(0, 300)); assert.strictEqual(d.drafts, 1);
});
check('szablon: ponowna edycja nie gubi pól, dokument otwiera się z listy', () => { const s = read('s-popraw.json'); assert(s.n === s.after && s.count === 1 && s.view === 'ownDoc', JSON.stringify(s)); });
check('szablon ze zdjęcia: układ, tabela i pola ucznia', () => { const s = read('s-zdjecie.json'); assert(/Informacja nauczyciela/i.test(s.name) && s.tables === 1, JSON.stringify(s)); for (const x of ['person.fullName', 'person.birthDate', 'person.klass', 'person.kind', 'doc.date']) assert(s.sources.includes(x), x); });
check('wzory zapisane w starszej wersji Djina nadal działają', () => { const s = read('s-dawny.json'); assert(s.card && s.fields >= 2 && s.table, JSON.stringify(s)); });
check('komplet dla kilku uczniów: szablon z druku, dawny wzór i wzór urzędowy, folder dla każdego', () => {
  const k = read('k-komplet.json'); assert(k.view === 'batch' && k.first && /6 dokument/.test(k.label), JSON.stringify(k)); assert.strictEqual(k.errors.length, 0, k.errors.join()); assert.strictEqual(k.saved, 6);
  for (const n of ['Hanna Zawada', 'Leon Sikora']) assert.strictEqual(fs.readdirSync(path.join(k.path, n)).length, 3, n);
});
check('Zapisz: zaszyfrowany plik bez jawnych nazwisk, z ostatnią zmianą', () => { const b = fs.readFileSync(path.join(tmp, 'kopia.djin')); assert(/Zapisano/.test(read('z-zapisz.json').text) && b.subarray(0, 9).toString() === 'DJINVAULT'); assert(!/Nowakowsk|Zawada/.test(b.toString('latin1'))); });
check('usuwanie ucznia: znika ze wszystkich modułów, otwarta ocena nie wraca', () => { const x = read('z-usun.json'); assert(!/Nowakowski/.test(x.l) && x.n >= 3, x.l.slice(0, 400)); });
check('Odczytaj: tylko wybrany uczeń i rodzaje danych', () => { const x = read('z-odczyt.json'); assert(/1 nowy uczeń/.test(x.text), x.text); assert(x.uczniowie.includes('Nowakowski Jakub') && x.skany === 0 && x.oceny >= 1, JSON.stringify(x)); const o = read('z-op2.json'); assert.strictEqual(o.summary, 'Zmiana tuż przed zapisem.'); assert.strictEqual(o.menu, 'row'); });
check('usuwanie wszystkiego: wymaga słowa USUŃ, na dysku nie zostaje żadne nazwisko, ustawienia zostają', () => {
  const x = read('z-wszystko.json'); assert(x.stop && x.left === 0 && x.school === 'SOSW nr 1', JSON.stringify(x));
  const left = []; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const f = path.join(d, e.name); if (e.isDirectory()) walk(f); else if (e.isFile()) { const b = fs.readFileSync(f); for (const n of ['Nowakowsk', 'Zawada', 'Sikora', 'Wróbel', 'Testowa', '14290301233']) if (b.includes(n) || b.includes(Buffer.from(n, 'utf16le'))) left.push(`${path.relative(data, f)}: ${n}`); } } };
  walk(data); assert.deepStrictEqual(left, []); const sk = path.join(data, 'moduly', 'ipet', 'dane', 'skany'); assert(!fs.existsSync(sk) || !fs.readdirSync(sk).length, 'zostały skany');
});
(async () => {
  const k = read('k-komplet.json'); const JSZip = require('jszip');
  const text = async (n, t) => (await (await JSZip.loadAsync(fs.readFileSync(path.join(k.path, n, `${t} – ${n}.docx`)))).file('word/document.xml').async('string')).replace(/<[^>]+>/g, '');
  const a = await text('Hanna Zawada', k.sz), b = await text('Leon Sikora', k.sz), c = await text('Leon Sikora', 'Dawny wzór');
  check('komplet: w każdym pliku są dane właściwego ucznia', () => { assert(a.includes('Hanna Zawada') && !/Sikora|Nowakowsk|\{\{/.test(a), a.slice(0, 300)); assert(b.includes('Leon Sikora') && !/Zawada|Nowakowsk|\{\{/.test(b), b.slice(0, 300)); assert(c.includes('Leon Sikora'), c.slice(0, 200)); });
  console.log(`\n${ok} zaliczonych · zrzuty: ${shots}`);
})().catch((e) => { console.log(e); process.exitCode = 1; });
