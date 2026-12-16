'use strict';
// Zgodność z Electronem 22 – ostatnią wersją działającą na Windows 7/8/8.1 (wersja „win7”).
// Nowe API (Electron 25–30+) mają tu odpowiedniki dla starszej wersji:
//  • BaseWindow + WebContentsView (30+) → BrowserWindow + BrowserView
//  • protocol.handle (25+)              → protocol.registerBufferProtocol
//  • Response w procesie głównym (Node 18+) → prosta zastępcza klasa (Node 16)
const electron = require('electron');

// BaseWindow i WebContentsView istniały wcześniej jako niepełne klasy wewnętrzne – decyduje wersja
const legacy = parseInt(process.versions.electron, 10) < 30 || typeof electron.WebContentsView !== 'function';

if (typeof globalThis.Response === 'undefined') {
  globalThis.Response = class Response {
    constructor(body, init = {}) {
      this.body = body;
      this.status = init.status || 200;
      this.headers = new Map(Object.entries(init.headers || {}).map(([k, v]) => [k.toLowerCase(), String(v)]));
    }
  };
}

// handler(request) → Response, tak jak w protocol.handle
function handleProtocol(proto, scheme, handler) {
  if (typeof proto.handle === 'function') return proto.handle(scheme, handler);
  return proto.registerBufferProtocol(scheme, async (req, cb) => {
    try {
      const r = await handler({ url: req.url, method: req.method, headers: new Map(Object.entries(req.headers || {})) });
      let data = r.body;
      if (data == null) data = Buffer.alloc(0);
      else if (typeof data === 'string') data = Buffer.from(data);
      else if (!Buffer.isBuffer(data)) data = Buffer.from(data);
      const ct = (r.headers && r.headers.get && r.headers.get('content-type')) || 'application/octet-stream';
      const charset = /charset=([^;]+)/i.exec(ct);
      cb({ statusCode: r.status || 200, mimeType: ct.split(';')[0].trim(), charset: charset ? charset[1].trim() : undefined, data });
    } catch (e) {
      cb({ statusCode: 500, mimeType: 'text/plain', data: Buffer.from(String(e && e.message || e)) });
    }
  });
}

function createView(webPreferences) {
  return legacy ? new electron.BrowserView({ webPreferences }) : new electron.WebContentsView({ webPreferences });
}

function addView(win, view) {
  if (legacy) { win.addBrowserView(view); win.setTopBrowserView(view); } else win.contentView.addChildView(view);
}

function removeView(win, view) {
  try { if (legacy) win.removeBrowserView(view); else win.contentView.removeChildView(view); } catch (_) { /* widok nie był dodany */ }
}

module.exports = { legacy, handleProtocol, createView, addView, removeView };
