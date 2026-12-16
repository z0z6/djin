'use strict';
// Centrum AI Djina – jedno miejsce wyboru modelu dla wszystkich modułów.
//
//  • ChatGPT, Google Gemini, Claude, model lokalny – istniejące połączenia modułów (logowanie przez KSzOF-B,
//    ustawienia przenoszone do pozostałych modułów).
//  • Grok (xAI) – oficjalny program Grok Build (`grok`), logowanie kontem X / Grok; plan darmowy z limitem.
//  • DeepSeek i Qwen – przez OpenRouter: darmowy klucz = modele „:free” (ok. 50 zapytań dziennie);
//    gdy na koncie OpenRouter są wykupione kredyty, Djin wykrywa plan płatny i używa mocniejszych modeli.
//
// Zasada planów: każde konto startuje jako DARMOWE. Płatny plan (abonament, kredyty) jest używany dopiero,
// gdy Djin go wykryje albo użytkownik zaznaczy go ręcznie. Claude Code nie działa na darmowym planie Claude,
// więc Claude jest pomijany w zadaniach, dopóki nie zostanie wykryty plan Pro/Max/Ultra.
const fs = require('fs');
const os = require('os');
const path = require('path');
const https = require('https');
const { safeStorage } = require('electron');
const tools = require('../modules/kszof-b/main/ai/cli-tools');

const HUB_IDS = ['grok', 'deepseek', 'qwen'];
const TIMEOUT = 8 * 60 * 1000;
const RX_LIMIT = /usage limit|rate.?limit|limit reached|quota|too many requests|\b429\b|resource.?exhausted|insufficient (credits|balance)|upgrade/i;
const RX_AUTH = /not (logged|signed) in|log ?in required|unauthori[sz]ed|\b401\b|please (log|sign) in|authenticat/i;

const GROK_DEF = {
  id: 'grok', cmd: 'grok', name: 'Grok', vendor: 'xAI', program: 'Grok Build',
  install: { win: 'irm https://x.ai/cli/install.ps1 | iex', unix: 'curl -fsSL https://x.ai/cli/install.sh | bash' },
  winPaths: ['{HOME}/.grok/bin/grok.exe', '{LOCALAPPDATA}/grok/bin/grok.exe', '{LOCALAPPDATA}/Programs/grok/grok.exe', '{HOME}/.local/bin/grok.exe'],
  unixPaths: ['{HOME}/.grok/bin/grok', '{HOME}/.local/bin/grok', '/usr/local/bin/grok', '/opt/homebrew/bin/grok'],
  searchRoots: ['{HOME}/.grok', '{LOCALAPPDATA}/grok']
};

const OR_VENDOR = { deepseek: 'deepseek/', qwen: 'qwen/' };
const NAMES = { grok: 'Grok', deepseek: 'DeepSeek', qwen: 'Qwen' };

function aiError(message, code) { const e = new Error(message); if (code) e.code = code; return e; }
const strip = (s) => String(s || '').replace(/\x1b\[[0-9;?]*[ -/]*[@-~]/g, '').replace(/\x1b\][^\x07]*\x07/g, '');

// ─────────── OpenRouter (DeepSeek, Qwen) ───────────
function request(method, url, { key, body, timeoutMs = TIMEOUT } = {}) {
  const u = new URL(url);
  const data = body ? Buffer.from(JSON.stringify(body)) : null;
  const headers = { accept: 'application/json', 'HTTP-Referer': 'https://github.com/z0z6/djin', 'X-Title': 'Djin' };
  if (key) headers.authorization = 'Bearer ' + key;
  if (data) { headers['content-type'] = 'application/json'; headers['content-length'] = data.length; }
  return new Promise((resolve, reject) => {
    const req = https.request({ hostname: u.hostname, path: u.pathname + u.search, method, headers }, (res) => {
      let all = '';
      res.setEncoding('utf8');
      res.on('data', (d) => { all += d; });
      res.on('end', () => {
        let j = null;
        try { j = JSON.parse(all); } catch (_) { /* nie JSON */ }
        if (res.statusCode >= 400) {
          const msg = (j && j.error && (j.error.message || j.error)) || `HTTP ${res.statusCode}`;
          const e = new Error(typeof msg === 'string' ? msg : JSON.stringify(msg));
          e.status = res.statusCode;
          reject(e);
          return;
        }
        resolve(j || {});
      });
    });
    req.on('error', reject);
    req.setTimeout(timeoutMs, () => req.destroy(new Error('Serwer AI nie odpowiedział w wyznaczonym czasie.')));
    req.end(data || undefined);
  });
}

