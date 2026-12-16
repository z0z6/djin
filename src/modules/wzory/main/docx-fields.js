'use strict';
// Własny wzór DOCX: wyszukiwanie pól do wypełnienia i wypełnianie z zachowaniem układu dokumentu.
// Rozpoznawane pola:
//  • znaczniki {{KLUCZ}}, [[klucz]], «klucz»
//  • etykieta + kropki lub podkreślenia, np. „Imię i nazwisko ucznia: ……………” albo „Klasa ________”
//  • tabela: komórka z etykietą i pusta (albo wykropkowana) komórka obok
// Wypełnianie zmienia tylko tekst w miejscu pola – formatowanie, tabele i nagłówki zostają.
// Działa w Node (proces główny Djina) i w przeglądarce (Wzory na Androidzie: window.JSZip, dane w base64).
const IN_NODE = typeof module === 'object' && module.exports && typeof window === 'undefined';
const JSZip = IN_NODE ? require('jszip') : window.JSZip;
// wejście: Buffer / Uint8Array albo tekst base64
const loadZip = (input) => JSZip.loadAsync(input, typeof input === 'string' ? { base64: true } : undefined);

const strip = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/\s+/g, ' ').trim();
const decode = (s) => String(s).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const encode = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Etykieta → klucz danych ucznia/szkoły (IPET.privacy.valuesFor + pola Djina)
const LABELS = [
  [/imie i nazwisko (ucznia|dziecka|wychowanka)|^imie i nazwisko$|^uczen$|^uczennica$|nazwisko i imie/, 'UCZEN'],
  [/^imie( ucznia| dziecka)?$/, 'IMIE'],
  [/^nazwisko( ucznia| dziecka)?$/, 'NAZWISKO'],
  [/data (i miejsce )?urodzenia/, 'DATA_URODZENIA'],
  [/miejsce urodzenia/, 'MIEJSCE_URODZENIA'],
  [/pesel/, 'PESEL'],
  [/(nr|numer) orzeczenia|orzeczenie nr|orzeczenia nr/, 'NR_ORZECZENIA'],
  [/data (wydania )?orzeczenia|orzeczenie z dnia/, 'DATA_ORZECZENIA'],
  [/poradni|ppp\b/, 'PORADNIA'],
  [/okres (obowiazywania|waznosci)|na okres/, 'OKRES'],
  [/rok szkolny/, 'ROK_SZKOLNY'],
  [/^klasa|oddzial|^klasa\/oddzial/, 'KLASA'],
  [/wychowawc/, 'WYCHOWAWCA'],
  [/dyrektor/, 'DYREKTOR'],
  [/(nazwa )?szkol|placowk|przedszkol/, 'SZKOLA'],
  [/adres/, 'ADRES'],
  [/rodzic|opiekun/, 'RODZICE'],
  [/miejscowosc/, 'MIEJSCOWOSC'],
  [/^data( sporzadzenia| opracowania| wypelnienia)?$|^dnia$/, 'DATA']
];

function keyForLabel(label) {
  const t = strip(label).replace(/[:.\-–_…]+$/g, '').trim();
  if (!t || t.length > 70) return null;
  for (const [re, key] of LABELS) if (re.test(t)) return key;
  return null;
}

const FILLER = /[._…]{4,}|_{3,}|(?:\.\s?){4,}/;
const PH = /\{\{\s*([^{}]{1,60}?)\s*\}\}|\[\[\s*([^[\]]{1,60}?)\s*\]\]|«\s*([^«»]{1,60}?)\s*»/g;
const normKey = (s) => strip(s).toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '');

// Akapit → segmenty tekstu (każde <w:t>) z pozycjami w pełnym tekście akapitu
function paraSegments(pxml) {
  const segs = [];
  let full = '';
  const re = /<w:t(\s[^>]*)?>([\s\S]*?)<\/w:t>|<w:t(\s[^>]*)?\/>|<w:tab\/>/g;
  let m;
  while ((m = re.exec(pxml))) {
    if (m[0] === '<w:tab/>') { full += '\t'; continue; }
    const text = m[2] != null ? decode(m[2]) : '';
    segs.push({ start: full.length, end: full.length + text.length, text, at: m.index, len: m[0].length, attrs: m[1] || m[3] || '' });
    full += text;
  }
  return { segs, full };
}

