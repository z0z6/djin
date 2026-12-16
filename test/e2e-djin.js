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
fs.writeFileSync(path.join(data, 'djin.json'), JSON.stringify({ cover: { show: false }, usedTiles: true }));

const enc = encodeURIComponent;
const tile = (i) => `document.querySelector('.tb-home') && document.querySelector('.tb-home').click(); new Promise(r => setTimeout(() => { document.querySelectorAll('.tile')[${i}].click(); r(true); }, 500))`;
const steps = [
  ['info.json', 'shell', 'djin.info()', 0],
  ['home', 'shell', '1', 800],
  ['t-ipet', 'shell', tile(0), 3500],
  ['ipet.json', 'ipet', 'JSON.stringify({ view: state.view, want: window.__djinWant })', 0],
  ['t-roczna', 'shell', tile(5), 3000],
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
  ['t-wzory', 'shell', tile(6), 3000],
  ['wz-doc', 'wzory', "state.student = { key: 'x', personal: { imie: 'Ala', nazwisko: 'Testowa', klasa: 'II a' } }; openTemplate('kopia_potwierdzenie'); exportDocx(currentDoc(), 'test').then(() => true)", 1500]
];
const env = { ...process.env, DJIN_NO_CAPTURE: process.env.DJIN_E2E_SHOTS ? '' : '1', DJIN_DATA_DIR: data, DJIN_SHOTS: shots, DJIN_EXPORT_DIR: exp, DJIN_STEPS: steps.map(([n, t, js, ms]) => `${n}@${t}=${enc(js)}=${ms}`).join(',') };
const r = spawnSync(electron, [path.join(__dirname, '..'), '--no-sandbox', '--disable-gpu'], { env, encoding: 'utf8', timeout: Number(process.env.DJIN_E2E_TIMEOUT) || 300000 });
if (r.status !== 0) console.log(`Electron: kod ${r.status}${r.error ? ' – ' + r.error.message : ''}\n${(r.stdout || '').slice(-3000)}\n${(r.stderr || '').split('\n').filter((l) => !/dbus|Fontconfig|gvt1/.test(l)).slice(-40).join('\n')}`);

const read = (f) => { const t = fs.readFileSync(path.join(shots, f), 'utf8'); try { return JSON.parse(JSON.parse(t)); } catch (_) { return JSON.parse(t); } };
let ok = 0;
const check = (name, fn) => { try { fn(); ok++; console.log('  ✓ ' + name); } catch (e) { console.log('  ✗ ' + name + '\n    ' + e.message); process.exitCode = 1; } };
check('powłoka startuje, wszystkie moduły działają', () => { const i = read('info.json'); assert(i.modules.length === 3 && i.modules.every((m) => m.ok), JSON.stringify(i.modules)); });
if (process.env.DJIN_E2E_SHOTS) check('zrzut ekranu kafelków', () => assert(fs.statSync(path.join(shots, 'home.png')).size > 20000));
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
console.log(`\n${ok} zaliczonych · zrzuty: ${shots}`);
