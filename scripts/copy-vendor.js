'use strict';
// Kopiuje biblioteki przeglądarkowe do katalogów vendor powłoki i modułów, żeby Djin działał
// całkowicie lokalnie – bez pobierania czegokolwiek z sieci (OCR, PDF, DOCX, fonty).
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const nm = (...p) => path.join(root, 'node_modules', ...p);
const mod = (id) => path.join(root, 'src', 'modules', id, 'renderer', 'vendor');

const INTER = [
  [nm('@fontsource-variable', 'inter', 'files', 'inter-latin-ext-wght-normal.woff2'), 'fonts/inter-latin-ext.woff2'],
  [nm('@fontsource-variable', 'inter', 'files', 'inter-latin-wght-normal.woff2'), 'fonts/inter-latin.woff2']
];
const KSZOF = [
  ...INTER,
  [nm('jszip', 'dist', 'jszip.min.js'), 'jszip/jszip.min.js'],
  [nm('pdfmake', 'build', 'pdfmake.min.js'), 'pdfmake/pdfmake.min.js'],
  [nm('pdfmake', 'build', 'vfs_fonts.js'), 'pdfmake/vfs_fonts.js']
];
const IPET = [
  ...INTER,
  [nm('tesseract.js', 'dist', 'tesseract.min.js'), 'tesseract/tesseract.min.js'],
  [nm('tesseract.js', 'dist', 'worker.min.js'), 'tesseract/worker.min.js'],
  [nm('tesseract.js-core', 'tesseract-core-lstm.wasm.js'), 'tesseract/core/tesseract-core-lstm.wasm.js'],
  [nm('tesseract.js-core', 'tesseract-core-simd-lstm.wasm.js'), 'tesseract/core/tesseract-core-simd-lstm.wasm.js'],
  [nm('tesseract.js-core', 'tesseract-core-relaxedsimd-lstm.wasm.js'), 'tesseract/core/tesseract-core-relaxedsimd-lstm.wasm.js'],
  [nm('@tesseract.js-data', 'pol', '4.0.0_best_int', 'pol.traineddata.gz'), 'tesseract/lang/pol.traineddata.gz'],
  [nm('pdfjs-dist', 'build', 'pdf.min.mjs'), 'pdfjs/pdf.min.js'],
  [nm('pdfjs-dist', 'build', 'pdf.worker.min.mjs'), 'pdfjs/pdf.worker.min.js'],
  [nm('docx', 'dist', 'index.iife.js'), 'docx/docx.iife.js'],
  [nm('jszip', 'dist', 'jszip.min.js'), 'jszip/jszip.min.js'],
  [nm('@capacitor', 'core', 'dist', 'capacitor.js'), 'capacitor/capacitor.js']
];
const SHELL = [
  ...INTER,
  [nm('@fontsource-variable', 'cinzel', 'files', 'cinzel-latin-ext-wght-normal.woff2'), 'fonts/cinzel-latin-ext.woff2'],
  [nm('@fontsource-variable', 'cinzel', 'files', 'cinzel-latin-wght-normal.woff2'), 'fonts/cinzel-latin.woff2'],
  [nm('@fontsource', 'cinzel-decorative', 'files', 'cinzel-decorative-latin-700-normal.woff2'), 'fonts/cinzel-decorative-700.woff2'],
  // baśniowa narracja intro
  ...['500-italic', '600-normal', '600-italic'].flatMap((w) => ['latin', 'latin-ext'].map((r) => [nm('@fontsource', 'cormorant-garamond', 'files', `cormorant-garamond-${r}-${w}.woff2`), `fonts/cormorant-${r}-${w}.woff2`]))
];

const sets = [
  [path.join(root, 'src', 'shell', 'vendor'), SHELL],
  [mod('kszof-b'), KSZOF],
  [mod('kszof-wf'), KSZOF],
  [mod('ipet'), IPET]
];

let copied = 0;
const missing = new Set();
for (const [out, files] of sets) {
  for (const [src, rel] of files) {
    const dst = path.join(out, rel);
    if (!fs.existsSync(src)) { missing.add(path.relative(root, src)); continue; }
    fs.mkdirSync(path.dirname(dst), { recursive: true });
    fs.copyFileSync(src, dst);
    copied++;
  }
}
console.log(`[copy-vendor] skopiowano ${copied} plików (powłoka i moduły)`);
if (missing.size) {
  console.warn('[copy-vendor] brak plików (uruchom npm install):\n  ' + [...missing].join('\n  '));
  if (process.env.CI) process.exit(1);
}
