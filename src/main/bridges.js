'use strict';
// „Mosty” do modułów: krótkie skrypty wykonywane w oknie modułu, które otwierają konkretne zadanie
// wybrane na kafelku Djina (np. nowa ocena roczna z kwestionariusza, nowe orzeczenie → IPET).
// Korzystają wyłącznie z funkcji, które interfejs modułu ma i tak (go, createOpinion, state…),
// więc kod modułów pozostaje bez zmian.

// Wygląd modułu w oknie Djina (tylko komputer): bez paska tytułu – okno ma wspólny pasek Djina –
// a menu boczne zamienione w jeden rząd zakładek nad treścią.
const EMBED_CSS = `
  .titlebar { display: none !important; }
  .window { height: 100vh !important; }
  body { --djin-embedded: 1; }
  .layout { flex-direction: column !important; }
  .sidebar { width: auto !important; flex-direction: row !important; align-items: center; gap: 4px; padding: 8px 24px !important; border-right: 0 !important; border-bottom: 1px solid var(--sep); overflow-x: auto; }
  .sidebar > .brand, .sidebar > .nav-section, .sidebar > .sidebar-spacer, .sidebar > .side-note, .sidebar > .agent-pill { display: none !important; }
  .sidebar > .nav-item { margin: 0; padding: 7px 14px; border-radius: 999px; white-space: nowrap; cursor: pointer; }
  .sidebar > .nav-item:nth-last-child(3) { margin-left: auto; } /* ustawienia modułu – po prawej */
  .sidebar .nav-badge, .sidebar .nav-count { margin-left: 2px; }
  .sidebar { background: var(--bg) !important; }
  body.djin-ai-panel .sidebar { display: none !important; }
  /* treść pośrodku, w jednej szerokości */
  .content > div { max-width: 1180px; margin: 0 auto; }
  .page, .page.editor, .page.doc-page { max-width: none !important; }
`;
// Asystent IPET: kolory Djina zamiast niebieskiego; „Pulpit” zastępują kafelki; praca agenta widoczna tylko w trakcie
const EMBED_IPET = `
  :root { --accent: #6d4fe0 !important; --accent-soft: rgba(109, 79, 224, .12) !important; }
  @media (prefers-color-scheme: dark) { :root { --accent: #9b86ff !important; --accent-soft: rgba(155, 134, 255, .2) !important; } }
  .sidebar > .nav-item:nth-child(3) { display: none !important; }
  .nav-item:not(.active) .nav-badge { background: var(--bg-3); color: var(--text-2); }
  .avatar, .dz-ic { background: linear-gradient(145deg, #9b7dff, #6d4fe0) !important; box-shadow: none !important; }
  .sidebar > .agent-pill:has(.agent-dot.busy) { display: flex !important; padding: 5px 12px; }
`;
const embedCss = (id) => EMBED_CSS + (id === 'ipet' ? EMBED_IPET : '');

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
        if (typeof api.listPeople === 'function') state.people = await api.listPeople(); // uczniowie dodani z dokumentów
        if (state.view === 'editor') renderSidebar(); else render();
        return true;
      case 'list':
        await go('opinions');
        return true;
      case 'forms':
        await go('forms');
        return true;
      case 'settings-ai':
        // tylko z Centrum AI: konfiguracja modelu lokalnego (LM Studio / Ollama / GGUF) bez pozostałych zakładek
        window.__djinAiPanel = true;
        document.body.classList.add('djin-ai-panel');
        state.settingsTab = 'ai';
        state.aiView = 'local';
        await go('settings');
        if (typeof refreshLocal === 'function' && !(state.local && state.local.status)) refreshLocal();
        return true;
      case 'open':
        await go('opinions');
        state.edTab = 'kwest';
        await openOpinion(start.id);
        return true;
      case 'new': {
        if (state.view !== 'opinions') await go('opinions');
        // uczeń i arkusz wybrane na kafelku: ocena od razu z danymi ucznia (jak „Z kartoteki”), na zakładce obserwacji
        if (start.person) {
          try {
            const op = await api.createOpinion({ presetId: start.presetId || null, docType: start.docType });
            for (const k of Object.keys(start.person)) if (start.person[k]) op.person[k] = start.person[k];
            for (const k of Object.keys(start.school || {})) if (start.school[k]) op.school[k] = start.school[k];
            if (start.period) op.school.period = start.period;
            const saved = await api.saveOpinion(op, true);
            state.edTab = 'kwest';
            showEditor(saved);
          } catch (e) { errToast(e); }
          return true;
        }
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
          window.__djinDoc(opts.studentId, want);
        }
        return r;
      };
      // dokument wybrany na kafelku: ustalony druk z katalogu Asystenta IPET; gdy go jeszcze nie ma – wersja wzorcowa, bez AI
      window.__djinDoc = async (id, doc) => {
        const st = state.students.find((x) => x.id === id);
        if (!st || !CAT.byId(doc)) return go('students');
        if (!(st.documents || {})[doc]) await Agent.update(id, (x) => { Agent.ensureDrafts(x, [doc]); });
        return window.__djinGo('doc', { studentId: id, docType: doc });
      };
    }
    if (start.action !== 'refresh') document.querySelectorAll('#sheet-root > *').forEach((el) => el.remove());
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
      case 'doc':
        window.__djinWant = null;
        await window.__djinDoc(start.studentId, start.doc);
        return true;
      case 'settings-ai':
        if (window.__djinOpenAiCenter) window.__djinOpenAiCenter();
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

