'use strict';
// Składa katalog www/ dla Capacitora (Djin na Androidzie):
//   www/index.html            – powłoka (okładka + kafelki) z `window.djin` dla Androida
//   www/modules/<id>/         – strony modułów IPET, KSzOF-B, KSzOF-WF (ich własne platform-android.js)
//   www/modules/ipet/wzory.html – Wzory obok IPET (wspólne vendor: OCR, pdf.js, DOCX)
// Do każdej strony modułu dochodzi przycisk powrotu do kafelków i „most” startujący zadanie z kafelka.
const fs = require('fs');
const path = require('path');
const { bridgeFor, aiOnly } = require('../src/main/bridges');

const root = path.join(__dirname, '..');
const www = path.join(root, 'www');
const src = (...p) => path.join(root, 'src', ...p);
const pkg = require('../package.json');
const CAP = path.join(root, 'node_modules', '@capacitor', 'core', 'dist', 'capacitor.js');

const copyDir = (from, to, skip = () => false) => {
  fs.mkdirSync(to, { recursive: true });
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name);
    const b = path.join(to, e.name);
    if (skip(a, e)) continue;
    if (e.isDirectory()) copyDir(a, b, skip); else fs.copyFileSync(a, b);
  }
};
const inject = (html, before, tags) => {
  if (!html.includes(before)) throw new Error('Brak znacznika ' + before);
  return html.replace(before, tags.join('\n  ') + '\n  ' + before);
};
const need = (p) => { if (!fs.existsSync(p)) throw new Error('Brak pliku: ' + path.relative(root, p) + ' (uruchom npm install)'); return p; };

fs.rmSync(www, { recursive: true, force: true });

// ── powłoka
copyDir(src('shell'), www);
need(path.join(www, 'vendor', 'fonts'));
fs.copyFileSync(need(CAP), path.join(www, 'vendor', 'capacitor.js'));
fs.writeFileSync(path.join(www, 'djin-android.js'), fs.readFileSync(src('android', 'djin-android.js'), 'utf8').replace("window.DJIN_VERSION || ''", JSON.stringify(pkg.version)));
fs.copyFileSync(src('android', 'android.css'), path.join(www, 'android.css'));
let shell = fs.readFileSync(path.join(www, 'index.html'), 'utf8');
shell = inject(shell, '<script src="icons.js"></script>', ['<script src="vendor/capacitor.js"></script>', '<script src="djin-android.js"></script>']);
// plik .djin szyfruje się w oknie: Argon2id to WebAssembly
fs.copyFileSync(need(path.join(root, 'node_modules', 'hash-wasm', 'dist', 'argon2.umd.min.js')), path.join(www, 'vendor', 'argon2.js'));
shell = inject(shell, '<script src="skarbiec.js"></script>', ['<script src="vendor/argon2.js"></script>']);
if (!shell.includes("script-src 'self';")) throw new Error('Powłoka: zmieniona polityka CSP');
shell = shell.replace("script-src 'self';", "script-src 'self' 'wasm-unsafe-eval';");
shell = shell.replace('<link rel="stylesheet" href="shell.css">', '<link rel="stylesheet" href="shell.css">\n  <link rel="stylesheet" href="android.css">');
fs.writeFileSync(path.join(www, 'index.html'), shell);

