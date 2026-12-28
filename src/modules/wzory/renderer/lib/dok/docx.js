'use strict';
// Dokumenty Worda (.docx): odczyt układu, zamiana fragmentów na pola {{…}} z zachowaniem formatowania,
// wypełnianie pól oraz podgląd HTML (także do PDF). Plik źródłowy nie jest przebudowywany – zmieniają się tylko
// wskazane teksty, więc czcionki, tabele, logo, nagłówki i stopki szablonu zostają takie jak w dokumencie warsztatu.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('jszip'), require('./xml'));
  else root.DOK = Object.assign(root.DOK || {}, { docx: factory(root.JSZip, root.DOK.xml) });
})(typeof self !== 'undefined' ? self : this, function (JSZip, XML) {
  const { child, children, attr, all } = XML;
  const BOX_OFF = '☐', BOX_ON = '☒';
  // znaki Wingdings używane jako kratki (w:sym)
  const SYM = { F0A8: BOX_OFF, F06F: BOX_OFF, F071: BOX_OFF, F072: BOX_OFF, F0A3: BOX_OFF, F0FE: BOX_ON, F0FD: BOX_ON, F078: BOX_ON, F054: BOX_ON, F0FC: '✓', F0B7: '•' };
  const SKIP = new Set(['w:pPr', 'w:rPr', 'w:instrText', 'w:delText', 'w:drawing', 'w:pict', 'w:object', 'mc:AlternateContent', 'w:p', 'w:tbl']);
  const MAX_XML = 60 * 1024 * 1024;

  const onOff = (rPr, name) => { const x = child(rPr, name); if (!x) return null; const v = attr(x, 'w:val'); return !(v === '0' || v === 'false' || v === 'none'); };

  async function readPart(zip, name) {
    const f = zip.file(name);
    if (!f) return '';
    const s = await f.async('string');
    if (s.length > MAX_XML) throw new Error('Dokument jest za duży, żeby go wczytać.');
    return s;
  }

  // Porządki przed zrobieniem szablonu: usunięte fragmenty śledzonych zmian, komentarze, powiązania z danymi
  // i zapasowe kopie pól tekstowych mogą zawierać dane osobowe, których nie widać na stronie.
  function clean(node) {
    const drop = new Set(['w:del', 'w:moveFrom', 'w:commentRangeStart', 'w:commentRangeEnd', 'w:commentReference', 'w:dataBinding', 'w:proofErr', 'w:lastRenderedPageBreak', 'w:rPrChange', 'w:pPrChange', 'w:tblPrChange', 'w:tcPrChange', 'w:trPrChange', 'w:sectPrChange', 'w:moveFromRangeStart', 'w:moveFromRangeEnd', 'w:moveToRangeStart', 'w:moveToRangeEnd', 'mc:Fallback']);
    const walk = (n) => {
      if (!n.kids) return;
      const out = [];
      for (const k of n.kids) {
        if (drop.has(k.n)) continue;
        if (k.n === 'w:ins' || k.n === 'w:moveTo') { walk(k); out.push(...k.kids); continue; }
        walk(k); out.push(k);
      }
      n.kids = out;
    };
    walk(node);
    return node;
  }

  // Jednostki tekstu akapitu: [{ node, run, text }]. Teksty z zagnieżdżonych pól tekstowych to osobne akapity.
  function units(p) {
    const out = [];
    const walk = (n, run) => {
      for (const k of n.kids || []) {
        if (!k.n || SKIP.has(k.n)) continue;
        const r = k.n === 'w:r' ? k : run;
        if (k.n === 'w:t') out.push({ node: k, run: r, text: XML.textOf(k) });
        else if (k.n === 'w:tab' && run) out.push({ node: k, run: r, text: '\t' });
        else if ((k.n === 'w:br' && attr(k, 'w:type') !== 'page') || k.n === 'w:cr') out.push({ node: k, run: r, text: '\n' });
        else if (k.n === 'w:noBreakHyphen') out.push({ node: k, run: r, text: '-' });
        else if (k.n === 'w:sym') out.push({ node: k, run: r, text: SYM[String(attr(k, 'w:char') || '').toUpperCase()] || '•' });
        else walk(k, r);
      }
    };
    walk(p, null);
    return out;
  }
  const paraText = (p) => units(p).map((u) => u.text).join('');

  const tNode = (text) => XML.el('w:t', 'xml:space="preserve"', [{ t: XML.encode(text) }]);
  // tekst → zawartość przebiegu: wiersze jako <w:br/>, tabulatory jako <w:tab/>
  function textNodes(text) {
    const out = [];
    String(text).split('\n').forEach((line, i) => {
      if (i) out.push({ n: 'w:br', open: '<w:br/>', kids: [], close: '', self: true });
      line.split('\t').forEach((part, j) => { if (j) out.push({ n: 'w:tab', open: '<w:tab/>', kids: [], close: '', self: true }); if (part) out.push(tNode(part)); });
    });
    return out;
  }

  function newRun(p, text) {
    const pPr = child(p, 'w:pPr');
    const mark = pPr && child(pPr, 'w:rPr');
    const kids = [];
    if (mark) { const r = XML.clone(mark); r.open = '<w:rPr>'; r.kids = r.kids.filter((k) => !['w:ins', 'w:del'].includes(k.n)); kids.push(r); }
    return XML.el('w:r', '', [...kids, ...textNodes(text)]);
  }

  // Zamienia zakres [from, to) tekstu akapitu na podany tekst; formatowanie bierze z miejsca zamiany.
  function replaceRange(p, from, to, text) {
    const us = units(p);
    let pos = 0, target = null, last = null;
    for (const u of us) {
      const a = pos, b = pos + u.text.length;
      pos = b;
      last = u;
      if (b < from || (b === from && from !== to) || a > to || (a === to && from !== to)) continue;
      const s = Math.max(0, from - a), e = Math.min(u.text.length, to - a);
      const before = u.text.slice(0, s), after = u.text.slice(e);
      const i = u.run.kids.indexOf(u.node);
      const nodes = [];
      const first = !target;
      if (u.node.n === 'w:t') {
        if (before) nodes.push(tNode(before));
        if (first) nodes.push(...textNodes(text));
        if (after) nodes.push(tNode(after));
      } else if (before || after) { // tabulator lub podział wiersza na granicy wstawienia
        if (after && first) nodes.push(...textNodes(text));
        nodes.push(u.node);
        if (before && first) nodes.push(...textNodes(text));
      } else if (first) nodes.push(...textNodes(text));
      if (i >= 0) u.run.kids.splice(i, 1, ...nodes);
      target = u;
      if (from === to) return;
    }
    if (!target) {
      if (!text) return;
      if (last && last.run) { last.run.kids.push(...textNodes(text)); return; }
      p.self = false; p.open = p.open.replace(/\s*\/>$/, '>'); p.close = p.close || `</${p.n}>`;
      p.kids.push(newRun(p, text));
    }
  }

  // ───────────── wczytanie paczki ─────────────

  const PARTS = /^word\/(document|header\d*|footer\d*|footnotes|endnotes)\.xml$/;
  const partRank = (n) => (/header/.test(n) ? 0 : /document/.test(n) ? 1 : /footer/.test(n) ? 2 : 3);

  async function load(buffer, { cleanUp = false } = {}) {
    let zip;
    try { zip = await JSZip.loadAsync(buffer); } catch (_) { throw new Error('Nie mogę otworzyć pliku – jest uszkodzony albo zabezpieczony hasłem.'); }
    if (!zip.file('word/document.xml')) throw new Error('To nie jest dokument Worda (.docx).');
    const names = Object.keys(zip.files).filter((n) => PARTS.test(n)).sort((a, b) => partRank(a) - partRank(b) || a.localeCompare(b, 'en', { numeric: true }));
    const parts = [];
    for (const name of names) {
      const tree = XML.parse(await readPart(zip, name));
      parts.push({ name, tree: cleanUp ? clean(tree) : tree });
    }
    const pkg = { zip, parts, paras: [], tables: [] };
    index(pkg);
    return pkg;
  }

  // numeracja akapitów i tabel w kolejności dokumentu – odwołuje się do niej edytor szablonu
  function index(pkg) {
    pkg.paras = []; pkg.tables = [];
    for (const part of pkg.parts) {
      const walk = (n) => { for (const k of n.kids || []) { if (k.n === 'w:p') { k._i = pkg.paras.length; pkg.paras.push(k); } if (k.n === 'w:tbl') { k._t = pkg.tables.length; pkg.tables.push(k); } if (k.kids) walk(k); } };
      walk(part.tree);
    }
  }

  async function save(pkg, { template = false } = {}) {
    const { zip } = pkg;
    for (const part of pkg.parts) zip.file(part.name, XML.serialize(part.tree));
    if (template) {
      // metadane i części ukryte (autor, komentarze, miniatura strony) nie trafiają do szablonu
      const gone = Object.keys(zip.files).filter((n) => /^word\/(comments\w*|people)\.xml$/.test(n) || /^docProps\/(thumbnail|custom)\b/.test(n) || /^customXml\//.test(n));
      for (const n of gone) zip.remove(n);
      for (const n of Object.keys(zip.files).filter((x) => /\.rels$/.test(x))) {
        const s = await readPart(zip, n);
        const t = s.replace(/<Relationship\b[^>]*\/>/g, (r) => (/Target="(?:\/?word\/)?(?:comments\w*\.xml|people\.xml)"|docProps\/(?:thumbnail|custom)|customXml\//.test(r) ? '' : r));
        if (t !== s) zip.file(n, t);
      }
      const ct = await readPart(zip, '[Content_Types].xml');
      zip.file('[Content_Types].xml', ct.replace(/<Override\b[^>]*PartName="\/(?:word\/(?:comments\w*|people)\.xml|docProps\/custom\.xml|customXml\/[^"]*)"[^>]*\/>/g, ''));
    }
    const core = await readPart(zip, 'docProps/core.xml');
    if (core) zip.file('docProps/core.xml', core.replace(/(<(?:dc:creator|cp:lastModifiedBy|dc:title|dc:subject|dc:description|cp:keywords)[^>]*>)[^<]*(<\/)/g, '$1$2'));
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }

  // ───────────── układ dla edytora i odczytu danych ─────────────

  const isHeadingStyle = (p) => /^(heading|nag|tytu|title)/i.test(attr(child(child(p, 'w:pPr') || {}, 'w:pStyle'), 'w:val') || '');

  function paraInfo(p, styles) {
    const pPr = child(p, 'w:pPr');
    const us = units(p);
    const text = us.map((u) => u.text).join('');
    let bold = 0, len = 0, size = 0;
    for (const u of us) {
      const n = u.text.trim().length;
      if (!n) continue;
      const f = runFmt(child(u.run, 'w:rPr'), p, styles);
      len += n; if (f.b) bold += n; size = Math.max(size, f.size || 0);
    }
    const jc = attr(child(pPr, 'w:jc'), 'w:val') || '';
    return { k: 'p', i: p._i, text, align: jc === 'center' ? 'center' : jc === 'right' || jc === 'end' ? 'right' : '', bold: len > 0 && bold / len > 0.6, heading: isHeadingStyle(p), size: size || 11, list: !!child(pPr, 'w:numPr') || /^(list(bullet|number)|lista(punktowana|numerowana))/i.test(attr(child(pPr, 'w:pStyle'), 'w:val') || '') };
  }

  function blocksOf(node, styles) {
    const out = [];
    for (const k of node.kids || []) {
      if (k.n === 'w:p') {
        out.push(paraInfo(k, styles));
        for (const box of all(k, 'w:txbxContent')) out.push(...blocksOf(box, styles));
      } else if (k.n === 'w:tbl') {
        const rows = [];
        for (const tr of rowsOf(k)) rows.push(cellsOf(tr).map((tc) => { const pr = child(tc, 'w:tcPr'); const vm = child(pr, 'w:vMerge'); return { span: Number(attr(child(pr, 'w:gridSpan'), 'w:val')) || 1, merged: !!vm && attr(vm, 'w:val') !== 'restart', blocks: blocksOf(tc, styles) }; }));
        out.push({ k: 't', t: k._t, rows });
      } else if (k.kids && !['w:sectPr'].includes(k.n)) out.push(...blocksOf(k, styles));
    }
    return out;
  }
  // wiersze i komórki także wewnątrz kontrolek zawartości (w:sdt)
  function rowsOf(tbl) { const out = []; const walk = (n) => { for (const k of n.kids || []) { if (k.n === 'w:tr') out.push(k); else if (k.n === 'w:sdt' || k.n === 'w:sdtContent') walk(k); } }; walk(tbl); return out; }
  function cellsOf(tr) { const out = []; const walk = (n) => { for (const k of n.kids || []) { if (k.n === 'w:tc') out.push(k); else if (k.n === 'w:sdt' || k.n === 'w:sdtContent') walk(k); } }; walk(tr); return out; }

  async function structure(pkg) {
    const styles = parseStyles(await readPart(pkg.zip, 'word/styles.xml'));
    return pkg.parts.filter((p) => !/notes/.test(p.name)).map((p) => ({ part: /header/.test(p.name) ? 'header' : /footer/.test(p.name) ? 'footer' : 'body', blocks: blocksOf(p.tree, styles) })).filter((p) => p.part === 'body' || p.blocks.some((b) => b.k === 't' || b.text.trim()));
  }

  // obrazy z dokumentu (np. wklejony skan orzeczenia) – do odczytu tekstu w oknie aplikacji
  async function images(pkg, min = 25000) {
    const out = [];
    for (const n of Object.keys(pkg.zip.files)) {
      const m = /^word\/media\/.*\.(png|jpe?g|bmp|gif|webp)$/i.exec(n);
      if (!m) continue;
      const data = await pkg.zip.file(n).async('base64');
      if (data.length * 0.75 >= min) out.push({ name: n.split('/').pop(), mime: `image/${m[1].toLowerCase().replace('jpg', 'jpeg')}`, data });
    }
    return out.slice(0, 12);
  }

  // ───────────── style (do podglądu) ─────────────

  function rPrFmt(rPr) {
    const f = {};
    if (!rPr) return f;
    const b = onOff(rPr, 'w:b'), i = onOff(rPr, 'w:i'), u = child(rPr, 'w:u'), s = onOff(rPr, 'w:strike'), caps = onOff(rPr, 'w:caps');
    if (b != null) f.b = b;
    if (i != null) f.i = i;
    if (u) f.u = attr(u, 'w:val') !== 'none';
    if (s != null) f.s = s;
    if (caps != null) f.caps = caps;
    const sz = attr(child(rPr, 'w:sz'), 'w:val'); if (sz) f.size = Number(sz) / 2;
    const c = attr(child(rPr, 'w:color'), 'w:val'); if (c && /^[0-9a-f]{6}$/i.test(c)) f.color = '#' + c;
    const rf = child(rPr, 'w:rFonts'); const font = rf && (attr(rf, 'w:ascii') || attr(rf, 'w:hAnsi')); if (font) f.font = font;
    const va = attr(child(rPr, 'w:vertAlign'), 'w:val'); if (va) f.va = va;
    const hl = attr(child(rPr, 'w:highlight'), 'w:val'); if (hl && hl !== 'none') f.hl = hl;
    return f;
  }
  function pPrFmt(pPr) {
    const f = {};
    if (!pPr) return f;
    const jc = attr(child(pPr, 'w:jc'), 'w:val'); if (jc) f.jc = jc;
    const sp = child(pPr, 'w:spacing');
    if (sp) { for (const [k, a] of [['before', 'w:before'], ['after', 'w:after']]) { const v = attr(sp, a); if (v != null) f[k] = Number(v) / 20; } const l = attr(sp, 'w:line'); if (l) f.line = attr(sp, 'w:lineRule') && attr(sp, 'w:lineRule') !== 'auto' ? Number(l) / 20 + 'pt' : (Number(l) / 240) * 1.17; }
    const ind = child(pPr, 'w:ind');
    if (ind) { const l = attr(ind, 'w:left') || attr(ind, 'w:start'), r = attr(ind, 'w:right') || attr(ind, 'w:end'), fl = attr(ind, 'w:firstLine'), hg = attr(ind, 'w:hanging'); if (l != null) f.left = Number(l) / 20; if (r != null) f.right = Number(r) / 20; if (fl != null) f.first = Number(fl) / 20; if (hg != null) f.first = -Number(hg) / 20; }
    const num = child(pPr, 'w:numPr'); if (num) f.num = { id: attr(child(num, 'w:numId'), 'w:val'), lvl: Number(attr(child(num, 'w:ilvl'), 'w:val') || 0) };
    if (onOff(pPr, 'w:pageBreakBefore')) f.pageBreak = true;
    return f;
  }
  function parseStyles(xml) {
    const st = { map: {}, def: null, p: {}, r: {} };
    if (!xml) return st;
    const root = child(XML.parse(xml), 'w:styles');
    const dd = child(root, 'w:docDefaults');
    st.r = rPrFmt(child(child(dd, 'w:rPrDefault'), 'w:rPr')); st.p = pPrFmt(child(child(dd, 'w:pPrDefault'), 'w:pPr'));
    for (const s of children(root, 'w:style')) {
      const id = attr(s, 'w:styleId');
      st.map[id] = { based: attr(child(s, 'w:basedOn'), 'w:val'), p: pPrFmt(child(s, 'w:pPr')), r: rPrFmt(child(s, 'w:rPr')), tbl: child(s, 'w:tblPr') };
      if (attr(s, 'w:type') === 'paragraph' && attr(s, 'w:default') === '1') st.def = id;
    }
    return st;
  }
  function chain(styles, id) { const out = []; const seen = new Set(); while (id && styles.map[id] && !seen.has(id)) { seen.add(id); out.unshift(styles.map[id]); id = styles.map[id].based; } return out; }
  const pStyleId = (p, styles) => attr(child(child(p, 'w:pPr'), 'w:pStyle'), 'w:val') || styles.def;
  // tbl – odstępy ze stylu tabeli (zastępują domyślne odstępy dokumentu)
  function paraFmt(p, styles, tbl) { return Object.assign({}, styles.p, tbl, ...chain(styles, pStyleId(p, styles)).map((s) => s.p), pPrFmt(child(p, 'w:pPr'))); }
  function runFmt(rPr, p, styles) { return Object.assign({ size: 10 }, styles.r, ...chain(styles, pStyleId(p, styles)).map((s) => s.r), ...chain(styles, attr(child(rPr, 'w:rStyle'), 'w:val')).map((s) => s.r), rPrFmt(rPr)); }

  // ───────────── podgląd HTML / PDF ─────────────

  const FONTS = { 'Times New Roman': "'Times New Roman','Liberation Serif',Tinos,serif", Calibri: "Calibri,Carlito,'Segoe UI','Liberation Sans',Arial,sans-serif", Cambria: "Cambria,Caladea,'Times New Roman',serif", Arial: "Arial,'Liberation Sans',Helvetica,sans-serif" };
  const fontCss = (f) => FONTS[f] || `'${String(f || '').replace(/[^\w \-]/g, '')}','Times New Roman','Liberation Serif',serif`;
  const escH = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const HL = { yellow: '#ff0', green: '#0f0', cyan: '#0ff', magenta: '#f0f', lightGray: '#d3d3d3', darkGray: '#a9a9a9', red: '#f00', blue: '#00f' };
  const roman = (n) => { let s = ''; for (const [v, r] of [[1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'], [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'], [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I']]) while (n >= v) { s += r; n -= v; } return s; };
  const letter = (n) => String.fromCharCode(65 + ((n - 1) % 26));
  const numFmt = (n, f) => { switch (f) { case 'upperRoman': return roman(n); case 'lowerRoman': return roman(n).toLowerCase(); case 'upperLetter': return letter(n); case 'lowerLetter': return letter(n).toLowerCase(); case 'none': return ''; default: return String(n); } };

  function parseNumbering(xml) {
    const abs = {}, nums = {};
    if (!xml) return { abs, nums };
    const root = child(XML.parse(xml), 'w:numbering');
    for (const a of children(root, 'w:abstractNum')) abs[attr(a, 'w:abstractNumId')] = Object.fromEntries(children(a, 'w:lvl').map((l) => [attr(l, 'w:ilvl'), { fmt: attr(child(l, 'w:numFmt'), 'w:val') || 'decimal', text: attr(child(l, 'w:lvlText'), 'w:val') || '', start: Number(attr(child(l, 'w:start'), 'w:val') || 1), p: pPrFmt(child(l, 'w:pPr')) }]));
    for (const n of children(root, 'w:num')) nums[attr(n, 'w:numId')] = attr(child(n, 'w:abstractNumId'), 'w:val');
    return { abs, nums };
  }

  async function toHtml(pkg) {
    const styles = parseStyles(await readPart(pkg.zip, 'word/styles.xml'));
    const numbering = parseNumbering(await readPart(pkg.zip, 'word/numbering.xml'));
    const counters = {};
    const media = {};
    for (const part of pkg.parts) {
      media[part.name] = {};
      const rels = await readPart(pkg.zip, `word/_rels/${part.name.split('/').pop()}.rels`);
      for (const m of rels.matchAll(/<Relationship\b[^>]*>/g)) {
        const id = (/\bId="([^"]+)"/.exec(m[0]) || [])[1], target = (/\bTarget="([^"]+)"/.exec(m[0]) || [])[1] || '';
        const ext = (/\.(png|jpe?g|gif|bmp|webp)$/i.exec(target) || [])[1];
        const f = ext && pkg.zip.file(('word/' + target).replace('word//word/', 'word/').replace(/^word\/\.\.\//, ''));
        if (f) media[part.name][id] = `data:image/${ext.toLowerCase().replace('jpg', 'jpeg')};base64,${await f.async('base64')}`;
      }
    }
    const usedFonts = {};
    const runCss = (f) => {
      const css = [`font-size:${f.va ? f.size * 0.65 : f.size}pt`];
      if (f.font) css.push(`font-family:${fontCss(f.font)}`);
      if (f.b) css.push('font-weight:bold'); if (f.i) css.push('font-style:italic');
      if (f.u || f.s) css.push(`text-decoration:${[f.u ? 'underline' : '', f.s ? 'line-through' : ''].join(' ').trim()}`);
      if (f.color) css.push(`color:${f.color}`); if (f.caps) css.push('text-transform:uppercase');
      if (f.hl) css.push(`background:${HL[f.hl] || '#ff0'}`); if (f.va) css.push(`vertical-align:${f.va === 'superscript' ? 'super' : 'sub'}`);
      return css.join(';').replace(/"/g, "'");
    };
    const image = (node, rels) => {
      let out = '';
      for (const blip of all(node, 'a:blip')) {
        const src = rels[attr(blip, 'r:embed')];
        const ext = all(node, 'wp:extent')[0];
        if (src) out += `<img src="${src}" style="max-width:100%;${ext ? `width:${(Number(attr(ext, 'cx')) / 360000).toFixed(2)}cm;` : ''}height:auto;vertical-align:bottom">`;
      }
      for (const im of all(node, 'v:imagedata')) { const src = rels[attr(im, 'r:id')]; const w = /width:([\d.]+)pt/.exec(attr(all(node, 'v:shape')[0], 'style') || ''); if (src) out += `<img src="${src}" style="max-width:100%;${w ? `width:${w[1]}pt;` : ''}vertical-align:bottom">`; }
      return out;
    };
    const para = (p, rels, cell) => {
      const pf = paraFmt(p, styles, cell && cell.p);
      let label = '';
      if (pf.num && pf.num.id && pf.num.id !== '0') {
        const lv = (numbering.abs[numbering.nums[pf.num.id]] || {})[pf.num.lvl];
        if (lv) {
          const c = counters[pf.num.id] || (counters[pf.num.id] = []);
          c[pf.num.lvl] = (c[pf.num.lvl] == null ? lv.start - 1 : c[pf.num.lvl]) + 1; c.length = pf.num.lvl + 1;
          label = lv.fmt === 'bullet' ? '•' : lv.text.replace(/%(\d)/g, (_m, d) => { const l = (numbering.abs[numbering.nums[pf.num.id]] || {})[d - 1] || lv; return numFmt(c[d - 1] == null ? l.start : c[d - 1], l.fmt); });
          if (pf.left == null) pf.left = lv.p.left; if (pf.first == null) pf.first = lv.p.first;
        }
      }
      let inner = '', boxes = '';
      const walk = (n) => {
        for (const k of n.kids || []) {
          if (k.n === 'w:r') {
            const f = runFmt(child(k, 'w:rPr'), p, styles);
            if (f.font) usedFonts[f.font] = 1;
            let t = '';
            for (const c of k.kids) {
              if (c.n === 'w:t') t += escH(XML.textOf(c)); else if (c.n === 'w:tab') t += '<span style="display:inline-block;min-width:1.1cm"> </span>';
              else if (c.n === 'w:br') t += attr(c, 'w:type') === 'page' ? '<span style="display:block;break-after:page"></span>' : '<br>';
              else if (c.n === 'w:sym') t += SYM[String(attr(c, 'w:char') || '').toUpperCase()] || '•'; else if (c.n === 'w:noBreakHyphen') t += '-';
              else if (['w:drawing', 'w:pict', 'w:object', 'mc:AlternateContent'].includes(c.n)) { t += image(c, rels); for (const b of all(c, 'w:txbxContent')) boxes += `<div style="border:0.5pt solid #888;padding:3pt 5pt;margin:3pt 0">${flow(b, rels)}</div>`; }
            }
            if (t) inner += `<span style="${runCss(f)}">${t}</span>`;
          } else if (k.kids && !['w:pPr', 'w:p', 'w:tbl'].includes(k.n)) walk(k);
        }
      };
      walk(p);
      const css = [`margin:${pf.before || 0}pt ${pf.right || 0}pt ${pf.after || 0}pt ${pf.left || 0}pt`, `text-align:${{ center: 'center', right: 'right', end: 'right', both: 'justify' }[pf.jc] || 'left'}`, `line-height:${pf.line || 1.17}`];
      if (pf.first) css.push(`text-indent:${pf.first}pt`);
      if (pf.pageBreak && !cell) css.push('break-before:page');
      const base = runFmt(child(child(p, 'w:pPr'), 'w:rPr'), p, styles);
      if (label) inner = `<span style="${runCss(base)};display:inline-block;min-width:${Math.max(12, Math.abs(pf.first || 14))}pt;text-indent:0">${escH(label)}</span>` + inner;
      return `<p style="${css.join(';')}">${inner || `<span style="font-size:${base.size}pt">&nbsp;</span>`}</p>${boxes}`;
    };
    const borderCss = (b, side) => { const x = child(b, 'w:' + side); if (!x) return null; const v = attr(x, 'w:val'); if (v === 'nil' || v === 'none') return 'none'; const c = attr(x, 'w:color'); return `${Math.max(0.5, Number(attr(x, 'w:sz') || 4) / 8)}pt ${v === 'dotted' ? 'dotted' : v === 'dashed' ? 'dashed' : v === 'double' ? 'double' : 'solid'} ${c && /^[0-9a-f]{6}$/i.test(c) ? '#' + c : '#000'}`; };
    const table = (tbl, rels) => {
      const pr = child(tbl, 'w:tblPr');
      let bs = child(pr, 'w:tblBorders');
      if (!bs) for (const s of chain(styles, attr(child(pr, 'w:tblStyle'), 'w:val'))) if (s.tbl && child(s.tbl, 'w:tblBorders')) bs = child(s.tbl, 'w:tblBorders');
      const inCell = { p: Object.assign({}, ...chain(styles, attr(child(pr, 'w:tblStyle'), 'w:val')).map((s) => s.p)) };
      const grid = children(child(tbl, 'w:tblGrid'), 'w:gridCol').map((g) => Number(attr(g, 'w:w')) || 0);
      const total = grid.reduce((a, b) => a + b, 0);
      const rows = rowsOf(tbl).map((tr) => { let c = 0; const lead = Number(attr(child(child(tr, 'w:trPr'), 'w:gridBefore'), 'w:val')) || 0; c = lead; return { tr, lead, cells: cellsOf(tr).map((tc) => { const tp = child(tc, 'w:tcPr'); const span = Number(attr(child(tp, 'w:gridSpan'), 'w:val')) || 1; const vm = child(tp, 'w:vMerge'); const o = { tc, tp, span, col: c, vm: vm ? (attr(vm, 'w:val') === 'restart' ? 'start' : 'cont') : '' }; c += span; return o; }) }; });
      const html = rows.map((r, ri) => {
        const cells = r.cells.map((c) => {
          if (c.vm === 'cont') return '';
          let rs = 1;
          if (c.vm === 'start') while (rows[ri + rs] && rows[ri + rs].cells.some((x) => x.col === c.col && x.vm === 'cont')) rs++;
          const own = child(c.tp, 'w:tcBorders');
          const side = (s, outer, inner) => (own && borderCss(own, s)) || (bs && borderCss(bs, outer ? s : inner)) || 'none';
          const last = c.col + c.span >= (grid.length || r.cells.length);
          const css = [`border-top:${side('top', ri === 0, 'insideH')}`, `border-bottom:${side('bottom', ri + rs >= rows.length, 'insideH')}`, `border-left:${side('left', c.col === 0, 'insideV')}`, `border-right:${side('right', last, 'insideV')}`, 'padding:1pt 5pt', `vertical-align:${{ center: 'middle', bottom: 'bottom' }[attr(child(c.tp, 'w:vAlign'), 'w:val')] || 'top'}`, 'overflow-wrap:anywhere'];
          const fill = attr(child(c.tp, 'w:shd'), 'w:fill'); if (fill && /^[0-9a-f]{6}$/i.test(fill)) css.push(`background:#${fill}`);
          return `<td${c.span > 1 ? ` colspan="${c.span}"` : ''}${rs > 1 ? ` rowspan="${rs}"` : ''} style="${css.join(';')}">${flow(c.tc, rels, inCell)}</td>`;
        }).join('');
        const hgt = attr(child(child(r.tr, 'w:trPr'), 'w:trHeight'), 'w:val');
        return `<tr${hgt ? ` style="height:${Number(hgt) / 20}pt"` : ''}>${r.lead ? `<td colspan="${r.lead}"></td>` : ''}${cells}</tr>`;
      }).join('');
      const jc = attr(child(pr, 'w:jc'), 'w:val');
      return `<table style="border-collapse:collapse;${total ? `width:${Math.min(total / 20, 760)}pt;max-width:100%;table-layout:fixed;` : 'width:100%;'}${jc === 'center' ? 'margin:0 auto;' : ''}">${total ? `<colgroup>${grid.map((g) => `<col style="width:${((g * 100) / total).toFixed(2)}%">`).join('')}</colgroup>` : ''}${html}</table>`;
    };
    function flow(node, rels, cell) { let s = ''; for (const k of node.kids || []) { if (k.n === 'w:p') s += para(k, rels, cell); else if (k.n === 'w:tbl') s += table(k, rels); else if (k.kids && !['w:sectPr', 'w:tcPr', 'w:sdtPr'].includes(k.n)) s += flow(k, rels, cell); } return s; }

    const docPart = pkg.parts.find((p) => p.name === 'word/document.xml');
    const sect = all(docPart.tree, 'w:sectPr').pop();
    const sz = child(sect, 'w:pgSz'), mar = child(sect, 'w:pgMar');
    const w = Number(attr(sz, 'w:w')) || 11906, ht = Number(attr(sz, 'w:h')) || 16838;
    const mm = (k) => `${((Math.abs(Number(attr(mar, 'w:' + k))) || 1134) / 567).toFixed(2)}cm`;
    const visible = (p) => p && (paraTextAll(p.tree).trim() || all(p.tree, 'w:drawing').length || all(p.tree, 'w:pict').length);
    // nagłówek i stopka: pierwsze niepuste, wskazane w sekcji (na początku i na końcu dokumentu)
    const headers = pkg.parts.filter((p) => /header/.test(p.name)).filter(visible), footers = pkg.parts.filter((p) => /footer/.test(p.name)).filter(visible);
    const body = [headers[0] ? `<div class="own-head" style="margin-bottom:10pt">${flow(headers[0].tree, media[headers[0].name])}</div>` : '', flow(docPart.tree, media[docPart.name]), footers[0] ? `<div class="own-foot" style="margin-top:14pt">${flow(footers[0].tree, media[footers[0].name])}</div>` : ''].join('');
    const font = styles.r.font || (styles.def && styles.map[styles.def] && styles.map[styles.def].r.font) || Object.keys(usedFonts)[0] || 'Times New Roman';
    const page = { w: w / 567, h: ht / 567, margin: ['top', 'right', 'bottom', 'left'].map(mm).join(' ') };
    return { body, page, landscape: w > ht, fontCss: fontCss(font) };
  }
  const paraTextAll = (tree) => all(tree, 'w:p').map(paraText).join('\n');

  function htmlPage(r, title) {
    return `<!DOCTYPE html><html lang="pl"><head><meta charset="UTF-8"><title>${escH(title || 'Dokument')}</title><style>
  @page { size: ${r.page.w.toFixed(2)}cm ${r.page.h.toFixed(2)}cm; margin: ${r.page.margin}; }
  html, body { margin: 0; padding: 0; background: #fff; }
  body { font-family: ${r.fontCss}; color: #000; -webkit-print-color-adjust: exact; }
  p { orphans: 2; widows: 2; } tr { break-inside: avoid; }
  </style></head><body>${r.body}</body></html>`;
  }

  // ───────────── budowanie .docx z prostego układu (skany, .doc, .odt, .rtf, .txt) ─────────────
  // bloki: { k:'p', text, align, bold, size, before } oraz { k:'t', widths:[…], rows:[[{ text|blocks, span, vm:'start'|'cont', bold, align }]] }
  function buildParaXml(b, f) {
    const size = Math.round((b.size || f.size) * 2);
    const rPr = `<w:rPr>${b.bold ? '<w:b/><w:bCs/>' : ''}<w:sz w:val="${size}"/><w:szCs w:val="${size}"/></w:rPr>`;
    return `<w:p><w:pPr><w:spacing w:before="${Math.round((b.before || 0) * 20)}" w:after="${b.after != null ? b.after * 20 : f.after * 20}"/>${b.left ? `<w:ind w:left="${Math.round(b.left * 20)}"/>` : ''}<w:jc w:val="${b.align || 'left'}"/>${rPr}</w:pPr>${b.text ? `<w:r>${rPr}${XML.serialize({ n: '#root', open: '', close: '', kids: textNodes(b.text) })}</w:r>` : ''}</w:p>`;
  }
  function buildBlocks(blocks, f, usable) {
    return blocks.map((b) => {
      if (b.k === 'p') return buildParaXml(b, f);
      if (b.k === 'break') return '<w:p><w:r><w:br w:type="page"/></w:r></w:p>';
      const cols = Math.max(...b.rows.map((r) => r.reduce((s, c) => s + (c.span || 1), 0)));
      const w0 = b.widths && b.widths.length === cols ? b.widths : guessWidths(b.rows, cols);
      const total = w0.reduce((a, c) => a + c, 0) || 1;
      const widths = w0.map((x) => Math.max(200, Math.floor((usable * (b.width || 1) * x) / total)));
      const line = b.borders === false ? 'none' : 'single';
      const border = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map((k) => `<w:${k} w:val="${line}" w:sz="4" w:space="0" w:color="000000"/>`).join('');
      const rows = b.rows.map((r) => {
        let c = 0;
        return `<w:tr><w:trPr><w:cantSplit/></w:trPr>${r.map((cell) => {
          const span = cell.span || 1; const w = widths.slice(c, c + span).reduce((a, x) => a + x, 0); c += span;
          const inner = cell.blocks && cell.blocks.length ? cell.blocks : String(cell.text || '').split('\n').map((text) => ({ k: 'p', text, bold: cell.bold, align: cell.align }));
          return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${cell.vm ? `<w:vMerge${cell.vm === 'start' ? ' w:val="restart"' : ''}/>` : ''}</w:tcPr>${buildBlocks(inner.map((x) => ({ ...x, after: 0 })), { ...f, after: 0 }, w)}${inner.length && inner[inner.length - 1].k === 't' ? '<w:p/>' : ''}</w:tc>`;
        }).join('')}</w:tr>`;
      }).join('');
      return `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((a, x) => a + x, 0)}" w:type="dxa"/><w:tblBorders>${border}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map((x) => `<w:gridCol w:w="${x}"/>`).join('')}</w:tblGrid>${rows}</w:tbl><w:p><w:pPr><w:spacing w:before="0" w:after="0"/></w:pPr></w:p>`;
    }).join('');
  }

  // gdy plik nie podaje szerokości kolumn: według długości treści (kolumna „Lp.” wąska, opisy szerokie)
  function guessWidths(rows, cols) {
    const max = Array(cols).fill(0);
    for (const r of rows) { let c = 0; for (const cell of r) { const span = cell.span || 1; const t = cell.blocks ? cell.blocks.map((x) => x.text || '').join(' ') : cell.text || ''; if (span === 1) max[c] = Math.max(max[c], t.length); c += span; } }
    return max.map((n) => Math.max(4, Math.min(60, n)) ** 0.55);
  }

  // Paczka .docx z gotowej treści <w:body>.
  async function packDocx(body, f, meta = {}) {
    const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
    const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <w:document ${NS}><w:body>${body}</w:body></w:document>`;
    const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${XML.encode(f.font)}" w:hAnsi="${XML.encode(f.font)}" w:cs="${XML.encode(f.font)}" w:eastAsia="${XML.encode(f.font)}"/><w:sz w:val="${f.size * 2}"/><w:szCs w:val="${f.size * 2}"/><w:lang w:val="pl-PL" w:eastAsia="pl-PL"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normalny"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>`;
    const settings = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <w:settings ${NS}><w:defaultTabStop w:val="708"/><w:autoHyphenation w:val="0"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`;
    const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${XML.encode(meta.title || 'Dokument')}</dc:title><dc:creator>${XML.encode(meta.author || '')}</dc:creator><dc:language>pl-PL</dc:language><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`;

    const zip = new JSZip();
    zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/><Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>`);
    zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>`);
    zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
  <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/></Relationships>`);
    zip.file('word/document.xml', document);
    zip.file('word/styles.xml', styles);
    zip.file('word/settings.xml', settings);
    zip.file('docProps/core.xml', core);
    return zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
  }

  async function build(blocks, { font = 'Times New Roman', size = 11, landscape = false, marginCm = 2 } = {}) {
    const W = landscape ? 16838 : 11906, H = landscape ? 11906 : 16838, m = Math.round(marginCm * 567);
    const body = buildBlocks(blocks, { size, after: 4 }, W - 2 * m);
    return packDocx(`${body}<w:sectPr><w:pgSz w:w="${W}" w:h="${H}"${landscape ? ' w:orient="landscape"' : ''}/><w:pgMar w:top="${m}" w:right="${m}" w:bottom="${m}" w:left="${m}" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>`, { font, size }, {});
  }

  return { load, save, index, structure, images, units, paraText, replaceRange, textNodes, rowsOf, cellsOf, toHtml, htmlPage, build, blocksOf, BOX_OFF, BOX_ON };
});
