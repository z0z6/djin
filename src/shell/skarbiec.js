'use strict';
// Zaszyfrowany plik z danymi Djina (*.djin) – do przechowania albo przeniesienia na inne urządzenie.
// Ten sam kod w procesie głównym (Node) i na Androidzie (WebCrypto); parametry jak w Sheherezadzie:
//  • klucz z hasła: Argon2id (RFC 9106; m = 128 MiB, t = 3, p = 4), losowa sól 32 B na każdy plik,
//  • AES-256-GCM, losowy nonce 12 B, znacznik 16 B; nagłówek jest uwierzytelniony (AAD) – każda zmiana pliku = błąd odczytu,
//  • zawartość przed szyfrowaniem jest kompresowana; w jawnej części nie ma żadnych danych (ani dat, ani nazwisk).
// Hasło nie jest nigdzie zapisywane, a klucz i odszyfrowane bufory są zerowane po użyciu.
// Układ: "DJINVAULT" | wersja (1 B) | długość nagłówka (uint32 BE) | nagłówek JSON | szyfrogram + znacznik GCM
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    const zlib = require('zlib');
    module.exports = factory(require('crypto').webcrypto, () => require('hash-wasm').argon2id, {
      pack: async (u) => new Uint8Array(zlib.gzipSync(u, { level: 9 })), unpack: async (u) => new Uint8Array(zlib.gunzipSync(u, { maxOutputLength: require('buffer').constants.MAX_LENGTH }))
    });
  } else {
    const pipe = async (u, s) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(s)).arrayBuffer());
    root.SKARBIEC = factory(root.crypto, () => root.hashwasm.argon2id, { pack: (u) => pipe(u, new CompressionStream('gzip')), unpack: (u) => pipe(u, new DecompressionStream('gzip')) });
  }
})(typeof self !== 'undefined' ? self : this, function (crypto, argon2id, zip) {
  const enc = new TextEncoder(), dec = new TextDecoder();
  const MAGIC = enc.encode('DJINVAULT');
  const VERSION = 1, TAG = 16, FORMAT = 'djin-kopia';
  const KDF = { m: 131072, t: 3, p: 4 }; // m w KiB
  const MAX_FILE = 2 * 1024 * 1024 * 1024 - 1;
  const b64 = (u) => { let s = ''; for (const x of u) s += String.fromCharCode(x); return btoa(s); };
  const unb64 = (s) => { try { return Uint8Array.from(atob(String(s || '')), (c) => c.charCodeAt(0)); } catch (_) { return new Uint8Array(0); } };

  // 32 znaki bez mylących (0/O, 1/I): 6 grup × 4 znaki × 5 bitów = 120 bitów
  const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  function generatePassword() {
    const r = crypto.getRandomValues(new Uint8Array(24)); // 256 dzieli się przez 32 – rozkład równy
    return [...r].map((x) => ALPHABET[x % 32]).join('').replace(/(.{4})(?=.)/g, '$1-');
  }

  // Ostrożne oszacowanie siły hasła w bitach: pula znaków × długość, z karą za powtórzenia i ciągi, w połowie – bo ludzie układają hasła ze słów
  const COMMON = ['haslo', 'hasło', 'password', 'qwerty', 'djin', 'dżin', 'sosw', 'szkola', 'szkoła', '123456', 'admin', 'zaq1', 'polska', 'ala ma kota', 'kocham'];
  const GENERATED = /^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){5}$/;
  function passwordStrength(pw) {
    const s = String(pw || '').normalize('NFC');
    if (!s) return { bits: 0, ok: false, reason: 'Wpisz hasło.' };
    if (GENERATED.test(s)) return { bits: 120, ok: true, reason: 'Bardzo silne hasło (wygenerowane).' };
    if (s.length < 14) return { bits: 0, ok: false, reason: 'Hasło musi mieć co najmniej 14 znaków.' };
    let pool = 0;
    if (/[a-ząćęłńóśźż]/.test(s)) pool += 33;
    if (/[A-ZĄĆĘŁŃÓŚŹŻ]/.test(s)) pool += 33;
    if (/\d/.test(s)) pool += 10;
    if (/[^\p{L}\d]/u.test(s)) pool += 30;
    let eff = 0; const seen = new Map();
    for (let i = 0; i < s.length; i++) {
      const n = (seen.get(s[i]) || 0) + 1; seen.set(s[i], n);
      let w = 1;
      if (i && Math.abs(s.charCodeAt(i) - s.charCodeAt(i - 1)) <= 1) w *= 0.4; // aaa, abc, 123
      if (n > 2) w *= 0.5;
      eff += w;
    }
    let bits = Math.round(eff * Math.log2(Math.max(pool, 10)) * 0.5);
    if (COMMON.some((c) => s.toLowerCase().includes(c))) bits = Math.min(bits, 40);
    if (bits < 64) return { bits, ok: false, reason: 'Hasło jest za słabe – wydłuż je albo wygeneruj.' };
    return { bits, ok: true, reason: bits >= 90 ? 'Bardzo silne hasło.' : bits >= 75 ? 'Silne hasło.' : 'Wystarczające hasło.' };
  }

  async function deriveKey(password, salt, kdf, use) {
    const pw = enc.encode(String(password).normalize('NFC'));
    let raw;
    try { raw = await argon2id()({ password: pw, salt, parallelism: kdf.p, iterations: kdf.t, memorySize: kdf.m, hashLength: 32, outputType: 'binary' }); } finally { pw.fill(0); }
    try { return await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, [use]); } finally { raw.fill(0); }
  }
  const join = (...a) => { const out = new Uint8Array(a.reduce((n, x) => n + x.length, 0)); let i = 0; for (const x of a) { out.set(x, i); i += x.length; } return out; };

  // payload: obiekt JSON → Uint8Array pliku .djin
  async function seal(payload, password, opts = {}) {
    const st = passwordStrength(password);
    if (!st.ok) throw new Error(st.reason);
    const kdf = { ...KDF, ...(opts.kdf || {}) };
    const salt = crypto.getRandomValues(new Uint8Array(32)), iv = crypto.getRandomValues(new Uint8Array(12));
    const h = enc.encode(JSON.stringify({ kdf: 'argon2id', ...kdf, salt: b64(salt), cipher: 'aes-256-gcm', iv: b64(iv) }));
    const len = new Uint8Array(4); new DataView(len.buffer).setUint32(0, h.length);
    const head = join(MAGIC, new Uint8Array([VERSION]), len, h);
    let text;
    try { text = JSON.stringify({ format: FORMAT, ...payload }); } catch (_) { throw new Error('Danych jest za dużo na jeden plik – usuń zbędne skany i spróbuj ponownie.'); }
    const json = enc.encode(text), plain = await zip.pack(json); json.fill(0);
    try { return join(head, new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: head, tagLength: 128 }, await deriveKey(password, salt, kdf, 'encrypt'), plain))); } finally { plain.fill(0); }
  }

  // Jawna część pliku (bez hasła): odrzuca pliki obce, uszkodzone i z niebezpiecznymi parametrami
  function inspect(buf) {
    const n = MAGIC.length;
    if (!buf || buf.length > MAX_FILE || buf.length < n + 5 || !MAGIC.every((x, i) => buf[i] === x)) throw new Error('To nie jest plik z danymi Djina.');
    if (buf[n] !== VERSION) throw new Error('Ten plik pochodzi z nowszej wersji Djina – zaktualizuj aplikację.');
    const hlen = new DataView(buf.buffer, buf.byteOffset + n + 1, 4).getUint32(0), end = n + 5 + hlen;
    if (hlen < 2 || hlen > 4096 || end + TAG > buf.length) throw new Error('Plik jest uszkodzony.');
    let h;
    try { h = JSON.parse(dec.decode(buf.subarray(n + 5, end))); } catch (_) { throw new Error('Plik jest uszkodzony.'); }
    const salt = unb64(h.salt), iv = unb64(h.iv), ok = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
    if (h.kdf !== 'argon2id' || h.cipher !== 'aes-256-gcm' || !ok(h.m, 19456, 1048576) || !ok(h.t, 1, 10) || !ok(h.p, 1, 8) || salt.length < 16 || salt.length > 64 || iv.length !== 12) throw new Error('Plik ma nieobsługiwane lub niebezpieczne parametry szyfrowania.');
    return { head: buf.subarray(0, end), body: buf.subarray(end), kdf: { m: h.m, t: h.t, p: h.p }, salt, iv };
  }

  async function unseal(buf, password) {
    const f = inspect(buf), key = await deriveKey(password, f.salt, f.kdf, 'decrypt');
    let plain;
    try { plain = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: f.iv, additionalData: f.head, tagLength: 128 }, key, f.body)); } catch (_) { throw new Error('Nieprawidłowe hasło albo plik został zmieniony lub uszkodzony.'); }
    let json, obj;
    try { json = await zip.unpack(plain); } finally { plain.fill(0); }
    try { obj = JSON.parse(dec.decode(json)); } finally { json.fill(0); }
    if (!obj || obj.format !== FORMAT) throw new Error('Plik nie zawiera danych Djina.');
    return obj;
  }

  return { seal, unseal, inspect, passwordStrength, generatePassword, KDF };
});
