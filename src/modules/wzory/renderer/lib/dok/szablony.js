'use strict';
// Własne szablony – budowane z dotychczasowych dokumentów szkoły (Word, skan, zdjęcie, PDF).
//  1) detect() – z wypełnionego dokumentu wyznacza stałą treść i pola: dane ucznia, daty, rok szkolny, kropki i kratki,
//     wartości po etykietach, opisy pod nagłówkami, tabele. Drugi egzemplarz tego samego druku pokazuje dokładnie, co się zmienia.
//  2) apply()  – wstawia znaczniki {{f1}} w plik Worda; układ, czcionki, logo i tabele zostają bez zmian,
//  3) fill()   – wypełnia szablon danymi ucznia i szkoły.
// Szablon nie przechowuje danych ucznia, z którego dokumentu powstał: jego dane stają się polami, a leaks() sprawdza resztę.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./xml'), require('./docx'), require('./readers'), require('./uczniowie'), require('../../../../ipet/renderer/lib/orzeczenie'), require('../../../../ipet/renderer/lib/privacy'));
  else root.DOK = Object.assign(root.DOK || {}, { szablony: factory(root.DOK.xml, root.DOK.docx, root.DOK.readers, root.DOK.uczniowie, root.IPET.orzeczenie, root.IPET.privacy) });
})(typeof self !== 'undefined' ? self : this, function (XML, DOCX, READ, UCZ, ORZ, PRIV) {
  const plain = UCZ.plain;
  const squash = (s) => plain(s).replace(/[^a-z0-9]+/g, ' ').trim();
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  const fmt = (iso, r = true) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[3]}.${m[2]}.${m[1]}${r ? ' r.' : ''}` : String(iso || ''); };

  // ───────────── źródła danych pól ─────────────

  const P0 = (c) => (c.person && c.person.personal) || {};
  const kindText = (c) => { const codes = (c.person && c.person.codes) || []; const list = codes.filter((x) => x !== 'SPRZEZONE').map((x) => ORZ.DISABILITIES[x]).filter(Boolean); return codes.includes('SPRZEZONE') && list.length > 1 ? `niepełnosprawności sprzężone: ${list.join(', ')}` : list.join(', '); };
  const schoolYear = (iso) => { const y = Number(String(iso).slice(0, 4)), m = Number(String(iso).slice(5, 7)); const a = m >= 9 ? y : y - 1; return y ? `${a}/${a + 1}` : ''; };
  const half = (iso) => { const m = Number(String(iso).slice(5, 7)); return !m ? '' : m >= 9 || m === 1 ? 'I' : 'II'; };
  const MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];
  const SOURCES = [
    { id: 'person.fullName', group: 'Uczeń', label: 'Imię i nazwisko', get: (c) => [P0(c).imie, P0(c).nazwisko].filter(Boolean).join(' ') },
    { id: 'person.lastFirst', group: 'Uczeń', label: 'Nazwisko i imię', get: (c) => [P0(c).nazwisko, P0(c).imie].filter(Boolean).join(' ') },
    { id: 'person.firstName', group: 'Uczeń', label: 'Imię', get: (c) => P0(c).imie },
    { id: 'person.lastName', group: 'Uczeń', label: 'Nazwisko', get: (c) => P0(c).nazwisko },
    { id: 'person.birthDate', group: 'Uczeń', label: 'Data urodzenia', get: (c) => P0(c).dataUrodzenia && fmt(P0(c).dataUrodzenia) },
    { id: 'person.birthPlace', group: 'Uczeń', label: 'Miejsce urodzenia', get: (c) => P0(c).miejsceUrodzenia },
    { id: 'person.pesel', group: 'Uczeń', label: 'PESEL', get: (c) => P0(c).pesel },
    { id: 'person.klass', group: 'Uczeń', label: 'Klasa', get: (c) => P0(c).klasa },
    { id: 'person.address', group: 'Uczeń', label: 'Adres', get: (c) => P0(c).adres },
    { id: 'person.parents', group: 'Uczeń', label: 'Rodzice / opiekunowie', get: (c) => P0(c).rodzice },
    { id: 'person.tutor', group: 'Uczeń', label: 'Wychowawca', get: (c) => P0(c).wychowawca },
    { id: 'person.kind', group: 'Orzeczenie', label: 'Rodzaj niepełnosprawności', get: kindText },
    { id: 'person.orzNumber', group: 'Orzeczenie', label: 'Numer orzeczenia', get: (c) => P0(c).nrOrzeczenia },
    { id: 'person.orzDate', group: 'Orzeczenie', label: 'Data orzeczenia', get: (c) => P0(c).dataOrzeczenia && fmt(P0(c).dataOrzeczenia) },
    { id: 'person.poradnia', group: 'Orzeczenie', label: 'Poradnia', get: (c) => P0(c).poradnia },
    { id: 'person.okres', group: 'Orzeczenie', label: 'Okres, na jaki wydano', get: (c) => P0(c).okres },
    { id: 'doc.date', group: 'Dokument', label: 'Data dokumentu', get: (c) => fmt(c.doc.date, false) },
    { id: 'doc.schoolYear', group: 'Dokument', label: 'Rok szkolny', get: (c) => (c.doc.date && c.doc.date !== today() ? schoolYear(c.doc.date) : c.settings.rokSzkolny || schoolYear(c.doc.date || today())) },
    { id: 'doc.half', group: 'Dokument', label: 'Półrocze (I / II)', get: (c) => half(c.doc.date) },
    { id: 'doc.from', group: 'Dokument', label: 'Okres od', get: (c) => fmt(c.doc.from, false) },
    { id: 'doc.to', group: 'Dokument', label: 'Okres do', get: (c) => fmt(c.doc.to, false) },
    { id: 'doc.year', group: 'Dokument', label: 'Rok', get: (c) => String(c.doc.date || '').slice(0, 4) },
    { id: 'doc.month', group: 'Dokument', label: 'Miesiąc i rok', get: (c) => (c.doc.date ? `${MONTHS[Number(c.doc.date.slice(5, 7)) - 1]} ${c.doc.date.slice(0, 4)}` : '') },
    { id: 'school.name', group: 'Szkoła', label: 'Nazwa szkoły', get: (c) => c.settings.szkola },
    { id: 'school.head', group: 'Szkoła', label: 'Dyrektor', get: (c) => c.settings.dyrektor },
    { id: 'school.city', group: 'Szkoła', label: 'Miejscowość', get: (c) => c.settings.miejscowosc },
    { id: 'school.author', group: 'Szkoła', label: 'Autor dokumentu (Ty)', get: (c) => c.settings.autor }
  ];
  const SOURCE = new Map(SOURCES.map((s) => [s.id, s]));

  // etykieta z dokumentu (albo dawny znacznik Wzorów, np. {{NR_ORZECZENIA}}) → źródło
  const LABEL_SOURCE = [
    [/(telefon|(^| )tel( |$)|e mail|kontakt|zgod[ay]|podpis|pesel (matki|ojca|rodzic)|adres (matki|ojca|rodzic|szkol|poradni))/, ''],
    [/^(imiona i nazwiska |imie i nazwisko |dane )?(rodzic|opiekun)|^rodzice$/, 'person.parents'], [/(matk|ojc|ojciec|opiekun|rodzic|nauczyciel\w* (wspom|prowadz)|dyrektor\w* poradni)/, ''],
    [/wychowawc/, 'person.tutor'], [/^(imie i nazwisko )?dyrektor/, 'school.head'],
    [/^(imie i nazwisko )?(osoby? )?(sporzadz|opracowa|wypelni|przygotowa|prowadzac)\w*( przez)?$|^(imie i nazwisko )?(autor|nauczyciel|pedagog|psycholog|logopeda|terapeuta|rewalidator)\w*( \w+){0,2}$/, 'school.author'],
    [/(imie|imiona)( i| oraz)? nazwisko/, 'person.fullName'], [/nazwisko( i| oraz)? (imie|imiona)/, 'person.lastFirst'], [/^imie( |$)/, 'person.firstName'], [/^nazwisko( |$)/, 'person.lastName'],
    [/(^|dane )(uczen|uczennica|ucznia|uczennicy|dziecko|dziecka|uczen uczennica|ucznia uczennicy)$/, 'person.fullName'],
    [/^miejsce urodzenia/, 'person.birthPlace'], [/data (i miejsce )?urodz|^ur$/, 'person.birthDate'], [/pesel/, 'person.pesel'], [/^(klasa|oddzial|klasy)( |$)/, 'person.klass'], [/^adres|miejsce zamieszkania|zamieszkal/, 'person.address'],
    [/(nr|numer|znak) orzeczenia|^orzeczenie (nr|numer)/, 'person.orzNumber'], [/data( wydania| wystawienia)? orzeczenia|^orzeczenie z dnia/, 'person.orzDate'], [/poradni/, 'person.poradnia'], [/okres.*(orzeczen|ksztalcenia)|^orzeczenie wydano na/, 'person.okres'],
    [/(rodzaj|stopien|przyczyn\w*)( i \w+)? niepelnospr|^niepelnosprawnosc$|^rozpoznanie$|^ze wzgledu na$|^diagnoza$/, 'person.kind'],
    [/^rok szkolny/, 'doc.schoolYear'], [/^(polrocze|semestr)$/, 'doc.half'], [/^miesiac/, 'doc.month'], [/^data( (sporzadzenia|oceny|dokumentu|wypelnienia|opracowania))?$|miejscowosc i data/, 'doc.date'], [/^miejscowosc$/, 'school.city'],
    [/^(nazwa )?(szkol[ay]|placowk[ai]|przedszkole)$/, 'school.name']
  ];
  function sourceFor(label) { const l = squash(label); for (const [rx, s] of LABEL_SOURCE) if (rx.test(l)) return s; return ''; }

  // ───────────── wykrywanie pól ─────────────

  const BOX_ANY = /[☐□☒☑✓✔]/;
  const BOILER = /(ustaw[ayęąi](?![a-ząćęłńóśźż])|rozporządzeni|dz\.\s*u\.|kodeks|art\.\s*\d|rodo|przetwarzani\p{L}* danych)/iu;
  const BLANK = /(?:[.…_](?:[ ]?[.…_]){3,}|…{2,}|_{3,})/g;
  const BOX = /[☐□☒☑✓✔]/g;
  const DATE = '(\\d{1,2}\\s*[.\\-/]\\s*\\d{1,2}\\s*[.\\-/]\\s*\\d{4}|\\d{4}-\\d{2}-\\d{2}|\\d{1,2}\\s+(?:stycznia|lutego|marca|kwietnia|maja|czerwca|lipca|sierpnia|września|października|listopada|grudnia)\\s+\\d{4})';
  const esc = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  const cleanLabel = (s) => { const t = String(s || '').replace(/\{\{[^}]*\}\}/g, ' ').replace(/^(?:[\s•*–—▪-]+|\(?(?:[IVX]{1,4}|\d{1,2}(?:\.\d{1,2})*|[a-z])[.)]\s*)+(?=\S)/u, '').replace(BLANK, ' ').replace(/[\s:.,;–—(-]+$/, '').replace(/\s+/g, ' ').trim(); return t.length > 70 ? t.slice(0, 67).replace(/\s\S*$/, '') + '…' : t; };

  const markName = (s) => (s === s.toUpperCase() ? (s.charAt(0) + s.slice(1).toLowerCase()).replace(/_/g, ' ') : s);
  function detector(person, others) {
    const fields = [];
    const byKey = new Map();
    let nextId = 1;
    // to samo źródło (np. imię i nazwisko w kilku miejscach) = jedno pole
    const field = (label, o = {}) => {
      const source = o.source || '';
      const key = source && !o.inflected && o.type !== 'long' ? `s:${source}` : '';
      if (key && byKey.has(key)) return byKey.get(key);
      const f = { id: 'f' + nextId++, label: cleanLabel(label) || (source ? SOURCE.get(source).label : 'Pole'), type: o.type || 'text', source };
      if (o.blank) f.blank = o.blank;
      if (o.inflected) f.inflected = true;
      if (o.cols) f.cols = o.cols;
      if (o.type === 'check') f.on = !!o.on;
      fields.push(f);
      if (key) byKey.set(key, f.id);
      return f.id;
    };

    const D0 = (id) => fields.find((f) => f.id === id);
    const P = person || {};
    const full = P.firstName && P.lastName;
    const names = full ? { first: P.firstName.split(/\s+/)[0], last: P.lastName } : null;
    const stem = (w) => { let s = w.replace(/[aeiouyąęó]+$/i, ''); if (s.length < 3) s = w; if (/(ek|ec|eł)$/i.test(w) && w.length > 4) s = w.slice(0, -2); return esc(s); };

    // zakresy pól w tekście akapitu (bez nakładania się); label – podpowiedź nazwy, gdy przed polem nic nie ma
    const inline = (text, hint, opts = {}) => {
      const out = [];
      const take = (from, to, make) => { if (from >= to && !opts.allowEmpty) return; if (out.some((r) => from < r.to && to > r.from)) return; const f = make(); if (f) out.push({ from, to, f }); };
      const each = (rx, fn) => { for (const m of text.matchAll(rx)) fn(m); };
      const before = (i) => { const s = text.slice(0, i); const cut = Math.max(s.lastIndexOf('\n'), s.lastIndexOf('\t'), ...out.filter((r) => r.to <= i).map((r) => r.to - 1)); return s.slice(cut + 1); };
      each(/\{\{\s*([^{}]{1,80}?)\s*\}\}|\[\[\s*([^\][]{1,80}?)\s*\]\]|«\s*([^«»]{1,80}?)\s*»/g, (m) => { const nm = m[1] || m[2] || m[3]; take(m.index, m.index + m[0].length, () => field(markName(nm), { source: (SOURCES.find((s) => squash(s.label) === squash(nm)) || {}).id || sourceFor(nm) })); });
      if (P.parents) each(new RegExp(P.parents.split(/\s+/).map(esc).join('\\s+'), 'gi'), (m) => take(m.index, m.index + m[0].length, () => field('Rodzice / opiekunowie', { source: 'person.parents' })));
      if (names) {
        const fw = P.firstName.split(/\s+/).map(esc).join('\\s+'), lw = P.lastName.split(/\s+/).map(esc).join('\\s+');
        each(new RegExp(`(?<!\\p{L})(?:${fw}|${esc(names.first)})\\s+${lw}(?!\\p{L})`, 'giu'), (m) => take(m.index, m.index + m[0].length, () => field('Imię i nazwisko', { source: 'person.fullName' })));
        each(new RegExp(`(?<!\\p{L})${lw}\\s+(?:${fw}|${esc(names.first)})(?!\\p{L})`, 'giu'), (m) => take(m.index, m.index + m[0].length, () => field('Nazwisko i imię', { source: 'person.lastFirst' })));
        each(new RegExp(`(?<!\\p{L})${stem(names.first)}\\p{L}{0,4}\\s+${stem(names.last)}\\p{L}{0,5}(?!\\p{L})`, 'giu'), (m) => take(m.index, m.index + m[0].length, () => field('Imię i nazwisko (odmienione)', { source: 'person.fullName', inflected: true })));
        const single = (w, label, source) => { if (w.length < 3) return; const u = w[0].toUpperCase(); each(new RegExp(`(?<!\\p{L})${esc(u)}${stem(w).slice(esc(w[0]).length)}\\p{L}{0,4}(?!\\p{L})`, 'gu'), (m) => { const exact = plain(m[0]) === plain(w); if (!exact && !(UCZ.inflectedName(m[0]) || source === 'person.lastName')) return; take(m.index, m.index + m[0].length, () => field(exact ? label : `${label} (odmienione)`, { source, inflected: !exact })); }); };
        single(names.last, 'Nazwisko', 'person.lastName'); single(names.first, 'Imię', 'person.firstName');
      }
      if (P.pesel) each(new RegExp(P.pesel.split('').join('\\s?'), 'g'), (m) => take(m.index, m.index + m[0].length, () => field('PESEL', { source: 'person.pesel' })));
      if (P.address) each(new RegExp(esc(P.address).replace(/\s+/g, '\\s+'), 'gi'), (m) => take(m.index, m.index + m[0].length, () => field('Adres', { source: 'person.address' })));
      if (P.birthDate) each(new RegExp(DATE + '(?:\\s*(?:r\\.|roku))?', 'gi'), (m) => { if (UCZ.anyDate(m[1]) === P.birthDate) take(m.index, m.index + m[0].length, () => field('Data urodzenia', { source: 'person.birthDate' })); });
      if (P.orzNumber) each(new RegExp(esc(P.orzNumber), 'g'), (m) => take(m.index, m.index + m[0].length, () => field('Numer orzeczenia', { source: 'person.orzNumber' })));
      if (P.orzDate) each(new RegExp(DATE + '(?:\\s*(?:r\\.|roku))?', 'gi'), (m) => { if (UCZ.anyDate(m[1]) === P.orzDate) take(m.index, m.index + m[0].length, () => field('Data orzeczenia', { source: 'person.orzDate' })); });
      if (P.klass) each(new RegExp(`(?<=(?<!\\p{L})(?:klas[ayęieą]|kl\\.)\\s+)${P.klass.split(/\s+/).map(esc).join('\\s*')}(?![\\p{L}\\d])`, 'giu'), (m) => take(m.index, m.index + m[0].length, () => field('Klasa', { source: 'person.klass' })));
      each(/(?<=szkoln\p{L}{1,4}\s*:?\s*)20\d\d\s*[\/–-]\s*(?:20)?\d\d(?!\d)/giu, (m) => take(m.index, m.index + m[0].length, () => field('Rok szkolny', { source: 'doc.schoolYear' })));
      each(/(?<![\p{L}\d])(?:II|I)(?=\s+(?:półrocz|semestr))/gu, (m) => take(m.index, m.index + m[0].length, () => field('Półrocze', { source: 'doc.half' })));
      // rozpoznanie w zdaniu („Jakub z niepełnosprawnością intelektualną w stopniu umiarkowanym oraz autyzmem”) – jedno pole
      const pt = text.length === plain(text).length ? plain(text) : '';
      if (pt && (P.codes || []).length && !BOILER.test(text) && !BOX_ANY.test(text)) {
        const hits = UCZ.KINDS.filter(([c]) => P.codes.includes(c)).map(([, rx]) => { const m = rx.exec(pt); return m && { from: m.index, to: m.index + m[0].length }; }).filter(Boolean).sort((a, b) => a.from - b.from);
        const runs = []; for (const x of hits) { const l = runs[runs.length - 1]; if (l && x.from <= l.to + 14 && /^[\s,;(]*(oraz|i|a takze|w tym|z)?\s*$/.test(pt.slice(l.to, Math.max(l.to, x.from)))) l.to = Math.max(l.to, x.to); else runs.push(x); }
        runs.forEach((x, i) => { const label = plain(text.slice(x.from, x.to)).startsWith('niepelnosprawnosc ') || x.to - x.from === text.trim().length ? 'Rodzaj niepełnosprawności' : 'Rodzaj niepełnosprawności (odmieniony)'; take(x.from, x.to, () => field(label, { source: i ? '' : 'person.kind', inflected: /odmien/.test(label) })); });
      }
      // zdanie z danymi osoby: rozpoznanie i miejsce urodzenia też są danymi wrażliwymi
      if (opts.personal) {
          each(/(?<=\d{4}\s*(?:r\.|roku)?\s*w(?:e)?\s+)\p{Lu}[\p{L}-]+(?:\s\p{Lu}[\p{L}-]+)?/gu, (m) => take(m.index, m.index + m[0].length, () => field('Miejsce urodzenia', { source: 'person.birthPlace' })));
      }
      if (!BOILER.test(text)) {
        each(new RegExp(`od\\s+(?:dnia\\s+)?${DATE}(\\s*(?:r\\.|roku)?\\s*)do\\s+(?:dnia\\s+)?${DATE}`, 'gi'), (m) => { const a = m.index + m[0].indexOf(m[1]), b = m.index + m[0].lastIndexOf(m[3]); take(a, a + m[1].length, () => field('Okres od', { source: 'doc.from' })); take(b, b + m[3].length, () => field('Okres do', { source: 'doc.to' })); });
        each(new RegExp(`${DATE}\\s*[–—-]\\s*${DATE}`, 'gi'), (m) => { take(m.index, m.index + m[1].length, () => field('Okres od', { source: 'doc.from' })); const b = m.index + m[0].lastIndexOf(m[2]); take(b, b + m[2].length, () => field('Okres do', { source: 'doc.to' })); });
        each(new RegExp(`(?<=orzeczeni\\p{L}*[^\\n]{0,70}?(?:z dnia|z dn\\.|wydan\\p{L}*(?: w)? dni[au])\\s+)${DATE}`, 'giu'), (m) => take(m.index, m.index + m[0].length, () => field('Data orzeczenia', { source: 'person.orzDate' })));
      const cityLine = new RegExp(`^\\s*\\p{Lu}[\\p{L}\\s-]*,\\s*(?:dnia\\s*)?${DATE}\\s*(?:r\\.|roku)?\\s*$`, 'iu').test(text);
      each(new RegExp(DATE, 'gi'), (m) => { const pre = before(m.index); const head = cityLine || (opts.ri != null && opts.ri < 6); const lab = /[:]\s*$/.test(pre) || squash(pre).split(' ').length <= 5 ? cleanLabel(pre) : ''; const src = sourceFor(lab) || (/(^|[\s,])(dnia|dn\.|data)\s*:?\s*$/i.test(pre) || (head && /^[\p{Lu}][\p{L}\s-]*,\s*$/u.test(pre)) ? 'doc.date' : ''); take(m.index, m.index + m[0].length, () => field(src === 'doc.date' ? 'Data dokumentu' : lab || 'Data', { source: src })); });
        each(/(?<=(?:na|za|w|rok|roku)\s+)(?:19|20)\d{2}(?=\s*(?:r\.|rok|roku|$|\s))/g, (m) => take(m.index, m.index + 4, () => field('Rok', { source: 'doc.year' })));
        each(/(?<=(?:styczeń|luty|marzec|kwiecień|maj|czerwiec|lipiec|sierpień|wrzesień|październik|listopad|grudzień)\s+)(?:19|20)\d{2}/gi, (m) => { const s = text.slice(0, m.index).match(/\p{L}+\s+$/u); if (s) take(m.index - s[0].length, m.index + 4, () => field('Miesiąc i rok', { source: 'doc.month' })); });
      }
      each(BLANK, (m) => { let label = cleanLabel(before(m.index)); if (!label) { const aft = /^\s*\(([^)]{3,60})\)/.exec(text.slice(m.index + m[0].length)); label = aft ? aft[1] : hint; } const sign = /podpis|pieczę|pieczat/i.test(`${label} ${hint || ''} ${opts.next || ''}`); if (sign) return; take(m.index, m.index + m[0].length, () => field(label || 'Do uzupełnienia', { source: sourceFor(label), blank: m[0] })); });
      each(BOX, (m) => { const rest = text.slice(m.index + 1); const label = cleanLabel(rest.split(/[☐□☒☑✓✔\n\t]|\s{3,}/)[0]) || cleanLabel(before(m.index)) || hint; const prev = cleanLabel(text.slice(0, m.index).split(/[☐□☒☑✓✔]/)[0]); take(m.index, m.index + 1, () => field(prev && prev !== label && squash(label).length < 12 ? `${prev}: ${label}` : label, { type: 'check', on: /[☒☑✓✔]/.test(m[0]) })); });
      // „Etykieta: wartość”
      const lv = /^(\s*[^:\n]{2,80}):[ \t]*(\S[^\n]*)$/.exec(text);
      if (lv && !out.length && !BOILER.test(text) && squash(lv[1]).split(' ').length <= 9 && !/podpis/i.test(lv[1]) && !opts.noLabel) { const from = text.length - lv[2].length; const src = sourceFor(lv[1]); take(from, text.replace(/\s+$/, '').length, () => field(lv[1], { source: src, type: lv[2].length > 60 ? 'long' : 'text' })); }
      return out.sort((a, b) => a.from - b.from);
    };

    const count = (text) => { const t = plain(text); return [names && t.includes(plain(names.last).slice(0, 5)), P.birthDate && (text.match(new RegExp(DATE, 'gi')) || []).some((d) => UCZ.anyDate(d) === P.birthDate), P.pesel && text.replace(/\s/g, '').includes(P.pesel), P.address && text.includes(P.address), P.orzNumber && text.includes(P.orzNumber)].filter(Boolean).length; };

    // porównanie z drugim egzemplarzem druku
    const same = others && others.length ? new Set(others.flat().map(squash)) : null;
    const pool = others && others.length ? others.flat() : [];
    const diff = (text) => {
      const w = text.split(/(\s+)/); let best = null;
      for (const o of pool) {
        const v = o.split(/(\s+)/); let a = 0; while (a < w.length && a < v.length && w[a] === v[a]) a++;
        let b = 0; while (b < w.length - a && b < v.length - a && w[w.length - 1 - b] === v[v.length - 1 - b]) b++;
        const pre = w.slice(0, a).join(''), suf = b ? w.slice(w.length - b).join('') : '';
        const score = squash(pre).length + squash(suf).length;
        if (score > (best ? best.score : 0)) best = { pre, suf, score };
      }
      return best && (/[:]\s*$/.test(best.pre) || best.score >= Math.min(12, squash(text).length * 0.4)) ? best : null;
    };
    return { fields, field, inline, same, diff, names, count };
  }

  const isUpper = (t) => { const l = t.replace(/[^\p{L}]/gu, ''); return l.length > 3 && l === l.toUpperCase(); };
  function headingLike(p, next = '') {
    const t = p.text.trim();
    if (!t || t.length > 140) return false;
    if (p.heading || isUpper(t)) return true;
    if (/^(?:[IVX]{1,4}|\d{1,2}|[A-Z])[.)]\s+\p{Lu}/u.test(t) && t.length < 110 && !/[.;,]$/.test(t) && (p.bold || /^[IVX]+[.)]/.test(t) || (/^\d{1,2}[.)]/.test(t) && t.length < 80 && next.trim() && !/^\s*(\d{1,2}|[a-z])[.)]\s/.test(next)))) return true; // ze skanu nie zawsze widać pogrubienie
    if (p.bold && !/[.]$/.test(t)) return true;
    return /:$/.test(t) && t.length < 100;
  }

  // structure → { parts (z segs), fields, tables }; person – dane osoby z dokumentu; others – teksty akapitów innych egzemplarzy
  function detect(structure, { person = null, others = [] } = {}) {
    const D = detector(person, others);
    const tables = [];
    const set = (p, ranges) => {
      const segs = []; let pos = 0;
      for (const r of ranges) { if (r.from > pos) segs.push({ t: p.text.slice(pos, r.from), n: r.from - pos }); segs.push({ f: r.f, n: r.to - r.from, o: p.text.slice(r.from, r.to) }); pos = r.to; }
      if (pos < p.text.length) segs.push({ t: p.text.slice(pos), n: p.text.length - pos });
      p.segs = segs;
    };
    const whole = (p, f) => { const lead = 0; p.segs = [{ f, n: p.text.length - lead, o: p.text }]; };
    const mentions = (t) => !!(D.names && new RegExp(`(?<!\\p{L})${esc(D.names.first.slice(0, Math.max(3, D.names.first.length - 1)))}\\p{L}{0,4}(?!\\p{L})`, 'u').test(t));

    const flow = (blocks, ctx) => {
      let head = ctx.head || '', run = null, seen = 0, titled = false;
      blocks.forEach((b, bi) => {
        if (b.k === 't') { run = null; tableIn(b, head); return; }
        const t = b.text.trim();
        if (!t) { b.segs = []; return; }
        seen++;
        const nextText = ((blocks[bi + 1] || {}).text || '');
        const personal = D.count(b.text) >= 2; // zdanie z danymi osoby („Pan … ur. … zam. …”) – pola wewnątrz zdania
        const opts = { ri: ctx.body ? seen : 99, next: nextText, personal };
        if (ctx.fixed || BOILER.test(t)) { set(b, D.inline(b.text, head, { ...opts, noLabel: true })); run = null; return; }
        const isHead = headingLike(b, nextText || ((blocks[bi + 1] || {}).k === 't' ? 'tabela' : ''));
        const has = D.same && D.same.has(squash(t));
        if (isHead) { set(b, D.inline(b.text, head, opts)); 
          // pierwszy nagłówek na górze strony to tytuł dokumentu, nie tytuł rozdziału
          if (!titled && ctx.body && !head && seen <= 6 && (b.align === 'center' || isUpper(t)) && !/:$/.test(t)) titled = true; else head = cleanLabel(t) || head;
          run = null; return;
        }
        if (has) { set(b, D.inline(b.text, head, { ...opts, noLabel: true })); run = null; return; }
        const long = t.length >= 60 && !/:\s*[.…_]{4,}/.test(t);
        const item = b.list || /^([-–•*▪]|\d+[.)]|[a-z][)])\s+\S/.test(t);
        const special = BLANK.test(t) || BOX.test(t); BLANK.lastIndex = 0; BOX.lastIndex = 0;
        const signature = /^\(?\s*(podpis|pieczęć|dyrektor|wychowawca|nauczyciel|pedagog|psycholog|terapeuta|logopeda|rodzic|opiekun|zespół)/i.test(t) && t.length < 60 && !/:/.test(t);
        const variable = !personal && !special && !signature && head && (D.same ? !D.diff(b.text) : (long || item || mentions(t) || (/[.!]$/.test(t) && run)));
        if (variable) {
          // kolejne akapity opisu pod tym samym nagłówkiem tworzą jedno pole
          if (run) { b.removed = true; whole(b, run); return; }
          run = D.field(head, { type: 'long', source: sourceFor(head) }); whole(b, run); return;
        }
        run = null;
        let ranges = D.inline(b.text, head, opts);
        if (D.same && !ranges.length && !special && !signature) { const d = D.diff(b.text); if (d && d.pre.length + d.suf.length < b.text.length) { const label = cleanLabel(d.pre) || head; ranges = [{ from: d.pre.length, to: b.text.length - d.suf.length, f: D.field(label, { source: sourceFor(label), type: b.text.length - d.pre.length > 60 ? 'long' : 'text' }) }]; } }
        set(b, ranges);
      });
      return head;
    };
    const cellText = (c) => c.blocks.map((b) => (b.k === 'p' ? b.text : '')).join('\n').trim();
    const cellField = (c, label, extra = {}) => {
      const ps = c.blocks.filter((b) => b.k === 'p');
      if (!ps.length || c.blocks.length !== ps.length) { flow(c.blocks, { head: label, fixed: true }); return; }
      const text = cellText(c);
      if (BOX.test(text) || (BLANK.test(text) && text.replace(BLANK, '').trim())) { BOX.lastIndex = 0; BLANK.lastIndex = 0; ps.forEach((p) => set(p, D.inline(p.text, label))); return; }
      BOX.lastIndex = 0; BLANK.lastIndex = 0;
      const source = sourceFor(label);
      const f = D.field(label, { source, type: !source && (text.length > 60 || ps.length > 1)  ? 'long' : 'text', ...extra });
      ps.forEach((p, i) => { whole(p, f); if (i) p.removed = true; });
    };
    const fixedCell = (c, label) => c.blocks.forEach((b) => { if (b.k === 'p') set(b, D.inline(b.text, label, { noLabel: true })); else tableIn(b, label); });

    function tableIn(tb, head) {
      const R = tb.rows; const texts = R.map((r) => r.map(cellText));
      const cols = Math.max(...R.map((r) => r.length));
      const uniform = R.every((r) => r.length === R[0].length && r.every((c) => c.span === 1 && !c.merged));
      const h0 = texts[0] || [];
      const headRow = R.length >= 2 && R[0].length >= 2 && h0.every((x) => x && x.length < 70 && !BLANK.test(x)) && (R[0].every((c) => c.blocks.every((b) => b.k !== 'p' || !b.text.trim() || b.bold)) && R[1].some((c) => c.blocks.some((b) => b.k === 'p' && (!b.text.trim() || !b.bold))) || /^l\.?\s?p\.?$/i.test(h0[0]) || h0.length >= 3);
      BLANK.lastIndex = 0;
      const kv = !headRow && R.length >= 1 && R.every((r) => r.length % 2 === 0) && R.filter((r) => r.length >= 2).length === R.length && cols <= 4 && texts.filter((r) => r[0] && r[0].length < 90).length >= R.length * 0.7 && !/podpis/i.test(texts.flat().join(' '));
      if (kv) { R.forEach((r, ri) => { for (let c = 0; c + 1 < r.length; c += 2) { const label = texts[ri][c]; fixedCell(r[c], label); if (label) cellField(r[c + 1], label); else fixedCell(r[c + 1], head); } }); return; }
      if (headRow && uniform) {
        const lp = /^(l\.?\s?p\.?|nr)$/i.test(h0[0]) ? 0 : -1; const c0 = lp === 0 ? 1 : 0;
        const first = texts.slice(1).map((r) => r[c0] || '');
        const crit = /(umiej|kryteri|obszar|sfer|czynno|zakres|wskaźnik|element|miesi|dzień|dni |godzin|pytani|aspekt|kompetenc)/i.test(h0[c0]);
        const commonFirst = D.same && first.filter((x) => x && D.same.has(squash(x))).length >= first.length * 0.6;
        const distinct = first.every(Boolean) && new Set(first).size === first.length && first.every((x) => x.length < 90);
        const asForm = D.same ? commonFirst : (crit && distinct) || (distinct && texts.slice(1).every((r) => r.slice(c0 + 1).every((x) => !x)));
        R[0].forEach((c, i) => fixedCell(c, h0[i]));
        if (asForm) { R.slice(1).forEach((r, ri) => r.forEach((c, ci) => (ci <= c0 ? fixedCell(c, h0[ci]) : cellField(c, `${cleanLabel(first[ri])} – ${h0[ci]}`, { source: '', type: 'text' })))); return; }
        const f = D.field(head || h0[c0], { type: 'table', cols: h0.map((x, i) => ({ label: x.replace(/\s+/g, ' '), auto: i === lp })) });
        tables.push({ t: tb.t, field: f, header: 1 }); tb.repeat = f;
        R.slice(1).forEach((r) => r.forEach((c) => c.blocks.forEach((b) => { if (b.k === 'p') b.segs = b.text ? [{ t: b.text, n: b.text.length }] : []; })));
        return;
      }
      // inne tabele: puste komórki obok etykiet i długie opisy to pola, reszta zostaje
      R.forEach((r, ri) => r.forEach((c, ci) => {
        if (c.merged) return;
        const t = texts[ri][ci]; const left = ci ? texts[ri][ci - 1] : ''; const up = ri ? (texts[ri - 1][ci] || '') : '';
        if (!t) { const label = left && left.length < 120 ? left : headRow ? h0[ci] : up && up.length < 90 ? up : ''; if (label && !/podpis/i.test(label)) cellField(c, label); else c.blocks.forEach((b) => { if (b.k === 'p') b.segs = []; }); return; }
        const short = left && left.length < 90 && ci > 0;
        if (short && sourceFor(left) && !sourceFor(t)) { cellField(c, left); return; }
        if (D.same ? !D.same.has(squash(t)) && short : short && (t.length > 60 || mentions(t))) { cellField(c, left); return; }
        if (R.length === 1 || t.length > 90 || c.blocks.length > 2) flow(c.blocks, { head: head || left }); else fixedCell(c, left || head);
      }));
    }

    let head = '';
    for (const part of structure) head = flow(part.blocks, { head: part.part === 'body' ? head : '', fixed: part.part !== 'body', body: part.part === 'body' }) || head;
    return { parts: structure, fields: used(structure, D.fields), tables };
  }
  const paragraphs = (parts) => { const out = []; const walk = (bs) => bs.forEach((b) => { if (b.k === 'p') out.push(b); else b.rows.forEach((r) => r.forEach((c) => walk(c.blocks))); }); parts.forEach((p) => walk(p.blocks)); return out; };
  const used = (parts, fields) => { const ids = new Set(paragraphs(parts).flatMap((p) => (p.segs || []).map((s) => s.f).filter(Boolean))); return fields.filter((f) => ids.has(f.id) || f.type === 'table'); };

  // Odczyt zapisanego szablonu: znaczniki {{f1}} w tekście → segmenty pól
  function parseTemplate(structure, tpl) {
    const ids = new Map(tpl.fields.map((f) => [f.id, f]));
    const rep = new Map((tpl.tables || []).map((t) => [t.t, t]));
    const walk = (bs) => bs.forEach((b) => {
      if (b.k === 't') { const r = rep.get(b.t); if (r) b.repeat = r.field; b.rows.forEach((row) => row.forEach((c) => walk(c.blocks))); return; }
      b.segs = []; let pos = 0;
      for (const m of b.text.matchAll(/\{\{(f\d+)(?:\.\d+)?\}\}/g)) { if (!ids.has(m[1])) continue; if (m.index > pos) b.segs.push({ t: b.text.slice(pos, m.index), n: m.index - pos }); b.segs.push({ f: m[1], n: m[0].length }); pos = m.index + m[0].length; }
      if (pos < b.text.length) b.segs.push({ t: b.text.slice(pos), n: b.text.length - pos });
    });
    structure.forEach((p) => walk(p.blocks));
    return { parts: structure, fields: tpl.fields, tables: tpl.tables || [] };
  }

  // ───────────── zapis szablonu w pliku Worda ─────────────

  function setPara(p, segs) {
    const text = DOCX.paraText(p);
    const total = segs.reduce((s, x) => s + (x.n || 0), 0);
    if (total !== text.length) throw new Error('Układ dokumentu nie zgadza się ze szkicem szablonu – wczytaj dokument jeszcze raz.');
    let pos = total;
    for (const s of [...segs].reverse()) {
      const from = pos - (s.n || 0);
      if (s.f) DOCX.replaceRange(p, from, pos, `{{${s.f}}}`); else if (s.t !== text.slice(from, pos)) DOCX.replaceRange(p, from, pos, s.t);
      pos = from;
    }
  }
  function parentOf(root, node) { for (const k of root.kids || []) { if (k === node) return root; if (k.kids) { const r = parentOf(k, node); if (r) return r; } } return null; }
  function removePara(pkg, p) {
    for (const part of pkg.parts) {
      const par = parentOf(part.tree, p);
      if (!par) continue;
      const sect = XML.child(XML.child(p, 'w:pPr'), 'w:sectPr');
      // komórka tabeli i koniec sekcji muszą zachować akapit
      if (sect || (par.n === 'w:tc' && XML.children(par, 'w:p').length < 2)) DOCX.replaceRange(p, 0, DOCX.paraText(p).length, '');
      else par.kids.splice(par.kids.indexOf(p), 1);
      return;
    }
  }
  // edits: { [nr akapitu]: { segs, removed } }; tables: [{ t, field, header }]
  function apply(pkg, edits, fields, tables) {
    const paras = pkg.paras, tbls = pkg.tables;
    const ids = new Set(fields.map((f) => f.id));
    const inRepeat = new Set();
    for (const r of tables || []) {
      const f = fields.find((x) => x.id === r.field); const tbl = tbls[r.t];
      if (!f || !tbl) continue;
      const rows = DOCX.rowsOf(tbl); const n = f.cols.length;
      const data = rows.slice(r.header || 1).filter((tr) => DOCX.cellsOf(tr).length === n);
      if (!data.length) continue;
      data.forEach((tr) => XML.all(tr, 'w:p').forEach((p) => inRepeat.add(p)));
      DOCX.cellsOf(data[0]).forEach((tc, i) => { const ps = XML.children(tc, 'w:p'); if (!ps.length) return; tc.kids = tc.kids.filter((k) => k.n === 'w:tcPr' || k === ps[0]); DOCX.replaceRange(ps[0], 0, DOCX.paraText(ps[0]).length, `{{${f.id}.${i}}}`); });
      for (const tr of data.slice(1)) { const par = parentOf(tbl, tr); par.kids.splice(par.kids.indexOf(tr), 1); }
    }
    const gone = [];
    for (const [i, e] of Object.entries(edits)) {
      const p = paras[Number(i)];
      if (!p || inRepeat.has(p)) continue;
      if (e.removed) { gone.push(p); continue; }
      if (e.segs) setPara(p, e.segs.map((s) => (s.f && !ids.has(s.f) ? { t: '', n: s.n } : s)));
    }
    gone.forEach((p) => removePara(pkg, p));
    DOCX.index(pkg);
    return pkg;
  }

  // dane osobowe, które zostały w stałej treści: [{ i, text, what }]; known – uczniowie z Djina [{ personal }]
  function leaks(pkg, person, known = []) {
    const out = []; const p0 = person || {};
    const surnames = [...new Set(known.map((s) => (s.personal || {}).nazwisko).filter((n) => n && n.length > 3 && n !== p0.lastName))];
    const secrets = person ? PRIV.secretsFor({ personal: { imie: p0.firstName, nazwisko: p0.lastName, pesel: p0.pesel, dataUrodzenia: p0.birthDate, adres: p0.address, rodzice: p0.parents, nrOrzeczenia: p0.orzNumber } }).filter((s) => !/^\d{2}-\d{3}$/.test(s.value)) : [];
    pkg.paras.forEach((p, i) => {
      const text = DOCX.paraText(p).replace(/\{\{f\d+(\.\d+)?\}\}/g, ' ');
      if (!text.trim()) return;
      const what = PRIV.findLeaks(text, secrets).map((l) => l.kind).filter((k) => k !== 'adres e-mail'); // adres szkoły w nagłówku może zostać
      if (person) for (const [c, rx] of UCZ.KINDS) if ((p0.codes || []).includes(c) && rx.test(plain(text)) && text.length > 30 && !/☐|☒/.test(text)) what.push('rodzaj niepełnosprawności');
      for (const s of surnames) if (new RegExp(`(?<!\\p{L})${esc(s)}(?!\\p{L})`, 'u').test(text)) what.push(`nazwisko innego ucznia (${s})`);
      if (what.length) out.push({ i, text: text.trim().slice(0, 160), what: [...new Set(what)] });
    });
    return out;
  }

  // ───────────── wypełnianie ─────────────

  const fieldAuto = (f, ctx) => { const s = SOURCE.get(f.source); return s ? String(s.get(ctx) || '').trim() : ''; };

  // wartości dokumentu: pola automatyczne odświeżają się, poprawione ręcznie (auto: false) zostają
  function refresh(doc, tpl, ctx) {
    const D = doc.data || (doc.data = {});
    const c = { ...ctx, doc };
    for (const f of tpl.fields) {
      const cur = D[f.id];
      if (f.type === 'check') { if (!cur) D[f.id] = { on: false }; } else if (f.type === 'table') { if (!cur || !Array.isArray(cur.rows)) D[f.id] = { rows: [f.cols.map(() => ''), f.cols.map(() => ''), f.cols.map(() => '')] }; } else if (!cur || cur.auto !== false) D[f.id] = { text: fieldAuto(f, c), auto: true };
    }
    return doc;
  }

  function fill(pkg, tpl, data) {
    const F = new Map(tpl.fields.map((f) => [f.id, f]));
    const val = (f) => { const d = (data || {})[f.id] || {}; if (f.type === 'check') return d.on ? DOCX.BOX_ON : DOCX.BOX_OFF; const t = String(d.text == null ? '' : d.text).replace(/\r/g, '').replace(/\s+$/, ''); return t || f.blank || ''; };
    // tabele z dowolną liczbą wierszy
    for (const part of pkg.parts) for (const tbl of XML.all(part.tree, 'w:tbl')) for (const tr of DOCX.rowsOf(tbl)) {
      const m = /\{\{(f\d+)\.\d+\}\}/.exec(DOCX.cellsOf(tr).map((tc) => XML.all(tc, 'w:p').map(DOCX.paraText).join('')).join(' '));
      const f = m && F.get(m[1]);
      if (!f || f.type !== 'table') continue;
      let rows = (((data || {})[f.id] || {}).rows || []).filter((r) => r.some((x, i) => String(x || '').trim() && !(f.cols[i] || {}).auto));
      if (!rows.length) rows = [f.cols.map(() => ''), f.cols.map(() => '')];
      const par = parentOf(tbl, tr); const at = par.kids.indexOf(tr);
      const out = rows.map((r, ri) => { const c = XML.clone(tr); XML.all(c, 'w:p').forEach((p) => { const t = /\{\{f\d+\.(\d+)\}\}/.exec(DOCX.paraText(p)); if (t) { const i = Number(t[1]); DOCX.replaceRange(p, 0, DOCX.paraText(p).length, (f.cols[i] || {}).auto ? `${ri + 1}.` : String(r[i] || '')); } }); return c; });
      par.kids.splice(at, 1, ...out);
    }
    DOCX.index(pkg);
    for (const p of [...pkg.paras]) {
      const text = DOCX.paraText(p);
      const ms = [...text.matchAll(/\{\{(f\d+)\}\}/g)];
      if (!ms.length) continue;
      // pole zajmujące cały akapit: każda linia wartości = osobny akapit o tym samym formacie
      if (ms.length === 1 && ms[0][0] === text.trim() && F.has(ms[0][1])) {
        const lines = val(F.get(ms[0][1])).split('\n');
        if (lines.length > 1) {
          for (const part of pkg.parts) {
            const par = parentOf(part.tree, p); if (!par) continue;
            const at = par.kids.indexOf(p);
            par.kids.splice(at, 1, ...lines.map((l) => { const c = XML.clone(p); DOCX.replaceRange(c, 0, DOCX.paraText(c).length, l); return c; }));
            break;
          }
          continue;
        }
      }
      for (const m of ms.reverse()) DOCX.replaceRange(p, m.index, m.index + m[0].length, F.has(m[1]) ? val(F.get(m[1])) : '');
    }
    DOCX.index(pkg);
    return pkg;
  }
  // szablon z czytelnymi nazwami pól ({{Imię i nazwisko}}) – do poprawienia w Wordzie i ponownego wczytania
  const readable = (pkg, tpl) => fill(pkg, { fields: tpl.fields.map((f) => ({ ...f, blank: '' })) }, Object.fromEntries(tpl.fields.map((f) => [f.id, f.type === 'table' ? { rows: [f.cols.map((c) => c.label)] } : f.type === 'check' ? { on: false } : { text: `{{${f.label.replace(/[{}]/g, '')}}}` }])));

  const cleanFields = (fields) => (fields || []).filter((f) => f && /^f\d+$/.test(f.id)).map((f) => { const o = { id: f.id, label: String(f.label || 'Pole').slice(0, 120), type: ['text', 'long', 'check', 'table'].includes(f.type) ? f.type : 'text', source: SOURCE.has(f.source) ? f.source : '' }; if (f.blank) o.blank = String(f.blank).slice(0, 200); if (f.inflected) o.inflected = true; if (o.type === 'table') o.cols = (f.cols || []).map((c) => ({ label: String(c.label || '').slice(0, 80), auto: !!c.auto })); return o; });

  // ───────────── szkic z dokumentu, składanie, podgląd ─────────────

  const titleOf = (structure) => { const body = structure.find((p) => p.part === 'body'); const ps = paragraphs([body]).filter((p) => p.text.trim()).slice(0, 8); const c = ps.find((p) => p.align === 'center' && p.text.length < 120 && (p.bold || p.text === p.text.toUpperCase())) || ps.find((p) => p.bold && p.text.length < 120) || ps.find((p) => p.text.length < 120 && isUpper(p.text)); const t = c ? c.text.replace(/\{\{[^}]*\}\}/g, ' ').replace(/\s+/g, ' ').trim() : ''; return t && t === t.toUpperCase() ? t.charAt(0) + t.slice(1).toLowerCase() : t; };
  const textsOf = (blocks) => { const out = []; const walk = (bs) => bs.forEach((b) => { if (b.k === 'p') { if (b.text.trim()) out.push(b.text); } else if (b.k === 't') b.rows.forEach((row) => row.forEach((c) => (c.blocks ? walk(c.blocks) : out.push(c.text || '')))); }); walk(blocks); return out; };
  const personOf = (p) => { const f = p.fields, x = p.extra; return { ...(f.name.conf >= 0.4 ? f.name.value : {}), birthDate: f.birthDate.value, pesel: x.pesel, address: x.adres, parents: x.rodzice, orzNumber: x.nrOrzeczenia, orzDate: x.dataOrzeczenia, klass: f.klasa.value, codes: f.kind.value }; };

  // main / others: { name, data (bajty pliku) } albo { name, blocks, landscape } – strony po OCR
  async function analyze(main, others = [], known = []) {
    const src = main.data ? await READ.readDocument(main.name, main.data) : { kind: 'skan', blocks: main.blocks };
    if (!src.blocks.some((b) => b.k === 't' || (b.text || '').trim())) throw new Error('W dokumencie nie ma tekstu. Jeśli to skan wklejony do Worda, zapisz go jako zdjęcie lub PDF i wczytaj ponownie.');
    const pkg = await DOCX.load(src.kind === 'docx' ? main.data : await DOCX.build(src.blocks, { landscape: !!main.landscape }), { cleanUp: true });
    const structure = await DOCX.structure(pkg);
    const found = UCZ.extractPeople({ rows: READ.rowsOf(src.blocks), text: READ.textOf(src.blocks), fileName: main.name, known });
    const person = found.people.length === 1 ? personOf(found.people[0]) : null;
    const samples = [];
    for (const o of others) samples.push(textsOf(o.data ? (await READ.readDocument(o.name, o.data)).blocks : o.blocks));
    const r = detect(structure, { person, others: samples });
    const pictures = (await DOCX.images(pkg, 1)).length;
    const scope = r.fields.some((f) => /^person\./.test(f.source)) || person ? 'participant' : 'group';
    return { id: '', buffer: await DOCX.save(pkg, { template: true }), person, name: cleanLabel(titleOf(structure) || String(main.name).replace(/\.[^.]+$/, '')), kind: src.kind, scope, pictures, people: found.people.length, compared: samples.length, parts: r.parts, fields: r.fields, tables: r.tables };
  }
  async function open(tpl, bytes) {
    const r = parseTemplate(await DOCX.structure(await DOCX.load(bytes)), tpl);
    return { id: tpl.id, buffer: bytes, person: null, name: tpl.name, scope: tpl.scope, kind: 'docx', pictures: 0, people: 0, compared: 0, parts: r.parts, fields: JSON.parse(JSON.stringify(r.fields)), tables: r.tables };
  }
  const rowText = (tr) => DOCX.cellsOf(tr).map((c) => XML.all(c, 'w:p').map(DOCX.paraText).join('')).join('');
  // szkic z edytora → plik szablonu z polami, które naprawdę w nim są
  async function compose({ buffer, edits, fields, tables }) {
    const list = cleanFields(fields);
    const pkg = await DOCX.load(buffer);
    // przy ponownej edycji tabele powtarzalne są już sprowadzone do jednego wiersza ze znacznikami {{f1.0}} – zostają nietknięte
    const isNew = (t) => pkg.tables[t.t] && !DOCX.rowsOf(pkg.tables[t.t]).some((tr) => new RegExp(`\\{\\{${t.field}\\.\\d+\\}\\}`).test(rowText(tr)));
    const reps = (tables || []).filter((t) => list.some((f) => f.id === t.field && f.type === 'table'));
    const own = Object.fromEntries(Object.entries(edits || {}).filter(([i]) => !(pkg.paras[Number(i)] && /\{\{f\d+\.\d+\}\}/.test(DOCX.paraText(pkg.paras[Number(i)])))));
    apply(pkg, own, list, reps.filter(isNew));
    const text = pkg.paras.map(DOCX.paraText).join('\n');
    const usedIds = new Set([...text.matchAll(/\{\{(f\d+)(?:\.\d+)?\}\}/g)].map((m) => m[1]));
    const at = []; pkg.tables.forEach((tbl, i) => { const m = /\{\{(f\d+)\.\d+\}\}/.exec(DOCX.rowsOf(tbl).map(rowText).join('')); if (m) at.push({ t: i, field: m[1], header: 1 }); });
    const pos = (f) => text.indexOf(`{{${f.id}`);
    return { pkg, fields: list.filter((f) => usedIds.has(f.id)).sort((a, b) => pos(a) - pos(b)), tables: at };
  }
  const sample = (fields) => Object.fromEntries(fields.map((f) => [f.id, f.type === 'table' ? { rows: [f.cols.map((c) => `[${c.label}]`), f.cols.map((c) => `[${c.label}]`)] } : f.type === 'check' ? { on: false } : { text: f.blank ? '' : `[${f.label}]` }]));

  return { SOURCES, SOURCE, sourceFor, detect, parseTemplate, paragraphs, apply, leaks, refresh, fill, readable, cleanFields, cleanLabel, analyze, open, compose, sample, schoolYear, today, fmt };
});
