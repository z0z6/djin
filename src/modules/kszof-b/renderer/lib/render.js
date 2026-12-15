/* KSzOF-B – zamiana modelu dokumentu (ocena.buildModel) na plik DOCX oraz HTML (podgląd i druk do PDF). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('jszip'));
  else (root.KS = root.KS || {}).render = factory(root.JSZip);
})(typeof self !== 'undefined' ? self : this, function (JSZip) {
'use strict';

const FONT_FALLBACK = {
  'Times New Roman': "'Times New Roman', 'Liberation Serif', Tinos, 'Nimbus Roman', serif",
  Cambria: "Cambria, Caladea, 'Times New Roman', 'Liberation Serif', serif",
  Calibri: "Calibri, Carlito, 'Segoe UI', 'Liberation Sans', Arial, sans-serif",
  Arial: "Arial, 'Liberation Sans', Helvetica, sans-serif"
};

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const cm = (v) => Math.round(v * 567); // twipy

// Wspólne parametry akapitu zależne od rodzaju (w punktach).
function paraStyle(b, f) {
  const base = { size: f.size, before: 0, after: 0, line: 1, indentFirst: 0, left: 0, hanging: 0, keepNext: false };
  switch (b.kind) {
    case 'meta': return { ...base, after: b.spaceAfter || 0 };
    case 'title': return { ...base, size: f.size + 2, before: 12, after: 2, keepNext: true };
    case 'subtitle': return { ...base, size: f.size - 1, after: 16, keepNext: true };
    case 'subheading': return { ...base, before: 8, after: 2, keepNext: true };
    case 'note': return { ...base, size: f.size - 2, before: 2, after: 6, line: 1.1 };
    case 'teamrow': return { ...base, before: 10, line: 1.15, tab: 9 };
    case 'field': return { ...base, after: 3, line: 1.15 };
    case 'heading': return { ...base, before: 14, after: 4, keepNext: true };
    case 'body': return { ...base, after: 4, line: f.lineSpacing, indentFirst: f.indent ? 1.25 : 0 };
    case 'bullet': return { ...base, after: 2, line: f.lineSpacing, left: 1.25, hanging: 0.6 };
    case 'sign': return { ...base, before: b.first ? 44 : 0, left: 8.5, keepNext: true };
    case 'footnote': return { ...base, size: f.size - 2, before: b.first ? 28 : 0 };
    default: return base;
  }
}

// ───────────────────────────── wykres profilu (wspólny układ) ─────────────────────────────
// { kind:'chart', max:5, steps:4, rows:[{ label, value, prev, display, delta }] } → siatka: etykieta | 20 komórek słupka | średnia | zmiana
// Tabela do tylu wierszy nie jest dzielona między strony (cała przechodzi na następną) – w DOCX i PDF jednakowo
const KEEP_ROWS = 40;
const CHART = { label: 34, bar: 44, value: 9, delta: 13, dark: '4D4D4D', light: 'A6A6A6', empty: 'F2F2F2', head: 'E7ECF2', line: '808080' };
function chartGrid(b) {
  const max = b.max || 5, per = b.steps || 4, n = max * per;
  const hasDelta = b.rows.some((r) => r.delta !== undefined && r.delta !== null && r.delta !== '');
  const cols = [CHART.label, ...Array.from({ length: n }, () => CHART.bar / n), CHART.value + (hasDelta ? 0 : CHART.delta)];
  if (hasDelta) cols.push(CHART.delta);
  const fill = (r, i) => {
    const cur = Math.round((r.value || 0) * per), prev = r.prev == null ? null : Math.round(r.prev * per);
    if (prev == null) return i < cur ? CHART.dark : CHART.empty;
    if (i < Math.min(cur, prev)) return CHART.dark;
    if (i < cur) return CHART.light; // przyrost od poprzedniego terminu
    return CHART.empty;
  };
  return { n, per, max, cols, hasDelta, fill };
}

// ───────────────────────────── DOCX ─────────────────────────────

function runXml(r, st, font) {
  const sz = Math.round(st.size * 2);
  const props = `<w:rPr><w:rFonts w:ascii="${esc(font)}" w:hAnsi="${esc(font)}" w:cs="${esc(font)}" w:eastAsia="${esc(font)}"/>${r.bold ? '<w:b/><w:bCs/>' : ''}${r.italic ? '<w:i/><w:iCs/>' : ''}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/><w:lang w:val="pl-PL"/></w:rPr>`;
  return `<w:r>${props}<w:t xml:space="preserve">${esc(r.text)}</w:t></w:r>`;
}

function paraXml(b, f) {
  const st = paraStyle(b, f);
  if (b.keepNext) st.keepNext = true;
  const ind = [];
  if (st.left) ind.push(`w:left="${cm(st.left)}"`);
  if (st.hanging) ind.push(`w:hanging="${cm(st.hanging)}"`);
  if (st.indentFirst) ind.push(`w:firstLine="${cm(st.indentFirst)}"`);
  const tabs = st.tab ? `<w:tabs><w:tab w:val="left" w:pos="${cm(st.tab)}"/></w:tabs>` : '';
  const pPr = `<w:pPr>${b.pageBreak ? '<w:pageBreakBefore/>' : ''}${tabs}${st.keepNext ? '<w:keepNext/><w:keepLines/>' : ''}<w:spacing w:before="${Math.round(st.before * 20)}" w:after="${Math.round(st.after * 20)}" w:line="${Math.round(st.line * 240)}" w:lineRule="auto"/>${ind.length ? `<w:ind ${ind.join(' ')}/>` : ''}<w:jc w:val="${b.align || 'left'}"/></w:pPr>`;
  let runs = b.runs.map((r) => (r.text.startsWith('\t') ? '<w:r><w:tab/></w:r>' + runXml({ ...r, text: r.text.slice(1) }, st, f.font) : runXml(r, st, f.font))).join('');
  if (b.kind === 'bullet') runs = runXml({ text: '–' }, st, f.font) + '<w:r><w:tab/></w:r>' + runs;
  return `<w:p>${pPr}${runs}</w:p>`;
}

// Tabela: { kind:'table', rows:[[…]], widths:[%], header, lastBold }
function tableXml(b, f, pageTw) {
  const total = pageTw;
  const widths = (b.widths || b.rows[0].map(() => 100 / b.rows[0].length)).map((w) => Math.round((w / 100) * total));
  const sz = Math.round((f.size - 2) * 2);
  const border = '<w:top w:val="single" w:sz="4" w:color="808080"/><w:left w:val="single" w:sz="4" w:color="808080"/><w:bottom w:val="single" w:sz="4" w:color="808080"/><w:right w:val="single" w:sz="4" w:color="808080"/><w:insideH w:val="single" w:sz="4" w:color="808080"/><w:insideV w:val="single" w:sz="4" w:color="808080"/>';
  const keepAll = b.rows.length <= KEEP_ROWS; // ten sam próg co w HTML – DOCX i PDF łamią strony tak samo
  const rows = b.rows.map((r, ri) => {
    const head = b.header && ri === 0;
    const bold = head || (b.lastBold && ri === b.rows.length - 1);
    const cells = r.map((c, ci) => `<w:tc><w:tcPr><w:tcW w:w="${widths[ci]}" w:type="dxa"/>${head ? '<w:shd w:val="clear" w:color="auto" w:fill="E7ECF2"/>' : ''}<w:vAlign w:val="center"/></w:tcPr><w:p><w:pPr>${ri < b.rows.length - 1 && (keepAll || ri < 2) ? '<w:keepNext/>' : ''}<w:spacing w:before="20" w:after="20" w:line="240" w:lineRule="auto"/><w:jc w:val="${ci === 0 ? 'left' : 'center'}"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="${esc(f.font)}" w:hAnsi="${esc(f.font)}" w:cs="${esc(f.font)}"/>${bold ? '<w:b/>' : ''}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr><w:t xml:space="preserve">${esc(c)}</w:t></w:r></w:p></w:tc>`).join('');
    return `<w:tr>${head ? '<w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>' : '<w:trPr><w:cantSplit/></w:trPr>'}${cells}</w:tr>`;
  }).join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/><w:tblBorders>${border}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows}</w:tbl><w:p><w:pPr><w:spacing w:after="60"/></w:pPr></w:p>`;
}

function chartXml(b, f, pageTw) {
  const g = chartGrid(b);
  const total = pageTw;
  const widths = g.cols.map((w) => Math.round((w / 100) * total));
  const sz = Math.round((f.size - 2) * 2);
  const run = (t, bold) => `<w:r><w:rPr><w:rFonts w:ascii="${esc(f.font)}" w:hAnsi="${esc(f.font)}" w:cs="${esc(f.font)}"/>${bold ? '<w:b/>' : ''}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr><w:t xml:space="preserve">${esc(t)}</w:t></w:r>`;
  const p = (t, jc, bold) => `<w:p><w:pPr><w:keepNext/><w:spacing w:before="20" w:after="20" w:line="240" w:lineRule="auto"/><w:jc w:val="${jc}"/></w:pPr>${t ? run(t, bold) : ''}</w:p>`;
  // Krawędzie wewnątrz słupka: linia w kolorze wypełnienia – bez białych szczelin między komórkami (Word, LibreOffice, podgląd)
  const bd = (sides, fill) => `<w:tcBorders>${['top', 'left', 'bottom', 'right'].map((k) => (sides[k] ? `<w:${k} w:val="single" w:sz="4" w:color="${CHART.line}"/>` : fill ? `<w:${k} w:val="single" w:sz="2" w:color="${fill}"/>` : `<w:${k} w:val="nil"/>`)).join('')}</w:tcBorders>`;
  const tc = (w, span, inner, { fill, sides = { top: 1, left: 1, bottom: 1, right: 1 } } = {}) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${span > 1 ? `<w:gridSpan w:val="${span}"/>` : ''}${bd(sides, fill)}${fill ? `<w:shd w:val="clear" w:color="auto" w:fill="${fill}"/>` : ''}<w:vAlign w:val="center"/></w:tcPr>${inner}</w:tc>`;
  const barW = widths.slice(1, 1 + g.n);
  const head = [tc(widths[0], 1, p('Obszar', 'left', true), { fill: CHART.head }),
    ...Array.from({ length: g.max }, (_, k) => tc(barW.slice(k * g.per, (k + 1) * g.per).reduce((a, x) => a + x, 0), g.per, p(String(k + 1), 'right', true), { fill: CHART.head })),
    tc(widths[1 + g.n], 1, p(b.valueLabel || 'Średnia', 'center', true), { fill: CHART.head }),
    ...(g.hasDelta ? [tc(widths[2 + g.n], 1, p(b.deltaLabel || 'Zmiana', 'center', true), { fill: CHART.head })] : [])];
  const rows = b.rows.map((r) => {
    const bars = Array.from({ length: g.n }, (_, i) => tc(barW[i], 1, '<w:p><w:pPr><w:keepNext/><w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:p>', { fill: g.fill(r, i), sides: { top: 1, bottom: 1, left: i === 0, right: i === g.n - 1 || (i + 1) % g.per === 0 } }));
    return `<w:tr><w:trPr><w:cantSplit/><w:trHeight w:val="340"/></w:trPr>${tc(widths[0], 1, p(r.label, 'left'))}${bars.join('')}${tc(widths[1 + g.n], 1, p(r.display, 'center', true))}${g.hasDelta ? tc(widths[2 + g.n], 1, p(r.delta || '', 'center')) : ''}</w:tr>`;
  });
  return `<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/><w:tblLayout w:type="fixed"/><w:tblCellMar><w:left w:w="60" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid><w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr>${head.join('')}</w:tr>${rows.join('')}</w:tbl><w:p><w:pPr><w:spacing w:after="60"/></w:pPr></w:p>`;
}

async function renderDocx(model, meta = {}) {
  const f = model.format;
  const m = cm(f.marginCm);
  const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const document = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document ${NS}><w:body>${model.blocks.map((b) => (b.kind === 'table' ? tableXml(b, f, 11906 - 2 * m) : b.kind === 'chart' ? chartXml(b, f, 11906 - 2 * m) : paraXml(b, f))).join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="${m}" w:right="${m}" w:bottom="${m}" w:left="${m}" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>`;
  const styles = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="${esc(f.font)}" w:hAnsi="${esc(f.font)}" w:cs="${esc(f.font)}" w:eastAsia="${esc(f.font)}"/><w:sz w:val="${f.size * 2}"/><w:szCs w:val="${f.size * 2}"/><w:lang w:val="pl-PL" w:eastAsia="pl-PL"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normalny"><w:name w:val="Normal"/><w:qFormat/></w:style></w:styles>`;
  const settings = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings ${NS}><w:defaultTabStop w:val="708"/><w:autoHyphenation w:val="0"/><w:compat><w:compatSetting w:name="compatibilityMode" w:uri="http://schemas.microsoft.com/office/word" w:val="15"/></w:compat></w:settings>`;
  const now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const core = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"><dc:title>${esc(meta.title || 'Ocena funkcjonowania ucznia')}</dc:title><dc:creator>${esc(meta.author || '')}</dc:creator><dc:language>pl-PL</dc:language><dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified></cp:coreProperties>`;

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
  return zip.generateAsync({ type: meta.type || (typeof Buffer !== 'undefined' ? 'nodebuffer' : 'uint8array'), compression: 'DEFLATE' });
}

// ───────────────────────────── HTML (PDF) ─────────────────────────────

function tableHtml(b, f) {
  const widths = b.widths || b.rows[0].map(() => 100 / b.rows[0].length);
  const rows = b.rows.map((r, ri) => {
    const head = b.header && ri === 0;
    const bold = head || (b.lastBold && ri === b.rows.length - 1);
    return `<tr>${r.map((c, ci) => `<${head ? 'th' : 'td'} style="width:${widths[ci]}%;text-align:${ci === 0 ? 'left' : 'center'};${bold ? 'font-weight:bold;' : ''}${head ? 'background:#e7ecf2;' : ''}">${esc(c)}</${head ? 'th' : 'td'}>`).join('')}</tr>`;
  }).join('');
  return `<table class="k-table" style="${b.rows.length <= KEEP_ROWS ? 'break-inside:avoid;' : ''}width:100%;border-collapse:collapse;font-size:${f.size - 2}pt;margin:4pt 0 6pt;table-layout:fixed">${rows}</table>`;
}

function chartHtml(b, f) {
  const g = chartGrid(b);
  const B = `0.6pt solid #${CHART.line}`;
  const td = (inner, { w, span = 1, fill, align = 'center', bold, sides = { top: 1, left: 1, bottom: 1, right: 1 }, th } = {}) => {
    const tag = th ? 'th' : 'td';
    const css = [`width:${w}%`, `text-align:${align}`, bold ? 'font-weight:bold' : 'font-weight:normal', fill ? `background:#${fill}` : '',
      ...['top', 'left', 'bottom', 'right'].map((k) => `border-${k}:${sides[k] ? B : 'none'}`)].filter(Boolean).join(';');
    return `<${tag}${span > 1 ? ` colspan="${span}"` : ''} style="${css}">${inner}</${tag}>`;
  };
  const barW = g.cols[1];
  const head = `<tr>${td('Obszar', { w: g.cols[0], fill: CHART.head, align: 'left', bold: 1, th: 1 })}${Array.from({ length: g.max }, (_, k) => td(String(k + 1), { w: barW * g.per, span: g.per, fill: CHART.head, align: 'right', bold: 1, th: 1 })).join('')}${td(esc(b.valueLabel || 'Średnia'), { w: g.cols[1 + g.n], fill: CHART.head, bold: 1, th: 1 })}${g.hasDelta ? td(esc(b.deltaLabel || 'Zmiana'), { w: g.cols[2 + g.n], fill: CHART.head, bold: 1, th: 1 }) : ''}</tr>`;
  const rows = b.rows.map((r) => `<tr style="height:17pt">${td(esc(r.label), { w: g.cols[0], align: 'left' })}${Array.from({ length: g.n }, (_, i) => td('', { w: barW, fill: g.fill(r, i), sides: { top: 1, bottom: 1, left: i === 0, right: i === g.n - 1 || (i + 1) % g.per === 0 } })).join('')}${td(esc(r.display), { w: g.cols[1 + g.n], bold: 1 })}${g.hasDelta ? td(esc(r.delta || ''), { w: g.cols[2 + g.n] }) : ''}</tr>`).join('');
  return `<table class="k-table k-chart" style="break-inside:avoid;width:100%;border-collapse:collapse;font-size:${f.size - 2}pt;margin:4pt 0 6pt;table-layout:fixed">${head}${rows}</table>`;
}

function paraHtml(b, f) {
  if (b.kind === 'table') return tableHtml(b, f);
  if (b.kind === 'chart') return chartHtml(b, f);
  const st = paraStyle(b, f);
  if (b.keepNext) st.keepNext = true;
  const css = [
    `font-size:${st.size}pt`, `margin:${st.before}pt 0 ${st.after}pt ${st.left}cm`, `line-height:${(st.line * 1.15).toFixed(3)}`,
    `text-align:${b.align === 'both' ? 'justify' : b.align || 'left'}`
  ];
  if (st.indentFirst) css.push(`text-indent:${st.indentFirst}cm`);
  if (st.hanging) css.push(`text-indent:-${st.hanging}cm`);
  if (st.keepNext) css.push('break-after:avoid', 'break-inside:avoid');
  if (b.pageBreak) css.push('break-before:page');
  const run = (r) => { let t = esc(r.text.replace(/^\t/, '')); if (r.italic) t = `<i>${t}</i>`; if (r.bold) t = `<b>${t}</b>`; return t; };
  let inner = b.runs.map(run).join('');
  if (b.kind === 'teamrow') inner = b.runs.map((r, i) => (i === 0 ? `<span style="display:inline-block;min-width:${st.tab}cm">${esc(r.text)}</span>` : esc(r.text.replace(/^\t/, '')))).join('');
  if (b.kind === 'bullet') inner = `<span style="display:inline-block;width:${st.hanging}cm;text-indent:0">–</span>` + inner;
  return `<p class="k-${b.kind}" style="${css.join(';')}">${inner}</p>`;
}

function renderHtml(model, { title = 'Ocena funkcjonowania ucznia' } = {}) {
  const f = model.format;
  const font = FONT_FALLBACK[f.font] || `'${f.font}', serif`;
  return `<!DOCTYPE html><html lang="pl"><head><meta charset="UTF-8"><title>${esc(title)}</title><style>
@page { size: A4; margin: ${f.marginCm}cm; }
html, body { margin: 0; padding: 0; background: #fff; }
body { font-family: ${font}; font-size: ${f.size}pt; color: #000; -webkit-print-color-adjust: exact; hyphens: none; }
p { margin: 0; orphans: 2; widows: 2; }
table.k-table td, table.k-table th { border: 0.6pt solid #808080; padding: 1pt 4pt; line-height: 1.15; vertical-align: middle; }
table.k-table tr { break-inside: avoid; }
table.k-chart td, table.k-chart th { padding: 1.5pt 3pt; }
</style></head><body>${model.blocks.map((b) => paraHtml(b, f)).join('\n')}</body></html>`;
}

const renderBody = (model) => model.blocks.map((b) => paraHtml(b, model.format)).join('\n');

return { renderDocx, renderHtml, renderBody, paraStyle, chartGrid, CHART, FONT_FALLBACK, esc };
});
