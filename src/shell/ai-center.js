'use strict';
/* global djin, dIcon, h, ic, toast, sheet, S, renderTopbar */
// Centrum AI Djina: wszystkie modele w jednym miejscu, wspólne dla Asystenta IPET, KSzOF i Wzorów.
// Każde konto startuje jako darmowe; płatny plan (abonament, kredyty) jest używany dopiero po wykryciu.

const AI_CARDS = [
  { id: 'codex', name: 'ChatGPT', vendor: 'OpenAI', color: '#10a37f', mark: 'G', kind: 'account', how: 'Darmowe konto ChatGPT · program Codex', paidHint: 'Plus, Pro, Business' },
  { id: 'gemini', name: 'Google Gemini', vendor: 'Google', color: '#4285f4', mark: 'G', kind: 'account', how: 'Darmowe konto Google · program Antigravity', paidHint: 'Google AI Pro, Ultra' },
  { id: 'claude-code', name: 'Claude', vendor: 'Anthropic', color: '#d97757', mark: 'C', kind: 'account', how: 'Konto Claude · program Claude Code', paidHint: 'Pro, Max, Ultra', note: 'Na darmowym planie Claude program Claude Code nie działa – Djin włączy Claude dopiero po wykryciu planu płatnego.' },
  { id: 'grok', name: 'Grok', vendor: 'xAI', color: '#16161d', mark: 'X', kind: 'grok', how: 'Darmowe konto X / Grok · program Grok Build', paidHint: 'Plus, Premium, SuperGrok' },
  { id: 'deepseek', name: 'DeepSeek', vendor: 'DeepSeek', color: '#4d6bfe', mark: 'D', kind: 'openrouter', how: 'Darmowy klucz OpenRouter · modele bezpłatne', paidHint: 'kredyty OpenRouter' },
  { id: 'qwen', name: 'Qwen', vendor: 'Alibaba', color: '#6a4cf2', mark: 'Q', kind: 'openrouter', how: 'Darmowy klucz OpenRouter · modele bezpłatne', paidHint: 'kredyty OpenRouter' },
  { id: 'api', name: 'Claude – klucz API', vendor: 'Anthropic', color: '#b4532f', mark: 'K', kind: 'apikey', how: 'Klucz z console.anthropic.com · płatne za zużycie, używany tylko, gdy go wybierzesz' },
  { id: 'local', name: 'Model lokalny', vendor: 'Ollama / LM Studio', color: '#5b5675', mark: 'L', kind: 'local', how: 'Na tym komputerze – bez limitów, tekst nie wychodzi z komputera' },
  { id: 'none', name: 'Bez AI', vendor: 'Djin', color: '#9a93b8', mark: '–', kind: 'none', how: 'Tylko wzorce, kwestionariusz i bank opisów' }
];

const AI = { current: null, consent: {}, st: {}, busy: {}, login: {}, log: {} };
// Na telefonie (Android) działa tylko klucz API Claude – programy kont i model lokalny są na komputerze
const isPhone = () => !!(S.info && S.info.platform === 'android');
const cards = () => (isPhone() ? AI_CARDS.filter((c) => c.id === 'api' || c.id === 'none') : AI_CARDS);

async function showAiCenter() {
  S.view = 'ai';
  S.current = { module: null, title: 'Centrum AI', group: 'Ustawienia' };
  document.body.classList.remove('in-module');
  await djin.home();
  renderTopbar();
  const cur = await djin.aiCenter.current();
  AI.current = cur.provider;
  AI.consent = cur.consent || {};
  renderAiCenter();
  for (const c of cards()) refreshCard(c.id);
}

async function refreshCard(id) {
  if (id === 'none') return;
  AI.busy[id] = AI.busy[id] || 'check';
  redrawCard(id);
  try { AI.st[id] = await djin.aiCenter.status(id); } catch (e) { AI.st[id] = { id, error: e.message }; }
  if (AI.busy[id] === 'check') AI.busy[id] = null;
  redrawCard(id);
}

