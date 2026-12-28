// Test Djina na Androidzie: www/ (scripts/build-android-www.js) w Electronie z atrapą Capacitora.
const { app, BrowserWindow, protocol, net } = require('electron');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const www = path.join(__dirname, '..', '..', 'www');
protocol.registerSchemesAsPrivileged([{ scheme: 'https', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

// czysta pamięć telefonu przy każdym przebiegu
app.setPath('userData', fs.mkdtempSync(path.join(require('os').tmpdir(), 'djin-android-')));

const results = [];
const ok = (name, cond, extra) => { results.push([name, !!cond]); console.log(`${cond ? '✓' : '✗'} ${name}${extra ? ' – ' + extra : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

app.whenReady().then(async () => {
  protocol.handle('https', (req) => {
    const u = new URL(req.url);
    if (u.host !== 'localhost') return new Response('blocked', { status: 403 });
    return net.fetch(pathToFileURL(path.join(www, decodeURIComponent(u.pathname))).href);
  });
  const win = new BrowserWindow({ width: 412, height: 915, show: !!process.env.DJIN_ANDROID_SHOTS, webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: false, sandbox: false } });
  win.webContents.setUserAgent('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Mobile Safari/537.36');
  const errors = [];
  win.webContents.on('console-message', (e) => { const { level, message } = e; if (level === 'error' || level === 3) errors.push(message); });
  win.webContents.on('preload-error', (_e, p, err) => errors.push('preload ' + err.message));
  const js = (code) => win.webContents.executeJavaScript(code, true);
  const waitFor = async (code, ms = 15000) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await js(code)) return true; } catch (_) { /* nawigacja */ } await sleep(200); } return false; };
  const shot = async (name) => { if (!process.env.DJIN_ANDROID_SHOTS) return; await sleep(900); const img = await win.webContents.capturePage(); require('fs').mkdirSync(process.env.DJIN_ANDROID_SHOTS, { recursive: true }); require('fs').writeFileSync(path.join(process.env.DJIN_ANDROID_SHOTS, name + '.png'), img.toPNG()); };
  const loaded = () => new Promise((r) => win.webContents.once('did-finish-load', r));
  try {
    await win.loadURL('https://localhost/index.html');
    ok('powłoka: okładka przy pierwszym starcie', await waitFor("!!document.querySelector('.cover-cta')"));
    await shot('1-okladka');
    await js("document.querySelector('.cover-cta').click()");
    ok('powłoka: kafelki', await waitFor("document.querySelectorAll('.tile').length >= 6"));
    await sleep(800);
    await shot('2-kafelki');
    ok('powłoka: platforma android', await js("document.body.classList.contains('platform-android') && getComputedStyle(document.querySelector('.tb-win')).display === 'none'"));

    let nav = loaded();
    await js("openTask({ module: 'kszof-b', title: 'Ocena', group: 'KSzOF', start: { action: 'new', docType: 'ocena', period: 'roczna' } })");
    await nav;
    ok('KSzOF-B: window.api z platform-android', await waitFor('!!window.api && typeof state === "object" && Array.isArray(state.list)'));
    ok('KSzOF-B: zadanie z kafelka – okno „Nowa ocena”', await waitFor("/Nowa ocena/.test(document.getElementById('sheet-root').textContent)"));
    await js("[...document.querySelectorAll('#sheet-root button')].find((b) => b.textContent.trim() === 'Utwórz').click()");
    ok('KSzOF-B: edytor oceny z okresem z kafelka', await waitFor("state.view === 'editor' && state.op && state.op.school.period === 'roczna'"), await js("JSON.stringify({ view: state.view, period: state.op && state.op.school.period })"));
    await shot('3-kszof-edytor');
    ok('KSzOF-B: przycisk powrotu', await js("!!document.querySelector('.djin-back')"));

    nav = loaded();
    await js("document.querySelector('.djin-back').click()");
    await nav;
    ok('powrót: kafelki bez okładki', await waitFor("document.querySelectorAll('.tile').length >= 6 && !document.querySelector('.cover')"));

    nav = loaded();
    await js("djin.open('kszof-b')");
    await nav;
    await waitFor('!!window.__djinAiOnly && typeof state === "object" && Array.isArray(state.list)');
    await js("Promise.resolve(go('settings')).then(() => true)");
    const tabs = await js("[...document.querySelectorAll('.settings-tabs .segmented > button')].map((b) => b.textContent.trim())");
    ok('KSzOF-B: w ustawieniach modułu nie ma zakładki AI', tabs.length >= 4 && !tabs.includes('AI'), JSON.stringify(tabs));
    nav = loaded();
    await js("state.settingsTab = 'ai'; go('settings'); true");
    await nav;
    ok('„Ustawienia AI” w module → Centrum AI w powłoce', await waitFor("S.view === 'ai' && !!document.getElementById('ai-api') && document.querySelectorAll('.ai-card').length === 2"));
    const use = await js("djin.aiCenter.setApiKey('sk-ant-test').then(() => djin.aiCenter.use('api')).then((s) => ({ s, b: JSON.parse(localStorage.getItem('fs:DATA:kszof-b-dane.json')).settings.ai.provider, wf: JSON.parse(localStorage.getItem('fs:DATA:kszof-wf-dane.json')).settings.ai.provider }))");
    ok('Centrum AI na telefonie: klucz API Claude dla wszystkich modułów', use.s.mode === 'api' && use.b === 'api' && use.wf === 'api', JSON.stringify(use));
    await shot('6-centrum-ai');

    nav = loaded();
    await js("djin.open('ipet', { action: 'new-scan', doc: 'ipet' })");
    await nav;
    ok('IPET: nowe orzeczenie (OCR na telefonie)', await waitFor("typeof state === 'object' && state.view === 'add'"));
    await sleep(1500);
    await shot('4-ipet');

    nav = loaded();
    await js("location.href = '../../index.html'");
    await nav;
    await waitFor("document.querySelectorAll('.tile').length >= 6");
    nav = loaded();
    await js("djin.open('wzory')");
    await nav;
    ok('Wzory: strona i window.api', await waitFor("!!window.api && !!window.WZORY && !!document.querySelector('.page, .window, main')"));
    await shot('5-wzory');
    const fill = await js(`(async () => {
      const b64 = await DocxExport.build({ title: 'Test', school: '', sections: [{ key: 'a', content: 'Imię i nazwisko ucznia: ..........\\nKlasa: ..........' }] });
      const a = await api.analyzeDocx({ base64: b64 });
      const gid = (a.fields.find((f) => f.key === 'UCZEN') || a.fields[0] || {}).gid;
      const r = await api.fillDocx({ source: { base64: b64 }, values: { [gid]: 'Jan Testowy' }, name: 'test.docx' });
      const shared = window.__shared && window.__shared[0];
      const out = localStorage.getItem('fs:CACHE:eksport/test.docx');
      const txt = await WZORY.docx.docxText(out);
      return { fields: a.fields.length, path: r.path, shared: !!shared, ok: txt.includes('Jan Testowy') };
    })()`);
    ok('Wzory: DOCX – pola, wypełnienie i udostępnienie', fill.fields > 0 && fill.shared && fill.ok, JSON.stringify(fill));
    // uczniowie z dokumentów i szablony – ten sam kod co na komputerze, zapis w plikach modułów na telefonie
    nav = loaded();
    await js("location.href = '../../index.html'");
    await nav;
    await waitFor("document.querySelectorAll('.more-btn').length >= 6");
    nav = loaded();
    await js("document.querySelectorAll('.more-btn')[0].click()");
    await nav;
    ok('Wzory: zadanie z kafelka – „Dodaj uczniów z dokumentów”', await waitFor("typeof state === 'object' && state.view === 'people'"));
    await sleep(500);
    await shot('7-uczniowie-start');
    const FX = path.join(__dirname, '..', 'fixtures', 'wzory');
    await js(`window.__T = ${JSON.stringify(Object.fromEntries(['informacja-1.docx', 'informacja-2.docx', 'orzeczenie-zdjecie.jpg'].map((f) => [f, fs.readFileSync(path.join(FX, f)).toString('base64')])))}; window.__F = (n) => new File([Uint8Array.from(atob(window.__T[n]), (c) => c.charCodeAt(0))], n, { type: /jpg$/.test(n) ? 'image/jpeg' : '' }); true`);
    const rows = await js("intakeAdd(['informacja-1.docx', 'informacja-2.docx', 'orzeczenie-zdjecie.jpg'].map(__F)).then(() => state.intake.rows.map((r) => [r.v.firstName, r.v.lastName, r.v.birthDate, r.v.codes.length, r.files.length].join(' ')))");
    ok('Uczniowie z dokumentów: Word i zdjęcie orzeczenia (OCR na telefonie)', rows.join('|') === 'Jakub Nowakowski 2014-09-03 3 2|Hanna Zawada 2016-11-21 3 1', JSON.stringify(rows));
    await sleep(400);
    await shot('8-uczniowie-tabela');
    await js("document.getElementById('intake-save').click(); true");
    ok('Uczniowie z dokumentów: zapis', await waitFor("!!document.querySelector('.in-nexts')"));
    const saved = await js("(() => { const g = (f) => JSON.parse(localStorage.getItem('fs:DATA:' + f)); return { ipet: Object.values(g('asystent-ipet-dane.json').students).map((s) => [s.personal.nazwisko, s.scans.length]), b: g('kszof-b-dane.json').people.length, wf: g('kszof-wf-dane.json').people.length, scan: Object.keys(localStorage).filter((k) => k.startsWith('fs:DATA:skany/')).length, pool: state.pool.length }; })()");
    ok('Uczniowie trafiają do Asystenta IPET (ze skanem) i kartotek KSzOF', saved.ipet.some((x) => x[0] === 'Nowakowski' && x[1] === 1) && saved.b === 2 && saved.wf === 2 && saved.scan === 1 && saved.pool >= 2, JSON.stringify(saved));
    await js("document.querySelector('.sheet-overlay .icon-btn').click(); go('own'); openOwnNew(__F('informacja-1.docx')); document.getElementById('own-run').click(); true");
    ok('Szablon z dokumentu: edytor', await waitFor("state.view === 'ownEdit'"));
    await sleep(500);
    await shot('9-szablon');
    await js("document.getElementById('own-save').click(); true");
    ok('Szablon z dokumentu: zapis', await waitFor("state.view === 'own' && state.myTemplates.some((t) => t.kind === 'szablon')"));
    await js("document.querySelector('[data-own] .btn.primary').click(); [...document.querySelectorAll('.own-people input')].find((i) => /Zawada/.test(i.parentElement.textContent)).click(); [...document.querySelectorAll('.sheet-overlay .btn.primary')].pop().click(); true");
    await waitFor("state.view === 'ownDoc'");
    await sleep(800);
    await shot('10-dokument');
    const own = await js("ownExport('docx').then(async (r) => { const b = localStorage.getItem('fs:CACHE:eksport/' + r.path); const t = await WZORY.docx.docxText(b); return { path: r.path, ok: t.includes('Hanna Zawada') && !t.includes('Nowakowski') }; })");
    ok('Szablon: dokument ucznia udostępniony jako Word', own.ok, JSON.stringify(own));
    nav = loaded();
    await js("api.openModule('ipet', { action: 'students' })");
    await nav;
    await waitFor("typeof state === 'object' && Array.isArray(state.students) && state.students.length >= 2 && !!window.__djinAiOnly");
    await sleep(800);
    await js("go('student', { studentId: state.students.find((s) => s.personal.nazwisko === 'Nowakowski').id, tab: 'docs' }); true");
    ok('Asystent IPET na telefonie: wzorcowe dokumenty dodanego ucznia', await waitFor("Object.keys(state.students.find((s) => s.personal.nazwisko === 'Nowakowski').documents || {}).length >= 3"));
    nav = loaded();
    await js("location.href = '../../index.html'");
    await nav;
    await waitFor("document.querySelectorAll('.tile').length >= 6");
    nav = loaded();
    await js("djin.open('wzory')");
    await nav;
    await waitFor('!!window.api && !!window.WZORY');
    const guard = await js(`api.aiRun({ system: 's', prompt: 'Uczeń Jan Testowy ma trudności.' }, { personal: { imie: 'Jan', nazwisko: 'Testowy' } }).then(() => 'wysłano', (e) => e.message)`);
    ok('Wzory: strażnik blokuje dane ucznia', /Strażnik prywatności/.test(guard), guard.slice(0, 80));
  } catch (e) { ok('wyjątek', false, e.stack); }
  const serious = errors.filter((m) => !/favicon|Autofill|DevTools|Estimating resolution/i.test(m));
  ok('brak błędów w konsoli', serious.length === 0, serious.slice(0, 5).join(' | '));
  const fail = results.filter((r) => !r[1]).length;
  console.log(`${results.length - fail}/${results.length} zaliczonych`);
  app.exit(fail ? 1 : 0);
});
