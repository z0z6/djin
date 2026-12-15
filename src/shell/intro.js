'use strict';
/* global Scene, GenieSVG */
// Intro Djina: nocna pustynia, złota lampa, dym i dżin, który zaprasza do skorzystania z jego usług.
// Cała scena jest funkcją czasu – frame(t) – więc działa płynnie na żywo, można ją przewinąć
// (Pomiń) i nagrać klatka po klatce jako film (scripts/render-intro.js).
(function (root) {
  const W = 1600, H = 1000;
  const clamp = (x, a = 0, b = 1) => Math.max(a, Math.min(b, x));
  const lerp = (a, b, u) => a + (b - a) * u;
  const ease = (u) => (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2);
  const easeOut = (u) => 1 - Math.pow(1 - u, 3);
  const easeOutBack = (u) => { const c1 = 1.5, c3 = c1 + 1; return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2); };
  const seg = (t, a, b) => clamp((t - a) / (b - a));
  function rng(seed) { return () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let x = Math.imul(seed ^ (seed >>> 15), 1 | seed); x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x; return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }; }

  // ─────────── scenariusz (ms) ───────────
  // Prolog „Dawno, dawno temu…” trwa PRO ms; scena z lampą zaczyna się po nim
  const PRO = 5600;
  const shift = (o, d) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Array.isArray(v) ? v.map((x) => (x < 0 ? x : x + d)) : v < 0 ? v : v + d]));
  const BASE = {
    fadeIn: [0, 1400], title: [500, 1600], titleOut: [3300, 4300],
    lamp: [900, 2100], rub: [2100, 3100], lid: 3050, smoke: [3050, 6400],
    genie: [4700, 6900], wave: [6600, 8600], burst: 6900,
    bubble: 7600, typeStart: 8000, cta: 11600
  };
  const FULL = Object.assign(shift(BASE, PRO), { prologue: [0, PRO + 900] });
  const SHORT = {
    prologue: null,
    fadeIn: [0, 500], title: [-1, -1], titleOut: [-1, -1],
    lamp: [0, 400], rub: [-1, -1], lid: 300, smoke: [300, 1800],
    genie: [700, 1800], wave: [1700, 3100], burst: 1800,
    bubble: 1900, typeStart: 2100, cta: 2600
  };
  const LINES_FULL = [
    { text: 'Oto jestem! Djin, duch złotej lampy.', cls: 'b1' },
    { text: 'Trzy życzenia? Spełnię ich znacznie więcej: IPET, WOPFU, oceny z kwestionariusza i urzędowe pisma powstaną jak za dotknięciem czarodziejskiej różdżki.', cls: 'b2' },
    { text: 'Dane uczniów strzegę jak skarbu – nie opuszczają tego komputera.', cls: 'b3' }
  ];
  const PROLOGUE = [
    { text: 'awno, dawno temu,', cap: 'D' },
    { text: 'za siedmioma górami i siedmioma pustyniami,' },
    { text: 'w złotej lampie drzemał dżin,' },
    { text: 'który znał wszystkie szkolne dokumenty…' }
  ];
  const PRO_LINE = 1150, PRO_START = 600, WORD_MS = 95;
  const LINES_SHORT = [
    { text: 'Witaj ponownie!', cls: 'b1' },
    { text: 'Jakie życzenie mam dziś spełnić?', cls: 'b2' }
  ];
  const CHAR_MS = 22;
  // przycisk pojawia się, gdy dżin skończy mówić
  const typingEnd = (S, lines) => S.typeStart + lines.reduce((a, l, i) => a + l.text.length * CHAR_MS + (i === 0 ? 350 : 250), 0);

  // Lampa i dżin na scenie
  const LAMP = { x: 400, y: 708, w: 400 }; // viewBox 360×180
  const LS = LAMP.w / 360;
  const TIP = { x: LAMP.x + 352 * LS, y: LAMP.y + 62 * LS };
  const GENIE_H = 690, GS = GENIE_H / 660;
  const GENIE = { x: TIP.x - 205 * GS + 6, y: TIP.y - 640 * GS - 10, w: 420 * GS, h: GENIE_H };
  const HAND_R = { x: GENIE.x + 400 * GS, y: GENIE.y + 360 * GS };
  const BODY = { x: GENIE.x + 210 * GS, y: GENIE.y + 300 * GS };

  // Obłoki – rysowane raz (rozmyte owale), potem tylko przesuwane
  function makeClouds() {
    const R = rng(91);
    const out = [];
    for (let i = 0; i < 6; i++) {
      const cw = 360 + R() * 340, ch = 110 + R() * 60;
      const pad = 150;
      const cv = document.createElement('canvas');
      cv.width = cw + pad * 2; cv.height = ch + pad * 2;
      const g = cv.getContext('2d');
      g.filter = 'blur(12px)';
      for (let j = 0; j < 9; j++) {
        const x = pad + R() * cw, y = pad + ch * 0.35 + R() * ch * 0.45, rx = 50 + R() * 90, ry = 24 + R() * 34;
        const gr = g.createLinearGradient(0, y - ry, 0, y + ry);
        gr.addColorStop(0, 'rgba(196,178,255,0.55)'); gr.addColorStop(0.45, 'rgba(110,88,200,0.45)'); gr.addColorStop(1, 'rgba(40,28,100,0.25)');
        g.fillStyle = gr;
        g.beginPath(); g.ellipse(x, y, rx, ry, 0, 0, 6.283); g.fill();
      }
      out.push({ img: cv, x: R(), y: 0.04 + R() * 0.32, v: 0.006 + R() * 0.01, a: 0.45 + R() * 0.3 });
    }
    return out;
  }
  // Ziarno „papieru” – delikatna faktura ilustracji z książki
  let grain = null;
  function grainUrl() {
    if (grain) return grain;
    const c = document.createElement('canvas'); c.width = c.height = 220;
    const g = c.getContext('2d'); const d = g.createImageData(220, 220); const R = rng(5);
    for (let i = 0; i < d.data.length; i += 4) { const v = 110 + R() * 145; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
    g.putImageData(d, 0, 0);
    return (grain = c.toDataURL('image/png'));
  }

  function el(tag, cls, html) { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }

  class Intro {
    constructor(host, opts) {
      this.host = host;
      this.opts = Object.assign({ mode: 'full', sound: false, video: false }, opts || {});
      this.S = this.opts.mode === 'short' ? SHORT : FULL;
      this.LINES = this.opts.mode === 'short' ? LINES_SHORT : LINES_FULL;
      this.S = Object.assign({}, this.S, { cta: Math.max(this.S.cta, typingEnd(this.S, this.LINES) - 200) });
      this.exitAt = null;
      this.build();
      this.layout();
      this.onResize = () => this.layout();
      window.addEventListener('resize', this.onResize);
      this.audio = new IntroAudio(this.opts.sound);
      this.cues = new Set();
    }

    build() {
      const r = el('div', 'intro');
      r.innerHTML = '<div class="intro-sky"></div>';
      this.skyCanvas = el('canvas', 'sky-canvas');
      this.backdrop = el('div', 'backdrop', Scene.backdrop());
      this.cloudCanvas = el('canvas', 'sky-canvas clouds');
      r.append(this.skyCanvas, this.backdrop, this.cloudCanvas);
      this.stage = el('div', 'stage');
      this.cushion = el('div', 'cushion', Scene.cushion());
      this.lampGlow = el('div', 'lamp-glow');
      this.lamp = el('div', 'lamp', Scene.lamp());
      this.smokeCanvas = el('canvas', 'fx smoke');
      this.genie = el('div', 'genie', GenieSVG({ id: 'gi' }));
      this.frontCanvas = el('canvas', 'fx front');
      this.title = el('div', 'intro-title', '<div class="logo">Djin</div><div class="tag">baśń o dokumentach, które piszą się same</div>');
      this.bubble = el('div', 'bubble scroll');
      this.bubble.append(el('div', 'rod top'), el('div', 'rod bottom'));
      this.bubbleText = el('div', 'bubble-text');
      this.bubble.appendChild(this.bubbleText);
      this.lineEls = this.LINES.map((l) => { const p = el('p', l.cls); this.bubbleText.appendChild(p); return p; });
      this.cta = el('div', 'cta');
      this.ctaBtn = el('button', 'cta-btn', '<span class="spark">✦</span> Wypowiedz życzenie <span class="spark">✦</span>');
      this.cta.appendChild(this.ctaBtn);
      this.flash = el('div', 'flash');
      this.black = el('div', 'black');
      for (const c of [this.cushion, this.lampGlow, this.lamp, this.smokeCanvas, this.genie, this.frontCanvas, this.title, this.bubble, this.cta]) this.stage.appendChild(c);
      r.appendChild(this.stage);
      r.appendChild(el('div', 'vignette'));
      r.appendChild(this.flash);
      r.appendChild(this.black);
      // nad zaciemnieniem: rama księgi i prolog „Dawno, dawno temu…”
      this.over = el('div', 'stage over');
      this.frameEl = el('div', 'book-frame', Scene.frame());
      this.prologue = el('div', 'prologue');
      this.proLines = PROLOGUE.map((l) => {
        const p = el('p', 'pro-line');
        if (l.cap) { const c = el('span', 'dropcap', l.cap); p.appendChild(c); p.__cap = c; }
        p.__words = l.text.split(' ').map((w, i, a) => { const sp = el('span', 'w', w + (i < a.length - 1 ? ' ' : '')); p.appendChild(sp); return sp; });
        this.prologue.appendChild(p);
        return p;
      });
      this.over.append(this.frameEl, this.prologue);
      r.appendChild(this.over);
      r.appendChild(el('div', 'grain', ''));
      r.querySelector('.grain').style.backgroundImage = `url(${grainUrl()})`;
      // sterowanie (poza sceną – zawsze w rogach okna)
      this.ui = el('div', 'intro-ui');
      this.skipBtn = el('button', 'intro-skip', 'Pomiń <span class="kbd">Esc</span>');
      this.soundBtn = el('button', 'intro-sound');
      this.modeBox = el('div', 'intro-mode');
      this.ui.append(this.soundBtn, this.modeBox, this.skipBtn);
      if (!this.opts.video) r.appendChild(this.ui);
      this.root = r;
      this.host.appendChild(r);

      // elementy SVG animowane
      const $ = (id) => r.querySelector('#' + id);
      this.g = {
        float: $('gi-float'), armL: $('gi-arm-l'), foreL: $('gi-forearm-l'), armR: $('gi-arm-r'), foreR: $('gi-forearm-r'),
        eyes: $('gi-eyes'), mouth: $('gi-mouth'), tail: $('gi-tail-path'), wisp: $('gi-tail-wisp'), wisp2: $('gi-tail-wisp2'), wisp3: $('gi-tail-wisp3'),
        lid: r.querySelector('#lp-lid'), lampAll: r.querySelector('#lp-all'), shine: r.querySelector('#lp-shine'), moon: r.querySelector('#bd-moon'), windows: r.querySelector('#bd-windows')
      };
      Object.assign(this.lamp.style, { left: LAMP.x + 'px', top: LAMP.y + 'px', width: LAMP.w + 'px' });
      Object.assign(this.cushion.style, { left: (LAMP.x - 30) + 'px', top: (LAMP.y + 128 * LS) + 'px', width: (LAMP.w + 40) + 'px' });
      Object.assign(this.lampGlow.style, { left: (LAMP.x - 120) + 'px', top: (LAMP.y - 140) + 'px', width: (LAMP.w + 240) + 'px', height: '420px' });
      Object.assign(this.genie.style, { left: GENIE.x + 'px', top: GENIE.y + 'px', width: GENIE.w + 'px', height: GENIE.h + 'px' });

      this.stars = [];
      const R = rng(7);
      for (let i = 0; i < 300; i++) this.stars.push({ x: R(), y: Math.pow(R(), 1.4) * 0.78, r: 0.4 + Math.pow(R(), 3) * 2.2, p: R() * 6.28, s: 500 + R() * 1600, c: R() < 0.15 ? '#ffe9b0' : R() < 0.3 ? '#cfe9ff' : '#ffffff' });
      this.smoke = [];
      const RS = rng(11);
      for (let i = 0; i < 220; i++) this.smoke.push({ k: i, j: RS(), a: RS() * 6.28, sw: 40 + RS() * 90, r: RS(), c: RS(), dx: (RS() - 0.5) * 200, dy: (RS() - 0.5) * 160, life: 1700 + RS() * 1300 });
      this.sparks = [];
      const RK = rng(23);
      for (let i = 0; i < 70; i++) this.sparks.push({ a: RK() * 6.28, d: 60 + RK() * 260, s: 3 + RK() * 9, life: 700 + RK() * 900, delay: RK() * 500, rot: RK() * 3 });
      this.clouds = makeClouds();
      this.idleSparks = [];
      const RI = rng(31);
      for (let i = 0; i < 18; i++) this.idleSparks.push({ x: GENIE.x - 60 + RI() * (GENIE.w + 120), y: GENIE.y + RI() * GENIE.h * 0.8, p: RI() * 9000, s: 3 + RI() * 6 });
    }

    layout() {
      const w = window.innerWidth, h = window.innerHeight;
      const s = Math.min(w / W, h / H);
      this.scale = s;
      this.stage.style.transform = `translate(${(w - W * s) / 2}px, ${(h - H * s) / 2}px) scale(${s})`;
      this.over.style.transform = this.stage.style.transform;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const k = s * dpr;
      for (const c of [this.smokeCanvas, this.frontCanvas]) {
        c.width = Math.round(W * k); c.height = Math.round(H * k);
        c.style.width = W + 'px'; c.style.height = H + 'px';
        c.getContext('2d').setTransform(k, 0, 0, k, 0, 0);
      }
      // niebo i tło – na całe okno (gwiazdy we współrzędnych okna, wydmy przyklejone do dołu)
      this.skyCanvas.width = Math.round(w * dpr); this.skyCanvas.height = Math.round(h * dpr);
      this.skyCanvas.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
      this.cloudCanvas.width = Math.round(w * dpr); this.cloudCanvas.height = Math.round(h * dpr);
      this.cloudCanvas.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
      this.vw = w; this.vh = h;
      const bh = Math.max(h, (w / W) * H);
      Object.assign(this.backdrop.style, { width: w + 'px', height: bh + 'px', top: (h - bh) + 'px' });
    }

    // ─────────── jedna klatka ───────────
    frame(t) {
      const S = this.S;
      this.t = t;
      // ściemnienie: w prologu noc ledwie prześwituje, potem odsłania się scena
      if (S.prologue) this.black.style.opacity = t < S.fadeIn[0] ? lerp(1, 0.84, ease(seg(t, 0, 1400))) : lerp(0.84, 0, ease(seg(t, S.fadeIn[0], S.fadeIn[1])));
      else this.black.style.opacity = 1 - ease(seg(t, S.fadeIn[0], S.fadeIn[1]));
      this.frameEl.style.opacity = S.prologue ? ease(seg(t, 150, 1500)) : ease(seg(t, 0, 500));
      this.drawPrologue(t);
      this.drawClouds(t);

      // tytuł
      if (S.title[0] >= 0) {
        const a = ease(seg(t, S.title[0], S.title[1])) * (1 - ease(seg(t, S.titleOut[0], S.titleOut[1])));
        this.title.style.opacity = a;
        this.title.style.transform = `translate(-50%, ${lerp(20, 0, easeOut(seg(t, S.title[0], S.title[1]))) - 40 * ease(seg(t, S.titleOut[0], S.titleOut[1]))}px)`;
      } else this.title.style.opacity = 0;

      this.drawSky(t);

      // księżyc i okna pałacu
      if (this.g.moon) this.g.moon.style.opacity = 0.9 + 0.1 * Math.sin(t / 1300);
      if (this.g.windows) this.g.windows.style.opacity = 0.75 + 0.25 * Math.sin(t / 700) * Math.sin(t / 1900);

      // lampa: pojawienie, błysk, pocieranie, pokrywka
      const la = easeOut(seg(t, S.lamp[0], S.lamp[1]));
      this.lamp.style.opacity = la;
      this.cushion.style.opacity = la;
      const rubU = S.rub[0] >= 0 ? seg(t, S.rub[0], S.rub[1]) : 1;
      const wob = rubU > 0 && rubU < 1 ? Math.sin(rubU * Math.PI * 9) * 4 * Math.sin(rubU * Math.PI) : 0;
      this.lamp.style.transform = `translateY(${lerp(40, 0, la)}px) rotate(${wob}deg)`;
      const shineX = ((t - S.lamp[0]) % 3800) / 3800 * 560 - 120;
      if (this.g.shine) this.g.shine.setAttribute('gradientTransform', `translate(${shineX} 0)`);
      const lidU = seg(t, S.lid, S.lid + 380);
      const lidLift = lidU > 0 && lidU < 1 ? Math.sin(lidU * Math.PI) * -14 : 0;
      if (this.g.lid) this.g.lid.setAttribute('transform', `translate(0 ${lidLift}) rotate(${lidLift * 0.6} 171 72)`);
      const glow = clamp(seg(t, S.smoke[0], S.smoke[0] + 1200)) * (0.75 + 0.25 * Math.sin(t / 600));
      this.lampGlow.style.opacity = 0.25 * la + 0.6 * glow;

      // dżin
      const ga = seg(t, S.genie[0], S.genie[1]);
      const gScale = lerp(0.3, 1, easeOutBack(ga));
      const floatY = Math.sin(t / 950) * 7 * ga;
      this.genie.style.opacity = ease(clamp(ga * 1.4));
      this.genie.style.filter = ga < 1 ? `blur(${(1 - easeOut(ga)) * 18}px) drop-shadow(0 0 ${30 * (1 - ga)}px #b49cff)` : 'drop-shadow(0 18px 40px rgba(20,8,60,.55))';
      this.genie.style.transform = `translateY(${floatY + (1 - ga) * 50}px) scale(${gScale})`;
      this.animateGenie(t, ga);

      // dym i iskry
      this.drawSmoke(t, ga);
      this.drawFront(t, ga);

      // dymek z tekstem
      const ba = easeOutBack(seg(t, S.bubble, S.bubble + 600));
      this.bubble.style.opacity = clamp(ba);
      this.bubble.style.transform = `translateY(${(1 - ba) * 24}px) scale(${lerp(0.85, 1, clamp(ba))})`;
      let at = S.typeStart;
      let typing = false;
      this.LINES.forEach((l, i) => {
        const n = clamp(Math.floor((t - at) / CHAR_MS), 0, l.text.length);
        if (n > 0 && n < l.text.length) typing = true;
        const shown = l.text.slice(0, n);
        if (this.lineEls[i].__n !== n) { this.lineEls[i].textContent = shown; this.lineEls[i].__n = n; this.lineEls[i].classList.toggle('typing', n > 0 && n < l.text.length); }
        at += l.text.length * CHAR_MS + (i === 0 ? 350 : 250);
      });
      this.typing = typing;
      const ca = easeOutBack(seg(t, S.cta, S.cta + 700));
      this.cta.style.opacity = clamp(ca);
      this.cta.style.transform = `translateY(${(1 - clamp(ca)) * 20}px) scale(${lerp(0.9, 1, clamp(ca))})`;
      this.cta.style.pointerEvents = t > S.cta ? 'auto' : 'none';
      this.ctaBtn.classList.toggle('pulse', t > S.cta + 700);

      // wyjście (Wypowiedz życzenie) – błysk z dłoni dżina
      if (this.exitAt != null) {
        const u = seg(t, this.exitAt, this.exitAt + 900);
        const sx = (HAND_R.x * this.scale) + (window.innerWidth - W * this.scale) / 2;
        const sy = (HAND_R.y * this.scale) + (window.innerHeight - H * this.scale) / 2;
        this.flash.style.background = `radial-gradient(circle at ${sx}px ${sy}px, rgba(255,248,220,${0.95 * Math.sin(u * Math.PI)}) 0, rgba(255,214,120,${0.7 * Math.sin(u * Math.PI)}) ${lerp(2, 70, easeOut(u))}%, rgba(120,80,255,0) ${lerp(10, 140, easeOut(u))}%)`;
        this.root.style.opacity = 1 - ease(seg(t, this.exitAt + 350, this.exitAt + 950));
      }
      this.sound(t);
    }

    animateGenie(t, ga) {
      const S = this.S, g = this.g;
      // machanie: najpierw powitanie, potem co ~9 s
      const w1 = seg(t, S.wave[0], S.wave[1]);
      const idle = t > S.wave[1] ? ((t - S.wave[1]) % 9000) / 9000 : 0;
      const w2 = idle > 0.8 ? (idle - 0.8) / 0.2 : 0;
      const wav = (u) => (u > 0 && u < 1 ? Math.sin(u * Math.PI * 6) * 16 * Math.sin(u * Math.PI) : 0);
      const wave = wav(w1) + wav(w2);
      g.foreL && g.foreL.setAttribute('transform', `rotate(${wave} 100 196)`);
      g.armL && g.armL.setAttribute('transform', `rotate(${lerp(14, 0, easeOut(ga)) + Math.sin(t / 1200) * 1.5} 150 252)`);
      // prawa dłoń: zaproszenie w stronę przycisku, a przy wyjściu – „pstryk”
      const inv = ease(seg(t, S.cta - 400, S.cta + 600));
      let snap = 0;
      if (this.exitAt != null) { const u = seg(t, this.exitAt - 60, this.exitAt + 260); snap = Math.sin(u * Math.PI) * -22; }
      g.armR && g.armR.setAttribute('transform', `rotate(${-8 * inv + Math.sin(t / 1400) * 1.2} 270 252)`);
      g.foreR && g.foreR.setAttribute('transform', `rotate(${-6 * inv + snap} 320 334)`);
      // mruganie
      const bl = t > S.genie[1] ? ((t - S.genie[1] + 700) % 4200) : 9999;
      const lid = bl < 140 ? Math.abs(Math.cos((bl / 140) * Math.PI)) : 1;
      g.eyes && g.eyes.setAttribute('transform', `translate(0 155) scale(1 ${Math.max(0.08, lid)}) translate(0 -155)`);
      // mówienie podczas pisania tekstu
      const talk = this.typing ? 1 + 0.6 * Math.abs(Math.sin(t / 75)) : 1;
      g.mouth && g.mouth.setAttribute('transform', `translate(0 194) scale(1 ${talk}) translate(0 -194)`);
      // ogon z dymu faluje
      const o1 = Math.sin(t / 640) * 12, o2 = Math.sin(t / 520 + 1.3) * 10, o3 = Math.sin(t / 430 + 2.1) * 3;
      g.tail && g.tail.setAttribute('d', `M150 372 C ${140 + o1} 440, ${210 + o2} 470, ${228 + o2} 520 C ${246 + o2} 568, ${190 + o3} 600, ${205 + o3} 640 C ${214 + o3} 600, ${262 + o2} 575, ${250 + o2} 520 C ${238 + o2} 470, ${290 + o1} 430, 272 372 Z`);
      g.wisp && g.wisp.setAttribute('d', `M190 400 C ${200 + o1} 450, ${245 + o2} 470, ${236 + o2} 520 C ${230 + o2} 552, ${205 + o3} 572, ${212 + o3} 600`);
      g.wisp2 && g.wisp2.setAttribute('d', `M266 400 C ${300 + o2} 430, ${286 + o1} 470, ${258 + o1} 488`);
      g.wisp3 && g.wisp3.setAttribute('d', `M160 420 C ${128 - o2} 450, ${150 - o1} 500, ${188 - o1} 520`);
    }

    drawPrologue(t) {
      const S = this.S;
      if (!S.prologue) { this.prologue.style.display = 'none'; return; }
      const out = ease(seg(t, S.prologue[1] - 1500, S.prologue[1]));
      this.prologue.style.display = out >= 1 ? 'none' : '';
      this.prologue.style.opacity = 1 - out;
      this.prologue.style.transform = `translate(-50%, -50%) scale(${1 + out * 0.06})`;
      this.proLines.forEach((p, i) => {
        const t0 = PRO_START + i * PRO_LINE;
        if (p.__cap) {
          const u = easeOut(seg(t, t0 - 250, t0 + 700));
          p.__cap.style.opacity = u;
          p.__cap.style.transform = `scale(${lerp(1.5, 1, u)})`;
          p.__cap.style.filter = `blur(${(1 - u) * 8}px) drop-shadow(0 0 ${12 + 18 * Math.sin(t / 500) ** 2}px rgba(242,193,78,.6))`;
        }
        p.__words.forEach((w, j) => {
          const u = easeOut(seg(t, t0 + j * WORD_MS, t0 + j * WORD_MS + 650));
          w.style.opacity = u;
          w.style.filter = u < 1 ? `blur(${(1 - u) * 6}px)` : '';
          w.style.transform = `translateY(${(1 - u) * 10}px)`;
        });
      });
    }

    drawClouds(t) {
      const c = this.cloudCanvas.getContext('2d');
      const VW = this.vw, VH = this.vh;
      c.clearRect(0, 0, VW, VH);
      const k = Math.max(0.7, this.scale);
      for (const cl of this.clouds) {
        const span = VW + cl.img.width * k;
        const x = ((cl.x * VW + t * cl.v * k) % span + span) % span - cl.img.width * k;
        c.globalAlpha = cl.a;
        c.drawImage(cl.img, x, cl.y * VH, cl.img.width * k, cl.img.height * k);
      }
      c.globalAlpha = 1;
      // latający dywan – przelatuje daleko na niebie
      const per = 32000, t0 = (this.S.prologue ? PRO : 0) + 9500;
      if (t > t0) {
        const u = ((t - t0) % per) / 9000;
        if (u < 1) this.drawCarpet(c, lerp(-0.12, 1.1, u) * VW, (0.26 - 0.13 * u + Math.sin(u * 9) * 0.012) * VH, 0.9 * k, t);
      }
    }

    drawCarpet(c, x, y, k, t) {
      c.save(); c.translate(x, y); c.scale(k, k); c.rotate(-0.08);
      const w = 74, hgt = 15, wave = (i) => Math.sin(t / 160 + i * 0.9) * 3;
      c.beginPath();
      for (let i = 0; i <= 8; i++) c.lineTo(-w / 2 + (w * i) / 8, wave(i));
      for (let i = 8; i >= 0; i--) c.lineTo(-w / 2 + (w * i) / 8, hgt + wave(i) * 0.8);
      c.closePath();
      c.fillStyle = '#8f1d3a'; c.fill();
      c.strokeStyle = '#f2c14e'; c.lineWidth = 1.6; c.stroke();
      c.strokeStyle = 'rgba(242,193,78,.75)'; c.lineWidth = 1;
      for (let i = 0; i < 4; i++) { const yy = hgt + wave(i < 2 ? 0 : 8) * 0.8; c.beginPath(); c.moveTo((i < 2 ? -w / 2 - 2 : w / 2 + 2), 2 + i % 2 * 9); c.lineTo((i < 2 ? -w / 2 - 7 : w / 2 + 7), 4 + i % 2 * 9 + yy * 0); c.stroke(); }
      // mała postać na dywanie (sylwetka)
      c.fillStyle = '#1a1240';
      c.beginPath(); c.ellipse(4, wave(4) - 8, 6, 9, 0, 0, 6.283); c.fill();
      c.beginPath(); c.arc(4, wave(4) - 20, 5, 0, 6.283); c.fill();
      c.restore();
    }

    drawSky(t) {
      const c = this.skyCanvas.getContext('2d');
      const VW = this.vw, VH = this.vh;
      c.clearRect(0, 0, VW, VH);
      const ks = Math.max(0.8, this.scale);
      for (const st of this.stars) {
        const s = { ...st, x: st.x * VW, y: st.y * VH, r: st.r * ks };
        const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t / s.s + s.p));
        c.globalAlpha = a;
        c.fillStyle = s.c;
        c.beginPath(); c.arc(s.x, s.y, s.r, 0, 6.283); c.fill();
        if (s.r > 1.9) { c.globalAlpha = a * 0.35; c.fillRect(s.x - 6, s.y - 0.4, 12, 0.8); c.fillRect(s.x - 0.4, s.y - 6, 0.8, 12); }
      }
      // spadające gwiazdy
      for (const [t0, x0, y0] of [[1700, 260, 90], [9800, 980, 60], [19800, 420, 140]]) {
        const period = 21000;
        const u = (((t - t0) % period) + period) % period / 900;
        if (t < t0 || u > 1) continue;
        const x = (x0 + u * 420) * VW / W, y = (y0 + u * 170) * VH / H;
        const gr = c.createLinearGradient(x - 160, y - 65, x, y);
        gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(1, `rgba(255,248,220,${0.9 * Math.sin(u * Math.PI)})`);
        c.globalAlpha = 1; c.strokeStyle = gr; c.lineWidth = 2; c.lineCap = 'round';
        c.beginPath(); c.moveTo(x - 160, y - 65); c.lineTo(x, y); c.stroke();
      }
      c.globalAlpha = 1;
    }

    drawSmoke(t, ga) {
      const S = this.S;
      const c = this.smokeCanvas.getContext('2d');
      c.clearRect(0, 0, W, H);
      c.globalCompositeOperation = 'lighter';
      const N = this.smoke.length;
      const span = S.smoke[1] - S.smoke[0];
      for (let i = 0; i < N; i++) {
        const p = this.smoke[i];
        // pierwsza fala: gęsty dym formujący dżina; potem cienka smuga zasilająca ogon (zapętlona)
        let born, life = p.life, strong = true;
        if (i < 150) born = S.smoke[0] + (i / 150) * span;
        else { strong = false; const per = 2600; born = S.genie[1] + ((i - 150) / 70) * per; if (t > born + life) born += Math.floor((t - born) / per) * per; life = 1500 + p.j * 900; }
        const u = (t - born) / life;
        if (u <= 0 || u >= 1) continue;
        const target = strong ? { x: BODY.x + p.dx * 0.9, y: BODY.y + p.dy } : { x: TIP.x + 4 + p.dx * 0.06, y: TIP.y - 40 - p.j * 60 };
        const e = strong ? ease(u) : u;
        const sw = Math.sin(u * Math.PI * 2 + p.a) * p.sw * (1 - u) * (strong ? 1 : 0.15);
        const x = lerp(TIP.x, target.x, e) + sw;
        const y = lerp(TIP.y, target.y, e) - Math.sin(u * Math.PI) * (strong ? 60 : 10);
        const r = (strong ? 14 + 70 * u : 6 + 18 * u) * (0.6 + p.r * 0.8);
        let a = Math.sin(u * Math.PI) * (strong ? 0.2 : 0.1);
        if (strong) a *= 1 - 0.7 * clamp(ga * 1.2 - 0.2);
        const col = p.c < 0.6 ? [170, 140, 255] : p.c < 0.85 ? [110, 220, 230] : [255, 210, 140];
        const gr = c.createRadialGradient(x, y, 0, x, y, r);
        gr.addColorStop(0, `rgba(${col[0]},${col[1]},${col[2]},${a})`);
        gr.addColorStop(1, `rgba(${col[0]},${col[1]},${col[2]},0)`);
        c.fillStyle = gr;
        c.beginPath(); c.arc(x, y, r, 0, 6.283); c.fill();
      }
      c.globalCompositeOperation = 'source-over';
    }

    star(c, x, y, s, rot, a, col) {
      c.save(); c.translate(x, y); c.rotate(rot); c.globalAlpha = a; c.fillStyle = col;
      c.beginPath();
      for (let k = 0; k < 8; k++) { const rr = k % 2 === 0 ? s : s * 0.22; const an = (k / 8) * Math.PI * 2; c.lineTo(Math.cos(an) * rr, Math.sin(an) * rr); }
      c.closePath(); c.fill(); c.restore();
    }

    drawFront(t, ga) {
      const S = this.S;
      const c = this.frontCanvas.getContext('2d');
      c.clearRect(0, 0, W, H);
      // iskierki przy pocieraniu lampy
      if (S.rub[0] >= 0) {
        const u = seg(t, S.rub[0], S.rub[1] + 300);
        if (u > 0 && u < 1) for (let k = 0; k < 7; k++) {
          const ph = (u * 3 + k / 7) % 1;
          const x = LAMP.x + 90 * LS + ((k * 53) % 200) * LS, y = LAMP.y + 70 * LS - ph * 70;
          this.star(c, x, y, 4 + 6 * Math.sin(ph * Math.PI), ph * 3, Math.sin(ph * Math.PI) * 0.9, '#ffe7a0');
        }
      }
      // wybuch iskier, gdy dżin się ukształtuje
      for (const [t0, cx, cy] of [[S.burst, BODY.x, BODY.y - 60]].concat(this.exitAt != null ? [[this.exitAt, HAND_R.x, HAND_R.y]] : [])) {
        for (const p of this.sparks) {
          const u = (t - t0 - p.delay * 0.5) / p.life;
          if (u <= 0 || u >= 1) continue;
          const d = easeOut(u) * p.d;
          this.star(c, cx + Math.cos(p.a) * d, cy + Math.sin(p.a) * d * 0.8 + u * 30, p.s * (1 - u * 0.6), p.rot + u * 2, Math.sin(u * Math.PI), u < 0.5 ? '#fff6d6' : '#ffd36b');
        }
      }
      // spokojne iskierki wokół dżina
      if (ga >= 1) for (const s of this.idleSparks) {
        const u = ((t + s.p) % 3200) / 3200;
        this.star(c, s.x, s.y - u * 30, s.s * Math.sin(u * Math.PI), u * 2, Math.sin(u * Math.PI) * 0.7, '#ffe9b0');
      }
    }

    sound(t) {
      if (!this.audio.on || this.opts.video) return;
      const S = this.S;
      const cue = (name, at, fn) => { if (at >= 0 && t >= at && !this.cues.has(name)) { this.cues.add(name); if (t - at < 600) fn(); } };
      if (S.prologue) cue('pro', 300, () => this.audio.harp());
      cue('rub', S.rub[0], () => this.audio.shimmer());
      cue('lid', S.lid, () => this.audio.whoosh());
      cue('genie', S.genie[0] + 300, () => this.audio.chime());
    }

    destroy() {
      window.removeEventListener('resize', this.onResize);
      this.audio.close();
      this.root.remove();
    }
  }

  // ─────────── dźwięk (syntezowany, bez plików) ───────────
  class IntroAudio {
    constructor(on) { this.on = !!on; this.ctx = null; }
    ensure() {
      if (!this.ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return null;
        this.ctx = new AC();
        this.master = this.ctx.createGain(); this.master.gain.value = 0.18;
        const delay = this.ctx.createDelay(); delay.delayTime.value = 0.23;
        const fb = this.ctx.createGain(); fb.gain.value = 0.35;
        delay.connect(fb); fb.connect(delay);
        this.master.connect(this.ctx.destination); this.master.connect(delay); delay.connect(this.ctx.destination);
      }
      return this.ctx;
    }
    tone(freq, at, dur, type = 'triangle', vol = 0.5) {
      const c = this.ensure(); if (!c) return;
      const o = c.createOscillator(), g = c.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(0, c.currentTime + at);
      g.gain.linearRampToValueAtTime(vol, c.currentTime + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + at + dur);
      o.connect(g); g.connect(this.master); o.start(c.currentTime + at); o.stop(c.currentTime + at + dur + 0.05);
    }
    chime() { [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => this.tone(f, i * 0.09, 1.4, 'triangle', 0.4)); }
    harp() { [392, 440, 523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5].forEach((f, i) => this.tone(f, i * 0.075, 1.8, 'triangle', 0.22)); }
    shimmer() { [1760, 2093, 2349, 2637, 2093, 2637, 3136].forEach((f, i) => this.tone(f, i * 0.12, 0.5, 'sine', 0.18)); }
    whoosh() {
      const c = this.ensure(); if (!c) return;
      const len = c.sampleRate * 1.4, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.sin((i / len) * Math.PI);
      const src = c.createBufferSource(); src.buffer = buf;
      const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 1.2;
      f.frequency.setValueAtTime(300, c.currentTime); f.frequency.exponentialRampToValueAtTime(2400, c.currentTime + 1.3);
      const g = c.createGain(); g.gain.value = 0.5;
      src.connect(f); f.connect(g); g.connect(this.master); src.start();
    }
    close() { try { if (this.ctx) this.ctx.close(); } catch (_) { /* ignore */ } }
  }

  root.Intro = Intro;
  root.INTRO_TIMES = { FULL, SHORT, PRO };
})(window);
