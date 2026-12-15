/* KSzOF-B – model oceny ucznia (terminy obserwacji) i budowa dokumentów: szkolna ocena funkcjonalna,
 * ocena opisowa (śródroczna / roczna), wyniki przeprowadzonego badania (karta wyników) i informacja do WOPFU. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./kszof-data.js'), require('./score.js'), require('./diagnostics.js'), require('./bank.js'));
  } else {
    const K = root.KS = root.KS || {};
    K.ocena = factory(K.data, K.score, K.diag, K.bank);
  }
})(typeof self !== 'undefined' ? self : this, function (D, S, G, B) {
  'use strict';

  const REF_STYLES = {
    imie: { label: 'Imię', m: (p) => p.firstName || 'Uczeń', k: (p) => p.firstName || 'Uczennica' },
    uczen: { label: 'uczeń / uczennica', m: () => 'uczeń', k: () => 'uczennica' },
    wychowanek: { label: 'wychowanek / wychowanka', m: () => 'wychowanek', k: () => 'wychowanka' },
    chlopiec: { label: 'chłopiec / dziewczyna', m: () => 'chłopiec', k: () => 'dziewczyna' }
  };

  const DOC_TYPES = [
    { id: 'funkcjonalna', label: 'Ocena funkcjonalna', title: 'SZKOLNA OCENA FUNKCJONALNA', subtitle: 'na podstawie Kwestionariusza Szkolnej Oceny Funkcjonalnej (KSzOF – pion B)', hint: 'Diagnoza funkcjonalna: profil wykonania, opis funkcjonowania w 8 obszarach, tabele wyników, mocne strony, bariery, formy wsparcia, potrzeby i zalecenia.' },
    { id: 'ocena', label: 'Ocena opisowa', title: 'OCENA OPISOWA', subtitle: 'na podstawie Kwestionariusza Szkolnej Oceny Funkcjonalnej (KSzOF – pion B)', hint: 'Śródroczna lub roczna ocena opisowa: profil, opis funkcjonowania, tabele wyników, postępy i wskazania do dalszej pracy.' },
    { id: 'wopfu', label: 'Informacja do WOPFU', title: 'INFORMACJA DO WIELOSPECJALISTYCZNEJ OCENY POZIOMU FUNKCJONOWANIA UCZNIA', subtitle: 'na podstawie Kwestionariusza Szkolnej Oceny Funkcjonalnej (KSzOF – pion B) · WOPFU i IPET', hint: 'Wkład do WOPFU: mocne strony, poziom funkcjonowania, postępy i efektywność wsparcia, bariery, potrzeby i zalecenia do IPET.' },
    { id: 'wyniki', label: 'Wyniki badania', title: 'WYNIKI SZKOLNEJ OCENY FUNKCJONALNEJ', subtitle: 'Kwestionariusz Szkolnej Oceny Funkcjonalnej (KSzOF – pion B)', hint: 'Wydruk przeprowadzonego badania: wszystkie wskaźniki i średnie obszarów we wszystkich terminach, zmiana, bariery i formy wsparcia.' }
  ];

  const PERIODS = ['śródroczna', 'roczna', 'okresowa (WOPFU)', 'wstępna (nowy uczeń)'];
  const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
  const MONTHS_GEN = ['stycznia', 'lutego', 'marca', 'kwietnia', 'maja', 'czerwca', 'lipca', 'sierpnia', 'września', 'października', 'listopada', 'grudnia'];
  const MONTHS = ['styczeń', 'luty', 'marzec', 'kwiecień', 'maj', 'czerwiec', 'lipiec', 'sierpień', 'wrzesień', 'październik', 'listopad', 'grudzień'];

  const refName = (person) => { const p = person || {}; const st = REF_STYLES[p.refStyle] || REF_STYLES.imie; return (p.gender === 'k' ? st.k : st.m)(p); };
  // Wielka litera na początku zdania – ale nie po skrótach („np. wybiera”, „m.in. rzuca”, „2026 r. i”).
  const ABBR = /(?:^|[\s(])(?:np|m\.in|tzw|ok|itp|itd|tj|tzn|r|godz|ul|nr|wg|zob|por|ww|kl|ew|pkt|ust|al)\.\s+$/iu;
  const capitalizeSentences = (text) => String(text).replace(/(^\s*|[.!?…]\s+)(\p{Ll})/gu, (m, pre, ch, off, str) => (pre.trim() === '.' && ABBR.test(str.slice(0, off + pre.length)) ? m : pre + ch.toLocaleUpperCase('pl')));

  function personalize(text, person) {
    const p = person || {};
    const female = p.gender === 'k';
    let out = String(text || '')
      .replace(/\[([^\[\]|]*)\|([^\[\]|]*)\]/g, (_m, m, k) => (female ? k : m))
      .replace(/\{osoba\}/gi, refName(p))
      .replace(/\{miejsce\}/gi, String(p.place || '').trim() || 'na zajęciach')
      .replace(/\{imi[eę]\}/gi, p.firstName || '')
      .replace(/\{nazwisko\}/gi, p.lastName || '');
    out = out.replace(/[ \t]{2,}/g, ' ').trim();
    return capitalizeSentences(out);
  }

  function fmtDate(iso) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso || ''); return m ? `${m[3]}.${m[2]}.${m[1]} r.` : ''; }
  const fullName = (person) => [person && person.firstName, person && person.lastName].filter(Boolean).join(' ').trim();
  const pad = (n) => String(n).padStart(2, '0');
  const thisMonth = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;

  function schoolYearOf(date) {
    const d = date ? new Date(date) : new Date();
    const y = d.getFullYear();
    return d.getMonth() >= 8 ? `${y}/${y + 1}` : `${y - 1}/${y}`;
  }

  // ── terminy obserwacji ──
  // month: 'RRRR-MM'; termLabel → „IX 2026”, termLong → „wrzesień 2026”
  function termLabel(t) { const m = /^(\d{4})-(\d{2})/.exec((t && t.month) || ''); return m ? `${ROMAN[Number(m[2]) - 1]} ${m[1]}` : ((t && t.label) || '—'); }
  function termLong(t) { const m = /^(\d{4})-(\d{2})/.exec((t && t.month) || ''); return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : termLabel(t); }
  // „z września 2026 r.”
  function termGen(t) { const m = /^(\d{4})-(\d{2})/.exec((t && t.month) || ''); return m ? `${MONTHS_GEN[Number(m[2]) - 1]} ${m[1]} r.` : termLabel(t); }
  const newTermId = () => 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const emptyTerm = (month) => ({ id: newTermId(), month: month || thisMonth(), answers: {}, barriers: [], supports: [], barrierOther: '', supportOther: '' });
  const sortTerms = (op) => { op.terms.sort((a, b) => String(a.month).localeCompare(String(b.month))); return op.terms; };
  const hasAnswers = (t) => !!t && Object.values(t.answers || {}).some((v) => v !== undefined && v !== null && v !== '');

  // Termin dokumentu: wskazany albo ostatni wypełniony (nowy, pusty termin nie opróżnia dokumentu)
  function currentTerm(op) {
    const T = (op && op.terms) || [];
    return T.find((t) => t.id === op.docTerm) || [...T].reverse().find(hasAnswers) || T[T.length - 1] || null;
  }
  // Termin porównawczy: wskazany albo najwcześniejszy wypełniony termin przed bieżącym.
  function baselineTerm(op) {
    const cur = currentTerm(op);
    if (!cur) return null;
    const T = op.terms || [];
    const chosen = T.find((t) => t.id === op.compareTerm && t.id !== cur.id);
    if (chosen) return chosen;
    return T.filter((t) => t.id !== cur.id && String(t.month) <= String(cur.month) && hasAnswers(t))[0] || null;
  }
  const answersOf = (op) => { const t = currentTerm(op); return (t && t.answers) || {}; };

  function addTerm(op, month, copyFrom) {
    const t = emptyTerm(month);
    if (copyFrom) { t.barriers = [...(copyFrom.barriers || [])]; t.supports = [...(copyFrom.supports || [])]; }
    op.terms.push(t);
    sortTerms(op);
    return t;
  }

  function emptyOcena(id, defaults = {}) {
    const now = new Date();
    const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
    return {
      id, createdAt: now.toISOString(), updatedAt: now.toISOString(), date,
      presetId: null,
      docType: defaults.docType || 'funkcjonalna',
      version: defaults.version || 'k48',
      person: { firstName: '', lastName: '', gender: 'm', birthDate: '', pesel: '', address: '', refStyle: defaults.refStyle || 'imie', place: '', extra: {} },
      school: { className: '', schoolYear: schoolYearOf(date), period: 'śródroczna', orzeczenieNo: '', orzeczenieDate: '', orzeczeniePpp: '', orzeczenieOkres: '' },
      diagnosis: G.emptyDiagnosis(),
      sources: ['obs', 'zabawy', 'dok'],
      basisExtra: '',
      terms: [emptyTerm(thisMonth(now))],
      docTerm: null, compareTerm: null,
      itemNotes: {},
      envNote: '',
      strengths: '', interests: '',
      sections: {}, // idObszaru -> { items: { idPodobszaru: { variantId, text, auto } }, extra, composed, composedBy }
      progress: '', needs: '', summary: '', recommendations: '',
      generated: {}, // ocena opisowa z generatora: { 'all' | idObszaru: { text, length, ai } }
      team: '', notes: ''
    };
  }

  // Uzupełnia brakujące pola (oceny zapisane starszą wersją)
  function normalize(op) {
    const base = emptyOcena(op.id || 'x');
    for (const k of Object.keys(base)) if (op[k] === undefined) op[k] = base[k];
    op.person = { ...base.person, ...(op.person || {}) };
    op.school = { ...base.school, ...(op.school || {}) };
    op.diagnosis = { ...base.diagnosis, ...(op.diagnosis || {}) };
    if (!D.VERSIONS.some((v) => v.id === op.version)) op.version = 'k48';
    if (op.docType === 'wyniki' || !DOC_TYPES.some((d) => d.id === op.docType)) op.docType = 'funkcjonalna'; // wyniki badania drukuje się z karty w zakładce Obserwacja
    if (!Array.isArray(op.terms) || !op.terms.length) op.terms = [emptyTerm()];
    op.terms = op.terms.map((t) => ({ ...emptyTerm(t.month), ...t, answers: t.answers || {}, barriers: t.barriers || [], supports: t.supports || [] }));
    sortTerms(op);
    if (op.docTerm && !op.terms.some((t) => t.id === op.docTerm)) op.docTerm = null;
    if (op.compareTerm && !op.terms.some((t) => t.id === op.compareTerm)) op.compareTerm = null;
    return op;
  }

  // Usuwa dane badania: jednego terminu (termId) albo całego badania (termId = null). Dane ucznia zostają.
  function clearStudy(op, termId) {
    if (termId) {
      const t = (op.terms || []).find((x) => x.id === termId);
      if (!t) return op;
      Object.assign(t, { answers: {}, barriers: [], supports: [], barrierOther: '', supportOther: '' });
      for (const [k, g] of Object.entries(op.generated || {})) if (g && (g.term === termId || !g.term)) delete op.generated[k];
      return op;
    }
    Object.assign(op, { terms: [emptyTerm()], docTerm: null, compareTerm: null, itemNotes: {}, envNote: '', strengths: '', interests: '', generated: {}, sections: {}, progress: '', needs: '', summary: '', recommendations: '' });
    return op;
  }

  const versionOf = (op) => D.VERSIONS.find((v) => v.id === op.version) || D.VERSIONS[1];
  const docTypeOf = (op) => DOC_TYPES.find((d) => d.id === op.docType) || DOC_TYPES[0];
  const profileOf = (op, term) => S.areaProfile(op.version, term ? term.answers : answersOf(op));
  function comparisonOf(op) {
    const cur = currentTerm(op), base = baselineTerm(op);
    if (!cur || !base || !hasAnswers(cur)) return null;
    return { from: base, to: cur, ...S.compare(op.version, base.answers, cur.answers) };
  }

  // ── bank opisów ──
  function variantMap(library) {
    const m = new Map();
    for (const c of library) for (const s of c.subs) for (const v of s.variants) m.set(v.id, v);
    return m;
  }

  // Po zmianie danych ucznia odświeża opisy wstawione z banku i nieedytowane ręcznie.
  function refreshAuto(op, library) {
    const variants = variantMap(library);
    for (const sec of Object.values(op.sections || {})) {
      for (const x of Object.values((sec && sec.items) || {})) {
        if (x && x.auto && x.variantId && variants.has(x.variantId)) x.text = personalize(variants.get(x.variantId).text, op.person);
      }
    }
    return op;
  }

  // Poziom podpowiadany dla podobszaru (średnia pozycji bieżącego terminu)
  function suggestedLevel(op, sub) {
    const items = new Set(D.itemsFor(op.version).flatMap((a) => a.items.map((x) => x.id)));
    const A = answersOf(op);
    const vals = (sub.items || []).filter((id) => items.has(id)).map((id) => A[id]).filter(S.isVal);
    return vals.length ? S.levelOf(vals.reduce((a, b) => a + b, 0) / vals.length) : null;
  }

  // Dobór opisów na podstawie kwestionariusza (bieżący termin): średnia z pozycji podobszaru → poziom → wariant.
  // Nie nadpisuje opisów edytowanych ręcznie (auto=false), chyba że force.
  function autoPick(op, library, { force = false } = {}) {
    let changed = 0;
    for (const c of library) {
      for (const s of c.subs) {
        const level = suggestedLevel(op, s);
        const leveled = s.variants.filter((v) => typeof v.level === 'number' && String(v.text || '').trim());
        if (level == null || !leveled.length) continue;
        const variant = [...leveled].sort((a, b) => Math.abs(a.level - level) - Math.abs(b.level - level) || a.level - b.level)[0];
        op.sections[c.id] = op.sections[c.id] || { items: {}, extra: '' };
        const sec = op.sections[c.id];
        sec.items = sec.items || {};
        const cur = sec.items[s.id];
        if (cur && !cur.auto && !force) continue;
        if (cur && cur.variantId === variant.id) continue;
        sec.items[s.id] = { variantId: variant.id, text: personalize(variant.text, op.person), auto: true, fromQuestionnaire: true };
        if (sec.composed && sec.composedBy !== 'manual') sec.composed = '';
        changed++;
      }
    }
    return changed;
  }

  function sectionTexts(op, category) {
    const sec = (op.sections || {})[category.id] || {};
    const items = sec.items || {};
    const parts = [];
    for (const s of category.subs) {
      const t = items[s.id] && String(items[s.id].text || '').trim();
      if (t) parts.push({ subId: s.id, subName: s.name, text: t });
    }
    return { parts, extra: String(sec.extra || '').trim(), composed: String(sec.composed || '').trim() };
  }

  // „Zofia czyta… Zofia pisze…” → „Zofia czyta… Pisze…”
  function dropRepeatedSubject(text, person) {
    const name = refName(person);
    if (!name) return text;
    const esc = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const starts = new RegExp('^' + esc + '\\s+(\\p{Ll})', 'u');
    const startsCap = new RegExp('^' + esc.charAt(0).toLocaleUpperCase('pl') + esc.slice(1) + '\\s+(\\p{Ll})', 'u');
    const sentences = String(text).split(/(?<=[.!?])\s+/);
    let prev = false;
    return sentences.map((s) => {
      const m = starts.exec(s) || startsCap.exec(s);
      const out = m && prev ? m[1].toLocaleUpperCase('pl') + s.slice(m[0].length) : s;
      prev = !!m;
      return out;
    }).join(' ');
  }

  function areaText(op, category) {
    const { parts, extra, composed } = sectionTexts(op, category);
    if (composed) return composed;
    return dropRepeatedSubject([...parts.map((x) => x.text), extra].filter(Boolean).join(' '), op.person);
  }

  function progress(op, library) {
    const q = S.completion(op.version, answersOf(op));
    const areas = library.filter((c) => areaText(op, c)).length;
    return { filled: q.filled, total: q.total, areas, areasTotal: library.length, terms: (op.terms || []).length };
  }

  // ── teksty bez AI ──
  const areaName = (id) => (D.AREAS.find((a) => a.id === id) || {}).name || id;
  const lowerFirst = (s) => s.charAt(0).toLocaleLowerCase('pl') + s.slice(1);
  const listPl = (arr) => (arr.length <= 1 ? arr.join('') : arr.slice(0, -1).join(', ') + ' oraz ' + arr[arr.length - 1]);
  const num = (x) => String(x).replace('.', ',');
  const termLists = (t) => ({
    barriers: [...D.BARRIERS.filter((b) => (t.barriers || []).includes(b.id)).map((b) => b.name), ...String(t.barrierOther || '').split(/[;\n]/).map((x) => x.trim()).filter(Boolean)],
    supports: [...D.SUPPORTS.filter((b) => (t.supports || []).includes(b.id)).map((b) => b.name), ...String(t.supportOther || '').split(/[;\n]/).map((x) => x.trim()).filter(Boolean)]
  });

  function autoSummary(op) {
    const prof = profileOf(op);
    const ov = S.overall(prof);
    if (!ov) return '';
    const p = op.person || {};
    const f = (m, k) => (p.gender === 'k' ? k : m);
    const who = refName(p);
    const out = [];
    const best = ov.best.map((id) => lowerFirst(areaName(id)));
    const weak = ov.weakest.filter((id) => !ov.best.includes(id)).map((id) => lowerFirst(areaName(id)));
    const cur = currentTerm(op);
    const phrase = S.levelLabel(ov.mean).replace(/^wykonuje/, 'wykonuje zadania').replace(/^na /, 'jest na ');
    out.push(`Na podstawie obserwacji (${termLong(cur)}) średni poziom wykonania zadań wynosi ${num(ov.mean)} w skali 1–5, co oznacza, że ${who} ${phrase}.`);
    if (best.length) out.push(`Najlepiej funkcjonuje w obszarach: ${listPl(best)}.`);
    if (weak.length) out.push(`Najwięcej wsparcia potrzebuje w obszarach: ${listPl(weak)}.`);
    const cmp = comparisonOf(op);
    if (cmp && cmp.overall) {
      const d = cmp.overall.delta;
      out.push(d >= 0.15 ? `W porównaniu z obserwacją z ${termGen(cmp.from)} widoczny jest postęp.` : d <= -0.15 ? `W porównaniu z obserwacją z ${termGen(cmp.from)} ${f('uczeń', 'uczennica')} potrzebuje obecnie więcej wsparcia.` : `W porównaniu z obserwacją z ${termGen(cmp.from)} poziom wykonania utrzymuje się.`);
    }
    const sup = cur ? termLists(cur).supports : [];
    if (sup.length) out.push(`Funkcjonowanie ${f('ucznia', 'uczennicy')} najskuteczniej wspierają: ${listPl(sup)}.`);
    const strong = String(op.strengths || '').trim();
    if (strong) out.push(`Mocną stroną ${f('ucznia', 'uczennicy')} jest: ${lowerFirst(strong.replace(/\.$/, ''))}.`);
    return capitalizeSentences(out.join(' '));
  }

  // Tekst o postępach: porównanie terminu bazowego z bieżącym
  function autoProgress(op) {
    const cmp = comparisonOf(op);
    if (!cmp) return '';
    const p = op.person || {};
    const who = refName(p);
    const up = cmp.areas.filter((a) => a.trend === 'up').map((a) => lowerFirst(a.name));
    const same = cmp.areas.filter((a) => a.trend === 'same').map((a) => lowerFirst(a.name));
    const down = cmp.areas.filter((a) => a.trend === 'down').map((a) => lowerFirst(a.name));
    const out = [`Porównanie obserwacji z ${termGen(cmp.from)} i ${termGen(cmp.to)}:`];
    if (up.length) out.push(`${who} potrzebuje mniej pomocy w obszarach: ${listPl(up)}.`);
    if (same.length) out.push(`Poziom wykonania utrzymuje się w obszarach: ${listPl(same)}.`);
    if (down.length) out.push(`Więcej wsparcia niż poprzednio wymaga w obszarach: ${listPl(down)}.`);
    const imp = cmp.improved.slice(0, 5).map((x) => lowerFirst(x.text.replace(/\.$/, '')));
    if (imp.length) out.push(`Najwyraźniejszy postęp dotyczy umiejętności: ${imp.join('; ')}.`);
    if (!up.length && !down.length && !imp.length) out.push('Wyniki w kolejnych terminach są stabilne; utrwalanie opanowanych umiejętności pozostaje ważnym celem dalszej pracy.');
    return capitalizeSentences(out.join(' '));
  }

  function autoRecommendations(op, recs) {
    const R = recs || B.RECOMMENDATIONS;
    const prof = profileOf(op).filter((a) => a.mean != null && a.mean < 4).sort((a, b) => a.mean - b.mean);
    const out = [];
    for (const a of prof) for (const r of (R[a.id] || []).slice(0, a.mean < 3 ? 2 : 1)) if (out.length < 7) out.push(r);
    const cur = currentTerm(op);
    const sup = cur ? termLists(cur).supports : [];
    if (sup.length) out.push(`Dalsze stosowanie skutecznych form wsparcia: ${listPl(sup)}.`);
    for (const r of B.GENERAL_RECOMMENDATIONS) out.push(r);
    return out.map((x) => '– ' + x).join('\n');
  }

  // ── model dokumentu ──
  const lines = (text) => String(text || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const presetOf = (op, settings) => ((settings && settings.presets) || []).find((x) => x.id === op.presetId) || null;
  const valText = (v) => (v === undefined || v === null || v === '' ? '' : String(v));
  const MAX_TERMS = 6;

  // Karta wyników badania: wszystkie terminy (ostatnie 6), pozycje, średnie obszarów, bariery, formy wsparcia
  function resultsBlocks(op, { blocks, heading, subheading, body, note, T }) {
    const terms = (op.terms || []).slice(-MAX_TERMS);
    const labels = terms.map(termLabel);
    const nT = terms.length;
    const tw = Math.min(10, Math.floor(40 / Math.max(nT, 1)));
    const wide = (extra) => [100 - tw * nT - extra, ...terms.map(() => tw)];
    const items = D.itemsFor(op.version);
    const profs = terms.map((t) => S.areaProfile(op.version, t.answers));
    const delta = (a, b) => (a == null || b == null ? '—' : (b - a > 0 ? '+' : '') + num(S.round(b - a)));

    heading('Wyniki obserwacji');
    note(`Skala: ${D.SCALE.map((s) => `${s.value} – ${s.label}`).join(', ')}; N – ${D.NA.label}. ${D.META.rule}`);
    {
      const showDelta = nT >= 2;
      const rows = [['Obszar (średnia 1–5)', ...labels, ...(showDelta ? ['Zmiana'] : [])]];
      items.forEach((a, i) => {
        if (!a.items.length) return;
        const means = profs.map((p) => p[i].mean);
        rows.push([`${a.roman}. ${a.name}`, ...means.map((m) => (m == null ? '—' : num(m))), ...(showDelta ? [delta(means[0], means[nT - 1])] : [])]);
      });
      const ovs = profs.map((p) => S.overall(p));
      rows.push(['Ogółem', ...ovs.map((o) => (o ? num(o.mean) : '—')), ...(showDelta ? [delta(ovs[0] && ovs[0].mean, ovs[nT - 1] && ovs[nT - 1].mean)] : [])]);
      const w = showDelta ? [...wide(10), 10] : wide(0);
      blocks.push({ kind: 'table', widths: w, header: true, lastBold: true, rows });
    }
    for (const a of items) {
      if (!a.items.length) continue;
      subheading(`Obszar ${a.roman} – ${a.name}${T && T.ppCodes ? ` (${a.pp})` : ''}`);
      const rows = [['Wskaźnik obserwacji', ...labels]];
      let group = '';
      a.items.forEach((x, i) => {
        if (x.group && x.group !== group) { group = x.group; rows.push([group, ...terms.map(() => '')]); }
        rows.push([`${i + 1}. ${x.text}`, ...terms.map((t) => valText((t.answers || {})[x.id]))]);
      });
      const idx = items.indexOf(a);
      rows.push(['Średnia obszaru', ...profs.map((p) => (p[idx].mean == null ? '—' : num(p[idx].mean)))]);
      blocks.push({ kind: 'table', widths: wide(0), header: true, lastBold: true, rows });
    }
    const matrix = (title, list, key, otherKey) => {
      const rows = [[title, ...labels]];
      for (const b of list) rows.push([b.name, ...terms.map((t) => ((t[key] || []).includes(b.id) ? 'x' : ''))]);
      rows.push(['inne', ...terms.map((t) => (String(t[otherKey] || '').trim() ? 'x' : ''))]);
      blocks.push({ kind: 'table', widths: wide(0), header: true, rows });
      const other = terms.filter((t) => String(t[otherKey] || '').trim()).map((t) => `${termLabel(t)}: ${String(t[otherKey]).trim()}`);
      if (other.length) note('Inne – ' + other.join('; '));
    };
    subheading('Bariery w funkcjonowaniu');
    matrix('Bariera', D.BARRIERS, 'barriers', 'barrierOther');
    subheading('Skuteczne formy wsparcia');
    matrix('Forma wsparcia', D.SUPPORTS, 'supports', 'supportOther');
    if (String(op.envNote || '').trim()) { subheading('Czynniki środowiskowe: bariery i ułatwienia'); body(op.envNote); }
    const allIt = D.itemsFor(op.version).flatMap((a) => a.items.map((x, i) => ({ ...x, label: `${a.roman}.${i + 1}` })));
    const notes = allIt.filter((x) => String((op.itemNotes || {})[x.id] || '').trim());
    if (notes.length) {
      subheading('Uwagi do pozycji');
      for (const x of notes) blocks.push({ kind: 'bullet', align: 'left', runs: [{ text: `${x.label} ${x.text.replace(/\.$/, '')}: `, bold: true }, { text: String(op.itemNotes[x.id]).trim() }] });
    }
    if ((op.terms || []).length > MAX_TERMS) note(`Zestawienie obejmuje ${MAX_TERMS} ostatnich terminów obserwacji.`);
  }

  function buildModel(op, library, settings, override) {
    op = normalize(op);
    const kind = (override && override.docType) || op.docType;
    const preset = presetOf(op, settings);
    const pick = (a, b) => (String(a || '').trim() ? a : b);
    const T = { ...settings.template };
    const P = { ...settings.profile };
    if (preset) { T.header = pick(preset.institution, T.header); P.city = pick(preset.city, P.city); }
    const dt = DOC_TYPES.find((d) => d.id === kind) || DOC_TYPES[0];
    const ver = versionOf(op);
    const person = op.person || {};
    const cur = currentTerm(op);
    const blocks = [];
    const just = T.justify ? 'both' : 'left';
    const p = (text, o = {}) => blocks.push({ kind: 'p', align: 'left', runs: [{ text }], ...o });
    const field = (label, value) => { if (String(value || '').trim()) blocks.push({ kind: 'field', align: 'left', runs: [{ text: label + ': ' }, { text: String(value), bold: true }] }); };
    let n = 0;
    const heading = (text, o = {}) => { n++; blocks.push({ kind: 'heading', align: 'left', runs: [{ text: (T.numberSections !== false ? `${n}. ` : '') + text, bold: true }], ...o }); };
    const subheading = (text) => blocks.push({ kind: 'subheading', align: 'left', runs: [{ text, bold: true, italic: true }] });
    const body = (text) => { for (const l of lines(text)) blocks.push({ kind: 'body', align: just, runs: [{ text: l }] }); };
    const note = (text) => blocks.push({ kind: 'note', align: 'left', runs: [{ text, italic: true }] });
    const bullets = (arr) => arr.forEach((t) => blocks.push({ kind: 'bullet', align: just, runs: [{ text: t }] }));
    const bulletText = (text) => {
      for (const l of lines(text)) {
        const m = /^[-–•*]\s*(.*)$/.exec(l);
        blocks.push({ kind: m ? 'bullet' : 'body', align: just, runs: [{ text: m ? m[1] : l }] });
      }
    };

    const place = [P.city, op.date ? (P.city ? 'dnia ' : '') + fmtDate(op.date) : ''].filter(Boolean).join(', ');
    if (place) p(place, { align: 'right', kind: 'meta' });
    const header = lines(T.header || P.institution);
    header.forEach((l, i) => p(l, { kind: 'meta', spaceAfter: i === header.length - 1 ? 16 : 0 }));

    blocks.push({ kind: 'title', align: 'center', runs: [{ text: dt.title, bold: true }] });
    const sub = [dt.subtitle, kind === 'ocena' && op.school.period ? `ocena ${op.school.period}` : '', op.school.schoolYear ? `rok szkolny ${op.school.schoolYear}` : ''].filter(Boolean).join(' · ');
    blocks.push({ kind: 'subtitle', align: 'center', runs: [{ text: sub, italic: true }] });

    field('Imię i nazwisko', fullName(person));
    if (kind !== 'ocena') field('PESEL', person.pesel);
    field('Klasa / oddział', op.school.className);
    field('Arkusz', ver.name);
    for (const label of (preset && preset.extraFields) || []) field(label, String((person.extra || {})[label] || '').trim());
    if (kind !== 'ocena') {
      const orz = [op.school.orzeczenieNo ? `nr ${op.school.orzeczenieNo}` : '', op.school.orzeczenieDate ? `z dnia ${fmtDate(op.school.orzeczenieDate)}` : '', op.school.orzeczeniePpp ? `wydane przez ${op.school.orzeczeniePpp}` : ''].filter(Boolean).join(', ');
      field('Orzeczenie o potrzebie kształcenia specjalnego', orz);
      const Dg = op.diagnosis || {};
      for (const k of ['orzeczenie', 'dodatkowe', 'funkcjonalne']) field(G.DIAGNOSTICS[k].label, G.diagText(k, Dg[k], Dg[k + 'Other']));
    }
    field('Terminy obserwacji', (op.terms || []).filter(hasAnswers).map(termLabel).join(', '));

    const prof = profileOf(op);
    const hasProfile = prof.some((a) => a.mean != null);
    const cmp = comparisonOf(op);
    const signed = (d) => (d == null ? '—' : (d > 0 ? '+' : '') + num(d));
    // Wykres profilu wykonania (blok „chart” – identyczny w DOCX i PDF): obszary, średnia, zmiana od terminu porównawczego
    const chart = () => {
      if (!hasProfile) return;
      heading(`Profil wykonania${cur ? ' – ' + termLabel(cur) : ''}`);
      const rows = prof.filter((a) => a.total).map((a) => {
        const c = cmp ? cmp.areas.find((x) => x.id === a.id) : null;
        return { label: `${a.roman}. ${a.name}`, value: a.mean, prev: c && c.from != null ? c.from : null, display: a.mean == null ? '—' : num(a.mean), delta: cmp ? signed(c ? c.delta : null) : undefined };
      });
      const ov = S.overall(prof);
      if (ov) rows.push({ label: 'Ogółem', value: ov.mean, prev: cmp && cmp.overall ? cmp.overall.from : null, display: num(ov.mean), delta: cmp ? signed(cmp.overall ? cmp.overall.delta : null) : undefined });
      blocks.push({ kind: 'chart', max: 5, steps: 4, rows, valueLabel: 'Średnia', deltaLabel: cmp ? `Zmiana od ${termLabel(cmp.from)}` : undefined });
      note(cmp
        ? `Skala 1–5 (5 – samodzielnie, 1 – nie wykonuje jeszcze). Ciemna część słupka – wynik z ${termLabel(cmp.from)}, jasna – przyrost do ${termLabel(cur)}.`
        : `Skala 1–5: ${D.SCALE.map((x) => `${x.value} – ${x.label}`).join(', ')}.`);
    };
    const resultsSection = () => { if ((op.terms || []).some(hasAnswers)) resultsBlocks(op, { blocks, heading, subheading, body, note, T }); };
    const sourcesText = () => {
      const src = D.SOURCES.filter((s) => (op.sources || []).includes(s.id)).map((s) => s.text);
      bullets(src);
      if (String(op.basisExtra || '').trim()) body(op.basisExtra);
    };
    const areas = () => {
      for (const c of library) {
        const t = areaText(op, c);
        if (!t) continue;
        const a = D.AREAS.find((x) => x.id === c.id);
        subheading(`${a ? a.roman + '. ' : ''}${c.name}`);
        body(t);
      }
    };
    const lists = cur ? termLists(cur) : { barriers: [], supports: [] };
    // Ocena opisowa z generatora (zakładka Obserwacja): całość i/lub pojedyncze obszary
    const gen = op.generated || {};
    const genText = (k) => String((gen[k] || {}).text || '').trim();
    const genClean = (t) => capitalizeSentences(t.replace(/^–\s*/, ''));
    const genAreas = D.AREAS.filter((a) => genText(a.id));
    const hasGen = !!genText('all') || genAreas.length > 0;
    const generated = (asSub) => {
      if (genText('all')) { if (asSub) subheading('Ocena opisowa'); body(genClean(genText('all'))); }
      for (const a of genAreas) { subheading(`${a.roman}. ${a.name}`); body(genClean(genText(a.id))); }
    };
    const supportsSection = (title) => { if (!lists.supports.length) return; heading(title || 'Skuteczne formy wsparcia'); bullets(lists.supports); };
    const barriersSection = (title) => {
      if (!lists.barriers.length && !String(op.envNote || '').trim()) return;
      heading(title || 'Bariery w funkcjonowaniu');
      bullets(lists.barriers);
      if (String(op.envNote || '').trim()) body(op.envNote);
    };
    const strengths = (title) => {
      if (!String(op.strengths || '').trim() && !String(op.interests || '').trim()) return;
      heading(title || 'Mocne strony i zainteresowania');
      if (String(op.strengths || '').trim()) body(op.strengths);
      if (String(op.interests || '').trim()) body(op.interests);
    };
    const textSection = (title, text, asBullets) => { if (!String(text || '').trim()) return; heading(title); if (asBullets) bulletText(text); else body(text); };

    // Układ: dane ucznia → wykres profilu → ocena opisowa → tabele wyników → pozostałe części → podpis
    chart();
    if (kind !== 'wyniki') {
      const genHead = { funkcjonalna: 'Opis funkcjonowania', ocena: 'Ocena opisowa', wopfu: 'Poziom funkcjonowania ucznia' }[kind] || 'Opis funkcjonowania';
      if (hasGen) { heading(genHead); generated(false); }
      else if (library.some((c) => areaText(op, c))) { heading(genHead); areas(); }
    }
    resultsSection();
    if (kind === 'wopfu') {
      strengths('Mocne strony, predyspozycje i zainteresowania');
      textSection('Postępy i efektywność udzielanego wsparcia', op.progress);
      barriersSection('Bariery i ograniczenia utrudniające funkcjonowanie');
      supportsSection('Skuteczne formy wsparcia i dostosowania');
      textSection('Indywidualne potrzeby rozwojowe i edukacyjne', op.needs);
      textSection('Wnioski', op.summary);
      textSection('Zalecenia do indywidualnego programu edukacyjno-terapeutycznego', op.recommendations, true);
    } else if (kind === 'funkcjonalna') {
      strengths('Mocne strony, predyspozycje i zainteresowania');
      if (genText('all')) { // bariery i ułatwienia są już w opisie funkcjonowania
        if (String(op.envNote || '').trim()) { heading('Czynniki środowiskowe: bariery i ułatwienia'); body(op.envNote); }
      } else { barriersSection('Bariery i ograniczenia utrudniające funkcjonowanie'); supportsSection('Skuteczne formy wsparcia i dostosowania'); }
      textSection('Postępy', op.progress);
      textSection('Indywidualne potrzeby rozwojowe i edukacyjne', op.needs);
      textSection('Wnioski', op.summary);
      textSection('Zalecenia do dalszej pracy', op.recommendations, true);
    } else if (kind === 'ocena') {
      textSection('Postępy', op.progress);
      if (genText('all')) { // bariery i ułatwienia są już w ocenie opisowej
        if (String(op.envNote || '').trim()) { heading('Czynniki środowiskowe: bariery i ułatwienia'); body(op.envNote); }
      } else { supportsSection(); barriersSection(); }
      strengths();
      textSection('Podsumowanie', op.summary);
      textSection('Wskazania do dalszej pracy', op.recommendations, true);
    }
    if (kind !== 'wyniki' && ((op.sources || []).length || String(op.basisExtra || '').trim())) { heading('Podstawa oceny'); sourcesText(); }

    const team = lines(op.team);
    const sign = team.length ? team : lines(T.signature || [P.name, P.title].filter(Boolean).join('\n'));
    if (team.length) {
      blocks.push({ kind: 'heading', align: 'left', runs: [{ text: 'Podpisy', bold: true }] });
      team.forEach((l) => blocks.push({ kind: 'teamrow', align: 'left', runs: [{ text: l }, { text: '\t……………………………' }] }));
    } else {
      blocks.push({ kind: 'sign', align: 'center', runs: [{ text: '…………………………………………' }], first: true });
      if (sign.length) sign.forEach((l) => blocks.push({ kind: 'sign', align: 'center', runs: [{ text: l }] }));
      else blocks.push({ kind: 'sign', align: 'center', runs: [{ text: '(podpis nauczyciela)' }] });
    }
    if (String(T.footnote || '').trim()) lines(T.footnote).forEach((l, i) => blocks.push({ kind: 'footnote', align: 'left', runs: [{ text: l, italic: true }], first: i === 0 }));

    return { blocks, format: { font: T.font, size: Number(T.fontSize) || 12, lineSpacing: Number(T.lineSpacing) || 1.5, marginCm: Number(T.marginCm) || 2.5, indent: !!T.firstLineIndent } };
  }

  function fileBase(op, override) {
    const name = fullName(op.person) || 'bez nazwiska';
    const kind = (override && override.docType) || op.docType;
    const short = { funkcjonalna: 'Ocena funkcjonalna', ocena: 'Ocena opisowa', wyniki: 'Wyniki KSzOF', wopfu: 'Informacja do WOPFU' }[kind] || 'Ocena funkcjonalna';
    return `${short} - ${name} - ${op.date || ''}`.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
  }

  // ── materiał dla AI (bez danych osobowych; anonimizacja tekstów w prompts.js) ──
  function aiMaterial(op, library) {
    op = normalize(op);
    const prof = profileOf(op);
    const items = D.itemsFor(op.version);
    const A = answersOf(op);
    const scaleLabel = (v) => (D.SCALE.find((s) => s.value === v) || {}).label;
    const cur = currentTerm(op);
    const cmp = comparisonOf(op);
    const lists = cur ? termLists(cur) : { barriers: [], supports: [] };
    return {
      rodzajDokumentu: docTypeOf(op).label,
      arkusz: versionOf(op).name,
      okres: op.school.period || '',
      terminObserwacji: cur ? termLong(cur) : '',
      kategorieDiagnostyczne: ['orzeczenie', 'dodatkowe', 'funkcjonalne'].map((k) => G.diagText(k, op.diagnosis[k], op.diagnosis[k + 'Other'])).filter(Boolean),
      zrodlaInformacji: D.SOURCES.filter((s) => (op.sources || []).includes(s.id)).map((s) => s.text),
      obszary: library.map((c) => {
        const a = prof.find((x) => x.id === c.id) || {};
        const area = items.find((x) => x.id === c.id) || { items: [] };
        const { parts, extra } = sectionTexts(op, c);
        return {
          id: c.id,
          nazwa: c.name,
          sredniaWykonania: a.mean,
          poziom: a.qualifierLabel || '',
          samodzielnie: area.items.filter((x) => A[x.id] === D.MAX).map((x) => x.text),
          zPomoca: area.items.filter((x) => S.isVal(A[x.id]) && A[x.id] > 2 && A[x.id] < D.MAX).map((x) => `${x.text} (${scaleLabel(A[x.id])})`),
          wymagaPelnegoWsparcia: area.items.filter((x) => S.isVal(A[x.id]) && A[x.id] <= 2).map((x) => `${x.text} (${scaleLabel(A[x.id])})`),
          uwagiDoPozycji: area.items.filter((x) => String((op.itemNotes || {})[x.id] || '').trim()).map((x) => `${x.text} – ${op.itemNotes[x.id]}`),
          wybraneOpisy: parts.map((x) => x.text),
          uzupelnienie: extra
        };
      }),
      postepy: cmp ? {
        porownanie: `${termLong(cmp.from)} → ${termLong(cmp.to)}`,
        obszary: cmp.areas.filter((a) => a.delta != null).map((a) => `${a.name}: ${num(a.from)} → ${num(a.to)}`),
        lepiej: cmp.improved.map((x) => x.text),
        wiecejWsparcia: cmp.declined.map((x) => x.text)
      } : null,
      bariery: lists.barriers,
      skuteczneFormyWsparcia: lists.supports,
      czynnikiSrodowiskowe: op.envNote || '',
      mocneStrony: op.strengths || '',
      zainteresowania: op.interests || '',
      notatki: op.notes || ''
    };
  }

  return {
    REF_STYLES, DOC_TYPES, PERIODS, refName, personalize, capitalizeSentences, fmtDate, fullName, schoolYearOf,
    termLabel, termLong, termGen, emptyTerm, clearStudy, addTerm, sortTerms, currentTerm, baselineTerm, answersOf, hasAnswers, thisMonth, termLists,
    emptyOcena, normalize, versionOf, docTypeOf, profileOf, comparisonOf, refreshAuto, suggestedLevel, autoPick, sectionTexts, areaText, progress,
    autoSummary, autoProgress, autoRecommendations, dropRepeatedSubject, presetOf, buildModel, resultsBlocks, fileBase, aiMaterial
  };
});