// Wybór modelu z listy OpenRouter: plan darmowy → modele bezpłatne („:free”, cena 0), płatny → najnowszy płatny.
function isFree(m) {
  const p = m.pricing || {};
  return /:free$/.test(m.id) || (String(p.prompt) === '0' && String(p.completion) === '0');
}
function pickModel(models, id, tier) {
  const pre = OR_VENDOR[id];
  const own = (models || []).filter((m) => m && typeof m.id === 'string' && m.id.startsWith(pre) && !/embed|vl-|vision|guard|math|coder-?mini/i.test(m.id));
  const byNew = (a, b) => (b.created || 0) - (a.created || 0) || (b.context_length || 0) - (a.context_length || 0);
  const free = own.filter(isFree).sort(byNew);
  const paid = own.filter((m) => !isFree(m)).sort(byNew);
  if (tier === 'paid' && paid.length) return { model: paid[0].id, free: false };
  if (free.length) return { model: free[0].id, free: true };
  return null;
}

// Odpowiedź Grok Build w trybie headless (--output-format json) – pole z tekstem odpowiedzi
function grokText(out) {
  const t = strip(out).trim();
  const tryObj = (o) => {
    if (!o || typeof o !== 'object') return null;
    for (const k of ['result', 'response', 'text', 'output', 'answer', 'content']) if (typeof o[k] === 'string' && o[k].trim()) return o[k];
    if (o.message) return tryObj(o.message) || (typeof o.message === 'string' ? o.message : null);
    if (Array.isArray(o.messages)) { const a = [...o.messages].reverse().find((m) => m && m.role === 'assistant'); if (a) return tryObj(a); }
    if (Array.isArray(o.content)) return o.content.map((c) => (c && c.text) || '').join('').trim() || null;
    return null;
  };
  try { const j = JSON.parse(t); const x = Array.isArray(j) ? tryObj(j[j.length - 1]) : tryObj(j); if (x) return x; } catch (_) { /* może być kilka linii */ }
  const lines = t.split(/\r?\n/).filter(Boolean);
  for (let i = lines.length - 1; i >= 0; i--) { try { const x = tryObj(JSON.parse(lines[i])); if (x) return x; } catch (_) { /* dalej */ } }
  return t;
}

// Grok: plan z listy modeli (`grok models`) albo z opisu konta
function grokPlan(text) {
  const t = strip(text);
  if (!t.trim()) return null;
  if (/\b(supergrok|premium\+?|super|ultra|heavy|plus)\b/i.test(t) && !/\bfree\b/i.test(t)) return { tier: 'paid', plan: (t.match(/\b(SuperGrok Heavy|SuperGrok|Premium\+?|Super|Ultra|Plus)\b/i) || ['płatny'])[0] };
  return { tier: 'free', plan: 'darmowy' };
}

class AiHub {
  /**
   * @param {object} o
   * @param {string} o.dataRoot
   * @param {import('./djin-store').DjinStore} o.store
   * @param {Record<string, any>} o.modules  hosty modułów (kszof-b, kszof-wf, ipet)
   * @param {(ch: string, payload: any) => void} o.emit  zdarzenia do powłoki
   */
  constructor(o) {
    Object.assign(this, o);
    this.keyFile = path.join(o.dataRoot, 'klucze-ai.bin');
    this.login = null;
    this.modelsCache = null;
  }

