'use strict';
// Nagrywa intro Djina klatka po klatce do pliku MP4 (podgląd do prezentacji, strona projektu).
// Uruchom: npx electron scripts/render-intro.js [plik.mp4] [szerokość] [wysokość]
// (na serwerze bez ekranu: xvfb-run -a -s "-screen 0 1920x1080x24" npx electron scripts/render-intro.js)
// Wymaga ffmpeg w PATH.
const { app, BrowserWindow } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const out = path.resolve(args[0] || 'intro-djin.mp4');
const W = Number(args[1]) || 1920, H = Number(args[2]) || 1080;
const FPS = 30;

app.commandLine.appendSwitch('force-device-scale-factor', '1');
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: W, height: H, useContentSize: true, show: true, frame: false, backgroundColor: '#000000', webPreferences: { sandbox: true, contextIsolation: true } });
  await win.loadFile(path.join(__dirname, '..', 'src', 'shell', 'index.html'), { search: 'video=full' });
  await new Promise((r) => setTimeout(r, 1200)); // fonty
  // dżin kończy mówić → przycisk → chwila na przeczytanie → „życzenie” i błysk
  const cta = await win.webContents.executeJavaScript('window.__introCta');
  const exitAt = cta + 3200;
  const end = exitAt + 1100;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'djin-intro-'));
  let n = 0;
  for (let t = 0; t <= end; t += 1000 / FPS) {
    if (t >= exitAt && t - 1000 / FPS < exitAt) await win.webContents.executeJavaScript(`window.__introExit(${exitAt})`);
    await win.webContents.executeJavaScript(`window.__introFrame(${t})`);
    await new Promise((r) => setTimeout(r, 12));
    const img = await win.webContents.capturePage();
    fs.writeFileSync(path.join(dir, `f${String(n++).padStart(5, '0')}.jpg`), img.toJPEG(92));
  }
  console.log(`klatki: ${n} → ${dir}`);
  const r = spawnSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', String(FPS), '-i', path.join(dir, 'f%05d.jpg'), '-vf', `scale=${W}:${H}`, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', out], { stdio: 'inherit' });
  if (r.status === 0) console.log('zapisano', out);
  fs.rmSync(dir, { recursive: true, force: true });
  app.quit();
});
