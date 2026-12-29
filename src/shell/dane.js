'use strict';
// Wspólne dane modułów widziane z kafelków Djina: uczniowie („Dla kogo?”), arkusz KSzOF dla klasy i dane szkoły.
// Czyste funkcje na danych modułów – te same w procesie głównym (require), w oknie powłoki i na Androidzie (window.DANE).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.DANE = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const KSZOF = ['kszof-b', 'kszof-wf'];
  const S = (x) => String(x == null ? '' : x).trim();
  const low = (x) => S(x).toLowerCase().replace(/\s+/g, ' ');
  const list = (x) => (Array.isArray(x) ? x : x && typeof x === 'object' ? Object.values(x) : []);

  function schoolYear(d = new Date()) { const y = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1; return `${y}/${y + 1}`; }

  // ─────────── uczniowie ───────────
  // raw: { ipet: [uczniowie], wzory: [wpisani ręcznie], 'kszof-b': { opinions, people, presets }, 'kszof-wf': {…} }
  // → jeden wpis na ucznia: { key, imie, nazwisko, klasa, …, ipetId, docs: [id dokumentów], ops: { modul: [{ id, docType, period, schoolYear, date }] } }
  function pupils(raw) {
    const out = [];
    // to samo imię i nazwisko = ten sam uczeń, chyba że znane daty urodzenia się różnią
    const find = (im, naz, ur) => out.find((s) => low(s.imie) === low(im) && low(s.nazwisko) === low(naz) && (!ur || !s.dataUrodzenia || s.dataUrodzenia === ur));
    const add = (key, p) => {
      if (!S(p.imie) && !S(p.nazwisko)) return null;
      let s = find(p.imie, p.nazwisko, S(p.dataUrodzenia));
      if (!s) { s = { key, imie: S(p.imie), nazwisko: S(p.nazwisko), ipetId: null, docs: [], ops: { 'kszof-b': [], 'kszof-wf': [] }, people: { 'kszof-b': [], 'kszof-wf': [] }, manual: [] }; out.push(s); }
      for (const k of ['klasa', 'dataUrodzenia', 'plec', 'pesel', 'adres', 'etap', 'nrOrzeczenia', 'dataOrzeczenia', 'poradnia', 'okres']) if (!s[k] && S(p[k])) s[k] = S(p[k]);
      return s;
    };
    for (const st of list(raw.ipet)) {
      if (!st || !st.personal) continue;
      const s = add('ipet:' + st.id, { ...st.personal, etap: st.etap || st.personal.etap });
      if (s && !s.ipetId) { s.ipetId = st.id; s.docs = Object.keys(st.documents || {}); }
    }
    for (const st of list(raw.wzory)) if (st && st.personal) { const s = add(st.key, st.personal); if (s) s.manual.push(st.key); }
    for (const id of KSZOF) for (const p of list((raw[id] || {}).people)) if (p) { const s = add(id + ':os:' + p.id, { imie: p.firstName, nazwisko: p.lastName, plec: p.gender === 'k' ? 'K' : p.gender === 'm' ? 'M' : '', dataUrodzenia: p.birthDate, pesel: p.pesel, adres: p.address, klasa: p.klass }); if (s) s.people[id].push(p.id); }
    for (const id of KSZOF) {
      for (const op of list((raw[id] || {}).opinions)) {
        const p = (op && op.person) || {}, sc = (op && op.school) || {};
        const s = add(id + ':' + (op && op.id), { imie: p.firstName, nazwisko: p.lastName, plec: p.gender === 'k' ? 'K' : 'M', dataUrodzenia: p.birthDate, pesel: p.pesel, adres: p.address, klasa: sc.className, nrOrzeczenia: sc.orzeczenieNo, dataOrzeczenia: sc.orzeczenieDate, poradnia: sc.orzeczeniePpp, okres: sc.orzeczenieOkres });
        if (s) s.ops[id].push({ id: op.id, docType: op.docType, period: sc.period, schoolYear: sc.schoolYear, date: op.date, updatedAt: op.updatedAt });
      }
    }
    return out.sort((a, b) => `${a.nazwisko} ${a.imie}`.localeCompare(`${b.nazwisko} ${b.imie}`, 'pl'));
  }

  // ocena tego samego rodzaju w bieżącym roku szkolnym (ostatnio zmieniana)
  function openOpinion(s, module, start, year = schoolYear()) {
    return list((s.ops || {})[module]).filter((o) => o.docType === start.docType && o.schoolYear === year && (start.docType !== 'ocena' || o.period === start.period))
      .sort((a, b) => S(b.updatedAt).localeCompare(S(a.updatedAt)))[0] || null;
  }

  // Dokumenty ucznia, które już są w Djinie (IPET, WOPFU, oceny KSzOF…) – materiał do nowego pisma.
  // Bez części z danymi osobowymi (`local`) i bez pustych. type – id z katalogu Asystenta IPET albo null dla KSzOF.
  function pupilDocs(raw, personal) {
    const s = pupils(raw).find((x) => low(x.imie) === low(personal.imie) && low(x.nazwisko) === low(personal.nazwisko) && (!personal.dataUrodzenia || !x.dataUrodzenia || x.dataUrodzenia === personal.dataUrodzenia));
    if (!s) return [];
    const out = [];
    const st = s.ipetId && list(raw.ipet).find((x) => x && x.id === s.ipetId);
    for (const [type, d] of Object.entries((st && st.documents) || {})) {
      const text = list(d && d.sections).filter((x) => x && !x.local && S(x.content)).map((x) => `${S(x.title)}\n${S(x.content)}`).join('\n\n');
      if (text) out.push({ id: 'ipet:' + type, type, title: type, text, draft: d.source !== 'ai' && !d.edited, date: S(d.updatedAt).slice(0, 10) });
    }
    const NAME = { ocena: 'Ocena', wopfu: 'Informacja do WOPFU', funkcjonalna: 'Ocena funkcjonalna' };
    for (const id of KSZOF) {
      for (const op of list((raw[id] || {}).opinions).filter((o) => o && s.ops[id].some((x) => x.id === o.id))) {
        const gen = Object.values(op.generated || {}).map((g) => S(g && g.text));
        const text = [...gen, ...[['Mocne strony', op.strengths], ['Zainteresowania', op.interests], ['Postępy', op.progress], ['Potrzeby', op.needs], ['Podsumowanie', op.summary], ['Zalecenia', op.recommendations]].map(([k, v]) => (S(v) ? `${k}\n${S(v)}` : ''))].filter(Boolean).join('\n\n');
        if (text) out.push({ id: id + ':' + op.id, type: null, title: `${NAME[op.docType] || 'Ocena'}${op.docType === 'ocena' ? ' ' + S((op.school || {}).period) : ''} – KSzOF${id === 'kszof-wf' ? ' WF' : ''}`, text, draft: false, date: S(op.date) });
      }
    }
    return out;
  }

  // ─────────── arkusz KSzOF ───────────
  const ROMAN = { I: 1, II: 2, III: 3, IV: 4, V: 5, VI: 6, VII: 7, VIII: 8 };
  function classNo(k) { const m = /^\s*(?:kl(?:asa)?\.?\s*)?(VIII|VII|VI|IV|V|III|II|I|[1-8])(?![\dIVX])/i.exec(S(k)); return m ? ROMAN[m[1].toUpperCase()] || Number(m[1]) : null; }
  // Klasy I–III są w szkole podstawowej i w przysposabiającej do pracy – rozstrzyga etap z orzeczenia albo wiek.
  // null = nie wiadomo, okno zapyta.
  function sheetFor(s, presets, today = new Date()) {
    const n = classNo(s.klasa);
    let v = null;
    if (s.etap === 'SPdP' || /pdp|przyspos/i.test(S(s.klasa))) v = 'pdp';
    else if (n >= 4) v = 'k48';
    else if (s.etap === 'SP1') v = 'k13';
    else if (s.etap === 'SP2') v = 'k48';
    else if (n) {
      const y = Number(S(s.dataUrodzenia).slice(0, 4));
      const age = y ? Number(schoolYear(today).slice(0, 4)) - y : null;
      v = age == null ? null : age <= 12 ? 'k13' : age >= 15 ? 'pdp' : null;
    }
    const hit = v ? list(presets).filter((p) => p.version === v) : [];
    return hit.length === 1 ? hit[0].id : null;
  }

  // dane ucznia w postaci, której używa ocena KSzOF (jak „Z kartoteki”)
  function toOpinion(s) {
    const girl = s.plec ? s.plec === 'K' : /a$/i.test(s.imie) && !/^(kuba|barnaba|bonawentura|kosma)$/i.test(s.imie);
    return {
      person: { firstName: s.imie, lastName: s.nazwisko, gender: girl ? 'k' : 'm', birthDate: s.dataUrodzenia || '', pesel: s.pesel || '', address: s.adres || '' },
      school: { className: s.klasa || '', orzeczenieNo: s.nrOrzeczenia || '', orzeczenieDate: s.dataOrzeczenia || '', orzeczeniePpp: s.poradnia || '', orzeczenieOkres: s.okres || '' }
    };
  }

  // ─────────── dane szkoły ───────────
  // set: ustawienia modułów { ipet, 'kszof-b', 'kszof-wf', wzory }
  const FIELDS = ['nazwa', 'adres', 'miejscowosc', 'dyrektor', 'rokSzkolny', 'autor', 'funkcja'];
  function readSchool(set) {
    const i = ((set.ipet || {}).school) || {}, w = set.wzory || {};
    const profs = KSZOF.map((id) => ((set[id] || {}).profile) || {});
    const inst = (profs.map((p) => S(p.institution)).find(Boolean) || '').split('\n').map(S).filter(Boolean);
    const first = (...a) => a.map(S).find(Boolean) || '';
    return {
      nazwa: first(i.nazwa, w.szkola, inst[0]), adres: inst.slice(1).join('\n'), miejscowosc: first(i.miejscowosc, w.miejscowosc, ...profs.map((p) => p.city)),
      dyrektor: first(i.dyrektor, w.dyrektor), rokSzkolny: first(i.rokSzkolny, w.rokSzkolny, schoolYear()),
      autor: first(...profs.map((p) => p.name), w.autor), funkcja: first(profs[0].title)
    };
  }
  // Co zapisać w modułach: pola zmienione w oknie oraz te, które w module są puste.
  function schoolPatches(set, form) {
    const was = readSchool(set), f = {}, ch = {};
    for (const k of FIELDS) { f[k] = k in form ? S(form[k]) : was[k]; ch[k] = f[k] !== was[k]; }
    const put = (o, key, cur, val, changed) => { if (changed || (!S(cur) && val)) { if (S(cur) !== val) o[key] = val; } };
    const out = {};
    const i = ((set.ipet || {}).school) || {}, school = {};
    for (const k of ['nazwa', 'miejscowosc', 'dyrektor', 'rokSzkolny']) put(school, k, i[k], f[k], ch[k]);
    if (Object.keys(school).length) out.ipet = { school };
    for (const id of KSZOF) {
      const p = ((set[id] || {}).profile) || {}, profile = {};
      put(profile, 'institution', p.institution, [f.nazwa, f.adres].filter(Boolean).join('\n'), ch.nazwa || ch.adres);
      put(profile, 'city', p.city, f.miejscowosc, ch.miejscowosc);
      put(profile, 'name', p.name, f.autor, ch.autor);
      if (id === 'kszof-b') put(profile, 'title', p.title, f.funkcja, ch.funkcja); // w WF funkcja jest ustalona: nauczyciel wychowania fizycznego
      if (Object.keys(profile).length) out[id] = { profile };
    }
    const w = set.wzory || {}, wz = {};
    for (const [k, key] of [['nazwa', 'szkola'], ['dyrektor', 'dyrektor'], ['miejscowosc', 'miejscowosc'], ['rokSzkolny', 'rokSzkolny'], ['autor', 'autor']]) put(wz, key, w[key], f[k], ch[k]);
    if (Object.keys(wz).length) out.wzory = wz;
    return out;
  }

  return { pupils, pupilDocs, openOpinion, sheetFor, classNo, toOpinion, readSchool, schoolPatches, schoolYear, FIELDS };
});
