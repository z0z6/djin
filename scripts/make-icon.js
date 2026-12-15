'use strict';
// Ikona Djina (build/icon.png, src/shell/assets/icon.png): złota lampa z fioletowym dymem na nocnym niebie.
// Użycie: node scripts/make-icon.js && rsvg-convert -w 512 build/icon.svg -o build/icon.png
const fs = require('fs');
const path = require('path');
global.window = {};
require('../src/shell/scene.js');
const lamp = window.Scene.lamp().replace('<svg ', '<svg x="86" y="250" width="340" height="170" ');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" width="512" height="512">
  <defs>
    <radialGradient id="ic-bg" cx="0.5" cy="0.35" r="0.8"><stop offset="0" stop-color="#3b2a8f"/><stop offset="0.6" stop-color="#1b1350"/><stop offset="1" stop-color="#0c0a22"/></radialGradient>
    <linearGradient id="ic-smoke" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#b8a6ff" stop-opacity="0.95"/><stop offset="1" stop-color="#5ee7df" stop-opacity="0.15"/></linearGradient>
    <linearGradient id="ic-ring" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe7a3"/><stop offset="1" stop-color="#c98d1f"/></linearGradient>
    <filter id="ic-blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="5"/></filter>
  </defs>
  <rect x="16" y="16" width="480" height="480" rx="108" fill="url(#ic-bg)"/>
  <rect x="24" y="24" width="464" height="464" rx="100" fill="none" stroke="url(#ic-ring)" stroke-opacity="0.55" stroke-width="4"/>
  <g fill="#fff"><circle cx="120" cy="120" r="3"/><circle cx="380" cy="96" r="2.4"/><circle cx="420" cy="200" r="2"/><circle cx="90" cy="230" r="2"/><circle cx="200" cy="80" r="1.8"/></g>
  <path fill="#fff5d6" d="M392 112 A 40 40 0 1 0 404 186 A 33 33 0 1 1 392 112 Z"/>
  <path d="M398 300 C 430 250, 360 220, 330 180 C 300 140, 350 110, 320 70" fill="none" stroke="url(#ic-smoke)" stroke-width="34" stroke-linecap="round" filter="url(#ic-blur)"/>
  <path d="M398 300 C 430 250, 360 220, 330 180 C 300 140, 350 110, 320 70" fill="none" stroke="#e8e0ff" stroke-opacity="0.7" stroke-width="6" stroke-linecap="round"/>
  <path fill="#ffe7a3" d="M252 110 l 6 16 l 16 6 l -16 6 l -6 16 l -6 -16 l -16 -6 l 16 -6 z"/>
  ${lamp}
</svg>`;
fs.writeFileSync(path.join(__dirname, '..', 'build', 'icon.svg'), svg);
console.log('build/icon.svg');