  get cfg() { return this.store.data.ai || {}; }
  save(patch) { this.store.update({ ai: patch }); }
  handles(id) { return HUB_IDS.includes(id); }

  // ── klucz OpenRouter (zaszyfrowany przez system, jak klucz API w modułach) ──
  getKey() {
    try {
      const buf = fs.readFileSync(this.keyFile);
      const s = buf.toString('utf8');
      if (s.startsWith('b64:')) return Buffer.from(s.slice(4), 'base64').toString('utf8');
      return safeStorage.decryptString(buf);
    } catch (_) { return ''; }
  }
  setKey(key) {
    key = String(key || '').trim();
    if (!key) { try { fs.unlinkSync(this.keyFile); } catch (_) { /* brak */ } this.save({ openrouter: { detected: null } }); return; }
    if (!/^sk-or-/.test(key)) throw new Error('To nie wygląda na klucz OpenRouter (zaczyna się od „sk-or-”).');
    fs.mkdirSync(path.dirname(this.keyFile), { recursive: true });
    if (safeStorage.isEncryptionAvailable()) fs.writeFileSync(this.keyFile, safeStorage.encryptString(key));
    else fs.writeFileSync(this.keyFile, 'b64:' + Buffer.from(key, 'utf8').toString('base64'));
  }

  // ── plany ──
  tier(id) {
    if (id === 'claude-code') return this.claudeTier();
    const o = ((this.cfg.plans || {})[id]);
    if (o === 'free' || o === 'paid') return o;
    const d = id === 'grok' ? (this.cfg.grok || {}).detected : (this.cfg.openrouter || {}).detected;
    return d && d.tier === 'paid' ? 'paid' : 'free';
  }
  claudeTier() {
    const st = this.modules['kszof-b'] && this.modules['kszof-b'].store;
    const ai = st ? st.settings.ai : {};
    const o = (ai.plans || {})['claude-code'];
    if (o === 'free' || o === 'paid') return o;
    const d = (ai.detected || {})['claude-code'];
    return d && d.tier === 'paid' ? 'paid' : 'free';
  }

  // Claude na planie darmowym: Claude Code nie działa – zadanie przechodzi do kolejnego połączonego konta
  blockedClaude(p) {
    const msg = 'Claude: konto ma plan darmowy, a program Claude Code działa tylko w planach Pro, Max lub Ultra. Djin użyje Claude, gdy wykryje płatny plan – do tego czasu zadania wykonuje inne połączone konto.';
    return {
      id: 'claude-code', label: p.label, isLocal: false, tier: 'free',
      run: async () => { throw aiError(msg, 'AI_LIMIT'); },
      test: async () => { throw aiError(msg, 'AI_AUTH'); }
    };
  }

  // ── dostawcy dla modułów ──
  provider(id) {
    const hub = this;
    const label = id === 'grok' ? 'Grok (xAI)' : `${NAMES[id]} (OpenRouter)`;
    return {
      id, label, isLocal: false,
      get tier() { return hub.tier(id); },
      run: (req) => (id === 'grok' ? hub.runGrok(req) : hub.runOpenRouter(id, req)),
      test: async () => {
        const r = await (id === 'grok' ? hub.runGrok({ system: 'Jesteś testem połączenia.', prompt: 'Odpowiedz dokładnie tekstem: {"ok":true}' }) : hub.runOpenRouter(id, { system: 'Jesteś testem połączenia.', prompt: 'Odpowiedz dokładnie tekstem: {"ok":true}', maxTokens: 30 }));
        return `${label}: połączenie działa (${hub.tier(id) === 'paid' ? 'plan płatny' : 'plan darmowy'}${r.model ? ', ' + r.model : ''}) – ${String(r.text).trim().slice(0, 40)}`;
      }
    };
  }

