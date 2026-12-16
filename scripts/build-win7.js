'use strict';
// Djin dla Windows 7/8/8.1 x64 – wersja przenośna (portable) na Electronie 22, ostatnim działającym na Windows 7
// (Chromium 108, Node 16). Zgodność zapewnia src/main/compat.js (BrowserView, registerBufferProtocol).
// Uruchom na Windows (lub w CI): node scripts/build-win7.js  →  dist-win7/
const { build, Platform, Arch } = require('electron-builder');
const pkg = require('../package.json');

const ELECTRON_WIN7 = '22.3.27';
const v = pkg.version;

build({
  targets: Platform.WINDOWS.createTarget(['portable'], Arch.x64),
  publish: 'never',
  config: {
    ...pkg.build,
    electronVersion: ELECTRON_WIN7,
    directories: { output: 'dist-win7', buildResources: 'build' },
    portable: { artifactName: `Djin-${v}-win7-portable.\${ext}` }
  }
}).then((files) => { console.log('Zbudowano:\n' + files.join('\n')); }).catch((e) => { console.error(e); process.exit(1); });
