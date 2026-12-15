'use strict';
// Wszystkie testy Djina: powłoka i Wzory + testy modułów (Asystent IPET, KSzOF-B, KSzOF-WF) bez zmian.
const { spawnSync } = require('child_process');
const path = require('path');

const suites = [
  ['Djin (powłoka, Wzory)', 'djin-tests.js'],
  ['Asystent IPET', 'modules/ipet/run-tests.js'],
  ['KSzOF-B (pion B)', 'modules/kszof-b/run-tests.js'],
  ['KSzOF-WF', 'modules/kszof-wf/run-tests.js']
];
let failed = 0;
for (const [name, file] of suites) {
  console.log(`\n── ${name} ──`);
  const r = spawnSync(process.execPath, [path.join(__dirname, file)], { stdio: 'inherit' });
  if (r.status !== 0) failed++;
}
console.log(failed ? `\n✗ Niezaliczone zestawy: ${failed}` : '\n✓ Wszystkie zestawy testów zaliczone');
process.exit(failed ? 1 : 0);