// Wystąpienia pól w akapicie: [{ s, e, label, key, kind }]
function findInParagraph(full) {
  const out = [];
  let m;
  PH.lastIndex = 0;
  while ((m = PH.exec(full))) {
    const raw = m[1] || m[2] || m[3];
    out.push({ s: m.index, e: m.index + m[0].length, label: raw, key: keyForLabel(raw) || normKey(raw), kind: 'placeholder' });
  }
  // etykieta: kropki – mogą być kilka razy w jednym akapicie (np. „Klasa: …… Rok szkolny: ……”)
  const re = /([A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż][A-Za-zĄĆĘŁŃÓŚŹŻąćęłńóśźż0-9 ()/.,\-–]{1,60}?)\s*:?\s*((?:[._…]\s?){4,}|_{3,})/g;
  while ((m = re.exec(full))) {
    const fs = m.index + m[0].length - m[2].length;
    if (out.some((o) => fs < o.e && m.index + m[0].length > o.s)) continue;
    const label = m[1].replace(/^[\s,.;–-]+/, '').trim();
    out.push({ s: fs, e: m.index + m[0].length, label, key: keyForLabel(label), kind: 'dots' });
  }
  return out.sort((a, b) => a.s - b.s);
}

// Podmiana zakresów tekstu w akapicie z zachowaniem formatowania pozostałych fragmentów
function replaceInParagraph(pxml, reps) {
  const { segs } = paraSegments(pxml);
  if (!segs.length) return pxml;
  for (const r of [...reps].sort((a, b) => b.s - a.s)) {
    let placed = false;
    for (const sg of segs) {
      if (sg.end <= r.s || sg.start >= r.e) {
        if (!placed && sg.start === r.s && r.s === r.e) { sg.text = r.text + sg.text; placed = true; }
        continue;
      }
      const a = Math.max(r.s, sg.start) - sg.start, b = Math.min(r.e, sg.end) - sg.start;
      sg.text = sg.text.slice(0, a) + (placed ? '' : r.text) + sg.text.slice(b);
      placed = true;
    }
  }
  let out = '', last = 0;
  for (const sg of segs) {
    out += pxml.slice(last, sg.at) + `<w:t xml:space="preserve">${encode(sg.text)}</w:t>`;
    last = sg.at + sg.len;
  }
  return out + pxml.slice(last);
}

const PARA = /<w:p[ >][\s\S]*?<\/w:p>|<w:p\/>/g;

function cellText(cxml) { return [...cxml.matchAll(/<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g)].map((m) => decode(m[1])).join(''); }
const emptyish = (t) => !t.trim() || /^[\s._…]+$/.test(t);

// Pola w całym dokumencie (document.xml). id = kolejny numer wystąpienia – ten sam przy wypełnianiu.
function scanXml(xml) {
  const found = [];
  let n = 0;
  // tabele: etykieta w komórce, pusta komórka obok
  const cells = new Map(); // indeks komórki pustej w xml → pole
  for (const row of xml.matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g)) {
    const tcs = [...row[0].matchAll(/<w:tc>[\s\S]*?<\/w:tc>|<w:tc [\s\S]*?<\/w:tc>/g)];
    for (let i = 0; i + 1 < tcs.length; i++) {
      const label = cellText(tcs[i][0]).trim();
      const next = cellText(tcs[i + 1][0]);
      const key = keyForLabel(label);
      if (label && key && emptyish(next) && !FILLER.test(label)) cells.set(row.index + tcs[i + 1].index, { label, key });
    }
  }
  for (const pm of xml.matchAll(PARA)) {
    const { full } = paraSegments(pm[0]);
    for (const f of findInParagraph(full)) found.push({ id: 'f' + (n++), label: f.label, key: f.key, kind: f.kind });
  }
  for (const [pos, c] of [...cells.entries()].sort((a, b) => a[0] - b[0])) found.push({ id: 'c' + pos, label: c.label, key: c.key, kind: 'cell' });
  return found;
}

// Grupy pól dla interfejsu: ten sam klucz (albo ta sama etykieta) = jedno pole do wpisania
function groupFields(found) {
  const groups = [];
  for (const f of found) {
    const gid = f.key ? 'k:' + f.key : 'l:' + strip(f.label);
    let g = groups.find((x) => x.gid === gid);
    if (!g) { g = { gid, label: f.label, key: f.key, ids: [], kinds: new Set() }; groups.push(g); }
    g.ids.push(f.id);
    g.kinds.add(f.kind);
  }
  return groups.map((g) => ({ gid: g.gid, label: g.label, key: g.key, count: g.ids.length, kinds: [...g.kinds] }));
}