// Wybór modelu AI tylko w Centrum AI Djina: moduły nie pokazują własnej zakładki „AI” w ustawieniach,
// a przyciski „Połącz konto AI”, „Ustawienia AI”, pigułka agenta itp. otwierają Centrum AI.
// Działa przez opakowanie funkcji go() modułu – kod modułów zostaje bez zmian (te same skrypty na Androidzie).
function aiOnly(id) {
  const first = id === 'ipet' ? 'school' : 'general';
  return `(async () => {
    ${WAIT}
    if (window.__djinAiOnly) return true;
    window.__djinAiOnly = true;
    const native = !!(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform());
    window.__djinOpenAiCenter = () => { if (native) location.href = '../../index.html#centrum-ai'; else console.log('[djin:centrum-ai]'); };
    const css = document.createElement('style');
    css.textContent = 'body.djin-ai-panel .settings-tabs, body.djin-ai-panel .group:has(> .mode-cards) { display: none !important; }';
    document.head.appendChild(css);
    const NOTE = [[/Ustawieniach → AI( → Lokalny model)?/g, 'Centrum AI Djina'], [/Ustawienia → AI( → Lokalny model)?/g, 'Centrum AI Djina'], [/Przejdź do ustawień/g, 'Otwórz Centrum AI']];
    const fixText = (n) => { let t = n.nodeValue; for (const [re, to] of NOTE) t = t.replace(re, to); if (t !== n.nodeValue) n.nodeValue = t; };
    const fix = (root) => {
      document.querySelectorAll('.settings-tabs .segmented > button').forEach((b) => { if (b.textContent.trim() === 'AI') b.remove(); });
      const w = document.createTreeWalker(root || document.body, NodeFilter.SHOW_TEXT);
      for (let n = w.nextNode(); n; n = w.nextNode()) if (/→ AI|Przejdź do ustawień/.test(n.nodeValue)) fixText(n);
    };
    new MutationObserver((list) => { for (const m of list) { if (m.type === 'characterData') fixText(m.target); else for (const n of m.addedNodes) { if (n.nodeType === 3) fixText(n); else if (n.nodeType === 1) fix(n); } } })
      .observe(document.body, { childList: true, subtree: true, characterData: true });
    await __wait(() => typeof go === 'function' && typeof state === 'object' && state);
    // uczeń dodany z dokumentów (moduł Wzory): wzorcowe wersje dokumentów powstają przy pierwszym otwarciu, bez AI
    const drafts = () => {
      if (typeof Agent !== 'object' || state.view !== 'student') return;
      const st = (state.students || []).find((x) => x.id === state.studentId);
      if (st && st.djinNew) { st.djinNew = false; Agent.update(st.id, (x) => { delete x.djinNew; Agent.ensureDrafts(x); }).then(() => render()); }
    };
    const orig = go;
    go = function (view, ...rest) {
      if (view === 'settings' && state.settingsTab === 'ai' && !window.__djinAiPanel) {
        state.settingsTab = '${first}';
        window.__djinOpenAiCenter();
        return undefined;
      }
      if (view !== 'settings' && window.__djinAiPanel) { window.__djinAiPanel = false; document.body.classList.remove('djin-ai-panel'); }
      const out = orig.call(this, view, ...rest);
      drafts();
      return out;
    };
    drafts();
    if (state.view === 'settings' && state.settingsTab === 'ai' && !window.__djinAiPanel) { state.settingsTab = '${first}'; render(); }
    fix(document.body);
    return true;
  })()`;
}

module.exports = { bridgeFor, aiOnly, embedCss };
