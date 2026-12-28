'use strict';
// Djin na Androidzie – dodatek do strony modułu: przycisk powrotu do kafelków i start zadania wybranego na kafelku.
(function () {
  const btn = document.createElement('a');
  btn.href = '../../index.html#kafelki';
  btn.className = 'djin-back';
  btn.textContent = '✦ Djin';
  btn.setAttribute('aria-label', 'Wróć do kafelków Djina');
  Object.assign(btn.style, {
    position: 'fixed', right: '12px', bottom: 'calc(env(safe-area-inset-bottom, 0px) + 78px)', zIndex: 9999, padding: '7px 14px', borderRadius: '999px',
    background: 'linear-gradient(180deg,#8b6cff,#6d4fe0)', color: '#fff', font: '600 13px/1 Inter, system-ui, sans-serif', textDecoration: 'none',
    boxShadow: '0 4px 14px rgba(80,50,180,.35)', border: '1px solid rgba(255,231,163,.7)'
  });
  const add = () => document.body.appendChild(btn);
  if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
  const raw = new URLSearchParams(location.search).get('djin');
  if (!raw) return;
  try { window.__djinStartParam = JSON.parse(raw); } catch (_) { return; }
  const run = () => { const start = window.__djinBridgeRun || window.djinStart; /* Wzory mają własne djinStart */ try { if (start) Promise.resolve(start(window.__djinStartParam)).catch((e) => console.error('[djin] start', e)); } catch (e) { console.error('[djin] start', e); } };
  if (document.readyState === 'complete') setTimeout(run, 200); else window.addEventListener('load', () => setTimeout(run, 200));
})();
