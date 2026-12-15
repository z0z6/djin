'use strict';
// Dżin Djina – oryginalna postać (SVG): lawendowy duch lampy w kremowym turbanie z piórem,
// szmaragdowej kamizelce ze złotą lamówką, z podkręconym wąsem i ogonem z dymu.
// Części animowane mają identyfikatory: g-float, g-arm-l (macha), g-forearm-l, g-arm-r, g-eyes, g-tail, g-mouth.
(function (root) {
  const svg = (opts = {}) => {
    const id = opts.id || 'genie';
    const p = (s) => `${id}-${s}`;
    return `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 420 660" class="genie-svg" id="${id}" aria-label="Dżin Djin" role="img">
  <defs>
    <linearGradient id="${p('skin')}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#d9ccff"/><stop offset="0.55" stop-color="#b19cf6"/><stop offset="1" stop-color="#8a71e6"/>
    </linearGradient>
    <radialGradient id="${p('face')}" cx="0.42" cy="0.38" r="0.75">
      <stop offset="0" stop-color="#ece4ff"/><stop offset="0.5" stop-color="#c3b1fb"/><stop offset="1" stop-color="#9a83ee"/>
    </radialGradient>
    <linearGradient id="${p('tail')}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#b6a2f8" stop-opacity="1"/>
      <stop offset="0.35" stop-color="#9c86f3" stop-opacity="0.92"/>
      <stop offset="0.7" stop-color="#6fd0e6" stop-opacity="0.55"/>
      <stop offset="1" stop-color="#5ee7df" stop-opacity="0"/>
    </linearGradient>
    <linearGradient id="${p('gold')}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff1b8"/><stop offset="0.45" stop-color="#f6c94c"/><stop offset="1" stop-color="#b9821c"/>
    </linearGradient>
    <linearGradient id="${p('turban')}" x1="0" y1="0" x2="0.3" y2="1">
      <stop offset="0" stop-color="#fffaf0"/><stop offset="0.6" stop-color="#f3e3c3"/><stop offset="1" stop-color="#d8bf92"/>
    </linearGradient>
    <linearGradient id="${p('vest')}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#169b8c"/><stop offset="1" stop-color="#0b5a52"/>
    </linearGradient>
    <linearGradient id="${p('ruby')}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#ff8fa8"/><stop offset="0.5" stop-color="#e0245e"/><stop offset="1" stop-color="#8f0f3a"/>
    </linearGradient>
    <linearGradient id="${p('feather')}" x1="0" y1="1" x2="1" y2="0">
      <stop offset="0" stop-color="#1fb5a5"/><stop offset="0.6" stop-color="#58e3cf"/><stop offset="1" stop-color="#c8fff5"/>
    </linearGradient>
    <filter id="${p('soft')}" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="34"/></filter>
    <filter id="${p('wispblur')}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3"/></filter>
    <filter id="${p('glow')}" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="14" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
  </defs>

  <g id="${p('float')}">
    <!-- poświata -->
    <ellipse cx="210" cy="290" rx="150" ry="210" fill="#8b6cff" opacity="0.22" filter="url(#${p('soft')})"/>

    <!-- ogon z dymu -->
    <g id="${p('tail')}">
      <path id="${p('tail-path')}" fill="url(#${p('tail')})" d="M150 372 C 140 440, 210 470, 228 520 C 246 568, 190 600, 205 640 C 214 600, 262 575, 250 520 C 238 470, 290 430, 272 372 Z"/>
      <path id="${p('tail-wisp2')}" fill="none" stroke="#c9bcff" stroke-opacity="0.22" stroke-width="12" filter="url(#${p('wispblur')})" stroke-linecap="round" d="M266 400 C 300 430, 286 470, 258 488"/>
      <path id="${p('tail-wisp3')}" fill="none" stroke="#9fe9f0" stroke-opacity="0.16" stroke-width="10" filter="url(#${p('wispblur')})" stroke-linecap="round" d="M160 420 C 128 450, 150 500, 188 520"/>
      <path id="${p('tail-wisp')}" fill="none" stroke="#e3dbff" stroke-opacity="0.45" stroke-width="3" stroke-linecap="round" d="M190 400 C 200 450, 245 470, 236 520 C 230 552, 205 572, 212 600"/>
    </g>

    <!-- tułów -->
    <path fill="url(#${p('skin')})" d="M146 240 C 128 262, 126 318, 146 352 L 156 384 L 264 384 L 274 352 C 294 318, 292 262, 274 240 C 250 226, 170 226, 146 240 Z"/>
    <!-- mięśnie / cień -->
    <path fill="none" stroke="#7a5fd6" stroke-opacity="0.45" stroke-width="3" stroke-linecap="round" d="M182 272 C 196 282, 224 282, 238 272 M210 286 L 210 340 M190 318 C 200 322, 220 322, 230 318 M192 342 C 202 346, 218 346, 228 342"/>
    <!-- kamizelka -->
    <path fill="url(#${p('vest')})" d="M146 240 C 160 232, 178 229, 192 230 L 180 300 L 168 386 L 156 384 L 146 352 C 126 318, 128 262, 146 240 Z"/>
    <path fill="url(#${p('vest')})" d="M274 240 C 260 232, 242 229, 228 230 L 240 300 L 252 386 L 264 384 L 274 352 C 294 318, 292 262, 274 240 Z"/>
    <path fill="none" stroke="url(#${p('gold')})" stroke-width="4" stroke-linecap="round" d="M192 231 L 180 300 L 168 384 M228 231 L 240 300 L 252 384"/>
    <g fill="#f6c94c"><circle cx="160" cy="276" r="3"/><circle cx="156" cy="300" r="3"/><circle cx="158" cy="324" r="3"/><circle cx="260" cy="276" r="3"/><circle cx="264" cy="300" r="3"/><circle cx="262" cy="324" r="3"/></g>
    <!-- pas -->
    <path fill="url(#${p('gold')})" d="M152 366 C 190 378, 230 378, 268 366 L 266 392 C 230 404, 190 404, 154 392 Z"/>
    <path fill="#c0392b" d="M210 372 l 9 12 l -9 12 l -9 -12 z" />
    <path fill="#ffd2dc" opacity="0.7" d="M210 376 l 4 6 l -4 4 l -3 -5 z" />

    <!-- prawa ręka dżina (po prawej stronie obrazu) – gest zaproszenia -->
    <g id="${p('arm-r')}">
      <path fill="none" stroke="url(#${p('skin')})" stroke-width="30" stroke-linecap="round" d="M270 252 C 300 268, 318 300, 320 334"/>
      <path fill="none" stroke="url(#${p('gold')})" stroke-width="32" stroke-linecap="butt" d="M300 278 L 307 290" />
      <g id="${p('forearm-r')}">
        <path fill="none" stroke="url(#${p('skin')})" stroke-width="26" stroke-linecap="round" d="M320 334 C 330 352, 344 362, 362 362"/>
        <path fill="none" stroke="url(#${p('gold')})" stroke-width="28" d="M344 359 L 350 361"/>
        <!-- dłoń otwarta, wewnętrzną stroną do góry -->
        <path fill="url(#${p('face')})" d="M356 350 C 372 340, 392 340, 402 346 C 408 350, 404 356, 396 356 L 386 356 C 398 358, 404 364, 398 370 C 390 376, 372 376, 362 374 C 352 372, 348 360, 356 350 Z"/>
        <path fill="none" stroke="#8a71e6" stroke-opacity="0.6" stroke-width="2" d="M382 356 L 394 356"/>
      </g>
    </g>

    <!-- lewa ręka dżina (po lewej stronie obrazu) – macha -->
    <g id="${p('arm-l')}">
      <path fill="none" stroke="url(#${p('skin')})" stroke-width="30" stroke-linecap="round" d="M150 252 C 124 240, 106 220, 100 196"/>
      <path fill="none" stroke="url(#${p('gold')})" stroke-width="32" d="M124 236 L 116 228"/>
      <g id="${p('forearm-l')}">
        <path fill="none" stroke="url(#${p('skin')})" stroke-width="26" stroke-linecap="round" d="M100 196 C 94 172, 92 150, 96 130"/>
        <path fill="none" stroke="url(#${p('gold')})" stroke-width="28" d="M95 150 L 95 142"/>
        <!-- dłoń -->
        <g>
          <path fill="url(#${p('face')})" d="M80 124 C 78 104, 84 92, 90 92 C 94 92, 95 100, 95 108 L 96 84 C 96 76, 106 76, 106 84 L 106 104 L 110 80 C 111 72, 121 73, 120 82 L 117 106 L 122 90 C 124 83, 133 85, 131 93 L 124 120 C 132 116, 140 118, 140 124 C 140 130, 128 136, 120 144 C 110 152, 86 150, 82 136 Z"/>
        </g>
      </g>
    </g>

    <!-- szyja -->
    <path fill="url(#${p('skin')})" d="M190 196 L 230 196 L 234 238 C 220 246, 200 246, 186 238 Z"/>
    <!-- naszyjnik -->
    <path fill="none" stroke="url(#${p('gold')})" stroke-width="5" stroke-linecap="round" d="M182 236 C 196 252, 224 252, 238 236"/>
    <circle cx="210" cy="250" r="6" fill="#1fb5a5" stroke="#f6c94c" stroke-width="2"/>

    <!-- uszy -->
    <path fill="url(#${p('skin')})" d="M169 144 C 158 142, 148 136, 141 124 C 146 144, 154 160, 169 168 Z"/>
    <path fill="url(#${p('skin')})" d="M251 144 C 262 142, 272 136, 279 124 C 274 144, 266 160, 251 168 Z"/>
    <path fill="none" stroke="#8a71e6" stroke-opacity="0.6" stroke-width="2" d="M165 150 C 158 148, 152 144, 148 138 M255 150 C 262 148, 268 144, 272 138"/>
    <circle cx="160" cy="173" r="7" fill="none" stroke="url(#${p('gold')})" stroke-width="3.5"/>
    <circle cx="260" cy="173" r="7" fill="none" stroke="url(#${p('gold')})" stroke-width="3.5"/>

    <!-- głowa -->
    <path fill="url(#${p('face')})" d="M166 132 C 166 104, 186 92, 210 92 C 234 92, 254 104, 254 132 L 254 160 C 254 190, 234 212, 210 212 C 186 212, 166 190, 166 160 Z"/>
    <!-- policzki -->
    <ellipse cx="184" cy="178" rx="10" ry="6" fill="#ff9ec4" opacity="0.35"/>
    <ellipse cx="236" cy="178" rx="10" ry="6" fill="#ff9ec4" opacity="0.35"/>
    <!-- brwi -->
    <path fill="#2b1d5c" d="M176 140 C 184 130, 198 130, 204 138 C 196 136, 186 137, 178 143 Z"/>
    <path fill="#2b1d5c" d="M244 140 C 236 130, 222 130, 216 138 C 224 136, 234 137, 242 143 Z"/>
    <!-- oczy -->
    <g id="${p('eyes')}">
      <path fill="#fff" d="M178 156 C 184 146, 200 146, 204 156 C 200 164, 184 164, 178 156 Z"/>
      <path fill="#fff" d="M216 156 C 220 146, 236 146, 242 156 C 236 164, 220 164, 216 156 Z"/>
      <circle cx="192" cy="155" r="6" fill="#4a2fa3"/><circle cx="229" cy="155" r="6" fill="#4a2fa3"/>
      <circle cx="192" cy="155" r="3" fill="#160b36"/><circle cx="229" cy="155" r="3" fill="#160b36"/>
      <circle cx="194" cy="152.5" r="1.8" fill="#fff"/><circle cx="231" cy="152.5" r="1.8" fill="#fff"/>
      <path fill="none" stroke="#2b1d5c" stroke-width="2" stroke-linecap="round" d="M178 156 C 184 146, 200 146, 204 156 M216 156 C 220 146, 236 146, 242 156"/>
    </g>
    <!-- nos -->
    <path fill="none" stroke="#7a5fd6" stroke-width="3" stroke-linecap="round" d="M210 160 C 206 172, 204 178, 212 180"/>
    <!-- uśmiech -->
    <g id="${p('mouth')}">
      <path fill="#5b2a6e" d="M192 192 C 200 204, 220 204, 228 192 C 220 196, 200 196, 192 192 Z"/>
      <path fill="#fff" d="M196 193.5 C 204 197, 216 197, 224 193.5 L 223 195.5 C 215 198, 205 198, 197 195.5 Z"/>
    </g>
    <!-- podkręcony wąs -->
    <path fill="#2b1d5c" d="M210 184 C 200 180, 188 182, 180 188 C 172 194, 162 192, 160 184 C 158 178, 164 174, 168 178 C 166 182, 170 186, 176 182 C 186 174, 200 174, 210 180 C 220 174, 234 174, 244 182 C 250 186, 254 182, 252 178 C 256 174, 262 178, 260 184 C 258 192, 248 194, 240 188 C 232 182, 220 180, 210 184 Z"/>

    <!-- turban -->
    <g>
      <path fill="url(#${p('turban')})" d="M156 136 C 146 100, 166 62, 210 56 C 254 62, 274 100, 264 136 C 250 124, 232 118, 210 118 C 188 118, 170 124, 156 136 Z"/>
      <path fill="none" stroke="#d2b47c" stroke-width="3" stroke-linecap="round" d="M162 118 C 186 96, 236 90, 258 112 M160 100 C 186 76, 232 72, 254 92 M172 78 C 196 62, 230 64, 246 78"/>
      <path fill="none" stroke="#c8a466" stroke-opacity="0.6" stroke-width="2" d="M166 128 C 190 112, 232 110, 256 126"/>
      <!-- czubek -->
      <path fill="url(#${p('turban')})" d="M204 60 C 202 46, 212 38, 222 42 C 214 44, 212 52, 216 58 Z"/>
      <!-- pióro -->
      <path fill="url(#${p('feather')})" d="M214 104 C 226 76, 252 52, 286 40 C 280 58, 262 82, 230 104 Z"/>
      <path fill="none" stroke="#0f766e" stroke-width="2" d="M216 104 C 236 82, 258 62, 284 42"/>
      <path fill="none" stroke="#c8fff5" stroke-opacity="0.7" stroke-width="1.5" d="M236 84 L 248 66 M246 76 L 262 58 M256 68 L 272 52"/>
      <!-- klejnot -->
      <path fill="url(#${p('gold')})" d="M210 92 C 222 92, 228 102, 228 110 C 228 122, 218 128, 210 128 C 202 128, 192 122, 192 110 C 192 102, 198 92, 210 92 Z"/>
      <path fill="url(#${p('ruby')})" d="M210 97 C 218 100, 222 106, 222 111 C 222 118, 216 122, 210 122 C 204 122, 198 118, 198 111 C 198 106, 202 100, 210 97 Z"/>
      <path fill="#fff" opacity="0.75" d="M205 104 C 207 101, 211 101, 212 103 C 209 104, 207 106, 206 108 Z"/>
    </g>
  </g>
</svg>`;
  };
  root.GenieSVG = svg;
  if (typeof module === 'object' && module.exports) module.exports = svg;
})(typeof window !== 'undefined' ? window : globalThis);