function stateOf(c) {
  const st = AI.st[c.id];
  if (c.kind === 'none') return { ok: true, text: 'Zawsze dostępne' };
  if (!st) return { ok: false, text: 'Sprawdzam…', busy: true };
  if (st.error) return { ok: false, text: st.error };
  const plan = (t, name) => (t === 'paid' ? `plan płatny${name ? ' (' + name + ')' : ''}` : 'plan darmowy');
  if (c.kind === 'apikey') return st.hasKey ? { ok: true, text: 'Klucz zapisany' + (st.model ? ` · ${st.model}` : '') } : { ok: false, text: 'Brak klucza API' };
  if (c.kind === 'local') return st.model ? { ok: true, text: `Model: ${st.model}` } : { ok: false, text: 'Nie wybrano modelu' };
  if (c.kind === 'openrouter') {
    if (!st.hasKey) return { ok: false, text: 'Brak klucza OpenRouter' };
    return { ok: true, text: `Połączono · ${plan(st.tier, st.detected && st.tier === 'paid' ? st.detected.plan : '')}` };
  }
  if (!st.installed) return { ok: false, text: `Program ${c.kind === 'grok' ? 'Grok Build' : c.how.split('program ')[1]} nie jest zainstalowany` };
  if (!st.loggedIn) return { ok: false, text: 'Zainstalowano – zaloguj się' };
  const name = c.kind === 'grok' ? (st.plan && st.plan.plan) : st.planName;
  if (c.id === 'claude-code' && st.tier !== 'paid') return { ok: false, warn: true, text: 'Połączono · plan darmowy – Claude Code niedostępny' };
  return { ok: true, text: `Połączono · ${plan(st.tier, st.tier === 'paid' ? name : '')}` };
}

function renderAiCenter() {
  const home = document.getElementById('home');
  home.classList.remove('animate');
  home.replaceChildren(h('div', { class: 'home-inner ai-center' },
    h('div', { class: 'ai-head' },
      h('div', null,
        h('h1', null, 'Centrum AI'),
        h('p', null, isPhone()
          ? 'Tu wybierasz AI dla wszystkich modułów Djina. Na telefonie agent AI korzysta z klucza API Claude. Konta ChatGPT, Gemini, Claude, Grok, DeepSeek, Qwen i model lokalny połączysz w Djinie na komputerze.'
          : 'Tu – i tylko tu – wybierasz model, który wykonuje zadania we wszystkich modułach Djina (IPET, KSzOF, Wzory). Każde konto startuje w planie darmowym – gdy Djin wykryje abonament lub kredyty, sam zacznie używać mocniejszych modeli. Gdy skończy się limit, zadanie przejmie kolejne połączone konto.')),
      h('div', { class: 'ai-privacy' }, ic('shield', 18), h('span', null, 'Do AI trafia tylko tekst bez danych osobowych – sprawdza go strażnik prywatności.'))),
    h('div', { class: 'ai-grid' }, cards().map((c) => h('div', { class: 'ai-card', id: 'ai-' + c.id, style: { '--acc': c.color } })))));
  for (const c of cards()) redrawCard(c.id);
}

