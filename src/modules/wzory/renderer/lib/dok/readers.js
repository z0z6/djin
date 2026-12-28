'use strict';
// Odczyt dotychczasowych dokumentów na tym komputerze: Word (.docx, .docm, .dotx i stary .doc),
// LibreOffice (.odt), .rtf, .txt, .html. Wynik: bloki układu (akapity i tabele) oraz zwykły tekst.
// Skany, zdjęcia i PDF-y czytają ocr.js i layout.js – w tej samej postaci bloków.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('jszip'), require('./xml'), require('./docx'), require('./lista'));
  else root.DOK = Object.assign(root.DOK || {}, { readers: factory(root.JSZip, root.DOK.xml, root.DOK.docx, root.DOK.lista) });
})(typeof self !== 'undefined' ? self : this, function (JSZip, XML, DOCX, LISTA) {
  // odczyt bajtów bez Buffera (to samo w oknie aplikacji, na Androidzie i w testach)
  const u16 = (b, o) => b[o] | (b[o + 1] << 8);
  const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
  const concat = (list) => { const out = new Uint8Array(list.reduce((s, x) => s + x.length, 0)); let o = 0; for (const x of list) { out.set(x, o); o += x.length; } return out; };
  const latin1 = (b) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return s; };
  const decodeText = LISTA.decodeText;

  const { child, children, attr, all } = XML;
  const P = (text, o = {}) => ({ k: 'p', text: String(text || ''), ...o });

  // ───────────── wspólne: bloki → wiersze komórek i tekst ─────────────
  // Wiersz = lista komórek; akapit poza tabelą to wiersz z jedną komórką (albo kilkoma, gdy rozdzielają je tabulatory).
  function rowsOf(blocks) {
    const out = [];
    const walk = (list, inCell) => {
      for (const b of list) {
        if (b.k === 'p') { if (!inCell) for (const line of String(b.text).split('\n')) { const cells = line.split(/\t+| {4,}/).map((x) => x.trim()).filter(Boolean); if (cells.length) out.push(cells); } } else if (b.k === 't') {
          for (const r of b.rows) {
            const cells = r.map((c) => (c.blocks ? textOf(c.blocks) : String(c.text || '')).trim());
            if (cells.some(Boolean)) { cells.table = b; out.push(cells); }
          }
        }
      }
    };
    walk(blocks, false);
    return out;
  }
  const textOf = (blocks) => blocks.map((b) => (b.k === 'p' ? b.text : b.k === 't' ? b.rows.map((r) => r.map((c) => (c.blocks ? textOf(c.blocks) : c.text || '').replace(/\n+/g, ' ').trim()).join('\t')).join('\n') : '')).join('\n');

  // ───────────── stary Word (.doc) ─────────────

  function cfb(buf) {
    if (buf.length < 512 || u32(buf, 0) !== 0xe011cfd0) throw new Error('Nieprawidłowy plik .doc.');
    const ss = 1 << u16(buf, 30), mss = 1 << u16(buf, 32);
    const sec = (n) => buf.subarray((n + 1) * ss, (n + 2) * ss);
    const END = 0xfffffffa;
    const difat = [];
    for (let i = 0; i < 109; i++) { const v = u32(buf, 76 + i * 4); if (v < END) difat.push(v); }
    for (let n = u32(buf, 68), g = 0; n < END && g < 4096; g++) { const s = sec(n); for (let i = 0; i < ss / 4 - 1; i++) { const v = u32(s, i * 4); if (v < END) difat.push(v); } n = u32(s, ss - 4); }
    const fat = [];
    for (const n of difat) { const s = sec(n); for (let i = 0; i + 4 <= s.length; i += 4) fat.push(u32(s, i)); }
    const chain = (start) => { const out = []; const max = buf.length / ss + 2; for (let n = start, g = 0; n < END && g < max; g++) { out.push(sec(n)); n = fat[n] == null ? 0xfffffffe : fat[n]; } return concat(out); };
    const dir = chain(u32(buf, 48));
    const entries = {};
    let root = null;
    for (let o = 0; o + 128 <= dir.length; o += 128) {
      const len = u16(dir, o + 64); const type = dir[o + 66];
      if (!len || !type) continue;
      const e = { name: new TextDecoder('utf-16le').decode(dir.subarray(o, o + Math.min(64, len) - 2)), type, start: u32(dir, o + 116), size: u32(dir, o + 120) };
      if (type === 5) root = e; else if (!entries[e.name]) entries[e.name] = e;
    }
    const mini = root ? chain(root.start) : new Uint8Array(0);
    const mfatBuf = chain(u32(buf, 60));
    const stream = (name) => {
      const e = entries[name];
      if (!e) return null;
      if (e.size >= 4096) return chain(e.start).subarray(0, e.size);
      const out = [];
      for (let n = e.start, g = 0; n < END && g < 4096 && (n + 1) * 4 <= mfatBuf.length; g++) { out.push(mini.subarray(n * mss, (n + 1) * mss)); n = u32(mfatBuf, n * 4); }
      return concat(out).subarray(0, e.size);
    };
    return { stream };
  }

  const CP1252 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
  const ch1252 = (b) => (b >= 0x80 && b < 0xa0 ? CP1252[b - 0x80] : String.fromCharCode(b));

  function readDoc(buffer) {
    const f = cfb(buffer);
    const w = f.stream('WordDocument');
    if (!w || w.length < 0x1aa || u16(w, 0) !== 0xa5ec) throw new Error('To nie jest dokument Worda w obsługiwanym formacie (Word 97–2003).');
    const flags = u16(w, 0x0a);
    if (flags & 0x0100) throw new Error('Dokument jest zabezpieczony hasłem – otwórz go w Wordzie i zapisz bez hasła.');
    const table = f.stream(flags & 0x0200 ? '1Table' : '0Table');
    if (!table) throw new Error('Nieprawidłowy plik .doc.');
    const ccpText = u32(w, 0x4c);
    const fcClx = u32(w, 0x1a2), lcbClx = u32(w, 0x1a6);
    const clx = table.subarray(fcClx, fcClx + lcbClx);
    let o = 0;
    while (clx[o] === 1) o += 3 + u16(clx, o + 1);
    if (clx[o] !== 2) throw new Error('Nie mogę odczytać tekstu z tego pliku .doc – zapisz go w Wordzie jako .docx.');
    const lcb = u32(clx, o + 1); const plc = clx.subarray(o + 5, o + 5 + lcb);
    const n = Math.floor((lcb - 4) / 12);
    // znaki z ich położeniem w pliku (FC) – potrzebnym do odczytania właściwości akapitów
    const chars = []; const fcs = [];
    for (let i = 0; i < n && chars.length < ccpText; i++) {
      const a = u32(plc, i * 4), b = u32(plc, (i + 1) * 4);
      const raw = u32(plc, (n + 1) * 4 + i * 8 + 2);
      const small = !!(raw & 0x40000000); const fc = small ? (raw & 0x3fffffff) >>> 1 : raw & 0x3fffffff;
      for (let k = 0; k < b - a && chars.length < ccpText; k++) {
        const at = fc + k * (small ? 1 : 2);
        if (at + (small ? 1 : 2) > w.length) break;
        chars.push(small ? ch1252(w[at]) : String.fromCharCode(u16(w, at))); fcs.push(at);
      }
    }
    // właściwości akapitów: koniec wiersza tabeli (sprmPFTtp), wyrównanie (sprmPJc); znaków: pogrubienie
    const readPlc = (at, isPara) => {
      const fc = u32(w, at), size = u32(w, at + 4); const out = [];
      const cnt = Math.floor((size - 4) / 8);
      for (let i = 0; i < cnt; i++) {
        const pn = u32(table, fc + (cnt + 1) * 4 + i * 4) & 0x3fffff; const pg = w.subarray(pn * 512, pn * 512 + 512);
        if (pg.length < 512) continue;
        const crun = pg[511];
        for (let r = 0; r < crun; r++) {
          const from = u32(pg, r * 4), to = u32(pg, (r + 1) * 4);
          const off = pg[(crun + 1) * 4 + r * (isPara ? 13 : 1)] * 2;
          const e = { from, to, ttp: false, inTable: false, jc: 0, b: false };
          if (off) {
            let q, end;
            if (isPara) { const cb = pg[off]; if (cb) { q = off + 1; end = q + cb * 2 - 1; } else { q = off + 2; end = q + pg[off + 1] * 2; } q += 2; } else { q = off + 1; end = q + pg[off]; }
            end = Math.min(end, 511);
            while (q + 2 < end + 1 && q + 2 <= 510) {
              const s = u16(pg, q); q += 2; const spra = s >> 13;
              const len = spra === 6 ? pg[q] + 1 : [1, 1, 2, 4, 2, 2, 0, 3][spra];
              if (s === 0x2417) e.ttp = pg[q] === 1; else if (s === 0x2416) e.inTable = pg[q] === 1; else if (s === 0x2403 || s === 0x2461) e.jc = pg[q]; else if (s === 0x460b) e.list = u16(pg, q) > 0 && u16(pg, q) < 0x7ff; else if (s === 0x0835) e.b = pg[q] === 1;
              if (s === 0xd608) break;
              q += len;
            }
          }
          out.push(e);
        }
      }
      return out.sort((a, b) => a.from - b.from);
    };
    let paps = [], chps = [];
    try { paps = readPlc(0x102, true); chps = readPlc(0xfa, false); } catch (_) { /* sam tekst */ }
    const at = (list, fc) => { let lo = 0, hi = list.length - 1; while (lo <= hi) { const m = (lo + hi) >> 1; if (list[m].to <= fc) lo = m + 1; else if (list[m].from > fc) hi = m - 1; else return list[m]; } return null; };
    const blocks = []; let cur = '', bold = 0, len = 0, field = 0, hide = false, cell = [], row = [], tbl = null;
    const flush = (i) => { const pr = at(paps, fcs[i]) || {}; const txt = cur.replace(/\s+$/, ''); const li = pr.list && !(bold / len > 0.6) && /^\s*\p{L}/u.test(txt) && !/:/.test(txt); // znak listy nie jest częścią tekstu
      const p = P(li ? `• ${txt.trim()}` : txt, { align: pr.jc === 1 ? 'center' : pr.jc === 2 ? 'right' : '', bold: len > 0 && bold / len > 0.6 }); cur = ''; bold = 0; len = 0; return { p, pr }; };
    for (let i = 0; i < chars.length; i++) {
      const c = chars[i], code = c.charCodeAt(0);
      if (code === 0x13) { field++; hide = true; } else if (code === 0x14) hide = false; else if (code === 0x15) { field = Math.max(0, field - 1); hide = false; } else if (hide) { /* kod pola */ } else if (code === 7) {
        const { p, pr } = flush(i);
        if (pr.ttp || (!paps.length && !p.text && row.length && !cell.length)) { if (row.length) { tbl = tbl || { k: 't', rows: [] }; tbl.rows.push(row); } row = []; cell = []; } else { cell.push(p); row.push({ blocks: cell }); cell = []; }
      } else if (code === 0x0d || code === 0x0c) {
        const { p, pr } = flush(i);
        if (row.length || pr.inTable) cell.push(p); else { if (tbl) { blocks.push(tbl); tbl = null; } blocks.push(p); }
      } else if (code === 0x0b) cur += '\n'; else if (code === 9) cur += '\t'; else if (code === 0x1e) cur += '-'; else if (code === 0xa0) cur += ' '; else if (code >= 32) {
        cur += c; if (c.trim()) { len++; const cp = at(chps, fcs[i]); if (cp && cp.b) bold++; }
      }
    }
    if (cur.trim()) blocks.push(P(cur));
    if (tbl) blocks.push(tbl);
    return blocks;
  }
  // ───────────── OpenDocument (.odt) ─────────────

  async function readOdt(zip) {
    const xml = await zip.file('content.xml').async('string');
    const root = XML.parse(xml);
    const styles = {};
    for (const src of [root, zip.file('styles.xml') ? XML.parse(await zip.file('styles.xml').async('string')) : null]) {
      if (!src) continue;
      for (const s of all(src, 'style:style')) { const tp = child(s, 'style:text-properties'), pp = child(s, 'style:paragraph-properties'); const n = attr(s, 'style:name'); if (!styles[n]) styles[n] = { parent: attr(s, 'style:parent-style-name'), bold: tp && attr(tp, 'fo:font-weight'), size: tp && parseFloat(attr(tp, 'fo:font-size')) || 0, align: pp && attr(pp, 'fo:text-align') }; }
    }
    const prop = (n, k) => { for (let i = 0; n && styles[n] && i < 9; i++) { if (styles[n][k]) return styles[n][k]; n = styles[n].parent; } return ''; };
    const txt = (n) => { let s = ''; for (const k of n.kids || []) { if (k.t != null) s += XML.decode(k.t).replace(/[\r\n\t ]+/g, ' '); else if (k.n === 'text:s') s += ' '.repeat(Number(attr(k, 'text:c')) || 1); else if (k.n === 'text:tab') s += '\t'; else if (k.n === 'text:line-break') s += '\n'; else if (!['office:annotation', 'text:note', 'draw:frame', 'text:tracked-changes'].includes(k.n)) s += txt(k); } return s; };
    const bold = (n, base) => { let b = 0, l = 0; const walk = (x, on) => { for (const k of x.kids || []) { if (k.t != null) { const c = k.t.trim().length; l += c; if (on) b += c; } else walk(k, k.n === 'text:span' ? (prop(attr(k, 'text:style-name'), 'bold') ? prop(attr(k, 'text:style-name'), 'bold') === 'bold' : on) : on); } }; walk(n, base); return l > 0 && b / l > 0.6; };
    const flow = (node) => {
      const out = [];
      for (const k of node.kids || []) {
        if (k.n === 'text:p' || k.n === 'text:h') {
          const st = attr(k, 'text:style-name'); const al = prop(st, 'align');
          out.push(P(txt(k).trim(), { align: al === 'center' ? 'center' : al === 'end' || al === 'right' ? 'right' : '', bold: bold(k, prop(st, 'bold') === 'bold'), heading: k.n === 'text:h', size: prop(st, 'size') || undefined }));
          for (const b of all(k, 'draw:text-box')) out.push(...flow(b));
        } else if (k.n === 'table:table') {
          const rows = [];
          const spans = {};
          for (const tr of all(k, 'table:table-row')) {
            const row = [];
            const cont = (c) => { if (spans[c] > 0) { spans[c]--; return true; } return false; };
            let c = 0;
            for (const tc of tr.kids) {
              if (tc.n === 'table:table-cell') {
                const span = Number(attr(tc, 'table:number-columns-spanned')) || 1, rs = Number(attr(tc, 'table:number-rows-spanned')) || 1;
                if (rs > 1) spans[c] = rs - 1;
                row.push({ blocks: flow(tc), span, vm: rs > 1 ? 'start' : undefined }); c += span;
              } else if (tc.n === 'table:covered-table-cell') { const rep = Number(attr(tc, 'table:number-columns-repeated')) || 1; for (let i = 0; i < rep; i++) { const sum = row.reduce((s, x) => s + (x.span || 1), 0); if (sum <= c && cont(c)) { row.push({ blocks: [], span: 1, vm: 'cont' }); c++; } else if (sum <= c) { row.push({ blocks: [], span: 1 }); c++; } } }
            }
            if (row.length) rows.push(row);
          }
          out.push({ k: 't', rows });
        } else if (k.kids && !['office:annotation', 'text:tracked-changes', 'text:sequence-decls'].includes(k.n)) out.push(...flow(k));
      }
      return out;
    };
    return flow(all(root, 'office:text')[0] || root);
  }

  // ───────────── RTF ─────────────

  function readRtf(buffer) {
    const s = latin1(buffer);
    const cpg = (/\\ansicpg(\d+)/.exec(s) || [])[1] || '1250';
    let dec; try { dec = new TextDecoder('windows-' + cpg); } catch (_) { dec = new TextDecoder('windows-1250'); }
    const blocks = []; let tbl = null, row = [], cell = [], cur = '';
    const st = [{ skip: false, uc: 1, b: false }]; let align = '', intbl = false, bold = 0, len = 0;
    const top = () => st[st.length - 1];
    const SKIPG = /^(fonttbl|colortbl|stylesheet|info|pict|object|header[lrf]?|footer[lrf]?|footnote|listtable|listoverridetable|rsidtbl|generator|themedata|colorschememapping|latentstyles|datastore|xmlnstbl|annotation|atnid|atnauthor|fldinst|bkmkstart|bkmkend|shpinst|nonshppict)$/;
    const add = (t) => { if (top().skip) return; cur += t; const n = t.trim().length; len += n; if (top().b) bold += n; };
    const para = () => { const p = P(cur.trim(), { align, bold: len > 0 && bold / len > 0.6 }); cur = ''; bold = 0; len = 0; return p; };
    const re = /\\'([0-9a-fA-F]{2})|\\([a-zA-Z]+)(-?\d+)? ?|\\([^a-zA-Z])|([{}])|([\r\n]+)|([^\\{}\r\n]+)/g;
    let m, eat = 0;
    while ((m = re.exec(s))) {
      if (m[1]) { if (eat) { eat--; continue; } add(dec.decode(Uint8Array.of(parseInt(m[1], 16)))); } else if (m[2]) {
        const w = m[2], v = m[3] == null ? null : Number(m[3]);
        if (SKIPG.test(w)) top().skip = true; else if (top().skip) continue;
        else if (w === 'u') { add(String.fromCharCode(v < 0 ? v + 65536 : v)); eat = top().uc; } else if (w === 'uc') top().uc = v; else if (w === 'b') top().b = v !== 0; else if (w === 'plain') top().b = false;
        else if (w === 'par' || w === 'sect' || w === 'page') { const p = para(); if (intbl) cell.push(p); else { if (tbl) { blocks.push(tbl); tbl = null; } blocks.push(p); } } else if (w === 'pard') { align = ''; intbl = false; } else if (w === 'intbl') intbl = true;
        else if (w === 'cell') { cell.push(para()); row.push({ blocks: cell }); cell = []; } else if (w === 'row') { if (row.length) { tbl = tbl || { k: 't', rows: [] }; tbl.rows.push(row); } row = []; } else if (w === 'qc') align = 'center'; else if (w === 'qr') align = 'right'; else if (w === 'ql' || w === 'qj') align = '';
        else if (w === 'tab') add('\t'); else if (w === 'line') add('\n'); else if (w === 'endash') add('–'); else if (w === 'emdash') add('—'); else if (w === 'lquote' || w === 'rquote') add('’'); else if (w === 'ldblquote') add('„'); else if (w === 'rdblquote') add('”'); else if (w === 'bullet') add('•');
      } else if (m[4]) { if (m[4] === '*') top().skip = true; else if (m[4] === '~') add(' '); else if (m[4] === '_') add('-'); else if ('\\{}'.includes(m[4])) add(m[4]); } else if (m[5]) { if (m[5] === '{') st.push({ ...top() }); else if (st.length > 1) st.pop(); } else if (m[7]) { let t = m[7]; if (eat) { const k = Math.min(eat, t.length); t = t.slice(k); eat -= k; } add(t); }
    }
    if (cur.trim()) blocks.push(para());
    if (tbl) blocks.push(tbl);
    return blocks;
  }

  // ───────────── HTML i zwykły tekst ─────────────

  function readHtml(text) {
    const strip = (s) => XML.decode(s.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&oacute;/g, 'ó').replace(/&Oacute;/g, 'Ó').replace(/&ndash;/g, '–')).replace(/[ \t\r]+/g, ' ').trim();
    const body = text.replace(/<(script|style|head)\b[\s\S]*?<\/\1>/gi, '');
    const out = [];
    for (const part of body.split(/(<table\b[\s\S]*?<\/table>)/i)) {
      if (/^<table/i.test(part)) out.push({ k: 't', rows: [...part.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((r) => [...r[1].matchAll(/<t[dh]\b([^>]*)>([\s\S]*?)<\/t[dh]>/gi)].map((c) => ({ text: strip(c[2]), span: Number((/colspan="?(\d+)/i.exec(c[1]) || [])[1]) || 1 }))).filter((r) => r.length) });
      else for (const p of part.split(/<\/(?:p|div|h\d|li)>/i)) { const t = strip(p); if (t) out.push(P(t, { bold: /<h\d|<b>|<strong>/i.test(p), align: /text-align:\s*center|align="?center/i.test(p) ? 'center' : '' })); }
    }
    return out;
  }
  const readTxt = (text) => text.split(/\r?\n/).map((l) => P(l.replace(/\s+$/, '')));

  // ───────────── wejście ─────────────

  const EXT = /\.(docx|docm|dotx|doc|dot|odt|ott|rtf|txt|md|html?|csv|tsv|xlsx|xml)$/i;
  const isSheet = (name) => /\.(xlsx|csv|tsv|xml|xls)$/i.test(name);

  async function readDocument(name, buffer) {
    const res = { name, kind: '', blocks: [], images: [], docx: null };
    if (!buffer.length) throw new Error('Plik jest pusty.');
    const head = buffer.subarray(0, 8);
    if (head[0] === 0x50 && head[1] === 0x4b) {
      let zip; try { zip = await JSZip.loadAsync(buffer); } catch (_) { throw new Error('Nie mogę otworzyć pliku – jest uszkodzony albo zabezpieczony hasłem.'); }
      if (zip.file('word/document.xml')) {
        const pkg = await DOCX.load(buffer, { cleanUp: true });
        res.kind = 'docx'; res.docx = pkg;
        res.blocks = (await DOCX.structure(pkg)).flatMap((p) => p.blocks);
        res.images = await DOCX.images(pkg);
      } else if (zip.file('content.xml')) {
        res.kind = 'odt'; res.blocks = await readOdt(zip);
        for (const n of Object.keys(zip.files)) { const m = /^Pictures\/.*\.(png|jpe?g)$/i.exec(n); if (m) { const data = await zip.file(n).async('base64'); if (data.length > 33000) res.images.push({ name: n.split('/').pop(), mime: `image/${m[1].toLowerCase().replace('jpg', 'jpeg')}`, data }); } }
      } else throw new Error('Nieobsługiwany rodzaj pliku.');
    } else if (buffer.length > 512 && u32(head, 0) === 0xe011cfd0) {
      if (/\.xls$/i.test(name)) throw new Error('To stary format Excela (.xls) – zapisz plik jako .xlsx.');
      res.kind = 'doc'; res.blocks = readDoc(buffer);
    } else if (latin1(head).startsWith('{\\rtf')) { res.kind = 'rtf'; res.blocks = readRtf(buffer); } else {
      if (buffer.subarray(0, 4096).includes(0) && !(head[0] === 0xff && head[1] === 0xfe)) throw new Error('Nieobsługiwany rodzaj pliku.');
      const text = decodeText(buffer);
      if (/^\s*<(!doctype|html|table|div|p)\b/i.test(text)) { res.kind = 'html'; res.blocks = readHtml(text); } else { res.kind = 'txt'; res.blocks = readTxt(text); }
    }
    return res;
  }

  return { readDocument, rowsOf, textOf, isSheet, EXT, readDoc, readRtf, readHtml, readTxt };
});