  async openRouterModels(force) {
    const c = this.modelsCache;
    if (!force && c && Date.now() - c.at < 6 * 3600 * 1000) return c.list;
    const j = await request('GET', 'https://openrouter.ai/api/v1/models', { timeoutMs: 30000 });
    this.modelsCache = { at: Date.now(), list: j.data || [] };
    return this.modelsCache.list;
  }

  async detectOpenRouter() {
    const key = this.getKey();
    if (!key) return null;
    const j = await request('GET', 'https://openrouter.ai/api/v1/key', { key, timeoutMs: 30000 });
    const d = j.data || {};
    // is_free_tier === false → na koncie są wykupione kredyty (plan płatny)
    const paid = d.is_free_tier === false;
    const det = { tier: paid ? 'paid' : 'free', plan: paid ? 'kredyty OpenRouter' : 'darmowy (modele :free)', remaining: d.limit_remaining != null ? d.limit_remaining : null, at: new Date().toISOString() };
    this.save({ openrouter: { detected: det } });
    return det;
  }

  async runOpenRouter(id, { system, prompt, maxTokens }) {
    const key = this.getKey();
    if (!key) throw aiError(`${NAMES[id]}: brak klucza OpenRouter. Wklej darmowy klucz w Centrum AI (kafelek „Konto AI”).`, 'AI_AUTH');
    const tier = this.tier(id);
    const pick = pickModel(await this.openRouterModels(), id, tier);
    if (!pick) throw aiError(`${NAMES[id]}: OpenRouter nie ma teraz ${tier === 'paid' ? 'dostępnego' : 'darmowego'} modelu ${NAMES[id]}. Djin spróbuje innego połączonego konta.`, 'AI_LIMIT');
    try {
      const body = { model: pick.model, messages: [{ role: 'system', content: system || '' }, { role: 'user', content: prompt || '' }] };
      if (maxTokens) body.max_tokens = maxTokens;
      const r = await request('POST', 'https://openrouter.ai/api/v1/chat/completions', { key, body });
      const text = (((r.choices || [])[0] || {}).message || {}).content || '';
      if (!text) throw new Error('Pusta odpowiedź modelu.');
      return { text, model: pick.model };
    } catch (e) {
      if (e.status === 429 || e.status === 402 || RX_LIMIT.test(e.message)) throw aiError(`${NAMES[id]}: wyczerpany ${pick.free ? 'dzienny limit darmowych zapytań OpenRouter' : 'limit kredytów OpenRouter'}.`, 'AI_LIMIT');
      if (e.status === 401 || e.status === 403) throw aiError(`${NAMES[id]}: klucz OpenRouter jest nieprawidłowy lub wyłączony.`, 'AI_AUTH');
      throw aiError(`${NAMES[id]}: ${e.message}`);
    }
  }

  // ── Grok Build ──
  grokBin() { return tools.findBinary(GROK_DEF, (this.cfg.grok || {}).path || ''); }

  async runGrok({ system, prompt }) {
    const bin = this.grokBin();
    if (!bin) throw aiError('Grok: program Grok Build nie jest zainstalowany. Zainstaluj go w Centrum AI.', 'AI_AUTH');
    const work = fs.mkdtempSync(path.join(os.tmpdir(), 'djin-grok-'));
    const full = `${system ? system + '\n\n' : ''}${prompt}`;
    const model = this.tier('grok') === 'paid' ? ((this.cfg.grok || {}).model || '') : '';
    // pusty katalog roboczy, jedna tura, bez aktualizacji w tle; długie zapytania przez standardowe wejście
    const base = ['--output-format', 'json', '--no-auto-update', ...(model ? ['-m', model] : [])];
    const short = full.length < 24000;
    const attempt = (args) => tools.run(bin, args, { input: short ? null : full, cwd: work, timeoutMs: TIMEOUT });
    try {
      let r = await attempt(short ? ['-p', full, ...base, '--max-turns', '1'] : [...base, '--max-turns', '1']);
      if (r.code !== 0 && /unexpected argument|unknown (option|flag|argument)|unrecognized/i.test(r.err + r.out)) r = await attempt(short ? ['-p', full, '--output-format', 'json'] : ['--output-format', 'json']);
      const all = strip(r.out + '\n' + r.err);
      if (r.timedOut) throw aiError('Grok nie odpowiedział w wyznaczonym czasie.');
      if (r.code !== 0) {
        if (RX_LIMIT.test(all)) throw aiError('Grok: wyczerpany limit planu darmowego. Djin spróbuje innego połączonego konta.', 'AI_LIMIT');
        if (RX_AUTH.test(all)) throw aiError('Grok: konto nie jest zalogowane. Połącz je w Centrum AI.', 'AI_AUTH');
        throw aiError('Grok: ' + (all.trim().split('\n').pop() || `kod ${r.code}`));
      }
      return { text: grokText(r.out) };
    } finally { try { fs.rmSync(work, { recursive: true, force: true }); } catch (_) { /* tmp */ } }
  }