function redrawCard(id) {
  const el = document.getElementById('ai-' + id);
  if (!el) return;
  const c = AI_CARDS.find((x) => x.id === id);
  const st = AI.st[id] || {};
  const s = stateOf(c);
  const active = AI.current === id;
  const busy = AI.busy[id];
  const btn = (label, fn, cls = '') => h('button', { class: 'btn ' + cls, disabled: !!busy && busy !== 'check', onclick: fn }, label);
  const actions = [];
  if (c.kind === 'account' || c.kind === 'grok') {
    if (!st.installed && AI.st[id]) actions.push(btn(busy === 'install' ? 'Instaluję…' : 'Zainstaluj i połącz', () => connect(c), 'primary'));
    else if (st.installed && !st.loggedIn) actions.push(btn('Zaloguj się', () => connect(c), 'primary'));
    else if (st.loggedIn) actions.push(btn('Sprawdź', () => test(c)), btn('Odłącz', () => logout(c), 'ghost'));
  }
  if (c.kind === 'local') actions.push(btn('Skonfiguruj model', () => openLocal()));
  if (c.kind === 'apikey') actions.push(st.hasKey && !isPhone() ? btn('Sprawdź', () => test(c)) : null, btn(st.hasKey ? 'Zmień klucz' : 'Wklej klucz', () => apiKeySheet(c), st.hasKey ? 'ghost' : 'primary'));
  if (c.kind === 'openrouter') actions.push(st.hasKey ? btn('Sprawdź', () => test(c)) : null, btn(st.hasKey ? 'Zmień klucz' : 'Wklej darmowy klucz', () => keySheet(c), st.hasKey ? 'ghost' : 'primary'));
  const usable = c.kind === 'none' || (s.ok && !s.warn);
  const planSel = ['account', 'grok', 'openrouter'].includes(c.kind) && (st.loggedIn || st.hasKey)
    ? h('label', { class: 'ai-plan' }, 'Plan:', (() => {
      const sel = h('select', { onchange: async (e) => { try { await djin.aiCenter.plan(id, e.target.value); refreshCard(id); if (c.kind === 'openrouter') refreshCard(id === 'qwen' ? 'deepseek' : 'qwen'); } catch (err) { toast(err.message, 'error'); } } },
        [['auto', 'Rozpoznaj automatycznie'], ['free', 'Darmowy'], ['paid', `Płatny${c.paidHint ? ' (' + c.paidHint + ')' : ''}`]].map(([v, l]) => h('option', { value: v, selected: (st.manual || 'auto') === v }, l)));
      return sel;
    })()) : null;
  const lg = AI.login[id];
  el.classList.toggle('active', active);
  el.replaceChildren(...[
    h('div', { class: 'ai-top' },
      h('span', { class: 'ai-mark' }, c.mark),
      h('div', { class: 'ai-title' }, h('b', null, c.name), h('small', null, c.vendor)),
      active ? h('span', { class: 'ai-badge' }, ic('check', 13), ' Używany') : usable ? h('button', { class: 'btn use', onclick: () => use(c) }, 'Używaj do zadań') : null),
    h('p', { class: 'ai-how' }, c.how),
    h('div', { class: 'ai-status ' + (s.busy || busy === 'check' ? 'busy' : s.ok ? (s.warn ? 'warn' : 'on') : 'off') }, h('span', { class: 'dot' }), s.text),
    c.note && !(st.tier === 'paid') ? h('p', { class: 'ai-note' }, c.note) : null,
    planSel,
    lg ? loginPanel(c, lg) : null,
    AI.log[id] ? h('pre', { class: 'ai-log' }, AI.log[id].slice(-600)) : null,
    actions.filter(Boolean).length ? h('div', { class: 'ai-actions' }, actions.filter(Boolean)) : null].filter(Boolean));
}

function loginPanel(c, lg) {
  return h('div', { class: 'ai-login' }, ...[
    lg.stage === 'error' ? h('p', { class: 'err' }, lg.error || 'Logowanie nie powiodło się.') : h('p', null, lg.stage === 'done' ? 'Zalogowano.' : 'Dokończ logowanie na stronie producenta, w przeglądarce.'),
    lg.url ? h('button', { class: 'btn primary', onclick: () => djin.openExternal(lg.url) }, 'Otwórz stronę logowania') : null,
    lg.code ? h('div', { class: 'ai-code' }, 'Kod: ', h('b', null, lg.code), h('button', { class: 'btn ghost', onclick: () => navigator.clipboard.writeText(lg.code).then(() => toast('Skopiowano kod')) }, 'Kopiuj')) : null,
    lg.stage === 'code' ? (() => {
      const inp = h('input', { class: 'inp', placeholder: 'Wklej kod ze strony Claude' });
      return h('div', { class: 'ai-code' }, inp, h('button', { class: 'btn primary', onclick: () => djin.aiCenter.code(c.id, inp.value.trim()).catch((e) => toast(e.message, 'error')) }, 'Wyślij'));
    })() : null,
    lg.stage === 'terminal' ? h('p', { class: 'small' }, 'Otworzyło się okno terminala – zaloguj się w nim, a potem wróć tutaj.') : null,
    !['done', 'error'].includes(lg.stage) ? h('button', { class: 'btn ghost', onclick: async () => { await djin.aiCenter.cancel(c.id).catch(() => {}); delete AI.login[c.id]; AI.busy[c.id] = null; redrawCard(c.id); } }, 'Anuluj') : null].filter(Boolean));
}

