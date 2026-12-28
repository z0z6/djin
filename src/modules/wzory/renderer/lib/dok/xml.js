'use strict';
// Mały, bezstratny parser XML (bez zależności): surowe znaczniki zostają nietknięte, więc dokument Worda
// po zmianie kilku tekstów zapisuje się dokładnie tak, jak wyglądał wcześniej.
// Węzeł elementu: { n: 'w:p', open: '<w:p …>', kids: [], close: '</w:p>', self: false }; tekst: { t: '…' } (z encjami).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DOK = Object.assign(root.DOK || {}, { xml: factory() });
})(typeof self !== 'undefined' ? self : this, function () {
  const decode = (s) => String(s)
    .replace(/&#x([0-9a-f]+);/gi, (_m, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_m, d) => String.fromCodePoint(Number(d)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
  // znaki sterujące są niedozwolone w XML 1.0 – Word odmówiłby otwarcia pliku
  const encode = (s) => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function parse(text) {
    const root = { n: '#root', open: '', kids: [], close: '', self: false };
    const stack = [root];
    const re = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<!DOCTYPE[^>]*>|<\/([^\s>]+)\s*>|<([^\s>/]+)(?:"[^"]*"|'[^']*'|[^"'>])*>|[^<]+/g;
    let m;
    while ((m = re.exec(text))) {
      const top = stack[stack.length - 1];
      if (m[1]) { if (stack.length > 1) { top.close = m[0]; stack.pop(); } } else if (m[2]) {
        const self = m[0].endsWith('/>');
        const node = { n: m[2], open: m[0], kids: [], close: '', self };
        top.kids.push(node);
        if (!self) stack.push(node);
      } else if (/^<!\[CDATA\[/.test(m[0])) top.kids.push({ t: encode(m[0].slice(9, -3)) });
      else if (m[0][0] === '<') top.kids.push({ raw: m[0] });
      else top.kids.push({ t: m[0] });
    }
    return root;
  }

  function serialize(node) {
    const out = [];
    const walk = (x) => {
      if (x.t != null) { out.push(x.t); return; }
      if (x.raw != null) { out.push(x.raw); return; }
      if (x.self && !x.kids.length) { out.push(x.open); return; }
      out.push(x.self ? x.open.replace(/\s*\/>$/, '>') : x.open);
      for (const k of x.kids) walk(k);
      out.push(x.close || (x.n === '#root' ? '' : `</${x.n}>`));
    };
    walk(node);
    return out.join('');
  }

  const el = (n, attrs = '', kids = []) => ({ n, open: `<${n}${attrs ? ' ' + attrs : ''}>`, kids, close: `</${n}>`, self: false });
  const child = (node, name) => (node && node.kids ? node.kids.find((k) => k.n === name) : undefined);
  const children = (node, name) => (node && node.kids ? node.kids.filter((k) => k.n === name) : []);
  function attr(node, name) {
    if (!node || !node.open) return null;
    const m = new RegExp(`\\s${name.replace(/[.:]/g, '\\$&')}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(node.open);
    return m ? decode(m[1] != null ? m[1] : m[2]) : null;
  }
  const textOf = (node) => (node.t != null ? decode(node.t) : (node.kids || []).map(textOf).join(''));
  // wszystkie elementy o danej nazwie (w kolejności dokumentu)
  function all(node, name, out = []) {
    for (const k of node.kids || []) { if (k.n === name) out.push(k); if (k.kids) all(k, name, out); }
    return out;
  }
  const clone = (node) => JSON.parse(JSON.stringify(node));

  return { parse, serialize, el, child, children, attr, textOf, all, clone, decode, encode };
});
