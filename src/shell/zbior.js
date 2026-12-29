'use strict';
// Dane wszystkich modułów naraz: lista i usuwanie zbiorcze oraz zawartość pliku .djin (zapis i wybiórcze wczytywanie).
// Czyste funkcje na D = { ipet, 'kszof-b', 'kszof-wf', wzory } – dane w postaci z plików modułów. Zapis na dysk i skany:
// src/main/dane-host.js (komputer) i src/android/djin-android.js (telefon). Funkcje remove/strip/merge zmieniają D w miejscu.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./dane'));
  else root.ZBIOR = factory(root.DANE);
})(typeof self !== 'undefined' ? self : this, function (DANE) {
  const KSZOF = ['kszof-b', 'kszof-wf'];
  const S = (x) => String(x == null ? '' : x).trim();
  const low = (x) => S(x).toLowerCase().replace(/\s+/g, ' ');
  const vals = (x) => (Array.isArray(x) ? x : x && typeof x === 'object' ? Object.values(x) : []).filter(Boolean);
  const clone = (x) => (x === undefined ? undefined : JSON.parse(JSON.stringify(x)));
  const newer = (a, b) => S(a && a.updatedAt) > S(b && b.updatedAt);
  const empty = (v) => v == null || v === '' || (Array.isArray(v) && !v.length);
  const nameOf = (s) => `${S(s.nazwisko)} ${S(s.imie)}`.trim();
  const studentName = (st) => nameOf((st && st.personal) || {}) || 'Uczeń bez nazwiska';
  const opName = (o) => `${S((o.person || {}).lastName)} ${S((o.person || {}).firstName)}`.trim() || 'bez nazwiska';

  const students = (D) => vals((D.ipet || {}).students);
  const index = (D) => DANE.pupils({ ipet: students(D), wzory: vals((D.wzory || {}).students), 'kszof-b': D['kszof-b'] || {}, 'kszof-wf': D['kszof-wf'] || {} });
  // pismo z Wzorów należy do ucznia: po kluczu, a gdy go brak – po imieniu i nazwisku (jeśli nie ma imiennika)
  function draftsOf(D, s, all) {
    const keys = new Set([...(s.ipetId ? ['ipet:' + s.ipetId] : []), ...s.manual, ...KSZOF.flatMap((m) => s.ops[m].map((o) => `${m}:${o.id}`)), s.key]);
    const full = low(`${s.imie} ${s.nazwisko}`), alone = all.filter((x) => low(`${x.imie} ${x.nazwisko}`) === full).length === 1;
    const taken = new Set(all.flatMap((x) => (x === s ? [] : [x.key, x.ipetId && 'ipet:' + x.ipetId, ...x.manual])));
    return vals((D.wzory || {}).drafts).filter((d) => keys.has(d.studentKey) || (alone && !taken.has(d.studentKey) && low(d.studentName) === full));
  }

  // ─────────── lista do usuwania ───────────
  const OP_KIND = { ocena: 'Ocena', wopfu: 'Informacja do WOPFU', funkcjonalna: 'Ocena funkcjonalna', wyniki: 'Wyniki badania' };
  const opTitle = (m, o) => `${OP_KIND[o.docType] || 'Ocena'}${o.docType === 'ocena' ? ' ' + S((o.school || {}).period) : ''}${m === 'kszof-wf' ? ' z WF' : ''}`;
  // title: (typ dokumentu IPET) → nazwa
  function listAll(D, title = (t) => t) {
    const all = index(D);
    const kids = all.map((s) => { const st = students(D).find((x) => x.id === s.ipetId); return { id: s.key, name: nameOf(s), klasa: s.klasa || '', docs: s.docs.length + KSZOF.reduce((n, m) => n + s.ops[m].length, 0) + draftsOf(D, s, all).length, scans: vals(st && st.scans).length }; });
    for (const st of students(D)) if (!all.some((s) => s.ipetId === st.id)) kids.push({ id: 'ipet:' + st.id, name: studentName(st), klasa: '', docs: Object.keys(st.documents || {}).length, scans: vals(st.scans).length });
    const by = (a, b) => a.name.localeCompare(b.name, 'pl') || S(a.what).localeCompare(S(b.what), 'pl');
    return {
      uczniowie: kids,
      dokumenty: students(D).flatMap((st) => Object.entries(st.documents || {}).map(([t, d]) => ({ id: `${st.id}|${t}`, name: studentName(st), what: title(t), date: S(d.updatedAt).slice(0, 10) }))).sort(by),
      oceny: KSZOF.flatMap((m) => vals((D[m] || {}).opinions).map((o) => ({ id: `${m}|${o.id}`, name: opName(o), what: opTitle(m, o), date: S(o.date) }))).sort(by),
      pisma: vals((D.wzory || {}).drafts).map((d) => ({ id: d.id, name: S(d.studentName) || 'bez ucznia', what: S(d.title), date: S(d.updatedAt).slice(0, 10) })).sort(by),
      skany: students(D).filter((st) => vals(st.scans).length).map((st) => ({ id: st.id, name: studentName(st), what: '', n: vals(st.scans).length })).sort(by),
      szablony: vals((D.wzory || {}).myTemplates).map((t) => ({ id: t.id, name: S(t.name), what: '', date: S(t.createdAt).slice(0, 10) })),
      wysylki: vals((D.ipet || {}).outbox).length ? [{ id: 'wszystkie', name: 'Dziennik wysyłek do AI', what: 'treść bez danych osobowych', n: vals(D.ipet.outbox).length }] : []
    };
  }

  // zaznaczenie → konkretne rekordy; uczeń pociąga za sobą wszystko, co jego
  function expand(D, sel = {}) {
    const all = index(D), set = (k) => new Set(sel[k] || []);
    const X = { students: new Set(), docs: set('dokumenty'), ops: set('oceny'), drafts: set('pisma'), scans: set('skany'), templates: set('szablony'), outbox: set('wysylki').size > 0, people: new Set(), manual: new Set(), who: [], names: [], kids: 0 };
    for (const key of set('uczniowie')) {
      const s = all.find((x) => x.key === key);
      if (!s) { const id = key.replace(/^ipet:/, ''), st = students(D).find((x) => x.id === id); if (st) { X.students.add(id); X.names.push(studentName(st)); X.kids++; } continue; }
      X.kids++; X.names.push(nameOf(s));
      if (s.ipetId) X.students.add(s.ipetId);
      s.manual.forEach((k) => X.manual.add(k));
      for (const m of KSZOF) { s.people[m].forEach((id) => X.people.add(`${m}|${id}`)); s.ops[m].forEach((o) => X.ops.add(`${m}|${o.id}`)); }
      draftsOf(D, s, all).forEach((d) => X.drafts.add(d.id));
      X.who.push(s);
    }
    // w kopiach zapasowych szukamy też po nazwisku – chyba że zostaje imiennik
    const left = all.filter((s) => !X.who.includes(s));
    X.who = X.who.filter((s) => !left.some((o) => low(nameOf(o)) === low(nameOf(s)))).map((s) => ({ name: low(nameOf(s)) }));
    return X;
  }
  const isWho = (X, last, first) => X.who.some((w) => w.name === low(`${S(last)} ${S(first)}`));

  function preview(D, sel) {
    const X = expand(D, sel); const st = students(D);
    const mine = (x) => X.students.has(x.id);
    return {
      names: X.names,
      counts: {
        uczniowie: X.kids,
        dokumenty: st.reduce((n, x) => n + Object.keys(x.documents || {}).filter((t) => mine(x) || X.docs.has(`${x.id}|${t}`)).length, 0),
        oceny: KSZOF.reduce((n, m) => n + vals((D[m] || {}).opinions).filter((o) => X.ops.has(`${m}|${o.id}`)).length, 0),
        pisma: vals((D.wzory || {}).drafts).filter((d) => X.drafts.has(d.id)).length,
        skany: st.reduce((n, x) => n + (mine(x) || X.scans.has(x.id) ? vals(x.scans).length : 0), 0),
        szablony: vals((D.wzory || {}).myTemplates).filter((t) => X.templates.has(t.id)).length,
        wysylki: X.outbox ? vals((D.ipet || {}).outbox).length : 0
      }
    };
  }

  // usuwa rekordy z D (dane bieżące albo wczytana kopia zapasowa, w której są tylko niektóre części); true = coś się zmieniło
  function strip(D, X) {
    let changed = false;
    const keep = (o, k, fn) => { if (!o || !Array.isArray(o[k])) return; const n = o[k].length; o[k] = o[k].filter((x) => !fn(x)); if (o[k].length !== n) changed = true; };
    const I = D.ipet;
    if (I && I.students) {
      const drop = (st) => X.students.has(st.id) || isWho(X, (st.personal || {}).nazwisko, (st.personal || {}).imie);
      if (Array.isArray(I.students)) keep(I, 'students', drop); else for (const [id, st] of Object.entries(I.students)) if (st && drop(st)) { delete I.students[id]; changed = true; }
      for (const st of students(D)) {
        for (const t of Object.keys(st.documents || {})) if (X.docs.has(`${st.id}|${t}`)) { delete st.documents[t]; changed = true; }
        if (X.scans.has(st.id) && vals(st.scans).length) { st.scans = []; changed = true; }
      }
    }
    if (I && X.outbox && vals(I.outbox).length) { I.outbox = []; changed = true; }
    for (const m of KSZOF) {
      keep(D[m], 'opinions', (o) => X.ops.has(`${m}|${o.id}`) || isWho(X, (o.person || {}).lastName, (o.person || {}).firstName));
      keep(D[m], 'people', (p) => X.people.has(`${m}|${p.id}`) || isWho(X, p.lastName, p.firstName));
    }
    const W = D.wzory;
    keep(W, 'students', (s) => X.manual.has(s.key) || isWho(X, (s.personal || {}).nazwisko, (s.personal || {}).imie));
    keep(W, 'drafts', (d) => X.drafts.has(d.id) || X.who.some((w) => w.name.split(' ').sort().join(' ') === low(d.studentName).split(' ').sort().join(' ')));
    keep(W, 'myTemplates', (t) => X.templates.has(t.id));
    return changed;
  }

  // → { counts, names, X, scanDirs: [id ucznia], files: [pliki szablonów] } – co skasować z dysku
  function remove(D, sel) {
    const P = preview(D, sel), X = expand(D, sel);
    const files = vals((D.wzory || {}).myTemplates).filter((t) => X.templates.has(t.id) && t.file).map((t) => t.file);
    strip(D, X);
    return { ...P, X, scanDirs: [...new Set([...X.students, ...X.scans])], files };
  }

  // ─────────── plik .djin ───────────
  // Bez kont i kluczy AI, bez dziennika wysyłek i bez przebiegu pracy agenta
  function collect(D) {
    const noAi = (s) => { const { ai, ui, agent, ...rest } = clone(s || {}); return rest; };
    const st = Object.fromEntries(students(D).map((x) => { const { agent, ...rest } = clone(x); return [x.id, rest]; }));
    const out = { ipet: { students: st, settings: noAi((D.ipet || {}).settings) }, wzory: { settings: clone((D.wzory || {}).settings) || {}, students: clone(vals((D.wzory || {}).students)), drafts: clone(vals((D.wzory || {}).drafts)), myTemplates: vals((D.wzory || {}).myTemplates).map(({ base64, ...t }) => ({ ...clone(t), file: t.file || `${t.id}.docx` })) } };
    for (const m of KSZOF) { const d = D[m] || {}; out[m] = { settings: noAi(d.settings), opinions: clone(vals(d.opinions)), people: clone(vals(d.people)), library: clone(d.library) || null }; }
    return out;
  }

  const CATS = [
    { id: 'karty', person: true, label: 'Karty uczniów', sub: 'dane, orzeczenie' },
    { id: 'dokumenty', person: true, label: 'IPET, WOPFU i dokumenty zespołu', sub: '' },
    { id: 'oceny', person: true, label: 'Oceny z kwestionariusza KSzOF', sub: '' },
    { id: 'pisma', person: true, label: 'Pisma uczniów', sub: 'ze wzorów i szablonów' },
    { id: 'skany', person: true, label: 'Skany orzeczeń', sub: '' },
    { id: 'inne', person: false, label: 'Pisma, oceny i karty bez nazwiska', sub: '' },
    { id: 'szablony', person: false, label: 'Moje szablony', sub: '' },
    { id: 'ustawienia', person: false, label: 'Dane szkoły i ustawienia ocen', sub: 'zastąpią obecne' }
  ];
  const samePupil = (a, b) => (a.pesel && b.pesel ? a.pesel === b.pesel : low(nameOf(a)) === low(nameOf(b)) && (!a.dataUrodzenia || !b.dataUrodzenia || a.dataUrodzenia === b.dataUrodzenia));
  const matchOf = (s, local) => (s.ipetId && local.find((x) => x.ipetId === s.ipetId)) || local.find((x) => samePupil(s, x)) || null;
  // wersja wzorcowa, której nikt nie ruszył – bez żalu ustępuje opracowanemu dokumentowi
  const raw = (d) => !!d && d.source !== 'ai' && !d.edited;

  // karty i oceny, w których nie wpisano jeszcze nazwiska – nie należą do żadnego ucznia z listy
  const noNameSt = (F) => students(F).filter((x) => !nameOf(x.personal || {}));
  const noNameOp = (F) => KSZOF.flatMap((m) => vals((F[m] || {}).opinions).filter((o) => opName(o) === 'bez nazwiska').map((o) => [m, o]));

  // Co jest w pliku: rodzaje danych z liczbami i lista uczniów – bez treści dokumentów
  function contents(payload, D) {
    const F = payload.data || {}, all = index(F), local = index(D), used = new Set();
    const people = all.map((s) => {
      const st = students(F).find((x) => x.id === s.ipetId), ds = draftsOf(F, s, all); ds.forEach((d) => used.add(d.id));
      const m = matchOf(s, local), mine = m && students(D).find((x) => x.id === m.ipetId);
      let conflicts = 0;
      if (mine && st) for (const [t, d] of Object.entries(st.documents || {})) { const cur = (mine.documents || {})[t]; if (cur && !raw(cur) && !raw(d) && JSON.stringify(cur.sections) !== JSON.stringify(d.sections)) conflicts++; }
      for (const k of KSZOF) for (const o of s.ops[k]) { const cur = vals((D[k] || {}).opinions).find((x) => x.id === o.id); if (cur && S(cur.updatedAt) !== S(o.updatedAt)) conflicts++; }
      return { id: s.key, name: nameOf(s), klasa: s.klasa || '', match: !!m, conflicts, counts: { karty: 1, dokumenty: s.docs.length, oceny: s.ops['kszof-b'].length + s.ops['kszof-wf'].length, pisma: ds.length, skany: vals(st && st.scans).filter((x) => (payload.scans || {})[`${s.ipetId}/${x.id}`]).length } };
    });
    const W = F.wzory || {}, fresh = !local.length;
    const total = { inne: vals(W.drafts).filter((d) => !used.has(d.id)).length + noNameSt(F).length + noNameOp(F).length, szablony: vals(W.myTemplates).length, ustawienia: DANE.readSchool(settingsOf(F)).nazwa || (F['kszof-b'] || {}).library ? 1 : 0 };
    const cats = CATS.map((c) => ({ ...c, count: c.person ? people.reduce((n, p) => n + p.counts[c.id], 0) : total[c.id], on: c.person || c.id !== 'ustawienia' || fresh })).filter((c) => c.count);
    return { created: S(payload.created), app: S(payload.app), cats, people };
  }
  const settingsOf = (D) => ({ ipet: (D.ipet || {}).settings || {}, 'kszof-b': (D['kszof-b'] || {}).settings || {}, 'kszof-wf': (D['kszof-wf'] || {}).settings || {}, wzory: (D.wzory || {}).settings || {} });

  // sel: { cats: [id], people: [id z pliku], mine: true = przy różnicy zostaje moja wersja (domyślnie wygrywa nowsza) }
  // → { counts, scans: { 'uczeń/plik': base64 }, files: { plik szablonu: base64 } } do zapisania na dysku
  function merge(D, payload, sel, ctx) {
    const F = payload.data || {}, C = new Set(sel.cats || []), want = new Set(sel.people || []);
    const all = index(F), now = new Date().toISOString();
    const counts = { nowi: 0, uzupelnieni: 0, dokumenty: 0, oceny: 0, pisma: 0, skany: 0, szablony: 0, ustawienia: 0, zostaly: 0 };
    const out = { counts, scans: {}, files: {} };
    D.ipet = D.ipet || {}; D.wzory = D.wzory || {};
    const mineIpet = (D.ipet.students = Array.isArray(D.ipet.students) ? Object.fromEntries(D.ipet.students.map((s) => [s.id, s])) : D.ipet.students || {});
    for (const m of KSZOF) { D[m] = D[m] || {}; for (const k of ['opinions', 'people']) if (!Array.isArray(D[m][k])) D[m][k] = []; }
    for (const k of ['students', 'drafts', 'myTemplates']) if (!Array.isArray(D.wzory[k])) D.wzory[k] = [];
    const before = index(D), W = F.wzory || {}, keyMap = new Map(), used = new Set(), needTpl = new Set();
    // ta sama rzecz w obu miejscach: nowsza albo moja; true = bierzemy z pliku
    const wins = (inc, cur) => { if (!cur) return true; if (S(inc.updatedAt) === S(cur.updatedAt)) return false; if (!sel.mine && newer(inc, cur)) return true; counts.zostaly++; return false; };
    const addDraft = (d, key) => {
      const i = D.wzory.drafts.findIndex((x) => x.id === d.id); if (!wins(d, D.wzory.drafts[i])) return;
      const x = clone(d); if (key) x.studentKey = key; if (key && x.doc && x.doc.student) x.doc.student.key = key;
      if (i >= 0) D.wzory.drafts[i] = x; else D.wzory.drafts.push(x);
      if (d.kind === 'szablon') needTpl.add(d.templateId);
      counts.pisma++;
    };

    for (const s of all) {
      const ds = draftsOf(F, s, all); ds.forEach((d) => used.add(d.id));
      if (!want.has(s.key) || !CATS.some((c) => c.person && C.has(c.id))) continue;
      const inc = students(F).find((x) => x.id === s.ipetId), m = matchOf(s, before);
      if (m) counts.uzupelnieni++; else counts.nowi++;
      // ── karta w Asystencie IPET: nowa powstaje, istniejąca uzupełnia tylko puste pola ──
      let cur = m && m.ipetId ? mineIpet[m.ipetId] : null;
      if (inc && !cur && (C.has('karty') || C.has('dokumenty') || C.has('skany'))) {
        const id = mineIpet[inc.id] ? ctx.newId() : inc.id;
        cur = C.has('karty') ? clone(inc) : { personal: { imie: s.imie, nazwisko: s.nazwisko, dataUrodzenia: s.dataUrodzenia || '', klasa: s.klasa || '', plec: s.plec || '' }, codes: clone(inc.codes) || [], etap: inc.etap, etapLabel: inc.etapLabel, anonText: '' };
        delete cur.agent; Object.assign(cur, { id, documents: {}, scans: [], createdAt: inc.createdAt || now, updatedAt: now });
        mineIpet[id] = cur;
      } else if (inc && cur && C.has('karty')) {
        cur.personal = cur.personal || {};
        for (const [k, v] of Object.entries(inc.personal || {})) if (empty(cur.personal[k]) && !empty(v)) cur.personal[k] = clone(v);
        for (const k of ['etap', 'etapLabel', 'anonText', 'ocrText', 'sections', 'profile', 'research', 'notes']) if (empty(cur[k]) && !empty(inc[k])) cur[k] = clone(inc[k]);
        cur.codes = [...new Set([...(cur.codes || []), ...(inc.codes || [])])]; cur.updatedAt = now;
      }
      if (cur && inc && C.has('dokumenty')) {
        cur.documents = cur.documents || {};
        for (const [t, d] of Object.entries(inc.documents || {})) {
          const have = cur.documents[t];
          if (have && (JSON.stringify(have.sections) === JSON.stringify(d.sections) || (raw(d) && have))) continue; // to samo albo tylko wzorzec
          if (have && !raw(have) && !wins(d, have)) continue;
          cur.documents[t] = clone(d); counts.dokumenty++;
        }
        if (Object.keys(cur.documents).length) delete cur.djinNew;
      }
      if (cur && inc && C.has('skany')) for (const sc of vals(inc.scans)) {
        const b = (payload.scans || {})[`${inc.id}/${sc.id}`]; if (!b || vals(cur.scans).some((x) => x.id === sc.id)) continue;
        cur.scans = [...vals(cur.scans), clone(sc)]; out.scans[`${cur.id}/${sc.id}`] = b; counts.skany++;
      }
      // ── kartoteki KSzOF i uczniowie wpisani ręcznie ──
      if (C.has('karty')) {
        for (const k of KSZOF) for (const id of s.people[k]) {
          const p = vals(F[k].people).find((x) => x.id === id), old = D[k].people.find((x) => samePupil({ imie: x.firstName, nazwisko: x.lastName, dataUrodzenia: x.birthDate, pesel: x.pesel }, s));
          if (!old) D[k].people.push({ ...clone(p), id: D[k].people.some((x) => x.id === id) ? ctx.newId() : id }); else for (const f of Object.keys(p)) if (empty(old[f]) && !empty(p[f])) old[f] = p[f];
        }
        if (!m && !cur) for (const key of s.manual) if (!D.wzory.students.some((x) => x.key === key)) D.wzory.students.push(clone(vals(W.students).find((x) => x.key === key)));
      }
      if (C.has('oceny')) for (const k of KSZOF) for (const o of s.ops[k]) {
        const op = vals(F[k].opinions).find((x) => x.id === o.id), i = D[k].opinions.findIndex((x) => x.id === o.id);
        if (!wins(op, D[k].opinions[i])) continue;
        if (i >= 0) D[k].opinions[i] = clone(op); else D[k].opinions.unshift(clone(op)); counts.oceny++;
      }
      keyMap.set(s.key, cur ? 'ipet:' + cur.id : m ? m.key : s.key);
      if (C.has('pisma')) for (const d of ds) addDraft(d, keyMap.get(s.key));
    }
    if (C.has('inne')) {
      for (const d of vals(W.drafts)) if (!used.has(d.id)) addDraft(d, '');
      for (const [k, op] of noNameOp(F)) { const i = D[k].opinions.findIndex((x) => x.id === op.id); if (!wins(op, D[k].opinions[i])) continue; if (i >= 0) D[k].opinions[i] = clone(op); else D[k].opinions.unshift(clone(op)); counts.oceny++; }
      for (const st of noNameSt(F)) {
        if (mineIpet[st.id]) continue;
        mineIpet[st.id] = clone(st); counts.nowi++; counts.dokumenty += Object.keys(st.documents || {}).length;
        for (const sc of vals(st.scans)) { const b = (payload.scans || {})[`${st.id}/${sc.id}`]; if (b) { out.scans[`${st.id}/${sc.id}`] = b; counts.skany++; } }
      }
    }
    // szablony: wybrane oraz te, bez których nie otworzy się wczytane pismo
    for (const t of vals(W.myTemplates)) {
      if ((!C.has('szablony') && !needTpl.has(t.id)) || D.wzory.myTemplates.some((x) => x.id === t.id)) continue;
      const b = (payload.templates || {})[t.file]; if (!b) continue;
      D.wzory.myTemplates.push(clone(t)); out.files[t.file] = b; counts.szablony++;
    }
    if (C.has('ustawienia')) {
      const cur = settingsOf(D), form = DANE.readSchool(settingsOf(F));
      for (const k of DANE.FIELDS) if (!form[k]) delete form[k]; // pustych pól z pliku nie przenosimy
      const p = DANE.schoolPatches(cur, form);
      if (p.ipet) D.ipet.settings = { ...cur.ipet, school: { ...(cur.ipet.school || {}), ...p.ipet.school } };
      if (vals(((F.ipet || {}).settings || {}).team).length && !vals((D.ipet.settings || {}).team).length) D.ipet.settings = { ...(D.ipet.settings || {}), team: clone(F.ipet.settings.team) };
      for (const k of KSZOF) {
        const f = (F[k] || {}).settings || {}, st = { ...cur[k] };
        if (p[k]) st.profile = { ...(st.profile || {}), ...p[k].profile };
        for (const x of ['template', 'presets', 'recommendations', 'generator']) if (f[x] != null) st[x] = clone(f[x]);
        D[k].settings = st; if ((F[k] || {}).library) D[k].library = clone(F[k].library);
      }
      if (p.wzory) D.wzory.settings = { ...cur.wzory, ...p.wzory };
      counts.ustawienia = 1;
    }
    return out;
  }

  return { listAll, preview, remove, strip, collect, contents, merge, CATS };
});