function consentSheet(c) {
  return new Promise((resolve) => {
    if (AI.consent[c.id]) { resolve(true); return; }
    let ok = false;
    const free = c.kind === 'openrouter'
      ? 'Darmowe modele w OpenRouter działają u różnych dostawców; niektórzy mogą zapisywać treści zapytań i używać ich do ulepszania modeli.'
      : 'Na planach darmowych producent może wykorzystywać treści rozmów do ulepszania modeli – zwykle można to wyłączyć w ustawieniach prywatności konta.';
    const chk = h('input', { type: 'checkbox', onchange: (e) => { ok = e.target.checked; } });
    sheet(`Połącz: ${c.name}`, h('div', null,
      h('p', { class: 'note' }, 'Djin wysyła do AI wyłącznie tekst bez danych osobowych: imiona, nazwiska, PESEL, adresy i nazwy szkół są zastępowane znacznikami, a strażnik prywatności blokuje wysyłkę, jeśli coś zostanie.'),
      h('p', { class: 'note' }, free),
      h('label', { class: 'check' }, chk, 'Rozumiem i chcę połączyć to konto')),
    [{ label: 'Anuluj', run: () => resolve(false) }, { label: 'Dalej', primary: true, run: async () => { if (!ok) { toast('Zaznacz zgodę, aby kontynuować.', 'error'); resolve(false); return; } await djin.aiCenter.consent(c.id); AI.consent[c.id] = true; resolve(true); } }]);
  });
}

async function connect(c) {
  if (!(await consentSheet(c))) return;
  try {
    if (!(AI.st[c.id] || {}).installed) {
      AI.busy[c.id] = 'install'; AI.log[c.id] = ''; redrawCard(c.id);
      await djin.aiCenter.install(c.id);
      AI.st[c.id] = await djin.aiCenter.status(c.id);
      if (!AI.st[c.id].installed) throw new Error('Instalacja się nie powiodła – szczegóły w dzienniku powyżej.');
    }
    AI.busy[c.id] = 'login';
    AI.login[c.id] = { stage: 'start' };
    redrawCard(c.id);
    await djin.aiCenter.login(c.id, 'auto');
  } catch (e) {
    AI.busy[c.id] = null; delete AI.login[c.id];
    toast(e.message, 'error', 8000);
    redrawCard(c.id);
  }
}

async function logout(c) {
  AI.busy[c.id] = 'logout'; redrawCard(c.id);
  try { await djin.aiCenter.logout(c.id); } catch (e) { toast(e.message, 'error'); }
  AI.busy[c.id] = null;
  refreshCard(c.id);
}

async function test(c) {
  AI.busy[c.id] = 'test'; redrawCard(c.id);
  try { toast(await djin.aiCenter.test(c.id), 'info', 7000); } catch (e) { toast(e.message, 'error', 9000); }
  AI.busy[c.id] = null;
  refreshCard(c.id);
}

async function use(c) {
  try {
    const sum = await djin.aiCenter.use(c.id);
    AI.current = c.id;
    S.ai = sum;
    renderTopbar();
    for (const x of cards()) redrawCard(x.id);
    toast(`Zadania we wszystkich modułach wykonuje teraz: ${c.name}.`);
  } catch (e) { toast(e.message, 'error', 9000); }
}

