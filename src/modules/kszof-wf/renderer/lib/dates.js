/* KSzOF-WF – wpisywanie dat po polsku: „dd.mm.rrrr” zamiast systemowego kalendarza (łatwiej wpisać rok).
 * Akceptuje: 15.12.2026, 15-12-2026, 15/12/2026, 15 12 2026, 15122026, 2026-12-15; rok dwucyfrowy: 15.12.26 → 2026;
 * bez roku: 15.12 → bieżący rok. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.KS = root.KS || {}).dates = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const pad = (n) => String(n).padStart(2, '0');
  const MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];

  function fullYear(y, now = new Date()) {
    if (y >= 100) return y;
    const cur = now.getFullYear() % 100;
    return y <= cur + 10 ? 2000 + y : 1900 + y;
  }
  const valid = (y, m, d) => { const t = new Date(Date.UTC(y, m - 1, d)); return y >= 1900 && y <= 2100 && t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d; };

  // tekst → 'RRRR-MM-DD' | '' (puste) | null (niepoprawne)
  function parse(text, now) {
    const s = String(text || '').trim();
    if (!s) return '';
    let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s);
    let y, mo, d;
    if (m) { y = +m[1]; mo = +m[2]; d = +m[3]; } else {
      m = /^(\d{1,2})[.\-/ ]+(\d{1,2})[.\-/ ]+(\d{2}|\d{4})\.?$/.exec(s) || /^(\d{2})(\d{2})(\d{4}|\d{2})$/.exec(s)
        || /^(\d{1,2})[.\-/ ]+(\d{1,2})\.?()$/.exec(s);
      if (!m) return null;
      d = +m[1]; mo = +m[2]; y = m[3] ? fullYear(+m[3], now) : (now || new Date()).getFullYear();
    }
    return valid(y, mo, d) ? `${y}-${pad(mo)}-${pad(d)}` : null;
  }

  // 'RRRR-MM-DD' → 'dd.mm.rrrr'
  function format(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[3]}.${m[2]}.${m[1]}` : ''; }

  // Maska podczas pisania: same cyfry → kropki dopisywane po dniu i miesiącu
  function mask(text) {
    const s = String(text || '');
    if (/[^\d.]/.test(s)) return s; // inny separator – zostaw, sprawdzi parse
    const digits = s.replace(/\D/g, '').slice(0, 8);
    if (digits.length <= 2) return digits;
    if (digits.length <= 4) return digits.slice(0, 2) + '.' + digits.slice(2);
    return digits.slice(0, 2) + '.' + digits.slice(2, 4) + '.' + digits.slice(4);
  }

  // Lata do wyboru (terminy obserwacji): od 6 lat wstecz do 2 lat naprzód, zawsze z bieżącą wartością
  function yearOptions(value, now = new Date()) {
    const y = now.getFullYear();
    const list = [];
    for (let i = y - 6; i <= y + 2; i++) list.push(i);
    const v = Number(String(value || '').slice(0, 4));
    if (v && !list.includes(v)) list.push(v);
    return list.sort((a, b) => b - a);
  }

  return { parse, format, mask, fullYear, yearOptions, MONTHS };
});
