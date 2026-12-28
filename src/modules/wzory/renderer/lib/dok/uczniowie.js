'use strict';
// Odczyt danych uczniów z dostarczonych dokumentów (orzeczenia i opinie PPP, IPET, WOPFU, oceny, wykazy klas):
// imię i nazwisko, data urodzenia, klasa, rodzaj niepełnosprawności, a przy orzeczeniu także numer, data, poradnia
// i okres. Wejście: wiersze komórek (readers.rowsOf) i tekst. Lokalnie, bez AI. Każda wartość ma pewność (0–1)
// i cytat z dokumentu, żeby było widać, skąd się wzięła.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('../../../../ipet/renderer/lib/text'), require('../../../../ipet/renderer/lib/orzeczenie'), require('./lista'));
  else root.DOK = Object.assign(root.DOK || {}, { uczniowie: factory(root.IPET.text, root.IPET.orzeczenie, root.DOK.lista) });
})(typeof self !== 'undefined' ? self : this, function (T, ORZ, LISTA) {
  // Popularne imiona (mianownik) – pomagają ustalić kolejność imienia i nazwiska oraz znaleźć osobę bez etykiety.
  const F = 'Ada Adela Adelajda Adrianna Agata Agnieszka Alberta Albina Aldona Aleksandra Alfreda Alicja Alina Alona Amelia Amanda Anastazja Aneta Angela Angelika Aniela Anita Anna Antonina Apolonia Arleta Aurelia Barbara Beata Berenika Bernadeta Bernadetta Blanka Bogna Bogumiła Bogusława Bolesława Bożena Bronisława Brygida Cecylia Celina Czesława Dagmara Danuta Daria Diana Dominika Dorota Edyta Eleonora Eliza Elwira Elżbieta Emilia Eryka Ewa Ewelina Felicja Franciszka Gabriela Genowefa Gertruda Grażyna Greta Halina Hanna Helena Henryka Honorata Iga Ilona Inga Irena Irmina Iwona Iza Izabela Izabella Jadwiga Jagoda Janina Jolanta Joanna Jowita Józefa Judyta Julia Julianna Julita Justyna Kaja Kalina Kamila Karina Karolina Kasia Katarzyna Kazimiera Kinga Klara Klaudia Kornelia Krystyna Ksenia Laura Lena Leokadia Leonarda Lidia Liliana Liwia Lucyna Ludmiła Ludwika Luiza Łucja Magda Magdalena Maja Malwina Małgorzata Maria Marianna Mariola Marlena Marta Martyna Maryla Marzanna Marzena Matylda Melania Michalina Milena Mirosława Monika Nadia Natalia Natasza Nela Nikola Nina Nikoletta Oktawia Ola Olga Oliwia Otylia Patrycja Paula Paulina Pelagia Pola Regina Renata Roksana Roma Romana Rozalia Róża Rozanna Sabina Sandra Sara Stanisława Stefania Stefanka Stella Sylwia Tamara Tatiana Teodora Teresa Tola Urszula Wacława Walentyna Wanda Weronika Wiesława Wiktoria Wioleta Wioletta Władysława Zdzisława Zenobia Zofia Zuzanna Zyta Żaneta Marcelina Lilianna Zoja Gaja Kaja Vanessa Wanessa Jessica Nicola Sofia Sofiia Anastasiia Daryna Olena Polina Hania Zosia Iza Nel';
  const M = 'Adam Adolf Adrian Alan Albert Albin Aleks Aleksander Aleksy Alfred Alojzy Andrzej Antoni Arkadiusz Armin Artur August Augustyn Bartłomiej Bartosz Benedykt Beniamin Bernard Błażej Bogdan Bogumił Bogusław Bolesław Borys Bronisław Bruno Cezary Cyprian Cyryl Czesław Damian Daniel Dariusz Dawid Denis Dominik Edmund Edward Emil Emilian Ernest Eryk Eugeniusz Fabian Feliks Ferdynand Filip Florian Franciszek Fryderyk Gabriel Gerard Gracjan Grzegorz Gustaw Henryk Hieronim Hubert Ignacy Igor Ireneusz Iwo Jacek Jakub Jan Janusz Jarosław Jerzy Jędrzej Joachim Józef Julian Juliusz Kacper Kajetan Kamil Karol Kasper Kazimierz Klaudiusz Klemens Konrad Konstanty Kordian Kornel Krystian Krzysztof Ksawery Lech Leon Leonard Leopold Lesław Leszek Lucjan Ludwik Łukasz Maciej Maksym Maksymilian Marcel Marceli Marcin Marek Marian Mariusz Mateusz Michał Mieczysław Mikołaj Milan Miłosz Miron Mirosław Nikodem Norbert Olaf Olgierd Oliwier Oskar Patryk Paweł Piotr Przemysław Radosław Rafał Remigiusz Robert Roman Romuald Rudolf Ryszard Sebastian Seweryn Sławomir Stanisław Stefan Sylwester Szczepan Szymon Tadeusz Teodor Tobiasz Tomasz Tymon Tymoteusz Wacław Waldemar Walenty Walerian Wawrzyniec Wiesław Wiktor Wincenty Witold Władysław Włodzimierz Wojciech Zbigniew Zdzisław Zenon Ziemowit Zygfryd Zygmunt Nataniel Jeremi Brajan Kevin Kewin Wit Gniewko Artem Dmytro Bohdan Ivan Iwan Oleksandr Danylo Maks Alex Alan Samuel Natan Leo';
  const plain = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ł/g, 'l').replace(/Ł/g, 'L').toLowerCase();
  const FIRST = new Map(); // bez znaków diakrytycznych (OCR gubi ogonki) → { name, g }
  for (const [list, g] of [[F, 'k'], [M, 'm']]) for (const n of list.split(' ')) if (!FIRST.has(plain(n))) FIRST.set(plain(n), { name: n, g });
  // formy odmienione (dopełniacz, celownik, narzędnik, miejscownik) → mianownik
  const INFLECTED = new Map();
  for (const { name, g } of [...FIRST.values()]) {
    const p = plain(name); const forms = [];
    if (g === 'k') { const s = p.replace(/a$/, ''); forms.push(s + 'y', s + 'i', s + 'e', s + 'ie', s + 'ii', s + 'ij', s + 'ji'); if (/k$/.test(s)) forms.push(s.slice(0, -1) + 'ce'); if (/r$/.test(s)) forms.push(s + 'ze'); if (/g$/.test(s)) forms.push(s.slice(0, -1) + 'dze'); if (/t$/.test(s)) forms.push(s.slice(0, -1) + 'cie'); if (/l$/.test(s)) forms.push(s + 'e'); if (/d$/.test(s)) forms.push(s + 'zie'); } else if (/(y|i)$/.test(p)) { forms.push(p + 'ego', p + 'emu', p + 'm', p.replace(/y$/, '') + 'ego', p.replace(/y$/, '') + 'emu'); } else {
      const s = /[^aeiouy]ek$/.test(p) ? p.slice(0, -2) + 'k' : /[^aeiouy]iec$/.test(p) ? p : /iech$/.test(p) ? p : /wel$/.test(p) ? p.slice(0, -2) + 'l' : p;
      forms.push(s + 'a', s + 'owi', s + 'em', s + 'iem', s + 'u', s + 'ie');
    }
    for (const f of forms) if (f !== p && !FIRST.has(f) && !INFLECTED.has(f)) INFLECTED.set(f, { name, g });
  }
  const firstName = (w) => FIRST.get(plain(w)) || null;
  const inflectedName = (w) => INFLECTED.get(plain(w)) || null;

  // nazwisko w dopełniaczu (Pana Jana Kowalskiego) → mianownik; exact=false oznacza „sprawdź”
  function surnameNominative(w, g) {
    if (g === 'k') { if (/(sk|ck|dzk)iej$/i.test(w)) return { name: w.replace(/iej$/i, 'a'), exact: true }; if (/(ow|ew)ej$/i.test(w)) return { name: w.replace(/ej$/i, 'a'), exact: true }; return { name: w, exact: !/y$|i$|ej$/.test(w) }; }
    if (/(sk|ck|dzk)iego$/i.test(w)) return { name: w.replace(/ego$/i, ''), exact: true };
    if (/ego$/i.test(w)) return { name: w.replace(/ego$/i, 'y'), exact: false };
    if (/[^aeiouyąęó]ka$/i.test(w) && w.length > 5) return { name: w.replace(/ka$/i, 'ek'), exact: false };
    if (/a$/i.test(w) && w.length > 3) return { name: w.slice(0, -1), exact: false };
    return { name: w, exact: true };
  }

  const NOT_NAME = new Set('uczen uczennica ucznia uczennicy uczniowi dziecko dziecka wychowanek wychowanka klasa klasy oddzial szkola szkoly szkole podstawowa podstawowej specjalna specjalnej branzowa przedszkole przedszkola poradnia poradni pedagogiczna pedagogicznej psychologiczno zespolu nauczyciel wychowawca dyrektor pedagog logopeda rewalidacja opinia wopfu ipet edukacyjno terapeutyczny terapeutycznego indywidualnego programu wielospecjalistyczna funkcjonowania poziomu semestr polrocze osrodek osrodka szkolno wychowawczy wychowawczego imie imiona nazwisko data dnia dzien urodzenia urodzony urodzona ur pesel adres zam zamieszkania zamieszkaly zamieszkala miejsce miejscowosc stopien niepelnosprawnosci rodzaj symbol nr numer pan pani uczestnik uczestniczka uczestnika uczestniczki wtz warsztat warsztatu terapii zajeciowej pracownia pracowni psycholog terapeuta kierownik instruktor rehabilitacji program indywidualny ocena okresowa polroczna roczna kompleksowa orzeczenie zespol powiatowy miejski wojewodzki sprawozdanie plan rada programowa opiekun rodzic matka ojciec lekarz przewodniczacy podpis telefon tel oraz jest nie tak lp uwagi ulica miasto gmina powiat osoba osoby niepelnosprawna plec wiek opinia karta arkusz ipr wniosek zaswiadczenie informacja diagnoza funkcjonalna psychologiczna multimedialna ogrodnicza artystyczna gospodarstwa domowego skan zdjecie kopia dokument styczen luty marzec kwiecien maj czerwiec lipiec sierpien wrzesien pazdziernik listopad grudzien polska polskiej urzad centrum pomocy rodzinie okres rok roku za'.split(' '));
  const NAME_WORD = /^\p{Lu}[\p{L}]+(?:-\p{Lu}[\p{L}]+)?$/u;
  const tidy = (w) => w.replace(/^[^\p{L}]+|[^\p{L}]+$/gu, '');
  const cap = (s) => String(s).toLowerCase().replace(/(^|[\s-])(\p{L})/gu, (_m, a, b) => a + b.toUpperCase());

  const PROPER_LABELS = /\b(data|miejsce|dnia|pesel|adres|zam|ur|urodz|stopie|symbol|rodzaj|telefon|tel|nr|numer|legitym|wiek|plec|pracowni)/;

  // „Jan Adam Kowalski”, „KOWALSKI Jan” → { firstName, lastName, … }; order: 'fl' | 'lf' | '' (nie wiadomo)
  function splitName(value, order) {
    const words = [];
    for (const raw of String(value || '').replace(/\(.*?\)/g, ' ').replace(/[„”"]/g, ' ').split(/[\s,;:]+/)) {
      const w = tidy(raw);
      if (!w) { if (words.length) break; continue; }
      if (NOT_NAME.has(plain(w)) || !NAME_WORD.test(w)) { if (words.length) break; if (/^(pan|pani|syn|corka)$/.test(plain(w))) continue; break; }
      words.push(w);
      if (words.length === 4) break;
      if (/[,;]$/.test(raw) && words.length >= 2) break;
    }
    if (words.length < 2) return null;
    const known = words.map((w) => firstName(w));
    let o = order || 'fl';
    // słownik imion rozstrzyga kolejność, gdy etykieta mówi co innego albo jej nie ma
    if (known[0] && !known[words.length - 1]) o = 'fl'; else if (!known[0] && known.slice(1).some(Boolean)) o = 'lf';
    const canon = (w) => { const k = firstName(w); return k && plain(k.name) === plain(w) && !/[ąćęłńóśźż]/i.test(w) ? k.name : cap(w); };
    let first, last;
    if (o === 'lf') { last = words[0]; first = words.slice(1, 3); } else { const n = words.length >= 3 && (known[1] || words.length === 3) ? 2 : 1; first = words.slice(0, n); last = words[n]; }
    if (!last || !first.length) return null;
    const fn = firstName(first[0]);
    return { firstName: first.map(canon).join(' '), lastName: cap(last), gender: fn ? fn.g : /a$/i.test(first[0]) ? 'k' : 'm', dict: !!fn };
  }

  // ───────────── imię i nazwisko ─────────────

  const OTHER_PERSON = /(?<![a-z])(matk|ojc|ojciec|opiekun|rodzic|kurator|terapeut|psycholog|pedagog|nauczyciel|wychowawc|dyrektor|logoped|instruktor|kierowni|lekarz|przewodnicz|sporzadz|opracowa|wykona|prowadz|czlon|sekretarz|pracownik|osoby do kontaktu|osoba do kontaktu|podpis|mgr|dr|fizjoterap|rehabilitant|pielegniar|doradc|koordynator|zesp[oó]l w skladzie|w skladzie)/;
  const LABELS = [
    [/(imie|imiona)( \(imiona\))?\s*(i|oraz|,|\/)?\s*nazwisko/, 'fl', 10],
    [/nazwisko\s*(i|oraz|,|\/)?\s*(imie|imiona)/, 'lf', 10],
    [/^(dane )?(uczen|uczennica|ucznia|uczennicy|dziecko|dziecka|wychowanek|wychowanka)( ?\/ ?(uczennica|uczennicy|dziecko|dziecka))?\s*[:\-–]/, '', 7],
    [/^(dotyczy|dla|dot\.)\s*[:\-–]?\s*(uczni\p{L}+|uczennic\p{L}+|dzieck\p{L}+)?/u, '', 5],
    [/^(osoba|podopieczn\p{L}|pacjent\p{L}*)\s*[:\-–]/u, '', 6]
  ];

  // wartość etykiety: reszta komórki, następna komórka wiersza, następny wiersz
  function valuesAfter(rows, ri, ci, from) {
    const row = rows[ri]; const out = [];
    const rest = row[ci].slice(from).replace(/^[\s:.\-–—_)*]+/, '').trim();
    if (rest) out.push(rest);
    for (let c = ci + 1; c < row.length && c <= ci + 2; c++) if (row[c]) { out.push(row[c]); break; }
    if (!rest && !(row.length > ci + 1)) { for (let r = ri + 1; r < Math.min(rows.length, ri + 3); r++) { const v = rows[r][Math.min(ci, rows[r].length - 1)]; if (v) { out.push(v); break; } } } else if (!rest && rows[ri + 1] && row.length > 1) { const v = rows[ri + 1][ci]; if (v) out.push(v); }
    return out;
  }

  function nameCandidates(rows, fileName) {
    const list = [];
    const add = (n, score, quote) => { if (n && n.lastName.length > 1) list.push({ ...n, score, quote: String(quote || '').slice(0, 160) }); };
    let sepFirst = '', sepLast = '', sepQuote = '';
    rows.forEach((row, ri) => row.forEach((cell, ci) => {
      const n = plain(cell);
      if (n.length > 2000) return;
      const prev = ri ? plain(rows[ri - 1].join(' ')) : '';
      for (const [rx, order, score] of LABELS) {
        const m = rx.exec(n);
        if (!m) continue;
        const ctx = n.slice(Math.max(0, m.index - 40), m.index + m[0].length + 30).replace(/(uczni|uczenn|dzieck)\p{L}*/gu, '');
        if (OTHER_PERSON.test(ctx)) continue;
        const tail = cell.slice(m.index + m[0].length).replace(/^\s*((ucznia|uczennicy|dziecka|wychowank\p{L}+)(\s*[\/(]\s*(ucznia|uczennicy|dziecka)\)?)?|podopieczne\p{L}+)?/iu, '');
        const used = cell.length - tail.length;
        for (const v of valuesAfter(rows, ri, ci, used)) { const s = splitName(v, order); if (s) { add(s, score + (s.dict ? 2 : 0), `${cell.slice(0, 60)} ${v === cell ? '' : v}`.trim()); break; } }
      }
      // inna osoba (terapeuta, lekarz, rodzic) – sprawdzane tuż przed nazwiskiem
      const mine = (i) => !OTHER_PERSON.test(n.slice(Math.max(0, i - 45), i + 1)) && !(i < 3 && OTHER_PERSON.test(prev.slice(-45)));
      {
        let m = /^nazwisko( ucznia| uczennicy| dziecka| rodowe)?\s*[:\-–]?\s*/u.exec(n);
        if (m && !/rodowe/.test(m[0]) && !/imi/.test(n.slice(0, m[0].length + 8))) { const v = valuesAfter(rows, ri, ci, m[0].length)[0]; const w = tidy(String(v || '').split(/[\s,;]+/)[0]); if (w && NAME_WORD.test(w) && !NOT_NAME.has(plain(w))) { sepLast = sepLast || w; sepQuote += `${cell} ${v} `; } }
        m = /^imi(e|ona)( ucznia| uczennicy| dziecka)?\s*[:\-–]?\s*/u.exec(n);
        if (m && !/nazwisk/.test(n) && !/ojca|matki|rodzic/.test(n)) { const v = valuesAfter(rows, ri, ci, m[0].length)[0]; const w = tidy(String(v || '').split(/[\s,;]+/)[0]); if (w && NAME_WORD.test(w) && !NOT_NAME.has(plain(w))) { sepFirst = sepFirst || w; sepQuote += `${cell} ${v} `; } }
        // „Jan Kowalski, ur. 12.03.1990” oraz „Pan Jan Kowalski …”
        for (const x of cell.matchAll(/((?:\p{Lu}[\p{L}-]+\s+){1,3}\p{Lu}[\p{L}-]+)\s*[,(–-]?\s*(?:ur\.|urodzon[yaą]|PESEL)/gu)) { const s = splitName(x[1].replace(/^(Pan\p{L}{0,2}|Ucze\p{L}+|Uczni\p{L}+|Dzieck\p{L}+)\s+/iu, ''), ''); if (s && !(!s.dict && inflectedName(s.firstName)) && mine(x.index)) add(s, 6 + (s.dict ? 2 : 0), cell); }
        for (const x of cell.matchAll(/(?:^|[\s(])(Uczeń|Uczennica|uczeń|uczennica|Dziecko|Wychowanek|Wychowanka)\s+((?:\p{Lu}[\p{L}-]+\s+){1,2}\p{Lu}[\p{L}-]+)/gu)) { const s = splitName(x[2], ''); if (s && mine(x.index)) add(s, 4 + (s.dict ? 2 : -2), cell); }
        // formy odmienione: „dla Pana Jana Kowalskiego”, „ocena Anny Nowakowskiej”
        for (const x of cell.matchAll(/(?<![\p{L}-])(\p{Lu}\p{L}+)(?=\s+(\p{Lu}\p{L}+(?:-\p{Lu}\p{L}+)?))/gu)) {
          const f = inflectedName(x[1]);
          if (!f || NOT_NAME.has(plain(x[2])) || firstName(x[2]) || !mine(x.index)) continue;
          const g = /uczennic/.test(n) ? 'k' : f.g; const ln = surnameNominative(x[2], g);
          const sure = ln.exact && (g === 'k' ? /(sk|ck|dzk)a$/.test(ln.name) || /(ow|ew)a$/.test(ln.name) : ln.name !== x[2]);
          add({ firstName: f.name, lastName: cap(ln.name), gender: g, dict: true, inflected: true }, /(?<![a-z])(ucznia|uczennicy|uczniowi|dziecka|dla|dotyczy)(?![a-z])/.test(n) || ri < 8 ? (sure ? 5 : 3) : 2, cell);
        }
        // sam wiersz „Jan Kowalski” / „Kowalski Jan”
        if (cell.length < 60) { const s = splitName(cell.replace(/^(\d+[.)]\s*|Pan\s+|Pani\s+)/, ''), ''); const cnt = cell.split(/\s+/).length; if (s && s.dict && cnt <= 4 && mine(0)) add(s, ri < 12 ? 4 : 2, cell); }
        const t = /(?:[-–:]\s*)((?:\p{Lu}[\p{L}-]+\s+){1,2}\p{Lu}[\p{L}-]+)\s*$/u.exec(cell);
        if (t && ri < 10) { const s = splitName(t[1], ''); if (s && s.dict && mine(t.index)) add(s, 4, cell); }
      }
    }));
    if (sepFirst && sepLast) { const f = firstName(sepFirst); add({ firstName: cap(f && !/[ąćęłńóśźż]/i.test(sepFirst) ? f.name : sepFirst), lastName: cap(sepLast), gender: f ? f.g : /a$/i.test(sepFirst) ? 'k' : 'm', dict: !!f }, 11, sepQuote.trim()); }
    // nazwa pliku: „Ocena półroczna - Kowalski Jan 2024.docx”
    const words = String(fileName || '').replace(/\.[a-z0-9]{2,5}$/i, '').split(/[^\p{L}-]+/u).map(tidy).filter((w) => w.length > 2 && !NOT_NAME.has(plain(w)));
    for (let i = 0; i + 1 < words.length; i++) { const a = cap(words[i]), b = cap(words[i + 1]); if ((firstName(a) || firstName(b)) && NAME_WORD.test(a) && NAME_WORD.test(b)) add(splitName(`${a} ${b}`, ''), 4, `nazwa pliku: ${fileName}`); }
    return list;
  }

  const nameKey = (p) => plain(`${p.lastName} ${String(p.firstName).split(' ')[0]}`);

  function bestName(rows, fileName, known) {
    const cands = nameCandidates(rows, fileName);
    const pool = new Map();
    for (const c of cands) { const k = nameKey(c); const cur = pool.get(k); if (!cur) pool.set(k, { ...c, total: c.score }); else { cur.total += Math.min(4, c.score / 2); if (c.score > cur.score || (cur.inflected && !c.inflected)) Object.assign(cur, { ...c, total: cur.total }); } }
    // osoba z kartoteki wymieniona w dokumencie
    const text = plain(rows.map((r) => r.join(' ')).join('\n'));
    for (const p of known || []) {
      const k = nameKey(p); const f = plain(String(p.firstName).split(' ')[0]), l = plain(p.lastName);
      if (pool.has(k)) pool.get(k).total += 3;
      else if (l.length > 2 && f.length > 2 && (text.includes(`${f} ${l}`) || text.includes(`${l} ${f}`))) pool.set(k, { firstName: p.firstName, lastName: p.lastName, gender: p.gender, dict: true, score: 6, total: 6, quote: `${p.firstName} ${p.lastName} (osoba z kartoteki)` });
    }
    const ranked = [...pool.values()].sort((a, b) => b.total - a.total);
    if (!ranked.length || ranked[0].total < 3) return null;
    const top = ranked[0];
    let conf = top.total >= 10 ? 0.95 : top.total >= 7 ? 0.85 : top.total >= 5 ? 0.65 : 0.45;
    if (top.inflected) conf = Math.min(conf, 0.55);
    if (!top.dict) conf = Math.min(conf, 0.75);
    if (ranked[1] && ranked[1].total > top.total - 1.5) conf = Math.min(conf, 0.5);
    return { ...top, conf, others: ranked.slice(1, 4).filter((x) => x.total >= 4).map((x) => `${x.firstName} ${x.lastName}`) };
  }

  // ───────────── data urodzenia ─────────────

  const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10, xi: 11, xii: 12 };
  function anyDate(s) {
    const t = String(s || '').replace(/([0-9])\s*,\s*(?=\d)/g, '$1.').replace(/(\d)[ ]*\.[ ]*(?=\d)/g, '$1.');
    const d = T.parseDate(t);
    if (d) return d;
    let m = /\b(\d{1,2})[\s.\-/]+([ivx]{1,4})[\s.\-/]+(\d{4})\b/i.exec(t);
    if (m && ROMAN[m[2].toLowerCase()]) return T.parseDate(`${m[1]}.${ROMAN[m[2].toLowerCase()]}.${m[3]}`);
    m = /\b(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{2})\b/.exec(t);
    if (m) return T.parseDate(`${m[1]}.${m[2]}.${Number(m[3]) > new Date().getFullYear() % 100 ? 19 : 20}${m[3]}`);
    return null;
  }
  // od przedszkola do szkoły przysposabiającej do pracy
  const plausible = (iso) => { const y = Number(String(iso).slice(0, 4)); const now = new Date().getFullYear(); return y >= now - 30 && y <= now - 2; };

  function birthDate(rows, text) {
    const out = [];
    const flat = String(text).replace(/(\d)\s(?=\d)/g, '$1');
    const pesel = (flat.match(/(?<!\d)\d{11}(?!\d)/g) || []).find(T.peselValid);
    rows.forEach((row, ri) => row.forEach((cell, ci) => {
      const n = plain(cell);
      let m = /dat[ay]( i miejsce| oraz miejsce)? ur(odz\p{L}*|\.)?/u.exec(n);
      if (m) for (const v of valuesAfter(rows, ri, ci, m.index + m[0].length)) { const d = anyDate(v.slice(0, 60)); if (d && plausible(d)) { out.push({ value: d, conf: 0.95, quote: `${cell} ${v === cell ? '' : v}`.slice(0, 140) }); break; } }
      for (const x of cell.matchAll(/(?:^|[\s,(])(?:ur\.?|urodz\.?|urodzon\p{L}*)\s*(?:się\s*)?(?:w\s+dniu|dnia|dn\.)?[:\s]*([^\n]{6,60})/giu)) { const d = anyDate(x[1].slice(0, 30)); if (d && plausible(d)) out.push({ value: d, conf: 0.9, quote: x[0].trim().slice(0, 140) }); }
    }));
    if (pesel) { const d = T.peselDecode(pesel); if (plausible(d.birthDate)) { const same = out.find((x) => x.value === d.birthDate); if (same) same.conf = 0.99; else if (out.length) out.push({ value: d.birthDate, conf: 0.97, quote: 'z numeru PESEL', clash: out[0].value }); else out.push({ value: d.birthDate, conf: 0.97, quote: 'z numeru PESEL' }); } }
    return { best: out.sort((a, b) => b.conf - a.conf)[0] || null, pesel: pesel || '' };
  }


  // rozpoznania w tekście (bez polskich znaków) – w szablonie nie mogą zostać w stałej treści
  const NI = (st) => new RegExp(`niepelnosprawn\\p{L}* intelektualn\\p{L}*( w stopniu| stopnia)? ${st}\\p{L}*`, 'u');
  const KINDS = [
    ['NI_LEKKI', NI('lekk')], ['NI_UMIARKOWANY', NI('umiark')], ['NI_ZNACZNY', NI('znaczn')], ['NI_GLEBOKI', NI('glebok')],
    ['ASPERGER', /zesp\p{L}* aspergera/u], ['AUTYZM', /(autyzm\p{L}*|spektrum autyzmu)( (dzieciec|atypow)\p{L}*)?/u], ['DOWN', /zesp\p{L}* downa/u], ['AFAZJA', /afazj\p{L}*/u],
    ['RUCHOWA', /(niepelnosprawn\p{L}* ruchow\p{L}*|porazeni\p{L}* mozgow\p{L}*)/u], ['SLABOWIDZACY', /(slabowidz|niewidom|niewidz|niedowidz)\p{L}*/u], ['SLABOSLYSZACY', /(slaboslysz|nieslysz|niedoslu)\p{L}*/u], ['EPILEPSJA', /(padaczk|epilepsj)\p{L}*/u]
  ];

  // ───────────── klasa, rodzaj niepełnosprawności, orzeczenie ─────────────

  const CLASS = /(?<![\p{L}\d])((?:VIII|VII|VI|IV|V|III|II|I|[1-8])(?:\s?[-–]?\s?[a-hA-H](?![\p{L}])|\s?(?:SPdP|PdP|BS|ZSZ|TS|T|LO)(?![\p{L}]))?)(?![\p{L}\d.])/u;
  function classOf(rows, text) {
    for (let ri = 0; ri < rows.length; ri++) for (let ci = 0; ci < rows[ri].length; ci++) {
      const n = plain(rows[ri][ci]); const m = /^(klasa|oddzial|klasa ?\/ ?oddzial|klasa i oddzial)( ucznia| dziecka)?\s*[:\-–]?\s*/.exec(n);
      if (!m) continue;
      for (const v of valuesAfter(rows, ri, ci, m[0].length)) { const c = CLASS.exec(v.slice(0, 24)); if (c && c.index < 10) return { value: c[1].replace(/\s+/g, ' ').trim(), conf: 0.95, quote: `${rows[ri][ci]} ${v}`.slice(0, 100) }; }
    }
    const m = /(?<!\p{L})(?:klas[ayęie]|kl\.)\s+((?:VIII|VII|VI|IV|V|III|II|I|[1-8])(?:\s?[a-h](?!\p{L}))?)(?![\p{L}\d])/u.exec(text);
    return m ? { value: m[1].trim(), conf: 0.7, quote: String(text).slice(Math.max(0, m.index - 30), m.index + 40).replace(/\s+/g, ' ').trim() } : null;
  }

  // tekst w układzie „Etykieta: wartość” – dla odczytu orzeczenia z Asystenta IPET także przy danych w tabeli
  const linesOf = (rows) => rows.map((r) => (r.length === 2 && !/:\s*$/.test(r[0]) && r[0].length < 80 ? `${r[0]}: ${r[1]}` : r.join(' '))).join('\n');

  function kindOf(rows, text, type) {
    let codes = [], conf = 0, quote = '';
    // wartość etykiety „Rodzaj niepełnosprawności / Diagnoza / ze względu na”
    rows.forEach((row, ri) => row.forEach((cell, ci) => {
      if (codes.length) return;
      const m = /(rodzaj( i stopien)?( niepelnosprawnosci| zaburzen\p{L}*)?|(z |ze )?wzgledu na|niepelnosprawnosc)\s*[:\-–]?/u.exec(plain(cell));
      if (!m || m.index > 60) return;
      const vals = /niepelnosprawnosc$/.test(m[0].trim()) ? [cell] : valuesAfter(rows, ri, ci, m.index + m[0].length);
      for (const v of vals) { const c = ORZ.detectDisabilities(v.slice(0, 400)); if (c.length) { codes = c; conf = type === 'orzeczenie' ? 0.95 : 0.85; quote = v.slice(0, 160); break; } }
    }));
    const all = ORZ.detectDisabilities(text);
    if (!codes.length && all.length) { codes = all; conf = type === 'orzeczenie' ? 0.85 : 0.55; }
    else if (type === 'orzeczenie') codes = [...new Set([...codes, ...all.filter((c) => !/^NI_/.test(c) || !codes.some((x) => /^NI_/.test(x)))])];
    return codes.length ? { value: codes, conf, quote, note: conf < 0.7 ? 'ustalone z opisu, a nie z rubryki – sprawdź z orzeczeniem' : '' } : null;
  }

  function docType(text, fileName) {
    const name = plain(fileName); const head = plain(String(text).slice(0, 1800));
    const own = [[/orzeczeni\p{L}* o potrzebie|zespol orzekajacy/u, 'orzeczenie'], [/indywidualn\p{L}+ program\p{L}* edukacyjno|(?<![a-z])ipet(?![a-z])/u, 'ipet'], [/wielospecjalistyczn\p{L}+ ocen|(?<![a-z])wopfu(?![a-z])/u, 'wopfu'], [/opini/, 'opinia'], [/ocen[ay]|kwestionariusz|kszof|arkusz/, 'ocena']];
    // tytuł dokumentu jest na początku – wygrywa najwcześniejsze trafienie
    const hits = own.map(([rx, t]) => { const m = rx.exec(head); return m ? { t, i: m.index } : null; }).filter(Boolean).sort((a, b) => a.i - b.i);
    const byName = [[/orzeczen/, 'orzeczenie'], [/ipet/, 'ipet'], [/wopfu/, 'wopfu'], [/opini/, 'opinia'], [/ocen|kszof/, 'ocena']].find(([rx]) => rx.test(name));
    return byName ? byName[1] : hits.length ? hits[0].t : 'inny';
  }
  const DOC_TYPES = { orzeczenie: 'orzeczenie', opinia: 'opinia', ipet: 'IPET', wopfu: 'WOPFU', ocena: 'ocena', inny: '' };

  const FIELD = (value, conf, quote, note) => ({ value, conf, quote: quote || '', note: note || '' });
  // rubryki „Etykieta | wartość” i „Etykieta: wartość” – pewniejsze niż szukanie w ciągłym tekście
  const RUBRICS = [
    ['nrOrzeczenia', /^(nr|numer) orzeczenia( o potrzebie[a-z ]*)?|^orzeczenie (nr|numer)/, (v) => (/\d/.test(v) ? v.replace(/^[^\d\p{L}]+/u, '').split(/\s+(?:z dnia|z dn)/i)[0].slice(0, 60) : '')],
    ['dataOrzeczenia', /^data( wydania| wystawienia)? orzeczenia|^orzeczenie (z dnia|wydane dnia)/, (v) => anyDate(v) || ''],
    ['poradnia', /^(nazwa )?poradni[aę]?( wydajaca( orzeczenie)?)?|^orzeczenie wydane przez|^wydane przez/, (v) => (v.length > 5 && !/^psychologiczno/i.test(v) ? v : '')],
    ['rodzice', /^(imiona i nazwiska |imie i nazwisko |dane )?(rodzic(e|ow|a)|opiekun(owie|ow|a)?)( ?(\/|i|lub|\() ?(opiekun(owie|ow|a)|prawn(i|ych|ego) opiekun(owie|ow|a)))?( prawn(i|ych|ego))?\)?( dziecka| ucznia)?/, (v) => (/^\p{Lu}\p{L}+/u.test(v) ? v : '')],
    ['adres', /^adres( miejsca)?( zamieszkania)?( dziecka| ucznia)?/, (v) => (/\d/.test(v) ? v : '')],
    ['szkola', /^(nazwa )?szkol[ay]( ?\/ ?przedszkole)?/, (v) => (v.length > 5 ? v : '')],
    ['wychowawca', /^wychowawca( klasy)?|^imie i nazwisko wychowawcy/, (v) => (/^(mgr |dr )?\p{Lu}\p{L}+ \p{Lu}/u.test(v) ? v : '')]
  ];
  function rubrics(rows) {
    const out = {};
    rows.forEach((row, ri) => row.forEach((cell, ci) => {
      const n = plain(cell);
      for (const [k, rx, ok] of RUBRICS) {
        if (out[k]) continue;
        const m = rx.exec(n); if (!m) continue;
        const rest = n.slice(m[0].length).trim();
        if (rest && !/^[:\-–]/.test(rest)) continue;
        for (const v of rest.length > 1 ? [cell.slice(cell.search(/[:\-–]/) + 1)] : row[ci + 1] ? [row[ci + 1]] : valuesAfter(rows, ri, ci, m[0].length)) { const x = ok(String(v).replace(/\s+/g, ' ').trim()); if (x) { out[k] = x.slice(0, 200); break; } }
      }
    }));
    return out;
  }

  const EXTRA = ['pesel', 'miejsceUrodzenia', 'rodzice', 'adres', 'szkola', 'nrOrzeczenia', 'dataOrzeczenia', 'poradnia', 'okres', 'wychowawca'];

  function fromList(p) {
    const codes = p.kindText ? ORZ.detectDisabilities(p.kindText) : []; const q = `wiersz listy: ${p.lastName} ${p.firstName}`;
    return { plec: p.gender === 'k' ? 'K' : 'M', extra: { pesel: p.pesel || '', adres: p.address || '', rodzice: p.rodzice || '', nrOrzeczenia: p.nrOrzeczenia || '', dataOrzeczenia: p.dataOrzeczenia || '', poradnia: p.poradnia || '', wychowawca: p.wychowawca || '' },
      fields: { name: FIELD({ firstName: p.firstName, lastName: p.lastName }, 0.95, q), birthDate: FIELD(p.birthDate || '', p.birthDate ? 0.95 : 0, q), klasa: FIELD(p.klass || '', p.klass ? 0.95 : 0, q), kind: FIELD(codes, codes.length ? 0.9 : 0, p.kindText || q) } };
  }
  // wykaz klasy: tabela z nagłówkiem i wieloma uczniami
  function tablePeople(rows) {
    const out = []; const tables = new Map();
    for (const r of rows) if (r.table) { if (!tables.has(r.table)) tables.set(r.table, []); tables.get(r.table).push([...r]); }
    for (const t of tables.values()) {
      const head = t.findIndex((r) => { const f = new Set(r.map(LISTA.fieldFor).filter(Boolean)); return ['lastName', 'lastFirst', 'firstLast'].some((x) => f.has(x)) && f.size >= 2; });
      if (head < 0) continue;
      for (const r of t.slice(head + 1)) { const p = LISTA.toPerson(t[head].map((hd, i) => [hd, r[i]])); if (p && NAME_WORD.test(String(p.lastName).split(' ')[0]) && NAME_WORD.test(String(p.firstName).split(' ')[0]) && !NOT_NAME.has(plain(p.lastName))) out.push(p); }
    }
    return out;
  }

  // → { type, people: [{ plec, extra, fields, sections, body }] }; known – uczniowie z Djina: [{ firstName, lastName, gender }]
  function extractPeople({ rows, text, fileName = '', known = [], confidence = 1 }) {
    const type = docType(text, fileName);
    const many = tablePeople(rows);
    if (many.length >= 2 || (many.length === 1 && rows.length < 12 && !nameCandidates(rows, '').some((c) => c.score >= 10))) return { type, people: many.map(fromList) };
    const o = ORZ.parse(linesOf(rows)); const P = o.personal;
    const name = bestName(rows, fileName, known); const bd = birthDate(rows, text); const kl = classOf(rows, text); const kind = kindOf(rows, text, type);
    if (!name && !bd.best && !(kind && kind.conf > 0.7)) return { type, people: [] };
    const extra = Object.fromEntries(EXTRA.map((k) => [k, P[k] || '']));
    const rub = rubrics(rows); Object.assign(extra, rub);
    extra.pesel = bd.pesel || (T.peselValid(P.pesel) ? P.pesel : '');
    // numer, data, poradnia i okres dotyczą orzeczenia – z innych dokumentów tylko, gdy wymieniają orzeczenie
    if (type !== 'orzeczenie') for (const k of ['dataOrzeczenia', 'okres', 'poradnia', 'nrOrzeczenia']) if (k !== 'okres' || !extra.nrOrzeczenia) extra[k] = rub[k] || (k === 'nrOrzeczenia' ? extra[k] : '');
    const tutor = /wychowawc\p{L}+(?: klasy)?\s*[:\-–]\s*((?:mgr\s+)?\p{Lu}\p{L}+\s+\p{Lu}[\p{L}-]+)/u.exec(text); if (tutor && !extra.wychowawca) extra.wychowawca = tutor[1];
    if (extra.nrOrzeczenia && !extra.dataOrzeczenia) { const i = text.indexOf(extra.nrOrzeczenia); const m = i >= 0 && /^\s*(?:z dnia|z dn\.|wydane(?: w)? dniu)\s+(.{6,30})/i.exec(text.slice(i + extra.nrOrzeczenia.length)); if (m) extra.dataOrzeczenia = anyDate(m[1]) || ''; }
    const scale = (f) => (f ? { ...f, conf: f.conf * confidence, note: f.note || '' } : null);
    return { type, people: [{
      plec: (extra.pesel && T.peselDecode(extra.pesel).sex) || (name ? (name.gender === 'k' ? 'K' : 'M') : 'M'), extra,
      zespol: P.zespolOrzekajacy || [], etap: P.etap || '', etapLabel: P.etapLabel || '', // treść dla AI: z orzeczenia – diagnoza i zalecenia, z innych dokumentów – całość
      sections: type === 'orzeczenie' ? o.sections : null, body: type === 'orzeczenie' ? o.body || text : text,
      fields: {
        name: name ? { ...FIELD({ firstName: name.firstName, lastName: name.lastName }, name.conf * confidence, name.quote, name.inflected ? 'imię i nazwisko było odmienione – sprawdź formę' : ''), others: name.others } : FIELD({ firstName: '', lastName: '' }, 0),
        birthDate: bd.best ? FIELD(bd.best.value, bd.best.conf * confidence, bd.best.quote, bd.best.clash ? 'w dokumencie wpisano inną datę niż wynika z PESEL' : '') : FIELD('', 0),
        klasa: scale(kl) || FIELD('', 0), kind: scale(kind) || FIELD([], 0)
      }
    }] };
  }

  // ───────────── łączenie wielu plików ─────────────

  function near(a, b) { // najwyżej jedna różna litera (błąd OCR)
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1 || a.length < 6) return false;
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    let x = a.length - 1, y = b.length - 1; while (x >= i && y >= i && a[x] === b[y]) { x--; y--; }
    return x - i <= 0 && y - i <= 0;
  }
  const has = (k, f) => (k === 'name' ? !!(f.value.lastName || f.value.firstName) : k === 'kind' ? f.value.length > 0 : !!f.value);
  const showVal = (k, v) => (k === 'birthDate' ? String(v).split('-').reverse().join('.') : k === 'kind' ? v.map((c) => ORZ.DISABILITIES[c]).join(', ') : k === 'name' ? `${v.firstName} ${v.lastName}` : v);
  const ni = (codes) => codes.filter((c) => /^NI_/.test(c)).join();

  // items: [{ file, type, person }]; known: uczniowie z Djina [{ key, personal }] → wiersze do sprawdzenia
  function groupPeople(items, known = []) {
    const rows = [];
    for (const { file, type, person: p } of items) {
      const official = type === 'orzeczenie';
      const key = has('name', p.fields.name) ? nameKey(p.fields.name.value) : ''; const bd = p.fields.birthDate.value;
      let row = rows.find((r) => (p.extra.pesel && r.extra.pesel === p.extra.pesel) || (key && r.key && (r.key === key || (near(r.key, key) && bd && r.fields.birthDate.value === bd))));
      if (!row) { row = JSON.parse(JSON.stringify({ key, official, plec: p.plec, extra: p.extra, zespol: p.zespol || [], etap: p.etap || '', etapLabel: p.etapLabel || '', sections: p.sections || null, body: p.body || '', fields: p.fields, files: [file] })); row.fields.kind.official = official; rows.push(row); continue; }
      if (!row.files.includes(file)) row.files.push(file);
      if (!row.key) row.key = key;
      for (const k of Object.keys(p.extra)) if (p.extra[k] && (!row.extra[k] || (official && !row.official))) row.extra[k] = p.extra[k];
      row.zespol = [...new Set([...row.zespol, ...(p.zespol || [])])];
      if (!row.etap && p.etap) { row.etap = p.etap; row.etapLabel = p.etapLabel; }
      if (p.sections && ((official && !row.official) || !row.sections)) { row.sections = p.sections; row.body = p.body; }
      for (const k of Object.keys(row.fields)) {
        const a = row.fields[k], b = p.fields[k];
        if (!has(k, b)) continue;
        if (!has(k, a)) { row.fields[k] = { ...b, official: k === 'kind' && official }; continue; }
        if (k === 'kind') {
          const first = (official && !a.official) || (b.conf > a.conf && !a.official) ? b : a, second = first === a ? b : a;
          const clash = ni(a.value) && ni(b.value) && ni(a.value) !== ni(b.value);
          const extra = first.conf >= 0.8 && second.conf < 0.7 ? [] : second.value.filter((c) => !/^NI_/.test(c) || !ni(first.value));
          row.fields.kind = { ...first, value: [...new Set([...first.value, ...extra])], official: a.official || official, note: clash ? `w innym dokumencie: ${showVal('kind', second.value)}` : first.note, conf: clash ? Math.min(first.conf, 0.55) : first.conf };
          continue;
        }
        if (plain(showVal(k, a.value)).replace(/\s/g, '') === plain(showVal(k, b.value)).replace(/\s/g, '')) { if (!a.clash) a.conf = Math.min(0.99, Math.max(a.conf, b.conf) + 0.03); continue; }
        // „V” i „V b” to ta sama klasa – zostaje dokładniejszy zapis
        if (k === 'klasa') { const x = plain(a.value).replace(/\s/g, ''), y = plain(b.value).replace(/\s/g, ''); if (/^[ivx\d]+$/.test(x.length < y.length ? x : y) && (x.length < y.length ? y : x).replace(/[a-h]$/, '') === (x.length < y.length ? x : y)) { if (y.length > x.length) row.fields[k] = { ...b }; continue; } }
        const win = b.conf > a.conf ? b : a, lose = win === a ? b : a; const clash = lose.conf >= 0.5;
        row.fields[k] = { ...win, clash, note: lose.conf < 0.5 ? win.note : `w innym dokumencie: ${showVal(k, lose.value)}`, conf: clash ? Math.min(win.conf, 0.55) : win.conf };
      }
      row.official = row.official || official;
    }
    const kk = (s) => nameKey({ firstName: s.personal.imie || '', lastName: s.personal.nazwisko || '' });
    return rows.map((r) => {
      const mine = known.filter((s) => s.personal && s.personal.nazwisko);
      const ex = mine.find((s) => r.extra.pesel && s.personal.pesel === r.extra.pesel) || (r.key && mine.find((s) => kk(s) === r.key && (!s.personal.dataUrodzenia || !r.fields.birthDate.value || s.personal.dataUrodzenia === r.fields.birthDate.value))) || (r.key && mine.find((s) => kk(s) === r.key)) || null;
      return { ...r, key: undefined, existingKey: ex ? ex.key : '' };
    });
  }

  // wiersz tabeli po sprawdzeniu → uczeń w postaci Asystenta IPET (treść dla AI powstaje przy zapisie, po pseudonimizacji)
  function toStudent(row, docs) {
    const v = row.v; const x = row.extra || {}; const st = ORZ.detectStage(x.szkola || '', v.klasa);
    return {
      existingKey: row.existingKey || '', overwrite: !!row.overwrite,
      personal: { imie: v.firstName.trim(), nazwisko: v.lastName.trim(), zdrobnienie: '', pesel: x.pesel || '', dataUrodzenia: v.birthDate || '', miejsceUrodzenia: x.miejsceUrodzenia || '', plec: row.plec, rodzice: x.rodzice || '', adres: x.adres || '', szkola: x.szkola || '', klasa: String(v.klasa || '').trim(), zawod: '', nrOrzeczenia: x.nrOrzeczenia || '', dataOrzeczenia: x.dataOrzeczenia || '', poradnia: x.poradnia || '', okres: x.okres || '', wychowawca: x.wychowawca || '', etap: row.etap || st.etap, etapLabel: row.etapLabel || st.label, zespolOrzekajacy: row.zespol || [] },
      codes: [...v.codes], etap: row.etap || st.etap, etapLabel: row.etapLabel || st.label,
      sections: row.sections || { diagnoza: '', zalecenia: '', uzasadnienie: '', inne: '' }, body: row.body || '',
      ocrText: docs.map((d) => `=== ${d.name} ===\n${d.text}`).join('\n\n'), scans: docs.flatMap((d) => (d.scans || []).map((data, i) => ({ name: `${d.name}${i ? ` – str. ${i + 1}` : ''}`, data })))
    };
  }

  // te same dokumenty dodane drugi raz – bez dublowania treści i skanów
  const sameDocs = (cur, s) => !!(cur && s.ocrText && String(cur.ocrText || '').includes(s.ocrText));
  // Dopisanie do istniejącego ucznia (puste pola; overwrite – także wypełnione) albo nowy uczeń. s – wynik toStudent().
  function mergeStudent(cur, s, anonymize, id) {
    const out = cur ? { ...cur, personal: { ...cur.personal } } : { id, personal: {}, documents: {}, scans: [], codes: [] };
    for (const [k, val] of Object.entries(s.personal)) if (Array.isArray(val)) out.personal[k] = [...new Set([...(out.personal[k] || []), ...val])]; else if (val && (!out.personal[k] || s.overwrite)) out.personal[k] = val; else if (!(k in out.personal)) out.personal[k] = val;
    if (s.codes.length && (!(out.codes || []).length || s.overwrite)) out.codes = s.codes;
    if (!out.etap || s.overwrite) { out.etap = s.etap || out.etap || ''; out.etapLabel = s.etapLabel || out.etapLabel || ''; }
    if (s.ocrText && !sameDocs(cur, s)) out.ocrText = [out.ocrText, s.ocrText].filter(Boolean).join('\n\n');
    const empty = !out.sections || !Object.values(out.sections).some(Boolean);
    if (empty) out.sections = s.sections;
    if (!out.anonText && s.body) out.anonText = anonymize(s.body, out);
    // wzorcowe dokumenty (IPET, WOPFU…) utworzy Asystent IPET przy najbliższym otwarciu – bez uruchamiania AI
    if (!Object.keys(out.documents || {}).length) out.djinNew = true;
    return out;
  }
  // do kartoteki KSzOF („Z kartoteki” w nowej ocenie)
  const toKszof = (st) => ({ id: st.id, firstName: st.personal.imie || '', lastName: st.personal.nazwisko || '', gender: st.personal.plec === 'K' ? 'k' : 'm', birthDate: st.personal.dataUrodzenia || '', pesel: st.personal.pesel || '', address: st.personal.adres || '', klass: st.personal.klasa || '' });

  // Lista z okna → co zapisać: karty uczniów (IPET) ze skanami i osoby do kartotek KSzOF.
  // students – uczniowie Asystenta IPET, manual – wpisani ręcznie w Wzorach; ctx: { privacy, settings (IPET), newId }
  function planImport(list, students, manual, ctx) {
    if (!Array.isArray(list) || !list.length) throw new Error('Zaznacz co najmniej jednego ucznia.');
    for (const s of list) if (!s || !s.personal || !s.personal.imie || !s.personal.nazwisko) throw new Error('Uzupełnij imię i nazwisko w zaznaczonych wierszach.');
    const team = ((ctx.settings || {}).team || []).filter((m) => m && m.name).flatMap((m) => m.name.split(/\s+/).filter((t) => t.length >= 3).map((value) => ({ value, ph: 'OSOBA', kind: 'name' })));
    const school = ((ctx.settings || {}).school || {}).nazwa; if (school && school.length >= 6) team.push({ value: school, ph: 'SZKOLA' });
    // nazwiska innych osób (nauczyciele, specjaliści) też znikają z treści dla AI
    const others = (t) => t.replace(/(?<![\p{L}{])(\p{Lu}\p{Ll}+)\s+\p{Lu}[\p{L}-]+(?!\p{L})/gu, (m, first) => (firstName(first) ? '{{OSOBA}}' : m));
    const anonymize = (text, st) => others(ctx.privacy.pseudonymize(text, st, team).text);
    const out = { items: [], people: [], keys: [], moved: {}, added: 0, updated: 0 };
    for (const s of list) {
      const key = String(s.existingKey || '');
      const cur = key.startsWith('ipet:') ? (out.items.find((x) => 'ipet:' + x.student.id === key) || {}).student || students.find((x) => 'ipet:' + x.id === key) : null;
      const old = manual.find((x) => x.key === key);
      const st = mergeStudent(cur || (old ? { id: ctx.newId(), personal: { ...old.personal }, documents: {}, scans: [], codes: [] } : null), s, anonymize, ctx.newId());
      if (old) out.moved[key] = 'ipet:' + st.id;
      if (cur || old || key) out.updated++; else out.added++;
      const prev = out.items.find((x) => x.student.id === st.id); const scans = sameDocs(cur, s) ? [] : s.scans;
      if (prev) { prev.student = st; prev.scans.push(...scans); } else out.items.push({ student: st, scans: [...scans] });
      out.keys.push('ipet:' + st.id);
    }
    out.people = out.items.map((x) => toKszof(x.student));
    return out;
  }
  // kartoteka KSzOF na Androidzie (jak store.mergePeople na komputerze)
  function mergePeople(cur, list) {
    const k = (p) => (p.pesel ? 'p:' + p.pesel : `n:${p.lastName}|${p.firstName}|${p.birthDate}`.toLowerCase()); const map = new Map(cur.map((p) => [k(p), p])); const out = [...cur];
    for (const p of list) { const o = map.get(k(p)); if (o) Object.assign(o, p, { id: o.id }); else { map.set(k(p), p); out.push(p); } }
    return out.sort((a, b) => `${a.lastName} ${a.firstName}`.localeCompare(`${b.lastName} ${b.firstName}`, 'pl'));
  }

  return { planImport, mergePeople, extractPeople, groupPeople, fromList, toStudent, mergeStudent, toKszof, splitName, bestName, birthDate, classOf, kindOf, docType, DOC_TYPES, inflectedName, KINDS, firstName, nameKey, plain, anyDate, EXTRA };
});