function keySheet(c) {
  const inp = h('input', { class: 'inp wide', type: 'password', placeholder: 'sk-or-…' });
  sheet('Klucz OpenRouter (DeepSeek i Qwen)', h('div', null,
    h('p', { class: 'note' }, 'Jeden darmowy klucz obsługuje DeepSeek i Qwen. Załóż konto w OpenRouter, utwórz klucz (bez doładowania) i wklej go tutaj. Darmowe modele mają limit ok. 50 zapytań dziennie; po doładowaniu konta Djin wykryje plan płatny i użyje mocniejszych modeli.'),
    h('p', null, h('button', { class: 'btn', onclick: () => djin.openExternal('https://openrouter.ai/settings/keys') }, 'Otwórz openrouter.ai/settings/keys')),
    inp,
    h('p', { class: 'note dim' }, 'Klucz jest zapisany na tym komputerze w postaci zaszyfrowanej. Puste pole usuwa klucz.')),
  [{ label: 'Anuluj' }, { label: 'Zapisz', primary: true, run: async () => {
    if (inp.value.trim() && !(await consentSheet(c))) return;
    try {
      const det = await djin.aiCenter.setKey(inp.value.trim());
      toast(det ? `Klucz zapisany · ${det.tier === 'paid' ? 'plan płatny (kredyty)' : 'plan darmowy'}` : 'Klucz usunięty');
    } catch (e) { toast(e.message, 'error', 8000); }
    refreshCard('deepseek'); refreshCard('qwen');
  } }]);
  setTimeout(() => inp.focus(), 50);
}

function apiKeySheet(c) {
  const inp = h('input', { class: 'inp wide', type: 'password', placeholder: 'sk-ant-…' });
  sheet('Klucz API Claude', h('div', null,
    h('p', { class: 'note' }, 'Klucz z console.anthropic.com. Zapytania są płatne za zużycie, dlatego Djin użyje klucza dopiero, gdy wybierzesz „Używaj do zadań”. Klucz jest zapisany w zaszyfrowanej postaci na tym urządzeniu i obsługuje wszystkie moduły. Puste pole usuwa klucz.'),
    h('p', null, h('button', { class: 'btn', onclick: () => djin.openExternal('https://console.anthropic.com/settings/keys') }, 'Otwórz console.anthropic.com')),
    inp), [{ label: 'Anuluj' }, { label: 'Zapisz', primary: true, run: async () => {
    const v = inp.value.trim();
    if (v && !/^sk-ant-/.test(v)) { toast('Klucz API Claude zaczyna się od „sk-ant-”.', 'error'); return; }
    try {
      await djin.aiCenter.setApiKey(v);
      toast(v ? 'Klucz zapisany' : 'Klucz usunięty');
      if (!v && AI.current === 'api') await use(AI_CARDS.find((x) => x.id === 'none'));
    } catch (e) { toast(e.message, 'error', 8000); }
    refreshCard(c.id);
  } }]);
  setTimeout(() => inp.focus(), 50);
}

function openLocal() {
  // panel modelu lokalnego (Ollama, LM Studio, pliki GGUF) – z modułu KSzOF-B, pokazywany tylko stąd
  window.openTask({ module: 'kszof-b', title: 'Model lokalny', group: 'Centrum AI', start: { action: 'settings-ai' } });
}

function onAccEvent(p) {
  if (!p || !p.id) return;
  if (p.type === 'log') { AI.log[p.id] = (AI.log[p.id] || '') + p.text; redrawCard(p.id); return; }
  if (p.type === 'login') {
    AI.login[p.id] = { ...(AI.login[p.id] || {}), ...p };
    if (p.stage === 'done' || p.stage === 'error') {
      AI.busy[p.id] = null;
      if (p.stage === 'done') { toast('Konto połączone.'); setTimeout(() => { delete AI.login[p.id]; delete AI.log[p.id]; refreshCard(p.id); }, 1200); }
    }
    redrawCard(p.id);
  }
}

window.showAiCenter = showAiCenter;
window.onAccEvent = onAccEvent;
