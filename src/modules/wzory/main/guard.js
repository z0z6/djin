'use strict';
// Strażnik prywatności modułu Wzory: dane wybranego ucznia, nazwa szkoły i dyrektor nie mogą trafić do AI.
const privacy = require('../../ipet/renderer/lib/privacy');

function secretsFor(student, settings) {
  const s = settings || {};
  const extra = [];
  if (s.szkola && s.szkola.length >= 6) extra.push({ value: s.szkola, ph: 'SZKOLA' });
  for (const t of String(s.dyrektor || '').split(/\s+/)) if (t.length >= 3) extra.push({ value: t, ph: 'OSOBA', kind: 'name' });
  return [...privacy.secretsFor(student || {}), ...extra];
}

function check(text, student, settings) {
  const leaks = privacy.findLeaks(text, secretsFor(student, settings));
  if (leaks.length) {
    const what = [...new Set(leaks.map((l) => `${l.kind} (${l.sample})`))].slice(0, 5).join(', ');
    const err = new Error(`Strażnik prywatności zablokował wysyłkę do AI – w treści wykryto: ${what}. Usuń te dane z tekstu i spróbuj ponownie.`);
    err.code = 'PRIVACY_BLOCK';
    throw err;
  }
  return true;
}

module.exports = { check, secretsFor };
