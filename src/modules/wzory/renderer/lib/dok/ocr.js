'use strict';
/* global Tesseract */
// Wersja OCR modułu Wzory (Asystent IPET ma własną): położenie słów, wyrównanie oświetlenia, warstwa tekstowa PDF.
// Lokalne rozpoznawanie tekstu (OCR) skanów i zdjęć orzeczeń – Tesseract (język polski)
// i pdf.js działają w całości na tym urządzeniu. Obrazy NIGDY nie są wysyłane do internetu.
(function () {
  const base = new URL('.', location.href).href;
  const vendor = (p) => new URL('vendor/' + p, base).href;
  let workerPromise = null;
  let pdfjs = null;

  async function getWorker(onProgress) {
    if (!workerPromise) {
      workerPromise = Tesseract.createWorker('pol', 1, {
        workerPath: vendor('tesseract/worker.min.js'),
        corePath: vendor('tesseract/core/'),
        langPath: vendor('tesseract/lang/'),
        workerBlobURL: false,
        cacheMethod: 'none',
        gzip: true,
        logger: (m) => { if (OCR.onProgress && m.status === 'recognizing text') OCR.onProgress(m.progress); }
      }).then(async (w) => {
        await w.setParameters({ preserve_interword_spaces: '1', tessedit_pageseg_mode: '3' });
        return w;
      }).catch((e) => { workerPromise = null; throw e; });
    }
    if (onProgress) OCR.onProgress = onProgress;
    return workerPromise;
  }

  async function loadPdf() {
    if (!pdfjs) {
      pdfjs = await import(vendor('pdfjs/pdf.min.js'));
      pdfjs.GlobalWorkerOptions.workerSrc = vendor('pdfjs/pdf.worker.min.js');
    }
    return pdfjs;
  }

  async function imageToCanvas(file) {
    let bmp;
    try {
      bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch (_) {
      const url = URL.createObjectURL(file);
      try {
        bmp = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error(`${file.name}: nie mogę otworzyć tego formatu (zdjęcia HEIC zapisz jako JPG).`)); i.src = url; });
      } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
    }
    const w = bmp.width || bmp.naturalWidth;
    const h = bmp.height || bmp.naturalHeight;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    c.getContext('2d').drawImage(bmp, 0, 0);
    return c;
  }

  // plik (zdjęcie lub PDF) → strony jako canvas
  async function fileToPages(file) {
    const isPdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
    if (!isPdf) {
      if (!/^image\//.test(file.type) && !/\.(jpe?g|png|webp|bmp|gif|tiff?)$/i.test(file.name)) throw new Error(`${file.name}: obsługiwane są zdjęcia (JPG, PNG, WEBP) i pliki PDF.`);
      return [await imageToCanvas(file)];
    }
    const lib = await loadPdf();
    const doc = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
    const pages = [];
    for (let i = 1; i <= Math.min(doc.numPages, 20); i++) {
      const page = await doc.getPage(i);
      const vp = page.getViewport({ scale: 2.2 });
      const c = document.createElement('canvas');
      c.width = Math.ceil(vp.width); c.height = Math.ceil(vp.height);
      await page.render({ canvasContext: c.getContext('2d'), viewport: vp, canvas: c }).promise;
      // PDF zapisany z Worda ma warstwę tekstową – dokładniejszą niż OCR
      try { c.pdfWords = pdfWords(lib, await page.getTextContent(), vp); } catch (_) { /* zostaje OCR */ }
      pages.push(c);
    }
    return pages;
  }

  // fragmenty tekstu PDF → słowa z położeniem (w pikselach strony)
  function pdfWords(lib, content, vp) {
    const out = [];
    for (const it of content.items) {
      if (!it.str || !it.str.trim()) continue;
      const m = lib.Util.transform(vp.transform, it.transform);
      if (Math.abs(m[1]) > Math.abs(m[0])) continue; // tekst obrócony
      const fh = Math.hypot(m[2], m[3]); const width = it.width * vp.scale;
      const cw = width / it.str.length;
      for (const w of it.str.matchAll(/\S+/g)) out.push({ text: w[0], conf: 99, x0: m[4] + w.index * cw, x1: m[4] + (w.index + w[0].length) * cw, y0: m[5] - fh * 0.72, y1: m[5] + fh * 0.2 });
    }
    // sąsiadujące kawałki jednego słowa (PDF dzieli tekst w dowolnych miejscach)
    const res = [];
    for (const w of out) { const p = res[res.length - 1]; if (p && Math.abs(p.y1 - w.y1) < 2 && w.x0 - p.x1 < (w.y1 - w.y0) * 0.1 && w.x0 >= p.x0) { p.text += w.text; p.x1 = w.x1; } else res.push(w); }
    return res.map((w) => { const t = w.text.replace(/[\uf0a8\uf06f\uf071\uf0a3]/g, '☐').replace(/[\uf0fe\uf0fd\uf078]/g, '☒'); return { ...w, text: t }; });
  }

  // Wyrównanie oświetlenia zdjęć (cienie, żółte światło): jasność dzielona przez jasność papieru w okolicy.
  // Równomiernych skanów nie zmienia.
  function evenLight(d, w, h) {
    const B = 48, cw = Math.ceil(w / B), ch = Math.ceil(h / B); const bg = new Float32Array(cw * ch);
    const cnt = new Uint32Array(256);
    for (let y = 0; y < ch; y++) for (let x = 0; x < cw; x++) {
      cnt.fill(0); let n = 0;
      for (let yy = y * B; yy < Math.min(h, (y + 1) * B); yy += 3) for (let xx = x * B; xx < Math.min(w, (x + 1) * B); xx += 3) { cnt[d[(yy * w + xx) * 4]]++; n++; }
      let acc = 0, v = 255; for (; v > 0; v--) { acc += cnt[v]; if (acc >= n * 0.15) break; } bg[y * cw + x] = v;
    }
    let sum = 0, sq = 0; for (const v of bg) { sum += v; sq += v * v; } const mean = sum / bg.length; const sd = Math.sqrt(Math.max(0, sq / bg.length - mean * mean));
    if (sd < 9) return;
    for (let y = 0; y < h; y++) {
      const gy = Math.max(0, Math.min(ch - 1.001, (y + 0.5) / B - 0.5)), y0 = gy | 0, fy = gy - y0, y1 = Math.min(ch - 1, y0 + 1);
      for (let x = 0; x < w; x++) {
        const gx = Math.max(0, Math.min(cw - 1.001, (x + 0.5) / B - 0.5)), x0 = gx | 0, fx = gx - x0, x1 = Math.min(cw - 1, x0 + 1);
        const v = (bg[y0 * cw + x0] * (1 - fx) + bg[y0 * cw + x1] * fx) * (1 - fy) + (bg[y1 * cw + x0] * (1 - fx) + bg[y1 * cw + x1] * fx) * fy;
        if (v > 70) { const i = (y * w + x) * 4; d[i] = Math.min(255, (d[i] * 235) / v); }
      }
    }
  }

  // skala szarości, rozciągnięcie kontrastu, rozmiar optymalny dla Tesseracta
  function preprocess(src) {
    const target = 2200;
    const scale = Math.max(0.5, Math.min(2.5, target / Math.max(src.width, src.height)));
    const c = document.createElement('canvas');
    c.width = Math.round(src.width * scale);
    c.height = Math.round(src.height * scale);
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, c.width, c.height);
    const img = ctx.getImageData(0, 0, c.width, c.height);
    const d = img.data;
    const hist = new Uint32Array(256);
    for (let i = 0; i < d.length; i += 4) d[i] = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000 | 0;
    evenLight(d, c.width, c.height);
    for (let i = 0; i < d.length; i += 4) hist[d[i]]++;
    const total = d.length / 4;
    let lo = 0, hi = 255, acc = 0;
    for (; lo < 255; lo++) { acc += hist[lo]; if (acc > total * 0.01) break; }
    acc = 0;
    for (; hi > 0; hi--) { acc += hist[hi]; if (acc > total * 0.01) break; }
    const range = Math.max(1, hi - lo);
    for (let i = 0; i < d.length; i += 4) { const v = Math.max(0, Math.min(255, ((d[i] - lo) * 255) / range)); d[i] = d[i + 1] = d[i + 2] = v; }
    ctx.putImageData(img, 0, 0);
    return c;
  }

  function toJpeg(canvas, maxSide, q) {
    const s = Math.min(1, maxSide / Math.max(canvas.width, canvas.height));
    const c = document.createElement('canvas');
    c.width = Math.round(canvas.width * s); c.height = Math.round(canvas.height * s);
    c.getContext('2d').drawImage(canvas, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', q || 0.85);
  }

  async function recognize(canvas, onProgress) {
    const w = await getWorker(onProgress);
    const r = await w.recognize(preprocess(canvas));
    return { text: r.data.text || '', confidence: r.data.confidence || 0 };
  }

  function rotate(src, deg) {
    const a = (deg * Math.PI) / 180, s = Math.abs(Math.sin(a)), k = Math.abs(Math.cos(a));
    const c = document.createElement('canvas');
    c.width = Math.round(src.width * k + src.height * s); c.height = Math.round(src.width * s + src.height * k);
    const ctx = c.getContext('2d'); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
    ctx.imageSmoothingQuality = 'high'; ctx.translate(c.width / 2, c.height / 2); ctx.rotate(a); ctx.drawImage(src, -src.width / 2, -src.height / 2);
    return c;
  }

  // obraz po przygotowaniu → słowa z położeniem i pewnością
  async function ocrWords(pre, onProgress) {
    const w = await getWorker(onProgress);
    const r = await w.recognize(pre, {}, { text: true, blocks: true });
    const words = (r.data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines.flatMap((l) => l.words.map((x) => ({ text: x.text, conf: x.confidence, x0: x.bbox.x0, y0: x.bbox.y0, x1: x.bbox.x1, y1: x.bbox.y1 })))));
    // strona zeskanowana bokiem: słowa są wyższe niż szersze
    const long = words.filter((x) => x.text.length >= 4);
    const sideways = long.length > 5 && long.filter((x) => x.y1 - x.y0 > (x.x1 - x.x0) * 1.3).length > long.length * 0.5;
    return { words, sideways, confidence: r.data.confidence || 0 };
  }

  const OCR = { rotate, ocrWords, fileToPages, recognize, preprocess, toJpeg, onProgress: null, warmUp: () => getWorker().then(() => true) };
  window.OCR = OCR;
})();