  async grokStatus() {
    let bin = this.grokBin();
    if (!bin) { tools.refreshPath(); bin = this.grokBin(); }
    const st = { id: 'grok', installed: !!bin, loggedIn: false, loggingIn: !!(this.login && this.login.id === 'grok') };
    if (!bin) return st;
    const v = await tools.run(bin, ['--version'], { timeoutMs: 20000 });
    st.version = strip(v.out || v.err).trim().split('\n')[0] || null;
    const m = await tools.run(bin, ['models'], { timeoutMs: 30000 });
    const txt = strip(m.out + '\n' + m.err);
    st.loggedIn = m.code === 0 && !RX_AUTH.test(txt);
    if (st.loggedIn) {
      const plan = grokPlan(txt);
      if (plan) this.save({ grok: { detected: { ...plan, at: new Date().toISOString() } } });
    }
    this.save({ grok: { connected: st.loggedIn } });
    return st;
  }

  grokInstall(onLog) { return tools.install(GROK_DEF, onLog); }

  grokLogin() {
    const bin = this.grokBin();
    if (!bin) throw new Error('Najpierw zainstaluj Grok Build.');
    this.grokCancel();
    const state = { id: 'grok', url: null, code: null };
    const send = (stage, extra = {}) => this.emit('djin:acc', { id: 'grok', type: 'login', stage, url: state.url, code: state.code, ...extra });
    const child = tools.spawnBin(bin, ['login', '--device-auth'], { cwd: os.homedir() });
    state.child = child;
    this.login = state;
    let buf = '';
    const onData = (d) => {
      buf += strip(d.toString('utf8'));
      const url = buf.match(/https?:\/\/[^\s"'<>]+/);
      const code = buf.match(/\b([A-Z0-9]{4}-[A-Z0-9]{4,5})\b/);
      if (url && !state.url) { state.url = url[0].replace(/[).,]+$/, ''); send('device'); }
      if (code && !state.code) { state.code = code[1]; send('device'); }
    };
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    const timer = setTimeout(() => { this.grokCancel(); send('error', { error: 'Upłynął czas na zalogowanie. Spróbuj ponownie.' }); }, 10 * 60 * 1000);
    child.on('close', async (code) => {
      clearTimeout(timer);
      if (this.login !== state) return;
      this.login = null;
      if (code === 0) send('done', { status: await this.grokStatus() });
      else send('error', { error: (buf.trim().split('\n').pop() || 'Logowanie nie powiodło się.').slice(0, 300) });
    });
    send('start');
    return true;
  }

  grokCancel() {
    if (this.login && this.login.child) { try { tools.killTree(this.login.child); } catch (_) { /* już zakończony */ } }
    this.login = null;
    return true;
  }

  async grokLogout() {
    const bin = this.grokBin();
    if (bin) await tools.run(bin, ['logout'], { timeoutMs: 20000 });
    this.save({ grok: { connected: false, detected: null } });
    return this.grokStatus();
  }
}

module.exports = { AiHub, HUB_IDS, GROK_DEF, pickModel, grokText, grokPlan, isFree };
