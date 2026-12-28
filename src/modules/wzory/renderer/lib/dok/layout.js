'use strict';
/* global OCR */
// Układ strony ze skanu, zdjęcia albo PDF-u: słowa z położeniem + obraz → akapity, tabele, kropki do uzupełnienia
// i kratki – w tej samej postaci bloków, co z plików Worda. Wszystko liczone na tym komputerze.
(function () {
  // Uint8Array: 1 = ciemny piksel
  function binarize(canvas, th = 150) {
    const w = canvas.width, h = canvas.height;
    const d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
    const b = new Uint8Array(w * h);
    for (let i = 0, j = 0; j < b.length; i += 4, j++) b[j] = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 < th ? 1 : 0;
    return { b, w, h };
  }

  // Odcinki linii: vertical=false → poziome. Kawałki z sąsiednich rzędów (lekko krzywy skan) łączą się w jeden odcinek.
  function segments({ b, w, h }, vertical, min) {
    const N = vertical ? w : h, L = vertical ? h : w;
    const at = vertical ? (n, l) => b[l * w + n] : (n, l) => b[n * w + l];
    const open = []; const done = [];
    for (let n = 0; n < N; n++) {
      const runs = [];
      let s = -1, last = -1, dark = 0;
      for (let l = 0; l <= L; l++) {
        const v = l < L && at(n, l);
        if (v) { if (s < 0) { s = l; dark = 0; } dark++; last = l; } else if (s >= 0 && (l === L || l - last > 2)) { if (last - s + 1 >= min && dark >= (last - s + 1) * 0.9) runs.push([s, last]); s = -1; }
      }
      for (const [a, z] of runs) {
        const hit = open.filter((o) => n - o.n1 <= 2 && a <= o.b + 8 && z >= o.a - 8);
        if (!hit.length) open.push({ a, b: z, n0: n, n1: n, area: z - a + 1 });
        else { const o = hit[0]; for (const x of hit.slice(1)) { o.a = Math.min(o.a, x.a); o.b = Math.max(o.b, x.b); o.n0 = Math.min(o.n0, x.n0); o.area += x.area; open.splice(open.indexOf(x), 1); } o.a = Math.min(o.a, a); o.b = Math.max(o.b, z); o.n1 = n; o.area += z - a + 1; }
      }
      for (let i = open.length - 1; i >= 0; i--) if (n - open[i].n1 > 2) done.push(...open.splice(i, 1));
    }
    done.push(...open);
    return done.filter((o) => { const len = o.b - o.a + 1; const thick = o.area / len; return thick <= 9 && o.n1 - o.n0 + 1 <= Math.max(10, len * 0.03); })
      .map((o) => ({ a: o.a, b: o.b, p: (o.n0 + o.n1) / 2, t: o.n1 - o.n0 + 1 }));
  }

  // linie kropkowane („......”): co najmniej 8 drobnych plamek w jednym rzędzie, w równych odstępach
  function dotted({ b, w, h }) {
    const seen = new Uint8Array(w * h); const dots = []; const st = [];
    for (let i = 0; i < b.length; i++) {
      if (!b[i] || seen[i]) continue;
      let x0 = w, x1 = 0, y0 = h, y1 = 0, n = 0; st.push(i); seen[i] = 1;
      while (st.length) { const p = st.pop(); const x = p % w, y = (p / w) | 0; n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < b.length && b[q] && !seen[q]) { seen[q] = 1; st.push(q); } }
      const sw = x1 - x0 + 1, sh = y1 - y0 + 1; if (n >= 3 && sw <= 9 && sh <= 9 && sw / sh < 2.6 && sh / sw < 2.2) dots.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2, r: Math.max(sw, sh) });
    }
    dots.sort((a, c) => a.x - c.x); const chains = []; let live = [];
    for (const d of dots) { live = live.filter((q) => d.x - q.x < 24); const c = live.find((q) => d.x - q.x > 1.5 && d.x - q.x < 24 && Math.abs(d.y - q.y) <= 3.5); if (c) { c.x = d.x; c.y = d.y; c.n++; c.b = d.x + d.r / 2; c.sum += d.y; c.r = Math.max(c.r, d.r); } else { const q = { x: d.x, y: d.y, a: d.x - d.r / 2, b: d.x + d.r / 2, n: 1, sum: d.y, r: d.r }; chains.push(q); live.push(q); } }
    return chains.filter((c) => c.n >= 8 && c.b - c.a > 60).map((c) => ({ a: Math.round(c.a), b: Math.round(c.b), p: c.sum / c.n, t: c.r + 2 }));
  }
  function erase(canvas, { H, V, D, boxes }) {
    const c = document.createElement('canvas'); c.width = canvas.width; c.height = canvas.height;
    const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(canvas, 0, 0); ctx.fillStyle = '#fff';
    for (const s of [...H, ...D]) ctx.fillRect(s.a - 1, s.p - s.t / 2 - 2, s.b - s.a + 3, s.t + 4);
    for (const s of V) ctx.fillRect(s.p - s.t / 2 - 2, s.a - 1, s.t + 4, s.b - s.a + 3);
    for (const q of boxes) ctx.fillRect(q.x0 - 2, q.y0 - 2, q.x1 - q.x0 + 4, q.y1 - q.y0 + 4);
    return c;
  }

  // kąt przekrzywienia strony: przy którym wiersze pisma układają się w najostrzejsze pasy
  function skew(canvas) {
    const k = 700 / Math.max(canvas.width, canvas.height); const c = document.createElement('canvas'); c.width = Math.round(canvas.width * k); c.height = Math.round(canvas.height * k);
    const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.imageSmoothingQuality = 'high'; ctx.drawImage(canvas, 0, 0, c.width, c.height);
    const d = ctx.getImageData(0, 0, c.width, c.height).data; const pts = [];
    for (let y = 4; y < c.height - 4; y++) for (let x = 4; x < c.width - 4; x++) if (d[(y * c.width + x) * 4] < 150) pts.push(x, y);
    if (pts.length < 600) return 0;
    const score = (deg) => { const t = Math.tan((deg * Math.PI) / 180); const H = new Float32Array(c.height * 2 + 200); const off = c.height / 2 + 50; for (let i = 0; i < pts.length; i += 2) H[Math.round(pts[i + 1] - pts[i] * t + off)]++; let s = 0; for (let i = 1; i < H.length; i++) s += (H[i] - H[i - 1]) ** 2; return s; };
    let best = 0, bs = score(0) * 1.02;
    for (let a = -12; a <= 12; a += 0.5) { const s = score(a); if (s > bs) { bs = s; best = a; } }
    const mid = best; for (let a = mid - 0.4; a <= mid + 0.41; a += 0.1) { const s = score(a); if (s > bs) { bs = s; best = a; } }
    return best;
  }

  // Zdjęcie kartki na biurku: wykrywa rogi kartki i prostuje perspektywę. Skanów i zrzutów nie zmienia.
  function rectify(src) {
    const k = 500 / Math.max(src.width, src.height); const w = Math.round(src.width * k), h = Math.round(src.height * k);
    const c = document.createElement('canvas'); c.width = w; c.height = h; const ctx = c.getContext('2d', { willReadFrequently: true }); ctx.drawImage(src, 0, 0, w, h);
    const d = ctx.getImageData(0, 0, w, h).data; const g = new Uint8Array(w * h); const hist = new Uint32Array(256);
    for (let i = 0; i < g.length; i++) { g[i] = (d[i * 4] * 299 + d[i * 4 + 1] * 587 + d[i * 4 + 2] * 114) / 1000; hist[g[i]]++; }
    // próg Otsu: kartka / tło
    let sum = 0; for (let i = 0; i < 256; i++) sum += i * hist[i]; let wb = 0, sb = 0, bv = 0, th = 128;
    for (let i = 0; i < 256; i++) { wb += hist[i]; if (!wb || wb === g.length) continue; sb += i * hist[i]; const v = wb * (g.length - wb) * (sb / wb - (sum - sb) / (g.length - wb)) ** 2; if (v > bv) { bv = v; th = i; } }
    // największy jasny obszar
    const lab = new Int32Array(w * h); let bestN = 0, bestL = 0, L = 0; const st = [];
    for (let i = 0; i < g.length; i++) {
      if (lab[i] || g[i] <= th) continue; L++; let n = 0; st.push(i); lab[i] = L;
      while (st.length) { const p = st.pop(); n++; const x = p % w; for (const q of [x ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) if (q >= 0 && q < g.length && !lab[q] && g[q] > th) { lab[q] = L; st.push(q); } }
      if (n > bestN) { bestN = n; bestL = L; }
    }
    if (bestN < w * h * 0.25) return src;
    const ext = [[Infinity], [-Infinity], [-Infinity], [Infinity]]; // LG, PG, PD, LD
    for (let i = 0; i < lab.length; i++) if (lab[i] === bestL) { const x = i % w, y = (i / w) | 0; if (x + y < ext[0][0]) ext[0] = [x + y, x, y]; if (x - y > ext[1][0]) ext[1] = [x - y, x, y]; if (x + y > ext[2][0]) ext[2] = [x + y, x, y]; if (x - y < ext[3][0]) ext[3] = [x - y, x, y]; }
    const q = ext.map((e) => [e[1], e[2]]); const area = Math.abs(q.reduce((a, p, i) => { const n = q[(i + 1) % 4]; return a + p[0] * n[1] - n[0] * p[1]; }, 0)) / 2;
    const dist = (a, z) => Math.hypot(a[0] - z[0], a[1] - z[1]);
    const W = Math.max(dist(q[0], q[1]), dist(q[3], q[2])), H = Math.max(dist(q[0], q[3]), dist(q[1], q[2])); const ratio = Math.max(W, H) / Math.min(W, H);
    if (area < w * h * 0.3 || area > w * h * 0.985 || bestN < area * 0.72 || bestN > area * 1.12 || ratio < 1.15 || ratio > 1.75) return src;
    if (q.every((p, i) => dist(p, [[0, 0], [w - 1, 0], [w - 1, h - 1], [0, h - 1]][i]) < 6)) return src;
    const cx = (q[0][0] + q[1][0] + q[2][0] + q[3][0]) / 4, cy = (q[0][1] + q[1][1] + q[2][1] + q[3][1]) / 4;
    const s = q.map(([x, y]) => [(cx + (x - cx) * 0.99) / k, (cy + (y - cy) * 0.99) / k]); // odrobinę do środka, bez brzegu biurka
    const OW = Math.round((W / k) * (2200 / (Math.max(W, H) / k))), OH = Math.round((H / k) * (2200 / (Math.max(W, H) / k)));
    // homografia prostokąt → czworokąt
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = s; const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3; const den = dx1 * dy2 - dx2 * dy1;
    if (!den) return src;
    const G = (dx3 * dy2 - dx2 * dy3) / den, K = (dx1 * dy3 - dx3 * dy1) / den; const A = x1 - x0 + G * x1, B = x3 - x0 + K * x3, D = y1 - y0 + G * y1, E = y3 - y0 + K * y3;
    const full = document.createElement('canvas'); full.width = src.width; full.height = src.height; const fx = full.getContext('2d', { willReadFrequently: true }); fx.drawImage(src, 0, 0); const sd = fx.getImageData(0, 0, src.width, src.height).data; const sw = src.width, sh = src.height;
    const out = document.createElement('canvas'); out.width = OW; out.height = OH; const ox = out.getContext('2d'); const od = ox.createImageData(OW, OH); const o = od.data;
    for (let y = 0; y < OH; y++) { const v = y / OH; for (let x = 0; x < OW; x++) { const u = x / OW; const z = G * u + K * v + 1; const X = (A * u + B * v + x0) / z, Y = (D * u + E * v + y0) / z; const i = (y * OW + x) * 4; o[i + 3] = 255; if (X < 0 || Y < 0 || X >= sw - 1 || Y >= sh - 1) { o[i] = o[i + 1] = o[i + 2] = 255; continue; } const xi = X | 0, yi = Y | 0, a = X - xi, b = Y - yi, p = (yi * sw + xi) * 4, r = p + sw * 4; for (let t = 0; t < 3; t++) o[i + t] = (sd[p + t] * (1 - a) + sd[p + 4 + t] * a) * (1 - b) + (sd[r + t] * (1 - a) + sd[r + 4 + t] * a) * b; } }
    ox.putImageData(od, 0, 0);
    return out;
  }

  const lineSet = (bin, canvas) => {
    const { w } = bin;
    const H = segments(bin, false, Math.max(60, w * 0.04));
    const V = segments(bin, true, 34).filter((v) => v.b - v.a > 80 || H.some((s) => v.p >= s.a - 10 && v.p <= s.b + 10 && (Math.abs(s.p - v.a) < 10 || Math.abs(s.p - v.b) < 10)));
    return { H, V, boxes: findBoxes(bin, w * 0.0175), D: dotted(binarize(canvas, 200)).filter((d) => !H.some((s) => Math.abs(s.p - d.p) < 6 && s.a < d.b && s.b > d.a)) };
  };

  // Strona → słowa z położeniem, linie i obraz: warstwa tekstowa PDF albo OCR (z prostowaniem i bez linii tabel).
  async function readPage(canvas, onProgress) {
    if (canvas.pdfWords && canvas.pdfWords.reduce((n, o) => n + o.text.length, 0) > 60) { const bin = binarize(canvas); return { source: canvas, canvas, bin, words: canvas.pdfWords, confidence: 99, pdf: true, ...lineSet(bin, canvas) }; }
    const attempt = async (img) => {
      let src = img, pre = OCR.preprocess(src); const a = skew(pre);
      if (Math.abs(a) > 0.15) { src = OCR.rotate(img, -a); pre = OCR.preprocess(src); }
      const bin = binarize(pre); const ls = lineSet(bin, pre);
      return { source: src, canvas: pre, bin, ...ls, ...(await OCR.ocrWords(erase(pre, ls), onProgress)) };
    };
    const flat = canvas.pdfWords ? canvas : rectify(canvas);
    let r = await attempt(flat);
    if (r.confidence < 50 || r.sideways) for (const deg of [90, 270, 180]) { const t = await attempt(OCR.rotate(flat, deg)); if (!t.sideways && (r.sideways || t.confidence > r.confidence + 8)) { r = t; if (t.confidence > 70) break; } }
    return r;
  }

  const cluster = (vals, tol) => { const s = [...vals].sort((x, y) => x - y); const out = []; for (const v of s) { const g = out[out.length - 1]; if (g && v - g.last <= tol) { g.sum += v; g.n++; g.last = v; } else out.push({ sum: v, n: 1, last: v }); } return out.map((g) => g.sum / g.n); };

  function findTables(H, V, w, h) {
    const T = Math.max(8, w * 0.006);
    const nodes = [...H.map((s) => ({ s, h: true })), ...V.map((s) => ({ s, h: false }))];
    const par = nodes.map((_, i) => i); const root = (i) => { while (par[i] !== i) i = par[i] = par[par[i]]; return i; };
    for (let i = 0; i < H.length; i++) for (let j = 0; j < V.length; j++) { const a = H[i], v = V[j]; if (v.p >= a.a - T && v.p <= a.b + T && a.p >= v.a - T && a.p <= v.b + T) par[root(i)] = root(H.length + j); }
    const groups = new Map();
    nodes.forEach((n, i) => { const r = root(i); if (!groups.has(r)) groups.set(r, { H: [], V: [] }); groups.get(r)[n.h ? 'H' : 'V'].push(n.s); });
    const tables = [];
    for (const g of groups.values()) {
      if (g.H.length < 2 || g.V.length < 2) continue;
      let xs = cluster(g.V.map((s) => s.p), T), ys = cluster(g.H.map((s) => s.p), T);
      xs = xs.filter((x, i) => !i || x - xs[i - 1] > 12); ys = ys.filter((y, i) => !i || y - ys[i - 1] > 10);
      if (xs.length < 2 || ys.length < 2) continue;
      const box = { x0: xs[0], x1: xs[xs.length - 1], y0: ys[0], y1: ys[ys.length - 1] };
      const R = ys.length - 1, C = xs.length - 1;
      if (R === 1 && C === 1 && (box.y1 - box.y0) * (box.x1 - box.x0) > w * h * 0.6) continue; // ramka strony
      const cover = (segs, p, a, z) => { let c = 0; for (const s of segs) if (Math.abs(s.p - p) <= T) c += Math.max(0, Math.min(s.b, z) - Math.max(s.a, a)); return c >= (z - a) * 0.55; };
      const id = Array.from({ length: R }, () => Array(C).fill(-1)); const cells = [];
      for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) {
        if (id[r][c] >= 0) continue;
        let c1 = c; while (c1 + 1 < C && id[r][c1 + 1] < 0 && !cover(g.V, xs[c1 + 1], ys[r], ys[r + 1])) c1++;
        let r1 = r; while (r1 + 1 < R && !cover(g.H, ys[r1 + 1], xs[c], xs[c1 + 1]) && id[r1 + 1].slice(c, c1 + 1).every((x) => x < 0)) r1++;
        const k = cells.length; cells.push({ r0: r, r1, c0: c, c1, x0: xs[c], x1: xs[c1 + 1], y0: ys[r], y1: ys[r1 + 1], words: [] });
        for (let a = r; a <= r1; a++) for (let z = c; z <= c1; z++) id[a][z] = k;
      }
      tables.push({ ...box, xs, ys, R, C, id, cells });
    }
    return tables;
  }

  // kratki do zaznaczania: mały kwadrat o pełnych bokach
  function findBoxes({ b, w, h }, lh) {
    const out = []; const lo = Math.max(13, Math.round(lh * 0.6)), hi = Math.round(lh * 1.7);
    const corner = (x, y) => { let c = 0; for (let a = 0; a < 3; a++) for (let e = 0; e < 3; e++) c += b[(y + a) * w + x + e]; return c >= 5; };
    const row = (y, x0, x1) => { let c = 0; for (let x = x0; x <= x1; x++) if (b[y * w + x] || b[(y + 1) * w + x]) c++; return c / (x1 - x0 + 1); };
    const colm = (x, y0, y1) => { let c = 0; for (let y = y0; y <= y1; y++) if (b[y * w + x] || b[y * w + x + 1]) c++; return c / (y1 - y0 + 1); };
    for (let y = 2; y < h - hi - 3; y++) for (let x = 2; x < w - hi - 3; x++) {
      if (!b[y * w + x] || b[(y - 1) * w + x] || b[y * w + x - 1]) continue;
      let e = x; while (e < w - 3 && e - x <= hi + 2 && b[y * w + e]) e++;
      const s = e - x; if (s < lo || s > hi) continue;
      if (out.some((o) => Math.abs(o.x0 - x) < s && Math.abs(o.y0 - y) < s)) continue;
      for (const k of [s - 1, s, s - 2, s + 1]) {
        if (row(y + k - 1, x, x + s - 1) < 0.84 || colm(x, y, y + k - 1) < 0.84 || colm(x + s - 2, y, y + k - 1) < 0.84 || !corner(x, y) || !corner(x + s - 3, y) || !corner(x, y + k - 3) || !corner(x + s - 3, y + k - 3)) continue;
        let ink = 0, n = 0; for (let yy = y + 4; yy < y + k - 4; yy++) for (let xx = x + 4; xx < x + s - 4; xx++) { n++; ink += b[yy * w + xx]; }
        if (n && ink / n < 0.8 && !b[(y + k + 3) * w + x + (s >> 1)]) out.push({ x0: x, y0: y, x1: x + s, y1: y + k, on: ink / n > 0.08 });
        break;
      }
    }
    return out;
  }

  // średnia grubość kreski słowa względem wysokości – do rozpoznania pogrubienia
  function stroke({ b, w }, o) {
    let runs = 0, dark = 0;
    for (let y = Math.max(0, o.y0 | 0); y < o.y1; y += 2) { let on = false; for (let x = o.x0 | 0; x < o.x1; x++) { const v = b[y * w + x]; if (v) { dark++; if (!on) runs++; } on = !!v; } }
    return runs ? dark / runs : 0;
  }

  const median = (a) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[s.length >> 1]; };
  const DOTS = /^[.…_,·\-–—:]{3,}$/;

  function toLines(words) {
    const lines = [];
    for (const o of [...words].sort((a, b) => (a.y0 + a.y1) - (b.y0 + b.y1))) {
      const c = (o.y0 + o.y1) / 2;
      let best = null;
      for (const l of lines) { const ov = Math.min(l.y1, o.y1) - Math.max(l.y0, o.y0); if (ov > 0.5 * Math.min(l.y1 - l.y0, o.y1 - o.y0) && Math.abs(c - l.c) < 0.7 * Math.max(l.y1 - l.y0, o.y1 - o.y0)) { best = l; break; } }
      if (!best) lines.push({ y0: o.y0, y1: o.y1, c, words: [o] });
      else { best.words.push(o); if (!o.blank) { best.y0 = Math.min(best.y0, o.y0); best.y1 = Math.max(best.y1, o.y1); } best.c = best.words.reduce((s, x) => s + (x.y0 + x.y1) / 2, 0) / best.words.length; }
    }
    for (const l of lines) { l.words.sort((a, b) => a.x0 - b.x0); l.x0 = l.words[0].x0; l.x1 = Math.max(...l.words.map((o) => o.x1)); }
    return lines.sort((a, b) => a.c - b.c);
  }
  function em(l, pdf) { if (pdf) return (l.y1 - l.y0) / 0.92; const t = l.words.filter((o) => !o.blank && !o.box).map((o) => o.text).join(''); if (!t) return 0; const asc = /[A-ZĄĆĘŁŃÓŚŹŻbdfhkltżźćńśó0-9]/.test(t), desc = /[gjpqyąę,;()]/.test(t); return (l.y1 - l.y0) / (asc && desc ? 0.93 : asc || desc ? 0.71 : 0.5); }

  function toParas(words, box, ctx) {
    const lines = toLines(words); const out = [];
    const width = box.x1 - box.x0; let prev = null;
    for (const l of lines) {
      const H = l.y1 - l.y0; let text = '';
      l.words.forEach((o, i) => { const gap = i ? o.x0 - l.words[i - 1].x1 : 0; text += (i ? (gap > Math.max(ctx.lh * 2.2, 40) && !o.blank ? '\t' : ' ') : '') + o.text; });
      text = text.replace(/ +([,;:.!?)])(?=\s|$)/g, '$1');
      const real = l.words.filter((o) => !o.blank && !o.box && o.text.length > 1);
      const bold = real.length > 0 && median(real.map((o) => o.stroke)) > ctx.stroke * 1.3;
      const left = l.x0 - box.x0, right = box.x1 - l.x1;
      const align = left > width * 0.08 && Math.abs(left - right) < width * 0.07 && l.x1 - l.x0 < width * 0.85 ? 'center' : left > width * 0.42 && right < width * 0.12 ? 'right' : '';
      const e = em(l, ctx.pdf); const size = e && e > ctx.em * (ctx.pdf ? 1.1 : 1.25) && real.length && (bold || align === 'center') ? Math.min(20, Math.round(ctx.body * (e / ctx.em))) : ctx.body;
      const item = /^([-–•*▪●☐☒]|\(?\d{1,2}[.)]|[a-z][)]|[IVX]{1,4}[.)])\s/.test(text);
      const full = prev && prev.x1 + (l.words[0].x1 - l.words[0].x0) + ctx.lh * 0.3 > box.x1 - width * 0.03; // następne słowo nie zmieściłoby się w wierszu
      const joined = prev && !item && !text.includes('\t') && !prev.p.text.includes('\t') && full && prev.align === '' && align !== 'center' && l.y0 - prev.y1 < H * 1.1 && Math.abs(l.x0 - prev.x0) < width * 0.09 && (prev.p.bold === bold || real.length < 2) && prev.p.size === size && !/[:]$/.test(prev.p.text);
      if (joined) { prev.p.text = /\p{L}-$/u.test(prev.p.text) && /^\p{Ll}/u.test(text) ? prev.p.text.slice(0, -1) + text : `${prev.p.text} ${text}`; prev.x1 = l.x1; prev.y1 = l.y1; } else {
        const p = { k: 'p', text, align, bold, size, before: prev && l.y0 - prev.y1 > ctx.lh * 1.3 ? 8 : 0 };
        out.push({ y: l.y0, p }); prev = { p, x0: l.x0, x1: l.x1, y1: l.y1, align };
      }
    }
    return out;
  }

  // page: { canvas (po przygotowaniu), words: [{ text, conf, x0, y0, x1, y1 }] } → bloki; blankLow – nieczytelne (np. odręczne) wpisy zamienia na kropki
  function pageBlocks(page, { blankLow = false } = {}) {
    const { bin, H, V, D } = page; const { w, h } = bin;
    const tables = findTables(H, V, w, h);
    const lh = median(page.words.filter((o) => o.text.trim().length > 1).map((o) => o.y1 - o.y0)) || 24;
    // kratka wewnątrz pewnie odczytanego słowa to litera, nie kratka
    const boxes = page.boxes.filter((q) => !page.words.some((o) => o.conf > 60 && /\p{L}{2}/u.test(o.text) && q.x0 > o.x0 + 5 && q.x1 < o.x1 + 3 && q.y0 > o.y0 - 8 && q.y1 < o.y1 + 8));
    const inTable = (s) => tables.some((t) => s.p >= t.y0 - 6 && s.p <= t.y1 + 6 && s.a >= t.x0 - 10 && s.b <= t.x1 + 10 && t.ys.some((y) => Math.abs(y - s.p) < 10));
    let words = page.words.filter((o) => o.text.trim() && o.x1 > o.x0).map((o) => ({ ...o, text: o.text.trim() }))
      .filter((o) => !/^[|¦\[\]lI_—–-]{1,2}$/.test(o.text) || (o.conf > 80 && !V.some((v) => Math.abs(v.p - (o.x0 + o.x1) / 2) < 8)))
      .filter((o) => !boxes.some((q) => (o.x0 + o.x1) / 2 > q.x0 - 4 && (o.x0 + o.x1) / 2 < q.x1 + 4 && (o.y0 + o.y1) / 2 > q.y0 - 6 && (o.y0 + o.y1) / 2 < q.y1 + 6 && o.x1 - o.x0 < (q.x1 - q.x0) * 2));
    // kratka sklejona ze słowem („DNIE”) – pierwsza „litera” to kratka
    words = words.map((o) => { const q = boxes.find((z) => Math.abs(z.x0 - o.x0) < 6 && z.x1 < o.x1 - 6 && Math.abs((z.y0 + z.y1) / 2 - (o.y0 + o.y1) / 2) < lh * 0.5); return q && o.text.length > 1 ? { ...o, text: o.text.replace(/^(\[[\]XxvV]?\]?|[^\s])/, ''), x0: q.x1 + 2 } : o; });
    // przekreślona kratka odczytana jako litery („KITAK”, „[X]NIE”)
    words = words.map((o) => { const m = /^(?:\[[xX]?\]?|[KXBEMN][IlJ1]|☒|X)(TAK|NIE|tak|nie)$/.exec(o.text); return m && !boxes.some((q) => Math.abs(q.x1 - o.x0) < lh || Math.abs(q.x0 - o.x0) < 8) ? { ...o, text: `☒ ${m[1]}`, conf: 90 } : o.text === 'Imie' ? { ...o, text: 'Imię' } : o; });
    const dots = (x0, x1) => '.'.repeat(Math.max(6, Math.min(90, Math.round((x1 - x0) / (lh * 0.26)))));
    // znak kratki przyklejony do słowa po prawej ("OTAK") zostaje; samą kratkę dodajemy jako osobny znak
    boxes.forEach((q) => words.push({ text: q.on ? '☒' : '☐', conf: 95, x0: q.x0, x1: q.x1, y0: q.y0, y1: q.y1, box: true }));
    words = words.map((o) => (DOTS.test(o.text) && o.x1 - o.x0 > lh * 1.5 ? { ...o, text: dots(o.x0, o.x1), blank: true, y0: o.y1 - lh, conf: 95 } : o));
    words = words.map((o) => (/^[.…_]{4,}.+/.test(o.text) ? { ...o, text: dots(o.x0, o.x1), blank: true } : o)).map((o) => { const m = /^(.*?\p{L}[:.]?)([.…_]{4,})$/u.exec(o.text); return m ? { ...o, text: `${m[1]} ${dots(o.x0 + (o.x1 - o.x0) * (m[1].length / o.text.length), o.x1)}` } : o; });
    // punktor na początku wiersza OCR czyta jako przypadkowy znak („e”, „*”, „°”)
    words = words.map((o) => (o.text.length <= 2 && !o.box && !o.blank && o.conf < 70 && o.x1 - o.x0 < lh * 0.8 && o.y1 - o.y0 < lh * 0.8 && !/^\d/.test(o.text) && !words.some((q) => q !== o && q.x1 <= o.x0 + 2 && Math.min(q.y1, o.y1) - Math.max(q.y0, o.y0) > 0) && words.some((q) => q.x0 > o.x1 && q.x0 < o.x1 + lh * 2.5 && Math.min(q.y1, o.y1) - Math.max(q.y0, o.y0) > 0) ? { ...o, text: '•', conf: 90 } : o));
    if (blankLow) words = words.map((o) => (o.conf < 40 && !o.blank && !o.box ? { ...o, text: dots(o.x0, o.x1), blank: true } : o)); else words = words.filter((o) => o.conf >= 20 || /\p{L}{3}|\d{2}/u.test(o.text));
    for (const s of [...H, ...D]) {
      if (inTable(s) || s.b - s.a < 60) continue;
      const over = words.filter((o) => !o.blank && o.x1 > s.a && o.x0 < s.b && o.y1 > s.p - lh * 1.2 && o.y1 < s.p + lh * 0.6);
      const cov = over.reduce((c, o) => c + Math.min(o.x1, s.b) - Math.max(o.x0, s.a), 0);
      if (cov > (s.b - s.a) * 0.45 || s.b - s.a > w * 0.93) continue; // podkreślenie tekstu albo linia przez całą stronę
      const from = Math.max(s.a, ...over.map((o) => o.x1 + 4));
      if (!words.some((o) => o.blank && o.x0 < s.b && o.x1 > s.a && Math.abs(o.y1 - s.p) < lh)) words.push({ text: dots(from, s.b), conf: 95, x0: from, x1: s.b, y0: s.p - lh * 0.8, y1: s.p + 1, blank: true });
    }
    // sąsiednie kropki w jedno pole
    words.forEach((o) => { o.stroke = o.blank || o.box ? 0 : stroke(bin, o); });
    const real = words.filter((o) => !o.blank && !o.box && o.text.length > 2);
    const ctx = { lh, stroke: median(real.map((o) => o.stroke)) || 3, body: 11, em: 0, pdf: !!page.pdf };
    ctx.em = median(toLines(real).map((l) => em(l, ctx.pdf)).filter(Boolean)) || lh / 0.8;
    ctx.body = Math.max(9, Math.min(12, Math.round((ctx.em * 842) / Math.max(w, h))));
    const free = [];
    for (const o of words) {
      const cx = (o.x0 + o.x1) / 2, cy = (o.y0 + o.y1) / 2;
      const t = tables.find((q) => cx > q.x0 && cx < q.x1 && cy > q.y0 && cy < q.y1);
      const cell = t && t.cells.find((c) => cx >= c.x0 && cx < c.x1 && cy >= c.y0 && cy < c.y1);
      if (cell) cell.words.push(o); else free.push(o);
    }
    const area = free.length ? { x0: Math.min(...free.map((o) => o.x0), ...tables.map((t) => t.x0)), x1: Math.max(...free.map((o) => o.x1), ...tables.map((t) => t.x1)) } : { x0: 0, x1: w };
    if (area.x1 - area.x0 < w * 0.6) { area.x0 = Math.min(area.x0, w * 0.1); area.x1 = Math.max(area.x1, w * 0.9); }
    // akapity liczone osobno między tabelami
    const cuts = tables.map((t) => t.y0).sort((a, b) => a - b); const parts = new Map();
    for (const o of free) { const k = cuts.filter((y) => (o.y0 + o.y1) / 2 > y).length; if (!parts.has(k)) parts.set(k, []); parts.get(k).push(o); }
    const items = [...parts.values()].flatMap((ws) => toParas(ws, area, ctx)).map((x) => ({ y: x.y, b: x.p }));
    for (const t of tables) {
      const filled = t.cells.filter((c) => c.words.length).length;
      if (!filled) continue;
      const rows = [];
      for (let r = 0; r < t.R; r++) {
        const row = []; for (let c = 0; c < t.C;) { const q = t.cells[t.id[r][c]]; const span = q.c1 - c + 1; row.push({ span, vm: q.r1 > q.r0 ? (r === q.r0 ? 'start' : 'cont') : undefined, blocks: r === q.r0 ? toParas(q.words, { x0: q.x0 + 4, x1: q.x1 - 4 }, ctx).map((x) => ({ ...x.p, before: 0, align: x.p.align === 'right' ? '' : x.p.align })) : [] }); c += span; }
        rows.push(row);
      }
      // kolumna „Lp.” – pojedyncze cyfry OCR czyta słabo, a kolejność i tak jest znana
      const txt = (c) => c.blocks.map((b) => b.text).join(' ').trim();
      if (/^l\.?\s?p\.?$/i.test(txt(rows[0][0])) && rows.slice(1).every((q) => q[0].span === 1 && txt(q[0]).replace(/[.\s]/g, '').length <= 3)) { let n = 0; rows.slice(1).forEach((q) => { if (q[0].vm === 'cont') return; n++; if (q.slice(1).some((c) => txt(c))) q[0].blocks = [{ k: 'p', text: `${n}.`, size: ctx.body }]; }); }
      items.push({ y: t.y0, b: { k: 't', widths: t.xs.slice(1).map((x, i) => Math.round(x - t.xs[i])), width: Math.min(1, (t.x1 - t.x0) / Math.max(1, area.x1 - area.x0)), rows } });
    }
    return items.sort((a, b) => a.y - b.y).map((x) => x.b);
  }

  // plik (zdjęcie, skan, PDF) → { blocks, confidence, landscape, pages: [canvas] }
  async function readFile(file, { onProgress, blankLow } = {}) {
    const pages = await OCR.fileToPages(file);
    const blocks = []; const conf = []; let landscape = false; const out = [];
    for (let i = 0; i < pages.length; i++) {
      const tick = (p) => { if (onProgress) onProgress((i + p) / pages.length, i + 1, pages.length); };
      const r = await readPage(pages[i], tick);
      out.push(r.source);
      if (i === 0) landscape = r.canvas.width > r.canvas.height * 1.1;
      const b = pageBlocks(r, { blankLow });
      if (i && b.length) blocks.push({ k: 'break' });
      blocks.push(...b); conf.push(r.confidence);
    }
    return { blocks, confidence: conf.length ? conf.reduce((a, c) => a + c, 0) / conf.length : 0, landscape, pages: out };
  }

  window.Layout = { readFile, readPage, pageBlocks };
})();
