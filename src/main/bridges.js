'use strict';
// „Mosty” do modułów: krótkie skrypty wykonywane w oknie modułu, które otwierają konkretne zadanie
// wybrane na kafelku Djina (np. nowa ocena roczna z kwestionariusza, nowe orzeczenie → IPET).
// Korzystają wyłącznie z funkcji, które interfejs modułu ma i tak (go, createOpinion, state…),
// więc kod modułów pozostaje bez zmian.

// Ukrycie paska tytułu modułu – okno ma wspólny pasek Djina
const EMBED_CSS = `
  .titlebar { display: none !important; }
  .window { height: 100vh !important; }
  body { --djin-embedded: 1; }
`;

const WAIT = `
  const __wait = async (f) => { for (let i = 0; i < 150; i++) { try { if (f()) return true; } catch (_) {} await new Promise((r) => setTimeout(r, 100)); } return false; };
`;

function kszof(start) {
  const s = JSON.stringify(start || {});
  return `(async () => {
    ${WAIT}
    const start = ${s};
    await __wait(() => state.settings && Array.isArray(state.list));
    document.querySelectorAll('#sheet-root > *').forEach((el) => el.remove());
    switch (start.action) {
      case 'refresh':
        await loadSettings();
        if (state.view === 'editor') renderSidebar(); else render();
        return true;
      case 'list':
        await go('opinions');
        return true;
      case 'forms':
        await go('forms');
        return true;
      case 'settings-ai':
        state.settingsTab = 'ai';
        await go('settings');
        return true;
      case 'new': {
        if (state.view !== 'opinions') await go('opinions');
        const tpl = state.settings.template;
        const prevDoc = tpl.defaultDocType;
        if (start.docType) tpl.defaultDocType = start.docType;
        const orig = showEditor;
        showEditor = function (op) {
          showEditor = orig;
          if (start.period && op && op.school) op.school.period = start.period;
          orig(op);
          if (start.period) touch();
        };
        try { createOpinion(); } finally { tpl.defaultDocType = prevDoc; }
        return true;
      }
      default:
        return false;
    }
  })()`;
}

function ipet(start) {
  const s = JSON.stringify(start || {});
  return `(async () => {
    ${WAIT}
    const start = ${s};
    await __wait(() => state.settings && Array.isArray(state.students));
    if (!window.__djinGo) {
      window.__djinGo = go;
      // po zapisaniu nowego ucznia – od razu dokument wybrany na kafelku Djina
      go = function (view, opts) {
        const r = window.__djinGo(view, opts);
        const want = window.__djinWant;
        if (view === 'student' && want && opts && opts.studentId) {
          window.__djinWant = null;
          const st = state.students.find((x) => x.id === opts.studentId);
          if (st && st.documents && st.documents[want]) return window.__djinGo('doc', { studentId: opts.studentId, docType: want });
        }
        return r;
      };
    }
    switch (start.action) {
      case 'refresh':
        await loadState();
        render();
        return true;
      case 'new-scan':
        window.__djinWant = start.doc || null;
        state.add = newAdd();
        go('add');
        return true;
      case 'students':
        go('students');
        return true;
      case 'settings-ai':
        state.settingsTab = 'ai';
        go('settings');
        return true;
      default:
        return false;
    }
  })()`;
}

function bridgeFor(id, start) {
  if (id === 'kszof-b' || id === 'kszof-wf') return kszof(start);
  if (id === 'ipet') return ipet(start);
  return '';
}

module.exports = { bridgeFor, EMBED_CSS };
