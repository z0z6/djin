'use strict';
// Elementy sceny intro: lampa, poduszka, tło (księżyc, wydmy, pałac) – SVG.
(function (root) {
  // Lampa (viewBox 360×180). Wylot dzióbka: (352, 62).
  const lamp = () => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 180" class="lamp-svg" aria-hidden="true">
  <defs>
    <linearGradient id="lp-gold" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff3c4"/><stop offset="0.35" stop-color="#f7cf5a"/><stop offset="0.75" stop-color="#c98d1f"/><stop offset="1" stop-color="#7d5410"/>
    </linearGradient>
    <linearGradient id="lp-gold-side" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0" stop-color="#8a5c12"/><stop offset="0.3" stop-color="#e8b23a"/><stop offset="0.55" stop-color="#ffe9a0"/><stop offset="0.8" stop-color="#d59a28"/><stop offset="1" stop-color="#7d5410"/>
    </linearGradient>
    <linearGradient id="lp-shine" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="360" y2="40">
      <stop id="lp-shine-a" offset="0" stop-color="#fff" stop-opacity="0"/>
      <stop id="lp-shine-b" offset="0.05" stop-color="#fff" stop-opacity="0.85"/>
      <stop id="lp-shine-c" offset="0.1" stop-color="#fff" stop-opacity="0"/>
    </linearGradient>
    <clipPath id="lp-clip"><path id="lp-body-clip" d="M88 112 C 88 82, 128 68, 175 68 C 222 68, 258 80, 268 102 C 292 96, 322 80, 344 58 C 351 53, 359 58, 353 65 C 332 92, 302 118, 264 128 C 246 144, 206 150, 172 150 C 124 150, 88 138, 88 112 Z"/></clipPath>
  </defs>
  <g id="lp-all">
    <!-- uchwyt -->
    <path fill="none" stroke="url(#lp-gold-side)" stroke-width="11" stroke-linecap="round" d="M96 98 C 52 84, 40 140, 98 130"/>
    <path fill="none" stroke="#fff3c4" stroke-opacity="0.6" stroke-width="2" stroke-linecap="round" d="M90 94 C 60 88, 50 116, 62 126"/>
    <!-- stopka -->
    <path fill="url(#lp-gold-side)" d="M140 144 L 202 144 L 222 164 C 200 172, 142 172, 120 164 Z"/>
    <ellipse cx="171" cy="165" rx="52" ry="8" fill="url(#lp-gold)"/>
    <!-- korpus z dzióbkiem -->
    <path fill="url(#lp-gold-side)" d="M88 112 C 88 82, 128 68, 175 68 C 222 68, 258 80, 268 102 C 292 96, 322 80, 344 58 C 351 53, 359 58, 353 65 C 332 92, 302 118, 264 128 C 246 144, 206 150, 172 150 C 124 150, 88 138, 88 112 Z"/>
    <path fill="url(#lp-gold)" opacity="0.55" d="M88 112 C 88 82, 128 68, 175 68 C 222 68, 258 80, 268 102 C 240 92, 210 88, 175 88 C 132 88, 98 98, 88 112 Z"/>
    <!-- grawer -->
    <path fill="none" stroke="#7d5410" stroke-opacity="0.55" stroke-width="2" d="M100 118 C 140 130, 210 132, 258 118"/>
    <path fill="none" stroke="#7d5410" stroke-opacity="0.45" stroke-width="1.6" d="M120 124 c 6 -8 14 -8 18 0 c 4 8 12 8 18 0 c 6 -8 14 -8 18 0 c 4 8 12 8 18 0 c 6 -8 14 -8 18 0 c 4 8 12 8 18 0"/>
    <path fill="none" stroke="#fff6cf" stroke-opacity="0.75" stroke-width="3" stroke-linecap="round" d="M118 90 C 140 80, 170 78, 196 80"/>
    <path fill="none" stroke="#fff6cf" stroke-opacity="0.5" stroke-width="2" stroke-linecap="round" d="M286 98 C 304 88, 322 76, 338 62"/>
    <!-- przesuwający się błysk -->
    <rect x="0" y="40" width="360" height="130" fill="url(#lp-shine)" clip-path="url(#lp-clip)" opacity="0.9"/>
    <!-- pokrywka -->
    <g id="lp-lid">
      <ellipse cx="171" cy="72" rx="36" ry="7" fill="url(#lp-gold)"/>
      <path fill="url(#lp-gold-side)" d="M140 72 C 142 50, 200 50, 202 72 Z"/>
      <path fill="none" stroke="#fff6cf" stroke-opacity="0.7" stroke-width="2" stroke-linecap="round" d="M152 62 C 160 54, 176 52, 186 56"/>
      <rect x="168" y="38" width="6" height="12" rx="2" fill="url(#lp-gold-side)"/>
      <circle cx="171" cy="36" r="8" fill="url(#lp-gold)"/>
      <circle cx="168" cy="33" r="2.4" fill="#fffbe6" opacity="0.9"/>
      <circle cx="171" cy="62" r="4" fill="#1fb5a5" stroke="#7d5410" stroke-width="1"/>
    </g>
  </g>
</svg>`;

  // Poduszka pod lampą (viewBox 420×120)
  const cushion = () => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 120" class="cushion-svg" aria-hidden="true">
  <defs>
    <radialGradient id="cu-vel" cx="0.45" cy="0.3" r="0.8"><stop offset="0" stop-color="#8e2d6f"/><stop offset="0.6" stop-color="#5b1650"/><stop offset="1" stop-color="#2c0a2c"/></radialGradient>
    <linearGradient id="cu-gold" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe9a0"/><stop offset="1" stop-color="#b9821c"/></linearGradient>
  </defs>
  <ellipse cx="210" cy="104" rx="190" ry="14" fill="#000" opacity="0.35"/>
  <path fill="url(#cu-vel)" d="M30 66 C 30 36, 110 24, 210 24 C 310 24, 390 36, 390 66 C 390 92, 310 104, 210 104 C 110 104, 30 92, 30 66 Z"/>
  <path fill="none" stroke="url(#cu-gold)" stroke-width="3" d="M42 70 C 90 92, 330 92, 378 70"/>
  <path fill="none" stroke="#ff9fd8" stroke-opacity="0.25" stroke-width="3" stroke-linecap="round" d="M90 40 C 150 30, 250 30, 320 40"/>
  <g fill="url(#cu-gold)">
    <path d="M26 64 l -10 34 l 8 -2 l 6 -30 z"/><circle cx="26" cy="64" r="6"/>
    <path d="M394 64 l 10 34 l -8 -2 l -6 -30 z"/><circle cx="394" cy="64" r="6"/>
  </g>
</svg>`;

  // Tło: księżyc, wydmy i sylwetka pałacu (współrzędne sceny 1600×1000)
  const backdrop = () => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" class="backdrop-svg" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
  <defs>
    <radialGradient id="bd-moon-glow" cx="0.5" cy="0.5" r="0.5"><stop offset="0" stop-color="#fff4cf" stop-opacity="0.55"/><stop offset="0.4" stop-color="#f7d98a" stop-opacity="0.16"/><stop offset="1" stop-color="#f7d98a" stop-opacity="0"/></radialGradient>
    <linearGradient id="bd-dune1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1d63"/><stop offset="1" stop-color="#140d38"/></linearGradient>
    <linearGradient id="bd-dune2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2580"/><stop offset="1" stop-color="#1a1046"/></linearGradient>
    <linearGradient id="bd-dune3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#22175a"/><stop offset="1" stop-color="#0b0726"/></linearGradient>
    <linearGradient id="bd-palace" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d1350"/><stop offset="1" stop-color="#120b36"/></linearGradient>
  </defs>
  <g id="bd-moon">
    <g transform="translate(-130 -40)"><circle cx="1360" cy="150" r="150" fill="url(#bd-moon-glow)"/>
    <path fill="#fff5d6" d="M1392 92 A 66 66 0 1 0 1408 214 A 54 54 0 1 1 1392 92 Z"/></g>
  </g>
  <!-- pałac (w oddali, po lewej) -->
  <g transform="translate(250 800) scale(0.72) translate(-1295 -790)">
  <g fill="url(#bd-palace)">
    <rect x="1130" y="640" width="330" height="150"/>
    <path d="M1200 640 C 1200 560, 1295 520, 1295 470 C 1295 520, 1390 560, 1390 640 Z"/>
    <rect x="1287" y="440" width="16" height="34"/>
    <circle cx="1295" cy="434" r="8"/>
    <path d="M1140 640 C 1140 600, 1180 590, 1180 560 C 1180 590, 1220 600, 1220 640 Z"/>
    <path d="M1370 640 C 1370 600, 1410 590, 1410 560 C 1410 590, 1450 600, 1450 640 Z"/>
    <rect x="1098" y="520" width="22" height="270"/><path d="M1094 520 L 1109 470 L 1124 520 Z"/><rect x="1092" y="560" width="34" height="8"/>
    <rect x="1470" y="500" width="22" height="290"/><path d="M1466 500 L 1481 448 L 1496 500 Z"/><rect x="1464" y="544" width="34" height="8"/>
  </g>
  <g fill="#ffd27a" id="bd-windows">
    <path d="M1170 690 v -18 a 8 8 0 0 1 16 0 v 18 z" opacity="0.8"/>
    <path d="M1240 690 v -22 a 9 9 0 0 1 18 0 v 22 z" opacity="0.6"/>
    <path d="M1285 690 v -26 a 10 10 0 0 1 20 0 v 26 z" opacity="0.9"/>
    <path d="M1332 690 v -22 a 9 9 0 0 1 18 0 v 22 z" opacity="0.55"/>
    <path d="M1404 690 v -18 a 8 8 0 0 1 16 0 v 18 z" opacity="0.75"/>
    <rect x="1105" y="600" width="8" height="14" rx="4" opacity="0.7"/>
    <rect x="1477" y="590" width="8" height="14" rx="4" opacity="0.6"/>
  </g>
  </g>
  <!-- wydmy -->
  <path fill="url(#bd-dune2)" d="M0 760 C 220 690, 420 700, 640 742 C 860 784, 1040 700, 1260 720 C 1420 734, 1520 760, 1600 752 L 1600 1000 L 0 1000 Z" opacity="0.95"/>
  <path fill="url(#bd-dune1)" d="M0 830 C 260 790, 520 800, 760 850 C 980 896, 1240 820, 1600 842 L 1600 1000 L 0 1000 Z"/>
  <path fill="url(#bd-dune3)" d="M0 920 C 300 880, 700 900, 1000 930 C 1240 954, 1440 930, 1600 920 L 1600 1000 L 0 1000 Z"/>
</svg>`;

  // Złota rama „księgi baśni” (współrzędne sceny 1600×1000): podwójna linia, zawijasy w narożnikach, kartusz u góry
  const frame = () => {
    const corner = `<g class="fr-corner">
      <path d="M44 150 C 44 96, 96 44, 150 44" fill="none" stroke="url(#fr-gold)" stroke-width="3"/>
      <path d="M58 118 C 58 84, 84 58, 118 58" fill="none" stroke="url(#fr-gold)" stroke-width="1.6" stroke-opacity=".8"/>
      <path d="M44 44 C 70 44, 92 56, 100 78 C 106 96, 92 108, 80 100 C 70 94, 74 80, 86 82" fill="none" stroke="url(#fr-gold)" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M44 44 C 44 70, 56 92, 78 100 C 96 106, 108 92, 100 80 C 94 70, 80 74, 82 86" fill="none" stroke="url(#fr-gold)" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M150 44 C 170 36, 186 40, 196 50 C 184 46, 170 48, 160 54 Z" fill="url(#fr-gold)"/>
      <path d="M44 150 C 36 170, 40 186, 50 196 C 46 184, 48 170, 54 160 Z" fill="url(#fr-gold)"/>
      <circle cx="44" cy="44" r="6" fill="url(#fr-gold)"/><circle cx="44" cy="44" r="2.5" fill="#e0245e"/>
    </g>`;
    return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 1000" class="frame-svg" aria-hidden="true">
  <defs>
    <linearGradient id="fr-gold" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1b8"/><stop offset="0.45" stop-color="#e9b544"/><stop offset="1" stop-color="#9c6a14"/></linearGradient>
  </defs>
  <rect x="26" y="26" width="1548" height="948" rx="10" fill="none" stroke="url(#fr-gold)" stroke-width="2.4" stroke-opacity=".85"/>
  <rect x="36" y="36" width="1528" height="928" rx="6" fill="none" stroke="url(#fr-gold)" stroke-width="1" stroke-opacity=".5" stroke-dasharray="2 7"/>
  ${corner}
  <g transform="translate(1600 0) scale(-1 1)">${corner}</g>
  <g transform="translate(0 1000) scale(1 -1)">${corner}</g>
  <g transform="translate(1600 1000) scale(-1 -1)">${corner}</g>
  <g class="fr-top">
    <path d="M700 26 C 730 26, 750 8, 800 8 C 850 8, 870 26, 900 26" fill="#120c33" stroke="url(#fr-gold)" stroke-width="2.4"/>
    <path d="M800 10 l 7 12 l 12 4 l -12 4 l -7 12 l -7 -12 l -12 -4 l 12 -4 z" fill="url(#fr-gold)"/>
    <path d="M640 26 C 660 40, 690 40, 710 30 M960 26 C 940 40, 910 40, 890 30" fill="none" stroke="url(#fr-gold)" stroke-width="1.8" stroke-linecap="round"/>
  </g>
  <g class="fr-bottom" transform="translate(0 1000) scale(1 -1)">
    <path d="M740 26 C 760 26, 775 14, 800 14 C 825 14, 840 26, 860 26" fill="none" stroke="url(#fr-gold)" stroke-width="2"/>
    <circle cx="800" cy="22" r="4" fill="url(#fr-gold)"/>
  </g>
</svg>`;
  };

  root.Scene = { lamp, cushion, backdrop, frame };
})(window);