// ── moduły
for (const id of ['ipet', 'kszof-b', 'kszof-wf']) {
  const dir = path.join(www, 'modules', id);
  copyDir(src('modules', id, 'renderer'), dir);
  need(path.join(dir, 'vendor', 'fonts'));
  fs.mkdirSync(path.join(dir, 'vendor', 'capacitor'), { recursive: true });
  fs.copyFileSync(CAP, path.join(dir, 'vendor', 'capacitor', 'capacitor.js'));
  const tpl = bridgeFor(id, '__DJIN_START__');
  // bez eval (CSP modułów): szablon mostu staje się zwykłą funkcją w pliku
  if (!tpl.includes('"__DJIN_START__"')) throw new Error('Most ' + id + ': brak miejsca na parametr startu');
  fs.writeFileSync(path.join(dir, 'djin-bridge.js'), `// Wygenerowane z src/main/bridges.js (scripts/build-android-www.js)\nwindow.__djinBridgeRun = function (__djinStart) {\n  return ${tpl.replace('"__DJIN_START__"', '__djinStart')};\n};\n`);
  // wybór modelu AI tylko w Centrum AI (bez zakładki „AI” w ustawieniach modułu)
  fs.writeFileSync(path.join(dir, 'djin-ai-only.js'), `// Wygenerowane z src/main/bridges.js (aiOnly)\n${aiOnly(id)};\n`);
  fs.copyFileSync(src('android', 'djin-module.js'), path.join(dir, 'djin-module.js'));
  const f = path.join(dir, 'index.html');
  fs.writeFileSync(f, inject(fs.readFileSync(f, 'utf8'), '</body>', ['<script src="djin-bridge.js"></script>', '<script src="djin-ai-only.js"></script>', '<script src="djin-module.js"></script>']));
}

// ── Wzory (w katalogu IPET: ścieżki „ipet/…” i „vendor/…” z Electrona wskazują tu na pliki IPET)
const ipetDir = path.join(www, 'modules', 'ipet');
const wz = path.join(ipetDir, 'wzory');
copyDir(src('modules', 'wzory', 'renderer'), wz, (a) => path.basename(a) === 'index.html' && path.dirname(a) === src('modules', 'wzory', 'renderer'));
fs.copyFileSync(src('modules', 'wzory', 'main', 'docx-fields.js'), path.join(wz, 'docx-fields.js'));
fs.copyFileSync(src('android', 'wzory-android.js'), path.join(wz, 'wzory-android.js'));
fs.copyFileSync(src('shell', 'dane.js'), path.join(wz, 'dane.js'));
let wh = fs.readFileSync(src('modules', 'wzory', 'renderer', 'index.html'), 'utf8')
  .replace(/(src|href)="(app\.js|wzory\.css|lib\/)/g, '$1="wzory/$2')
  .replace(/(src|href)="ipet\//g, '$1="')
  .replace(/connect-src ([^;]*);/, 'connect-src $1 https://api.anthropic.com;');
wh = inject(wh, '<script src="wzory/app.js"></script>', ['<script src="vendor/capacitor/capacitor.js"></script>', '<script src="wzory/docx-fields.js"></script>', '<script src="wzory/dane.js"></script>', '<script src="wzory/wzory-android.js"></script>']);
wh = inject(wh, '</body>', ['<script src="djin-module.js"></script>']);
fs.writeFileSync(path.join(ipetDir, 'wzory.html'), wh);

// kontrola: każdy lokalny skrypt i arkusz z HTML istnieje
let bad = 0;
for (const page of ['index.html', 'modules/ipet/index.html', 'modules/kszof-b/index.html', 'modules/kszof-wf/index.html', 'modules/ipet/wzory.html']) {
  const html = fs.readFileSync(path.join(www, page), 'utf8');
  for (const m of html.matchAll(/(?:src|href)="([^"#:]+)"/g)) {
    if (!fs.existsSync(path.join(www, path.dirname(page), m[1]))) { console.error(`[android-www] ${page}: brak ${m[1]}`); bad++; }
  }
}
for (const id of ['kszof-b', 'kszof-wf']) {
  for (const s of ['vendor/capacitor/capacitor.js', 'vendor/jszip/jszip.min.js', 'lib/render.js', 'lib/people-import.js', 'vendor/pdfmake/pdfmake.min.js', 'vendor/pdfmake/vfs_fonts.js', 'platform-android.js']) {
    if (!fs.existsSync(path.join(www, 'modules', id, s))) { console.error(`[android-www] ${id}: brak ${s} (android-loader)`); bad++; }
  }
}
if (bad) process.exit(1);
console.log('[android-www] gotowe: ' + path.relative(root, www));