// Wypełnienie: values – gid → tekst
function fillXml(xml, values) {
  const valueOf = (f) => {
    const gid = f.key ? 'k:' + f.key : 'l:' + strip(f.label);
    const v = values[gid];
    return v != null && String(v).trim() ? String(v) : null;
  };
  // komórki tabel (od końca, żeby nie przesuwać pozycji)
  const cellFills = [];
  for (const row of xml.matchAll(/<w:tr[ >][\s\S]*?<\/w:tr>/g)) {
    const tcs = [...row[0].matchAll(/<w:tc>[\s\S]*?<\/w:tc>|<w:tc [\s\S]*?<\/w:tc>/g)];
    for (let i = 0; i + 1 < tcs.length; i++) {
      const label = cellText(tcs[i][0]).trim();
      const key = keyForLabel(label);
      if (!label || !key || !emptyish(cellText(tcs[i + 1][0])) || FILLER.test(label)) continue;
      const v = valueOf({ key, label });
      if (v) cellFills.push({ at: row.index + tcs[i + 1].index, xml: tcs[i + 1][0], v });
    }
  }
  for (const c of cellFills.sort((a, b) => b.at - a.at)) {
    let cx = c.xml;
    if (/<w:t(\s[^>]*)?>/.test(cx)) {
      // wykropkowana komórka – zastąp tekst pierwszego segmentu, usuń resztę
      let first = true;
      cx = cx.replace(/<w:t(\s[^>]*)?>([\s\S]*?)<\/w:t>/g, () => { const r = first ? `<w:t xml:space="preserve">${encode(c.v)}</w:t>` : '<w:t></w:t>'; first = false; return r; });
    } else {
      const rpr = (cx.match(/<w:rPr>[\s\S]*?<\/w:rPr>/) || [''])[0];
      cx = cx.replace(/<\/w:p>/, `<w:r>${rpr}<w:t xml:space="preserve">${encode(c.v)}</w:t></w:r></w:p>`);
    }
    xml = xml.slice(0, c.at) + cx + xml.slice(c.at + c.xml.length);
  }
  // akapity
  return xml.replace(PARA, (p) => {
    const { full } = paraSegments(p);
    const reps = [];
    for (const f of findInParagraph(full)) {
      const v = valueOf(f);
      if (v == null) continue;
      reps.push({ s: f.s, e: f.e, text: f.kind === 'dots' && f.s > 0 && !/\s/.test(full[f.s - 1]) ? ' ' + v : v });
    }
    return reps.length ? replaceInParagraph(p, reps) : p;
  });
}

const PARTS = (zip) => Object.keys(zip.files).filter((n) => /^word\/(document|header\d*|footer\d*)\.xml$/.test(n));

async function analyzeDocx(buffer) {
  const zip = await loadZip(buffer);
  if (!zip.file('word/document.xml')) throw new Error('To nie jest dokument Word (.docx).');
  const found = [];
  for (const part of PARTS(zip)) found.push(...scanXml(await zip.file(part).async('string')));
  return { fields: groupFields(found), text: await docxText(buffer, zip) };
}

async function fillDocx(buffer, values) {
  const zip = await loadZip(buffer);
  for (const part of PARTS(zip)) zip.file(part, fillXml(await zip.file(part).async('string'), values || {}));
  return zip.generateAsync({ type: IN_NODE ? 'nodebuffer' : 'base64', compression: 'DEFLATE' });
}

// Tekst dokumentu (akapity w kolejności, komórki tabel oddzielone „ | ”)
async function docxText(buffer, zipIn) {
  const zip = zipIn || await loadZip(buffer);
  const f = zip.file('word/document.xml');
  if (!f) throw new Error('To nie jest dokument Word (.docx).');
  const xml = await f.async('string');
  const lines = [];
  for (const p of xml.match(PARA) || []) {
    const t = paraSegments(p).full.trim();
    if (t) lines.push(t);
  }
  return lines.join('\n');
}

const API = { analyzeDocx, fillDocx, docxText, scanXml, fillXml, groupFields, keyForLabel, findInParagraph, replaceInParagraph };
if (IN_NODE) module.exports = API;
else window.WZORY = Object.assign(window.WZORY || {}, { docx: API });
