/* KSzOF-WF – scalanie danych z kont użytkowników (wersja 1.1–1.2) w jeden zestaw danych (od 1.3: jedna aplikacja = jeden użytkownik).
 * list[0] – dane, z których brane są ustawienia, bank i zalecenia (ostatnio używane konto); oceny i kartoteka – ze wszystkich.
 * Ta sama ocena w kilku miejscach → zostaje wersja zmieniona najpóźniej. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.KS = root.KS || {}).mergeData = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function mergeData(list) {
    const items = (list || []).filter((d) => d && typeof d === 'object');
    const base = JSON.parse(JSON.stringify(items[0] || {}));
    const ops = new Map(), people = new Map();
    for (const d of items) {
      for (const o of d.opinions || []) {
        const cur = ops.get(o.id);
        if (!cur || String(o.updatedAt || '') > String(cur.updatedAt || '')) ops.set(o.id, o);
      }
      for (const p of d.people || []) {
        const k = p.pesel ? 'p:' + p.pesel : `n:${p.lastName}|${p.firstName}`.toLowerCase();
        if (!people.has(k)) people.set(k, p);
      }
    }
    base.opinions = [...ops.values()].sort((a, b) => String(b.updatedAt || '').localeCompare(String(a.updatedAt || '')));
    base.people = [...people.values()].sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'pl'));
    return base;
  }

  // Kolejność kont: ostatnio zalogowane pierwsze
  function orderUsers(index) {
    const users = ((index && index.users) || []).slice();
    return users.sort((a, b) => (b.id === index.last) - (a.id === index.last) || String(b.lastLogin || '').localeCompare(String(a.lastLogin || '')));
  }

  const safeId = (id) => String(id).replace(/[^a-z0-9-]/gi, '');

  return { mergeData, orderUsers, safeId };
});
