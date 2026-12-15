/* KSzOF-WF – generator ocen opisowych z zaznaczonych odpowiedzi kwestionariusza (bez AI).
 *
 * Styl (wzór nauczyciela):
 *   – poziom funkcjonowania psychoruchowego ucznia plasuje się na średnim poziomie. Najwyższy poziom prezentuje
 *     w obszarze komunikowania potrzeb oraz współdziałania, a także reaguje na podstawowe komunikaty. Największe
 *     trudności dotyczą … Widoczne są także ograniczenia w zakresie …
 *   Bariery: … Mogą one ograniczać …
 *   Zalecane ułatwienia: … Wskazane jest stopniowe …
 *
 * Zakres: 'all' (cała ocena) albo id obszaru ('w1'…'w7'). Długość: 'short' | 'normal' | 'long'.
 * Źródło danych: termin dokumentu (ostatni wypełniony albo wskazany) – odpowiedzi, bariery, formy wsparcia.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./kszof-data.js'), require('./score.js'), require('./ocena.js'), require('./bank.js'));
  } else {
    const K = root.KS = root.KS || {};
    K.generator = factory(K.data, K.score, K.ocena, K.bank);
  }
})(typeof self !== 'undefined' ? self : this, function (D, S, O, B) {
  'use strict';

  const LENGTHS = [
    { value: 'short', label: 'Bardzo zwięzła', hint: '3–5 zdań: poziom, najmocniejszy i najsłabszy obszar, bariery, ułatwienia' },
    { value: 'normal', label: 'Normalna', hint: 'jak w zestawieniu ocen: poziom, mocne strony, trudności, bariery z ich wpływem, ułatwienia i kierunek pracy' },
    { value: 'long', label: 'Rozbudowana', hint: 'dodatkowo opis każdego obszaru, postępy między terminami i zalecenia z banku zaleceń' }
  ];

  // Obszary w dopełniaczu: „w obszarze …”, „trudności dotyczą …”
  const AREA = {
    w1: { gen: 'aktywności i uczestnictwa w zajęciach', genLong: 'aktywności i uczestnictwa w zajęciach' },
    w2: { gen: 'świadomości ciała, mobilności i umiejętności ruchowych', genLong: 'świadomości ciała, mobilności i umiejętności ruchowych' },
    w3: { gen: 'komunikowania potrzeb', genLong: 'komunikowania potrzeb, wyboru i odmowy' },
    w4: { gen: 'uwagi i regulacji emocjonalnej', genLong: 'uwagi oraz regulacji sensorycznej i emocjonalnej' },
    w5: { gen: 'współdziałania', genLong: 'współdziałania i uczestnictwa społecznego' },
    w6: { gen: 'samodzielności podczas zajęć', genLong: 'samodzielności w czynnościach związanych z zajęciami' },
    w7: { gen: 'zdrowia, bezpieczeństwa i samorzecznictwa', genLong: 'zdrowia, bezpieczeństwa i samorzecznictwa' }
  };

  // Pozycje: s – „(uczeń) reaguje na podstawowe komunikaty”, g – „(w zakresie / umiejętność) reagowania na …”
  const ITEM = {
    'w1.1': ['reaguje na zaproszenie do aktywności ruchowej', 'reagowania na zaproszenie do aktywności'],
    'w1.2': ['włącza się w zabawy i ćwiczenia', 'włączania się w zabawy i ćwiczenia'],
    'w1.3': ['celowo wykonuje elementy zadań ruchowych', 'celowego wykonywania elementów zadań'],
    'w1.4': ['utrzymuje udział w aktywności i kończy ją', 'podtrzymywania aktywności'],
    'w1.5': ['samodzielnie inicjuje znane aktywności ruchowe', 'samodzielnego inicjowania działań'],
    'w2.1': ['rozpoznaje części własnego ciała', 'rozpoznawania części ciała'],
    'w2.2': ['wykonuje celowe ruchy wskazaną częścią ciała', 'celowego poruszania wskazaną częścią ciała'],
    'w2.3': ['przyjmuje i zmienia pozycje ciała', 'zmiany pozycji ciała'],
    'w2.4': ['celowo przemieszcza się w przestrzeni sali', 'celowego przemieszczania się'],
    'w2.5': ['stosuje określenia przestrzenne', 'orientacji w przestrzeni'],
    'w2.6': ['zatrzymuje się na sygnał i zmienia kierunek ruchu', 'reagowania ruchem na sygnał'],
    'w2.7': ['utrzymuje równowagę i pokonuje przeszkody', 'równowagi i pokonywania przeszkód'],
    'w2.8': ['naśladuje ruchy i wykonuje sekwencje ruchowe', 'naśladowania ruchu i wykonywania sekwencji ruchowych'],
    'w2.9': ['wykonuje zadania z wykorzystaniem przyborów', 'wykonywania zadań z wykorzystaniem przyborów'],
    'w2.10': ['celowo chwyta i wypuszcza przedmioty', 'chwytania i wypuszczania przedmiotów'],
    'w2.11': ['podaje i rzuca piłkę do partnera lub celu', 'podawania i rzucania piłki'],
    'w2.12': ['łapie i zatrzymuje piłkę', 'łapania i zatrzymywania piłki'],
    'w2.13': ['kopie piłkę do partnera lub celu', 'kopania piłki'],
    'w2.14': ['kozłuje lub odbija piłkę', 'kozłowania i odbijania piłki'],
    'w2.15': ['prowadzi piłkę przyborem', 'prowadzenia piłki przyborem'],
    'w2.16': ['podejmuje ćwiczenia kształtujące postawę, siłę i wytrzymałość', 'wytrzymałości i dostosowywania wysiłku'],
    'w2.17': ['łączy umiejętności ruchowe w zabawach i mini grach', 'łączenia umiejętności ruchowych w zabawach i grach'],
    'w3.1': ['reaguje na podstawowe komunikaty', 'rozumienia poleceń i komunikatów'],
    'w3.2': ['sygnalizuje wybór, zgodę i odmowę', 'wyrażania wyboru, zgody i odmowy'],
    'w3.3': ['sygnalizuje potrzebę pomocy, przerwy i zmęczenie', 'sygnalizowania potrzeb, zmęczenia i dyskomfortu'],
    'w3.4': ['samodzielnie inicjuje komunikaty', 'samodzielnego inicjowania komunikatów'],
    'w4.1': ['zauważa sygnały rozpoczęcia i zakończenia aktywności', 'reagowania na sygnały rozpoczęcia i zakończenia aktywności'],
    'w4.2': ['utrzymuje uwagę na zadaniu', 'koncentracji uwagi'],
    'w4.3': ['przechodzi między aktywnościami i wraca do działania po przerwie', 'przechodzenia między aktywnościami'],
    'w4.4': ['korzysta ze sposobów wyciszenia', 'regulacji emocji i wyciszania się'],
    'w5.1': ['akceptuje obecność innych osób podczas aktywności', 'akceptowania obecności innych osób podczas aktywności'],
    'w5.2': ['czeka na swoją kolej i dzieli się sprzętem', 'czekania na swoją kolej'],
    'w5.3': ['współdziała z innymi przy wspólnym zadaniu', 'współdziałania w grupie'],
    'w5.4': ['przestrzega reguł zabaw i zasad fair play', 'przestrzegania reguł i zasad fair play'],
    'w5.5': ['spokojnie reaguje na wygraną i przegraną', 'radzenia sobie z wygraną i przegraną'],
    'w6.1': ['przygotowuje się do zajęć zgodnie z rutyną', 'przygotowania do zajęć'],
    'w6.2': ['przebiera się do zajęć', 'zmiany stroju i obuwia'],
    'w6.3': ['korzysta ze sprzętu i odkłada go na miejsce', 'korzystania ze sprzętu i odkładania go na miejsce'],
    'w6.4': ['dba o porządek i higienę po zajęciach', 'dbania o porządek i higienę'],
    'w7.1': ['reaguje na sygnał „STOP”', 'reagowania na sygnały bezpieczeństwa'],
    'w7.2': ['pozostaje w wyznaczonej przestrzeni', 'zachowania bezpiecznego dystansu'],
    'w7.3': ['bezpiecznie korzysta ze sprzętu', 'bezpiecznego korzystania ze sprzętu'],
    'w7.4': ['reaguje na zmęczenie i ból, ograniczając wysiłek', 'reagowania na zmęczenie i ból'],
    'w7.5': ['sygnalizuje zgodę lub brak zgody na dotyk i pomoc', 'samorzecznictwa']
  };

  // Bariery: fraza, przymiotnik do łączenia „trudności motoryczne, komunikacyjne i społeczne”, wpływ
  const BARRIER = {
    motor: { adj: 'motoryczne', impact: 'samodzielność' },
    kom: { adj: 'komunikacyjne', impact: 'porozumiewanie się podczas zajęć' },
    spol: { adj: 'społeczne', impact: 'uczestnictwo w działaniach grupowych' },
    motyw: { text: 'obniżona motywacja do podejmowania aktywności', short: 'niska motywacja', impact: 'zaangażowanie ucznia' },
    sensor: { text: 'nadwrażliwość sensoryczna', impact: 'udział w zajęciach w dużej grupie' },
    konc: { text: 'trudności z koncentracją uwagi', impact: 'wytrwałość w realizacji zadań' }
  };

  // Formy wsparcia jako „zalecane ułatwienia” (kolejność jak we wzorze: praca indywidualna, pokaz, modelowanie…)
  const SUPPORT = {
    indyw: 'praca indywidualna',
    para: 'praca w parze',
    pokaz: 'pokaz',
    model: 'modelowanie ruchu',
    slowna: 'krótkie, proste instrukcje słowne',
    fizyczne: 'dostosowane wsparcie fizyczne',
    muzyka: 'aktywność przy muzyce',
    wzmoc: 'stosowanie pozytywnych wzmocnień',
    behaw: 'wsparcie behawioralne'
  };
  const SUPPORT_ORDER = ['indyw', 'para', 'pokaz', 'model', 'slowna', 'fizyczne', 'muzyka', 'wzmoc', 'behaw'];

  // Kierunek dalszej pracy: „Wskazane jest stopniowe rozwijanie samodzielności i motywacji …”
  const NEXT = {
    w1: ['rozwijanie', 'inicjatywy i wytrwałości w aktywności'],
    w2: ['doskonalenie', 'umiejętności ruchowych'],
    w3: ['utrwalanie', 'sposobów sygnalizowania potrzeb'],
    w4: ['wydłużanie', 'czasu koncentracji'],
    w5: ['zwiększanie', 'udziału w zabawach w parze i w grupie'],
    w6: ['rozwijanie', 'samodzielności'],
    w7: ['utrwalanie', 'zasad bezpieczeństwa'],
    motyw: ['rozwijanie', 'motywacji do podejmowania aktywności'],
    konc: ['wydłużanie', 'czasu koncentracji'],
    high: ['podtrzymywanie', 'samodzielnej aktywności'],
    low: ['rozwijanie', 'aktywnego uczestnictwa w zajęciach']
  };

  // Poziom funkcjonowania (średnia 1–5)
  const LEVEL = [
    { from: 4.5, word: 'bardzo wysokim', band: 'high' },
    { from: 3.5, word: 'wysokim', band: 'high' },
    { from: 2.5, word: 'średnim', band: 'mid' },
    { from: 1.5, word: 'niskim', band: 'low' },
    { from: 0, word: 'bardzo niskim', band: 'low' }
  ];
  const levelOf = (mean) => LEVEL.find((l) => mean >= l.from);
  const AREA_LEVEL = { 5: 'wykonuje zadania samodzielnie', 4: 'potrzebuje niewielkiej pomocy', 3: 'potrzebuje znacznej pomocy', 2: 'wymaga pełnego wsparcia osoby dorosłej', 1: 'jest na etapie świadomego uczestnictwa' };

  // ── pomocnicze ──
  const listPl = (arr, last = ' oraz ') => (arr.length <= 1 ? arr.join('') : arr.slice(0, -1).join(', ') + last + arr[arr.length - 1]);
  const uniq = (arr) => [...new Set(arr)];
  const upFirst = (s) => s.charAt(0).toLocaleUpperCase('pl') + s.slice(1);
  const lowFirst = (s) => s.charAt(0).toLocaleLowerCase('pl') + s.slice(1);
  const itemS = (id) => (ITEM[id] || [])[0] || '';
  const itemG = (id) => (ITEM[id] || [])[1] || '';
  const selfS = (id) => itemS(id).replace(/^samodzielnie /, ''); // po „Samodzielnie …” bez powtórzenia
  const inArea = (word, n) => `${n > 1 ? 'w obszarach' : 'w obszarze'} ${word}`;

  function context(op, recs) {
    op = O.normalize(op);
    const term = O.currentTerm(op);
    if (!term || !O.hasAnswers(term)) throw new Error('Najpierw oceń pozycje kwestionariusza w zakładce Obserwacja – ocena opisowa powstaje z zaznaczonych odpowiedzi.');
    const female = (op.person || {}).gender === 'k';
    const areas = D.itemsFor(op.version).filter((a) => a.items.length);
    const prof = S.areaProfile(op.version, term.answers);
    const items = areas.flatMap((a) => a.items.map((x) => ({ id: x.id, area: a.id, v: term.answers[x.id] }))).filter((x) => S.isVal(x.v));
    const lists = O.termLists(term);
    return {
      op, term, female, areas, prof, items, recs: recs || B.RECOMMENDATIONS,
      who: female ? 'uczennicy' : 'ucznia',
      barriers: term.barriers || [], barrierOther: String(term.barrierOther || '').split(/[;\n]/).map((x) => x.trim()).filter(Boolean),
      supports: term.supports || [], supportOther: String(term.supportOther || '').split(/[;\n]/).map((x) => x.trim()).filter(Boolean),
      lists, cmp: O.comparisonOf(op)
    };
  }

  // „Bariery: …” – null, gdy nic nie zaznaczono i długość krótka
  function barriersText(c, length, { high } = {}) {
    const ids = c.barriers.filter((id) => BARRIER[id]);
    const adj = ids.filter((id) => BARRIER[id].adj).map((id) => BARRIER[id].adj);
    const parts = [];
    if (adj.length) parts.push('trudności ' + listPl(adj, ' i '));
    for (const id of ids.filter((x) => !BARRIER[x].adj)) parts.push(length === 'short' && BARRIER[id].short ? BARRIER[id].short : BARRIER[id].text);
    parts.push(...c.barrierOther.map(lowFirst));
    if (!parts.length) return length === 'short' ? null : 'Bariery: nie zaobserwowano istotnych barier ograniczających udział w zajęciach.';
    if (length === 'short') return `Bariery: ${listPl(parts)}.`;
    const impacts = uniq(ids.map((id) => BARRIER[id].impact.replace('ucznia', c.who)));
    if (length === 'long' && ids.length) impacts.push('aktywne uczestnictwo w zajęciach');
    if (!impacts.length) return `Bariery: ${listPl(parts)}.`;
    const imp = listPl(uniq(impacts), ' i ');
    if (parts.length === 1) return `Bariery: zaznaczone ${parts[0]}, które mogą${high ? ' okresowo' : ''} ograniczać ${imp}.`;
    return `Bariery: ${listPl(parts)}. ${parts.length >= 4 ? 'Ograniczają one' : 'Mogą one ograniczać'} ${imp}.`;
  }

  // „Zalecane ułatwienia: …” + „Wskazane jest stopniowe …”
  function supportsText(c, length, band, focusAreas) {
    const ids = SUPPORT_ORDER.filter((id) => c.supports.includes(id));
    let parts = [];
    for (const id of ids) {
      if (id === 'model' && ids.includes('pokaz')) continue;
      parts.push(id === 'pokaz' && ids.includes('model') ? 'pokaz i modelowanie ruchu' : SUPPORT[id]);
    }
    parts.push(...c.supportOther.map(lowFirst));
    // brak zaznaczonych form – propozycja zależna od poziomu
    if (!parts.length) {
      parts = band === 'high' ? ['stosowanie pozytywnych wzmocnień', 'przypominanie o celu wykonywanego zadania']
        : band === 'mid' ? ['krótkie, proste ćwiczenia indywidualne', 'pokaz i modelowanie ruchu', 'dostosowanie tempa i stopnia trudności zadań']
          : ['praca indywidualna', 'pokaz i modelowanie ruchu', 'dostosowane wsparcie fizyczne'];
    } else if (length !== 'short') {
      if (band === 'mid' && !parts.some((p) => /tempa/.test(p))) parts.push('dostosowanie tempa i stopnia trudności zadań');
      if (band === 'high' && c.barriers.includes('konc')) parts.push('przypominanie o celu wykonywanego zadania');
    }
    if (length === 'short') parts = parts.slice(0, 3);
    const out = [`Zalecane ułatwienia: ${listPl(parts)}.`];
    if (length !== 'short') {
      const keys = uniq([focusAreas[0], ...c.barriers.filter((b) => b === 'motyw' || b === 'konc'), ...focusAreas.slice(1), band === 'high' ? 'high' : band === 'low' ? 'low' : null].filter((k) => NEXT[k])).slice(0, 2);
      const groups = [];
      for (const k of keys) {
        const [verb, obj] = NEXT[k];
        const g = groups.find((x) => x.verb === verb);
        if (g) { if (!g.objs.includes(obj)) g.objs.push(obj); } else groups.push({ verb, objs: [obj] });
      }
      const objs = (o) => (o.length === 2 && !o.some((x) => / i /.test(x)) ? o.join(' i ') : listPl(o));
      if (groups.length) out.push(`Wskazane jest stopniowe ${listPl(groups.map((g) => `${g.verb} ${objs(g.objs)}`))}.`);
    }
    if (length === 'long') {
      const recs = focusAreas.flatMap((id) => (c.recs[id] || []).slice(0, 1)).slice(0, 2);
      if (recs.length) out.push(`Warto także uwzględnić: ${recs.map((r) => lowFirst(r).replace(/\.$/, '')).join('; ')}.`);
    }
    return out.join(' ');
  }

  // ── cała ocena ──
  function whole(c, length) {
    const ov = S.overall(c.prof);
    const lvl = levelOf(ov.mean);
    const done = c.prof.filter((p) => p.mean != null).sort((a, b) => b.mean - a.mean);
    const top = done[0].mean, bottom = done[done.length - 1].mean;
    const nBest = length === 'short' ? 1 : 2;
    const best = done.filter((p) => p.mean >= top - 0.25).slice(0, nBest);
    const weak = top - bottom >= 0.3 ? [...done].reverse().filter((p) => !best.includes(p) && p.mean <= bottom + 0.25).slice(0, nBest) : [];
    const bestIds = best.map((p) => p.id), weakIds = weak.map((p) => p.id);
    const p1 = [`poziom funkcjonowania psychoruchowego ${c.who} plasuje się na ${lvl.word} poziomie.`];

    // mocne strony
    const bestWords = best.map((p) => AREA[p.id].gen);
    const extraStrong = c.items.filter((x) => x.v >= Math.max(4, Math.round(top)) && !bestIds.includes(x.area)).sort((a, b) => b.v - a.v);
    const strongInBest = c.items.filter((x) => x.v === D.MAX && bestIds.includes(x.area));
    let s = lvl.band === 'low' ? `Relatywnie najlepiej funkcjonuje ${inArea(listPl(bestWords), best.length)}` : `Najwyższy poziom prezentuje ${inArea(listPl(bestWords), best.length)}`;
    if (length !== 'short' && extraStrong[0]) s += `, a także ${itemS(extraStrong[0].id)}`;
    p1.push(s + '.');
    if (length !== 'short') {
      const self = c.items.find((x) => x.id === 'w7.5' && x.v === D.MAX);
      const pick = lvl.band === 'low' ? extraStrong[1] || extraStrong[0] : self || strongInBest[0] || extraStrong[1];
      if (pick && (!extraStrong[0] || pick.id !== extraStrong[0].id)) p1.push(`${lvl.band === 'low' ? 'Mocniejszą' : 'Mocną'} stroną ${c.who} jest umiejętność ${itemG(pick.id)}.`);
    }
    // trudności
    if (weak.length) {
      const w = listPl(weak.map((p) => AREA[p.id].gen));
      p1.push(lvl.band === 'high' ? `Nieco więcej wsparcia potrzebuje ${inArea(w, weak.length)}.` : `Największe trudności dotyczą ${w}.`);
    }
    if (length === 'normal') {
      const lim = c.items.filter((x) => x.v <= (lvl.band === 'high' ? 3 : 2)).sort((a, b) => a.v - b.v).map((x) => itemG(x.id));
      const pickLim = uniq(lim).slice(0, 3);
      if (pickLim.length) p1.push(lvl.band === 'high' ? `Okresowo potrzebuje wsparcia w zakresie ${listPl(pickLim)}.` : `Widoczne są także ograniczenia w zakresie ${listPl(pickLim)}.`);
    }
    // rozbudowana: obszar po obszarze, postępy, mocne strony z karty
    const extra = [];
    if (length === 'long') {
      for (const p of c.prof.filter((x) => x.mean != null)) {
        const a = c.areas.find((x) => x.id === p.id);
        const its = a.items.map((x) => ({ id: x.id, v: c.term.answers[x.id] })).filter((x) => S.isVal(x.v));
        const self = its.filter((x) => x.v === D.MAX).map((x) => selfS(x.id)).slice(0, 3);
        const hard = its.filter((x) => x.v <= 2).map((x) => itemG(x.id)).slice(0, 3);
        const lv = S.levelOf(p.mean);
        let t = `W obszarze ${AREA[p.id].genLong} ${AREA_LEVEL[lv]}`;
        if (self.length) t += `; samodzielnie ${listPl(self)}`;
        if (hard.length) t += lv <= 2 ? `; trudności dotyczą zwłaszcza ${listPl(hard)}` : `; pełnego wsparcia wymaga w zakresie ${listPl(hard)}`;
        extra.push(t + '.');
      }
      if (c.cmp && c.cmp.overall) {
        const d = c.cmp.overall.delta;
        const up = c.cmp.areas.filter((a) => a.trend === 'up').sort((a, b) => b.delta - a.delta).slice(0, 3).map((a) => AREA[a.id].gen);
        extra.push(d >= 0.15 ? `W porównaniu z obserwacją z ${O.termGen(c.cmp.from)} widoczny jest postęp${up.length ? `, szczególnie ${inArea(listPl(up), up.length)}` : ''}.`
          : d <= -0.15 ? `W porównaniu z obserwacją z ${O.termGen(c.cmp.from)} ${c.female ? 'uczennica' : 'uczeń'} potrzebuje obecnie więcej wsparcia.`
            : `W porównaniu z obserwacją z ${O.termGen(c.cmp.from)} poziom funkcjonowania utrzymuje się${up.length ? `, z postępem ${inArea(listPl(up), up.length)}` : ''}.`);
      }
      const st = String(c.op.strengths || '').trim();
      if (st) extra.push(`Mocne strony: ${lowFirst(st.replace(/\.$/, ''))}.`);
    }
    const focus = weakIds.length ? weakIds : [...done].reverse().slice(0, 1).map((p) => p.id);
    return [p1.join(' ') + (extra.length ? ' ' + extra.join(' ') : ''), barriersText(c, length, { high: lvl.band === 'high' }), supportsText(c, length, lvl.band, focus)].filter(Boolean);
  }

  // ── pojedynczy obszar ──
  function single(c, areaId, length) {
    const a = c.areas.find((x) => x.id === areaId);
    if (!a) throw new Error('Ten obszar nie występuje w arkuszu ucznia.');
    const p = c.prof.find((x) => x.id === areaId);
    if (!p || p.mean == null) throw new Error(`Najpierw oceń pozycje w obszarze ${a.roman}. ${a.name}.`);
    const lvl = levelOf(p.mean);
    const its = a.items.map((x) => ({ id: x.id, v: c.term.answers[x.id] })).filter((x) => S.isVal(x.v));
    const by = (f, fn = itemS) => its.filter(f).map((x) => fn(x.id));
    const p1 = [`w obszarze ${AREA[areaId].genLong} poziom funkcjonowania ${c.who} plasuje się na ${lvl.word} poziomie.`];
    const self = by((x) => x.v === 5, selfS), little = by((x) => x.v === 4), much = by((x) => x.v === 3);
    const hard = its.filter((x) => x.v <= 2).map((x) => itemG(x.id));
    const cut = length === 'short' ? 2 : length === 'normal' ? 4 : 9;
    if (length === 'short') {
      const strong = (self.length ? self : little).slice(0, 2);
      if (strong.length) p1.push(`${self.length ? 'Samodzielnie' : 'Z niewielką pomocą'} ${listPl(strong)}.`);
      if (hard.length) p1.push(`Największe trudności dotyczą ${listPl(hard.slice(0, 2))}.`);
    } else {
      if (self.length) p1.push(`Samodzielnie ${listPl(self.slice(0, cut))}.`);
      if (little.length) p1.push(`Z niewielką pomocą ${listPl(little.slice(0, cut))}.`);
      if (much.length) p1.push(`Przy znacznej pomocy ${listPl(much.slice(0, cut))}.`);
      if (hard.length) p1.push(`Największe trudności dotyczą ${listPl(hard.slice(0, cut))}.`);
      if (length === 'long' && c.cmp) {
        const ca = c.cmp.areas.find((x) => x.id === areaId);
        if (ca && ca.delta != null) p1.push(ca.trend === 'up' ? `W porównaniu z obserwacją z ${O.termGen(c.cmp.from)} widoczny jest postęp (średnia ${String(ca.from).replace('.', ',')} → ${String(ca.to).replace('.', ',')}).` : ca.trend === 'down' ? `W porównaniu z obserwacją z ${O.termGen(c.cmp.from)} potrzebuje w tym obszarze więcej wsparcia.` : `W porównaniu z obserwacją z ${O.termGen(c.cmp.from)} poziom wykonania utrzymuje się.`);
        const improved = c.cmp.improved.filter((x) => x.area === areaId).map((x) => itemG(x.id)).slice(0, 3);
        if (improved.length) p1.push(`Najwyraźniejszy postęp dotyczy ${listPl(improved)}.`);
      }
    }
    const out = [p1.join(' ')];
    if (length !== 'short') { const b = barriersText(c, length, { high: lvl.band === 'high' }); if (b && !/nie zaobserwowano/.test(b)) out.push(b); }
    out.push(supportsText(c, length, lvl.band, p.mean < 4.5 ? [areaId] : []));
    return out;
  }

  /**
   * @param op ocena
   * @param opts { scope: 'all' | id obszaru, length: 'short'|'normal'|'long', dash: true – „– poziom …” (jak w zestawieniu), recs }
   * @returns tekst (akapity rozdzielone znakiem nowej linii)
   */
  function generate(op, { scope = 'all', length = 'normal', dash = true, recs } = {}) {
    if (!LENGTHS.some((l) => l.value === length)) length = 'normal';
    const c = context(op, recs);
    const paras = scope === 'all' ? whole(c, length) : single(c, scope, length);
    paras[0] = dash ? '– ' + lowFirst(paras[0]) : upFirst(paras[0]);
    return paras.join('\n');
  }

  return { LENGTHS, AREA, ITEM, BARRIER, SUPPORT, generate, levelOf };
});
