/* KSzOF-B – zadania agenta AI: zbudowanie oceny funkcjonalnej / opisowej z materiału, wygładzenie obszaru, podsumowanie.
 * `run({ system, prompt })` → { text } – dostawca AI (Electron: łańcuch kont; Android: klucz API).
 * Do modelu trafia wyłącznie materiał po pseudonimizacji (privacy.anonymizer) – bez danych osobowych.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./privacy.js'));
  else (root.KS = root.KS || {}).prompts = factory(root.KS.privacy);
})(typeof self !== 'undefined' ? self : this, function (P) {
  'use strict';

  const SYSTEM = `Jesteś doświadczonym pedagogiem specjalnym (oligofrenopedagogiem) w szkole specjalnej (SOSW), pracującym z uczniami z niepełnosprawnością intelektualną w stopniu umiarkowanym lub znacznym (pion B).
Pomagasz pisać szkolną ocenę funkcjonalną, opisową ocenę śródroczną lub roczną, wyniki obserwacji i informację do wielospecjalistycznej oceny poziomu funkcjonowania ucznia (WOPFU) – na podstawie Kwestionariusza Szkolnej Oceny Funkcjonalnej (skala 1–5, 8 obszarów).
Zasady:
- Piszesz po polsku, stylem rzeczowym i życzliwym, w trzeciej osobie i czasie teraźniejszym.
- Opisujesz, co uczeń robi w naturalnych sytuacjach szkolnych i codziennych: porozumiewanie się, orientacja w otoczeniu i praktyczne umiejętności, funkcjonowanie społeczne, samoobsługa i zdrowie, twórczość, postępowanie wobec innych, uczenie się, regulacja emocji i zachowania.
- Zaczynasz od tego, co uczeń wykonuje samodzielnie; trudności opisujesz przez rodzaj i zakres potrzebnej pomocy oraz warunki, w których radzi sobie lepiej (skuteczne formy wsparcia, komunikacja wspomagająca, plan dnia, praca w parze). Nie diagnozujesz, nie używasz etykiet, nie oceniasz negatywnie braku postępu.
- Postęp opisujesz względem samego ucznia (porównanie terminów obserwacji), nigdy względem innych uczniów.
- Nie dodajesz faktów, rozpoznań, wyników ani zaleceń, których nie ma w materiale. Nie zmieniasz poziomu wykonania wynikającego z materiału.
- Znaczniki «OSOBA», «IMIĘ» i «NAZWISKO» (także z numerem, np. «IMIĘ-2») przepisujesz dokładnie w tej postaci. «OSOBA» występuje wyłącznie w mianowniku jako podmiot zdania – nie odmieniaj go. Nie zaczynaj każdego zdania od «OSOBA» – stosuj podmiot domyślny.
- Tekst ma być zrozumiały dla rodziców; bez skrótów technicznych.
- Zachowujesz rodzaj gramatyczny podany w zadaniu.`;

  const genderLabel = (person) => (person && person.gender === 'k' ? 'żeński (uczennica)' : 'męski (uczeń)');

  // Rekurencyjna pseudonimizacja wszystkich tekstów w obiekcie materiału
  function hideDeep(value, hide) {
    if (typeof value === 'string') return hide(value);
    if (Array.isArray(value)) return value.map((x) => hideDeep(x, hide));
    if (value && typeof value === 'object') { const o = {}; for (const [k, v] of Object.entries(value)) o[k] = hideDeep(v, hide); return o; }
    return value;
  }

  const DOC_GUIDE = {
    'Ocena funkcjonalna': 'Dokument: szkolna ocena funkcjonalna ucznia – opis poziomu funkcjonowania w obszarach kwestionariusza, mocne strony, bariery, skuteczne formy wsparcia i potrzeby; podstawa do WOPFU i IPET.',
    'Ocena opisowa': 'Dokument: śródroczna lub roczna opisowa ocena klasyfikacyjna (art. 44i ustawy o systemie oświaty). Ma pokazać rodzicom i uczniowi, co uczeń potrafi, jakie zrobił postępy i jak dalej go wspierać.',
    'Wyniki badania': 'Dokument: wyniki obserwacji z kwestionariusza – opisy obszarów uzupełniają tabele wyników.',
    'Informacja do WOPFU': 'Dokument: informacja nauczyciela do wielospecjalistycznej oceny poziomu funkcjonowania ucznia (§ 6 rozporządzenia MEN z 9.08.2017). Ma uwzględniać mocne strony, poziom funkcjonowania, bariery, efektywność wsparcia, potrzeby i zalecenia do IPET.'
  };

  function cleanList(v) {
    return (Array.isArray(v) ? v : String(v || '').split(/\n+/)).map((x) => String(x || '').replace(/^[-–•*\d.)\s]+/, '').trim()).filter(Boolean);
  }

  // Agent: buduje całą ocenę opisową z materiału (wybrane opisy, wyniki, postępy, formy wsparcia, bariery, notatki).
  async function composeDocument(run, { material, person, refName }) {
    const filled = (material.obszary || []).filter((a) => a.wybraneOpisy.length || a.uzupelnienie || a.sredniaWykonania != null || a.uwagiDoPozycji.length);
    if (!filled.length) throw new Error('Najpierw wypełnij kwestionariusz albo wybierz opisy z banku – agent buduje ocenę na ich podstawie.');
    const an = P.anonymizer(person, refName);
    const M = hideDeep(material, an.hide);
    const prompt = `${DOC_GUIDE[material.rodzajDokumentu] || DOC_GUIDE['Ocena funkcjonalna']}
Arkusz: ${material.arkusz}. Rodzaj gramatyczny: ${genderLabel(person)}.
Skala wykonania w kwestionariuszu: 5 – samodzielnie, 4 – z niewielką pomocą, 3 – ze znaczną pomocą, 2 – z pełnym wsparciem dorosłego, 1 – nie wykonuje jeszcze (świadomie uczestniczy).

Materiał od nauczyciela (JSON):
${JSON.stringify(M, null, 1)}

Zadanie:
1. Dla KAŻDEGO obszaru z materiału (klucz = id obszaru, np. "o1"), w którym są dane, napisz spójny akapit (3–6 zdań): najpierw co uczeń wykonuje samodzielnie, potem w czym i jakiej pomocy potrzebuje oraz co mu pomaga. Uwzględnij wybrane opisy, uwagi i uzupełnienia. Obszary bez danych pomiń.
2. "mocneStrony": akapit o mocnych stronach i zainteresowaniach ucznia (z materiału).
3. "postepy": akapit o postępach na podstawie pola "postepy" (jeśli jest null – pusty tekst).
4. "potrzeby": akapit o indywidualnych potrzebach rozwojowych i edukacyjnych ucznia.
5. "podsumowanie": 3–6 zdań – ogólny obraz funkcjonowania, najmocniejsze i najsłabsze obszary, najskuteczniejsze formy wsparcia.
6. "zalecenia": 4–7 konkretnych wskazań do dalszej pracy z uczniem, wynikających wprost z opisu (każde jako osobne zdanie).

Zwróć WYŁĄCZNIE obiekt JSON w bloku \`\`\`json o strukturze:
{ "obszary": { "<id obszaru>": "…" }, "mocneStrony": "…", "postepy": "…", "potrzeby": "…", "podsumowanie": "…", "zalecenia": ["…"] }`;
    const r = await run({ system: SYSTEM, prompt });
    const json = P.extractJson(r.text);
    const known = new Set((material.obszary || []).map((a) => a.id));
    const areas = {};
    const src = json.obszary || json.areas || {};
    for (const [id, text] of Object.entries(src)) if (known.has(id) && typeof text === 'string' && text.trim()) areas[id] = an.show(text.trim());
    if (!Object.keys(areas).length) throw new Error('Model nie zwrócił opisów obszarów.');
    const txt = (v) => (typeof v === 'string' ? an.show(v.trim()) : '');
    return {
      areas,
      strengths: txt(json.mocneStrony),
      progress: txt(json.postepy),
      needs: txt(json.potrzeby),
      summary: txt(json.podsumowanie),
      recommendations: cleanList(json.zalecenia).map((x) => '– ' + an.show(x)).join('\n')
    };
  }

  // Ocena opisowa w stylu zestawienia ocen (wzór nauczyciela) – AI wygładza szkic z generatora, nie dodaje faktów.
  const ASSESSMENT_STYLE = `– poziom funkcjonowania ucznia plasuje się na średnim poziomie. Najwyższy poziom prezentuje w obszarach porozumiewania się oraz edukacji artystycznej, a także samodzielnie korzysta z toalety. Największe trudności dotyczą funkcjonowania poznawczego oraz regulacji zachowania i emocji. Widoczne są także ograniczenia w zakresie koncentracji uwagi, akceptowania zmian i odmowy oraz praktycznego dodawania i odejmowania.
Bariery: trudności komunikacyjne oraz trudności z przystosowaniem się do zmian. Mogą one ograniczać porozumiewanie się z otoczeniem i przechodzenie między aktywnościami.
Zalecane ułatwienia: praca indywidualna, stały plan dnia i aktywności w formie wizualnej, komunikacja wspomagająca oraz dzielenie zadań na krótkie etapy. Wskazane jest stopniowe rozwijanie umiejętności samoregulacji i wydłużanie czasu koncentracji na zadaniu.`;
  const LENGTH_GUIDE = {
    short: 'bardzo zwięzła: łącznie 3–5 krótkich zdań, tylko najważniejsze informacje',
    normal: 'normalna: długość i szczegółowość jak we wzorze',
    long: 'rozbudowana: pierwszy akapit dłuższy – opis kolejnych obszarów, postępy i mocne strony; pozostałe akapity jak we wzorze, z konkretnymi wskazaniami'
  };

  async function generateAssessment(run, { draft, material, length, scope, person, refName }) {
    const an = P.anonymizer(person, refName);
    const M = hideDeep(material, an.hide);
    const prompt = `Napisz opis funkcjonowania ucznia (ocena funkcjonalna / opisowa) w stylu i układzie wzoru (trzy akapity: poziom funkcjonowania z mocnymi stronami i trudnościami; „Bariery:”; „Zalecane ułatwienia:”).
${scope === 'all' ? 'Zakres: całość – wszystkie obszary.' : `Zakres: tylko jeden obszar – ${scope}. Pisz wyłącznie o tym obszarze.`}
Długość: ${LENGTH_GUIDE[length] || LENGTH_GUIDE.normal}.
Rodzaj gramatyczny: ${genderLabel(person)}. Nie używaj imienia – pisz „${(person || {}).gender === 'k' ? 'uczennicy' : 'ucznia'}”, podmiot domyślny.

Wzór stylu (inny uczeń – nie przepisuj jego treści):
${ASSESSMENT_STYLE}

Szkic wygenerowany z kwestionariusza (fakty, poziomy, bariery i ułatwienia – zachowaj je, możesz poprawić styl i płynność):
${an.hide(draft)}

Materiał pomocniczy (JSON):
${JSON.stringify(M, null, 1)}

Zasady: nie dodawaj faktów spoza szkicu i materiału, nie zmieniaj poziomu funkcjonowania. ${/^–/.test(draft) ? 'Zacznij od „– ” i małej litery, jak we wzorze.' : 'Zacznij wielką literą.'} Akapity rozdziel znakiem nowej linii.
Zwróć WYŁĄCZNIE obiekt JSON w bloku \`\`\`json: { "ocena": "…" }`;
    const r = await run({ system: SYSTEM, prompt });
    const json = P.extractJson(r.text);
    const text = typeof json.ocena === 'string' ? json.ocena.trim() : '';
    if (!text) throw new Error('Model nie zwrócił oceny.');
    return an.show(text).split(/\n+/).map((l) => l.trim()).filter(Boolean).join('\n');
  }

  // Wygładzenie jednego obszaru: opisy z banku → jeden spójny akapit
  async function polishArea(run, { areaName, parts, extra, notes, person, refName }) {
    if (!parts.length && !extra) throw new Error('W tym obszarze nie ma jeszcze żadnych opisów do zredagowania.');
    const an = P.anonymizer(person, refName);
    const prompt = `Obszar funkcjonowania: „${areaName}”. Rodzaj gramatyczny: ${genderLabel(person)}.
${notes ? `Notatki zespołu (uwzględnij tylko to, co dotyczy tego obszaru):\n${an.hide(notes)}\n` : ''}
Poniżej są wybrane opisy podobszarów${extra ? ' i uzupełnienie zespołu' : ''}. Zredaguj je w jeden spójny, płynny akapit: usuń powtórzenia (zwłaszcza powtarzany na początku zdań znacznik osoby), dodaj naturalne łączniki, zachowaj całą treść i poziom funkcjonowania.

${parts.map((x) => `- ${x.subName}: ${an.hide(x.text)}`).join('\n')}${extra ? `\n- Uzupełnienie: ${an.hide(extra)}` : ''}

Zwróć WYŁĄCZNIE obiekt JSON w bloku \`\`\`json: { "tekst": "…" }`;
    const r = await run({ system: SYSTEM, prompt });
    const json = P.extractJson(r.text);
    const text = json.tekst || json.text;
    if (typeof text !== 'string' || !text.trim()) throw new Error('Model nie zwrócił tekstu.');
    return an.show(text.trim());
  }

  async function proposeSummary(run, { sections, docLabel, supportLevel, person, refName, notes }) { // supportLevel – najskuteczniejsze formy wsparcia
    if (!sections.length) throw new Error('Najpierw uzupełnij opisy obszarów – na ich podstawie powstanie podsumowanie.');
    const an = P.anonymizer(person, refName);
    const prompt = `Na podstawie poniższych części dokumentu „${docLabel}” przygotuj:
1) "summary" – zwięzłe podsumowanie (jeden akapit, 4–7 zdań): mocne strony, główne trudności, ogólny obraz funkcjonowania ucznia w szkole${supportLevel ? `, skuteczne formy wsparcia: ${supportLevel}` : ''};
2) "recommendations" – 4–7 konkretnych wskazań do dalszej pracy z uczniem, wynikających wprost z opisu (każde jako osobne zdanie).
Rodzaj gramatyczny: ${genderLabel(person)}.
${notes ? `Notatki zespołu:\n${an.hide(notes)}\n` : ''}
${sections.map((s) => `## ${s.name}\n${an.hide(s.text)}`).join('\n\n')}

Zwróć WYŁĄCZNIE obiekt JSON w bloku \`\`\`json: { "summary": "…", "recommendations": ["…"] }`;
    const r = await run({ system: SYSTEM, prompt });
    const json = P.extractJson(r.text);
    const summary = typeof json.summary === 'string' ? an.show(json.summary.trim()) : '';
    const recs = cleanList(json.recommendations).map((x) => an.show(x));
    if (!summary && !recs.length) throw new Error('Model nie zwrócił podsumowania.');
    return { summary, recommendations: recs.map((x) => '– ' + x).join('\n') };
  }

  return { SYSTEM, composeDocument, polishArea, proposeSummary, generateAssessment, ASSESSMENT_STYLE, hideDeep };
});
