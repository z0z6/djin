/* KSzOF-B – generator opisu funkcjonowania (ocena funkcjonalna / ocena opisowa) z zaznaczonych odpowiedzi (bez AI).
 *
 * Styl:
 *   – poziom funkcjonowania ucznia plasuje się na średnim poziomie. Najwyższy poziom prezentuje w obszarach
 *     porozumiewania się oraz etyki, a także … Największe trudności dotyczą … Widoczne są także ograniczenia w zakresie …
 *   Bariery: … Mogą one ograniczać …
 *   Zalecane ułatwienia: … Wskazane jest stopniowe …
 *
 * Zakres: 'all' (całość) albo id obszaru ('o1'…'o8'). Długość: 'short' | 'normal' | 'long'.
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
    { value: 'normal', label: 'Normalna', hint: 'poziom, mocne strony, trudności, bariery z ich wpływem, ułatwienia i kierunek pracy' },
    { value: 'long', label: 'Rozbudowana', hint: 'dodatkowo opis każdego obszaru, postępy między terminami i zalecenia z banku zaleceń' }
  ];

  // Obszary w dopełniaczu: „w obszarze …”, „trudności dotyczą …”
  const AREA = {
    o1: { gen: 'porozumiewania się', genLong: 'porozumiewania się' },
    o2: { gen: 'edukacji środowiskowej', genLong: 'edukacji środowiskowej' },
    o3: { gen: 'edukacji społecznej', genLong: 'edukacji społecznej' },
    o4: { gen: 'edukacji osobistej i zdrowotnej', genLong: 'edukacji osobistej i zdrowotnej' },
    o5: { gen: 'edukacji artystycznej', genLong: 'edukacji artystycznej' },
    o6: { gen: 'etyki', genLong: 'etyki i odpowiedzialności za własne zachowanie' },
    o7: { gen: 'funkcjonowania poznawczego', genLong: 'funkcjonowania poznawczego podczas uczenia się' },
    o8: { gen: 'regulacji zachowania i emocji', genLong: 'regulacji zachowania i emocji' }
  };

  // Pozycje: s – „(uczeń) reaguje na podstawowe komunikaty”, g – „(w zakresie / umiejętność) reagowania na …”
  const ITEM = {
    'o1.1': ['reaguje na obecność i komunikaty drugiej osoby', 'reagowania na obecność i komunikaty innych osób'],
    'o1.2': ['sygnalizuje potrzeby, wybór i odmowę', 'sygnalizowania potrzeb, wyboru i odmowy'],
    'o1.3': ['kieruje uwagę rozmówcy na osoby, przedmioty i zdarzenia', 'kierowania uwagi rozmówcy na przedmioty i zdarzenia'],
    'o1.4': ['reaguje na komunikaty werbalne i niewerbalne', 'reagowania na komunikaty werbalne i niewerbalne'],
    'o1.5': ['rozumie podstawowe pytania i instrukcje', 'rozumienia pytań i instrukcji'],
    'o1.6': ['nawiązuje kontakt z rozmówcą', 'nawiązywania kontaktu z rozmówcą'],
    'o1.7': ['inicjuje i podtrzymuje rozmowę', 'inicjowania i podtrzymywania rozmowy'],
    'o1.8': ['prosi o pomoc i przekazuje informacje', 'proszenia o pomoc i przekazywania informacji'],
    'o1.9': ['przedstawia się i podaje informacje o sobie', 'przekazywania informacji o sobie'],
    'o1.10': ['komunikuje samopoczucie, emocje i opinię', 'komunikowania samopoczucia, emocji i opinii'],
    'o1.11': ['posługuje się dobranym sposobem komunikacji wspomagającej', 'posługiwania się komunikacją wspomagającą'],
    'o1.12': ['korzysta z symboli i planu aktywności', 'korzystania z symboli i wizualnego planu aktywności'],
    'o1.13': ['słucha tekstu i odpowiada na pytania do treści', 'słuchania ze zrozumieniem'],
    'o1.14': ['odczytuje litery, wyrazy i proste zdania', 'czytania liter, wyrazów i zdań'],
    'o1.15': ['rozpoznaje bohaterów i porządkuje wydarzenia tekstu', 'porządkowania wydarzeń w wysłuchanym tekście'],
    'o1.16': ['przepisuje i zapisuje litery, wyrazy i krótkie teksty', 'pisania liter, wyrazów i krótkich tekstów'],
    'o1.17': ['podpisuje się', 'podpisywania się'],
    'o2.1': ['zna swoją miejscowość i region', 'znajomości swojej miejscowości i regionu'],
    'o2.2': ['bezpiecznie korzysta z miejsc publicznych i środków transportu', 'korzystania z miejsc publicznych i środków transportu'],
    'o2.3': ['stosuje zasady bezpiecznego poruszania się po drodze', 'bezpiecznego poruszania się po drodze'],
    'o2.4': ['interesuje się otaczającym światem', 'zainteresowania otaczającym światem'],
    'o2.5': ['obserwuje, naśladuje i wyciąga proste wnioski', 'obserwowania i wyciągania wniosków'],
    'o2.6': ['rozpoznaje zjawiska pogodowe i pory roku', 'rozpoznawania zjawisk pogodowych i pór roku'],
    'o2.7': ['rozpoznaje wybrane rośliny i zwierzęta', 'rozpoznawania roślin i zwierząt'],
    'o2.8': ['stosuje zachowania proekologiczne', 'zachowań proekologicznych'],
    'o2.9': ['rozpoznaje potrzeby zwierząt', 'rozpoznawania potrzeb zwierząt'],
    'o2.10': ['dostrzega piękno przyrody', 'dostrzegania piękna przyrody'],
    'o2.11': ['stosuje określenia położenia w przestrzeni', 'orientacji w schemacie ciała i przestrzeni'],
    'o2.12': ['przelicza i tworzy zbiory', 'przeliczania i tworzenia zbiorów'],
    'o2.13': ['dodaje i odejmuje na konkretach', 'praktycznego dodawania i odejmowania'],
    'o2.14': ['rozpoznaje figury, rytmy i następstwo zdarzeń', 'rozpoznawania figur, rytmów i następstwa zdarzeń'],
    'o2.15': ['korzysta z kalkulatora', 'korzystania z kalkulatora'],
    'o2.16': ['posługuje się nazwami dni i miesięcy oraz kalendarzem', 'posługiwania się kalendarzem'],
    'o2.17': ['odczytuje czas i odnosi go do planu dnia', 'odczytywania czasu'],
    'o2.18': ['rozpoznaje pieniądze i uczestniczy w prostych zakupach', 'posługiwania się pieniędzmi'],
    'o2.19': ['stosuje określenia wczoraj, dzisiaj, jutro', 'stosowania określeń czasu'],
    'o2.20': ['rozpoznaje materiały, narzędzia i proste urządzenia', 'rozpoznawania materiałów i narzędzi'],
    'o2.21': ['wykonuje prostą pracę techniczną według wzoru', 'wykonywania prac technicznych'],
    'o2.22': ['bezpiecznie korzysta z urządzeń i prostych narzędzi', 'bezpiecznego korzystania z urządzeń i narzędzi'],
    'o2.23': ['rozpoznaje wybrane zawody rzemieślnicze', 'rozpoznawania zawodów rzemieślniczych'],
    'o2.24': ['obsługuje telefon, komputer lub tablet', 'obsługi urządzeń cyfrowych'],
    'o2.25': ['tworzy proste komunikaty cyfrowe', 'tworzenia prostych komunikatów cyfrowych'],
    'o2.26': ['stosuje zasady bezpieczeństwa w sieci', 'bezpieczeństwa w sieci'],
    'o2.27': ['odróżnia świat realny od wirtualnego', 'odróżniania świata realnego od wirtualnego'],
    'o2.28': ['korzysta z przeglądarki internetowej', 'korzystania z przeglądarki internetowej'],
    'o3.1': ['rozpoznaje członków rodziny i ich role', 'rozpoznawania członków rodziny i ich ról'],
    'o3.2': ['uczestniczy w obowiązkach domowych i tradycjach rodzinnych', 'udziału w obowiązkach i tradycjach rodzinnych'],
    'o3.3': ['stosuje się do zasad obowiązujących w rodzinie', 'przestrzegania zasad rodzinnych'],
    'o3.4': ['nawiązuje i utrzymuje relacje z rówieśnikami', 'nawiązywania relacji z rówieśnikami'],
    'o3.5': ['odróżnia rodzaje relacji z innymi', 'rozróżniania rodzajów relacji'],
    'o3.6': ['wybiera aktywności i osoby do spędzania czasu wolnego', 'dokonywania wyborów dotyczących czasu wolnego'],
    'o3.7': ['rozpoznaje sytuacje niekomfortowe i przemocowe', 'rozpoznawania sytuacji niekomfortowych i przemocowych'],
    'o3.8': ['komunikuje własne granice i respektuje granice innych', 'komunikowania i respektowania granic'],
    'o3.9': ['zgłasza potrzebę pomocy zaufanej osobie', 'zgłaszania potrzeby pomocy'],
    'o3.10': ['podejmuje próby bezpiecznego rozwiązania konfliktu', 'bezpiecznego rozwiązywania konfliktów'],
    'o3.11': ['podaje adres zamieszkania i numer kontaktowy', 'podawania adresu i numeru kontaktowego'],
    'o3.12': ['orientuje się w szkole i rozpoznaje jej pracowników', 'orientacji w szkole'],
    'o3.13': ['korzysta z planu dnia i przestrzega zasad szkolnych', 'korzystania z planu dnia i przestrzegania zasad szkolnych'],
    'o3.14': ['współpracuje z grupą i akceptuje wspólne decyzje', 'współpracy w grupie'],
    'o3.15': ['zna symbole narodowe i święta', 'znajomości symboli narodowych i świąt'],
    'o3.16': ['zna stolicę Polski i cechy swojego regionu', 'wiedzy o Polsce i regionie'],
    'o3.17': ['rozpoznaje służby publiczne i wie, kiedy prosić je o pomoc', 'rozpoznawania instytucji i służb publicznych'],
    'o3.18': ['rozpoznaje lokalne instytucje i miejsca wsparcia', 'korzystania z lokalnych instytucji i miejsc wsparcia'],
    'o3.19': ['zna swoje prawa i obowiązki', 'znajomości praw i obowiązków'],
    'o3.20': ['działa na rzecz klasy i szkoły', 'działania na rzecz klasy i społeczności'],
    'o3.21': ['rozumie ograniczenia wydatków rodziny', 'rozumienia ograniczeń finansowych'],
    'o3.22': ['dokonuje prostych wyborów zakupowych', 'dokonywania wyborów zakupowych'],
    'o3.23': ['ostrożnie podpisuje dokumenty', 'bezpiecznego podpisywania dokumentów'],
    'o3.24': ['odnosi wybrane zawody do swoich zainteresowań', 'planowania dalszej drogi edukacyjnej i zawodowej'],
    'o3.25': ['wykonuje proste czynności na stanowisku pracy', 'wykonywania czynności na stanowisku pracy'],
    'o3.26': ['przygotowuje stanowisko pracy i przestrzega zasad BHP', 'organizacji stanowiska pracy i zasad BHP'],
    'o3.27': ['kończy powierzone zadanie i ocenia jego efekt', 'doprowadzania powierzonych zadań do końca'],
    'o3.28': ['przyjmuje polecenia opiekuna pracy', 'przyjmowania poleceń w sytuacji pracy'],
    'o3.29': ['przestrzega czasu pracy i przerw', 'przestrzegania czasu pracy'],
    'o4.1': ['rozpoznaje i komunikuje informacje o sobie', 'samoświadomości'],
    'o4.2': ['wyraża emocje w sposób akceptowany społecznie', 'wyrażania emocji'],
    'o4.3': ['dostrzega własne ograniczenia i korzysta ze wsparcia', 'korzystania z potrzebnego wsparcia'],
    'o4.4': ['poprawia wykonanie zadania po informacji zwrotnej', 'korzystania z informacji zwrotnej'],
    'o4.5': ['sygnalizuje głód i pragnienie', 'sygnalizowania głodu i pragnienia'],
    'o4.6': ['spożywa posiłek', 'samodzielnego spożywania posiłków'],
    'o4.7': ['posługuje się sztućcami i nakrywa do stołu', 'posługiwania się sztućcami i nakrywania do stołu'],
    'o4.8': ['rozpoznaje zdrowe produkty spożywcze', 'zdrowego odżywiania'],
    'o4.9': ['przygotowuje prosty posiłek', 'przygotowywania prostych posiłków'],
    'o4.10': ['dobiera ubiór do pogody i sytuacji', 'doboru ubioru'],
    'o4.11': ['wykonuje czynności higieniczne', 'czynności higienicznych'],
    'o4.12': ['korzysta z toalety', 'korzystania z toalety'],
    'o4.13': ['przestrzega zasad intymności', 'przestrzegania zasad intymności'],
    'o4.14': ['informuje o samopoczuciu i dolegliwościach', 'informowania o samopoczuciu i dolegliwościach'],
    'o4.15': ['stosuje zasady profilaktyki zdrowotnej', 'profilaktyki zdrowotnej'],
    'o4.16': ['rozpoznaje potrzebę odpoczynku', 'rozpoznawania potrzeby odpoczynku'],
    'o4.17': ['stosuje się do zaleceń lekarza', 'stosowania się do zaleceń lekarskich'],
    'o4.18': ['wskazuje części intymne ciała', 'ochrony intymności ciała'],
    'o4.19': ['rozróżnia zachowania bezpieczne i przekraczające granice', 'rozróżniania zachowań przekraczających granice'],
    'o4.20': ['rozpoznaje zmiany związane z dojrzewaniem', 'wiedzy o dojrzewaniu'],
    'o4.21': ['stosuje zasady higieny w okresie dojrzewania', 'higieny w okresie dojrzewania'],
    'o4.22': ['rozumie, że bliskość wymaga zgody', 'rozumienia zasady zgody na bliskość'],
    'o4.23': ['utrzymuje porządek w miejscu nauki', 'utrzymywania porządku'],
    'o4.24': ['wykonuje proste prace porządkowe', 'wykonywania prac porządkowych'],
    'o4.25': ['pomaga w praniu i składaniu odzieży', 'czynności domowych związanych z odzieżą'],
    'o4.26': ['bezpiecznie korzysta z urządzeń domowych', 'korzystania z urządzeń domowych'],
    'o4.27': ['rozpoznaje zagrożenie i powiadamia dorosłego', 'reagowania w sytuacji zagrożenia'],
    'o4.28': ['wybiera numer alarmowy', 'wzywania pomocy'],
    'o4.29': ['korzysta z apteczki przy drobnych skaleczeniach', 'udzielania pierwszej pomocy'],
    'o4.30': ['stosuje zasady bezpiecznej ewakuacji', 'zasad ewakuacji'],
    'o5.1': ['dobiera przybory i materiały plastyczne', 'doboru przyborów plastycznych'],
    'o5.2': ['posługuje się przyborami plastycznymi', 'posługiwania się przyborami plastycznymi'],
    'o5.3': ['tworzy prace plastyczne różnymi technikami', 'tworzenia prac plastycznych'],
    'o5.4': ['wyraża w pracach własne emocje i zainteresowania', 'ekspresji twórczej'],
    'o5.5': ['wykonuje pracę według instrukcji lub własnego pomysłu', 'wykonywania pracy według instrukcji'],
    'o5.6': ['współtworzy i prezentuje prace zespołowe', 'współtworzenia prac zespołowych'],
    'o5.7': ['wykonuje ćwiczenia grafomotoryczne', 'sprawności grafomotorycznej'],
    'o5.8': ['odtwarza prosty rytm', 'odtwarzania rytmu'],
    'o5.9': ['śpiewa, gra i tańczy przy muzyce', 'ekspresji muzyczno-ruchowej'],
    'o5.10': ['uczestniczy w zajęciach muzycznych i tanecznych', 'udziału w zajęciach muzycznych'],
    'o5.11': ['rozpoznaje hymn państwowy i przyjmuje właściwą postawę', 'znajomości hymnu państwowego'],
    'o5.12': ['uczestniczy w działaniach teatralnych', 'udziału w działaniach teatralnych'],
    'o5.13': ['zna wybrane tradycje i elementy kultury', 'znajomości tradycji i kultury'],
    'o6.1': ['rozpoznaje zachowania dobre i krzywdzące', 'rozpoznawania zachowań dobrych i krzywdzących'],
    'o6.2': ['okazuje szacunek innym i ich własności', 'okazywania szacunku'],
    'o6.3': ['dostrzega potrzeby innych i pomaga', 'udzielania pomocy innym'],
    'o6.4': ['rozpoznaje skutki swojego zachowania', 'rozpoznawania skutków własnego zachowania'],
    'o6.5': ['akceptuje decyzje grupy', 'akceptowania decyzji grupy'],
    'o6.6': ['przeprasza i naprawia skutki swojego zachowania', 'przepraszania i naprawiania szkód'],
    'o6.7': ['respektuje zasady klasowe i szkolne', 'przestrzegania zasad wspólnych'],
    'o7.1': ['skupia uwagę na zadaniu', 'koncentracji uwagi'],
    'o7.2': ['podejmuje aktywność po komunikacie lub pokazie', 'podejmowania aktywności na polecenie'],
    'o7.3': ['różnicuje bodźce wzrokowe, słuchowe i dotykowe', 'różnicowania bodźców'],
    'o7.4': ['rozumie związek między poleceniem a oczekiwanym działaniem', 'rozumienia oczekiwań w sytuacji zadaniowej'],
    'o7.5': ['rozpoznaje poznane wcześniej osoby, przedmioty i symbole', 'rozpoznawania znanych osób i przedmiotów'],
    'o7.6': ['odtwarza poznane czynności i sekwencje', 'odtwarzania poznanych sekwencji'],
    'o7.7': ['dostrzega związki przyczynowo-skutkowe', 'dostrzegania związków przyczynowo-skutkowych'],
    'o7.8': ['rozwiązuje proste problemy praktyczne', 'rozwiązywania prostych problemów'],
    'o7.9': ['rozpoczyna, kontynuuje i kończy zadanie', 'doprowadzania zadania do końca'],
    'o7.10': ['korzysta z planu aktywności i instrukcji obrazkowej', 'organizacji pracy'],
    'o8.1': ['komunikuje własne emocje i potrzeby', 'komunikowania własnych emocji'],
    'o8.2': ['rozpoznaje emocje innych osób', 'rozpoznawania emocji innych osób'],
    'o8.3': ['korzysta ze sposobów wyciszenia', 'wyciszania się i obniżania napięcia'],
    'o8.4': ['akceptuje zmianę, odmowę i zakończenie aktywności', 'akceptowania zmian i odmowy'],
    'o8.5': ['ponawia próbę po niepowodzeniu', 'radzenia sobie z niepowodzeniem'],
    'o8.6': ['sygnalizuje zmęczenie i potrzebę przerwy', 'sygnalizowania przeciążenia i potrzeby przerwy'],
    'o8.7': ['reaguje na przypomnienie o zasadach', 'przestrzegania ustalonych zasad'],
    'o8.8': ['czeka na swoją kolej i respektuje granice innych', 'czekania na swoją kolej'],
    'o8.9': ['korzysta ze stosowanych dostosowań', 'korzystania z dostosowań']
  };

  // Bariery: fraza, przymiotnik do łączenia „trudności motoryczne, komunikacyjne i społeczne”, wpływ
  const BARRIER = {
    kom: { adj: 'komunikacyjne', impact: 'porozumiewanie się z otoczeniem' },
    motor: { adj: 'motoryczne', impact: 'samodzielność w czynnościach praktycznych' },
    spol: { adj: 'w relacjach społecznych', impact: 'uczestnictwo w działaniach grupowych' },
    sensor: { text: 'nadwrażliwość sensoryczna', impact: 'udział w zajęciach w dużej grupie' },
    konc: { text: 'trudności z koncentracją uwagi', impact: 'wytrwałość w realizacji zadań' },
    motyw: { text: 'obniżona motywacja do podejmowania działań', short: 'niska motywacja', impact: 'zaangażowanie ucznia' },
    emocje: { text: 'trudności w regulacji emocji i zachowania', impact: 'funkcjonowanie w grupie' },
    zmiany: { text: 'trudności z przystosowaniem się do zmian', impact: 'przechodzenie między aktywnościami' },
    zdrowie: { text: 'męczliwość związana ze stanem zdrowia', short: 'męczliwość', impact: 'tempo i czas pracy' }
  };

  // Formy wsparcia jako „zalecane ułatwienia” (kolejność jak we wzorze: praca indywidualna, pokaz, modelowanie…)
  const SUPPORT = {
    indyw: 'praca indywidualna',
    para: 'praca w parze lub małej grupie',
    plan: 'stały plan dnia i aktywności w formie wizualnej',
    aac: 'komunikacja wspomagająca (symbole, piktogramy, AAC)',
    model: 'pokaz i modelowanie',
    slowna: 'krótkie, proste instrukcje słowne',
    etapy: 'dzielenie zadań na krótkie etapy',
    konkret: 'praca na konkretach i pomocach dydaktycznych',
    fizyczne: 'podpowiedź fizyczna stopniowo wycofywana',
    bodzce: 'ograniczanie nadmiaru bodźców',
    przerwy: 'zaplanowane przerwy i sposoby wyciszenia',
    wzmoc: 'stosowanie pozytywnych wzmocnień',
    behaw: 'wsparcie behawioralne'
  };
  const SUPPORT_ORDER = ['indyw', 'para', 'plan', 'aac', 'model', 'slowna', 'etapy', 'konkret', 'fizyczne', 'bodzce', 'przerwy', 'wzmoc', 'behaw'];

  // Kierunek dalszej pracy: „Wskazane jest stopniowe rozwijanie samodzielności i motywacji …”
  const NEXT = {
    o1: ['rozwijanie', 'umiejętności porozumiewania się'],
    o2: ['poszerzanie', 'orientacji w najbliższym otoczeniu'],
    o3: ['rozwijanie', 'umiejętności społecznych'],
    o4: ['rozwijanie', 'samodzielności w czynnościach samoobsługowych'],
    o5: ['rozwijanie', 'ekspresji twórczej'],
    o6: ['utrwalanie', 'zasad współżycia z innymi'],
    o7: ['wydłużanie', 'czasu koncentracji na zadaniu'],
    o8: ['rozwijanie', 'umiejętności samoregulacji'],
    motyw: ['rozwijanie', 'motywacji do podejmowania działań'],
    konc: ['wydłużanie', 'czasu koncentracji'],
    emocje: ['rozwijanie', 'umiejętności samoregulacji'],
    high: ['podtrzymywanie', 'samodzielności w codziennym funkcjonowaniu'],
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
    if (!parts.length) return length === 'short' ? null : 'Bariery: nie zaobserwowano istotnych barier ograniczających funkcjonowanie w szkole.';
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
    for (const id of ids) parts.push(SUPPORT[id]);
    parts.push(...c.supportOther.map(lowFirst));
    // brak zaznaczonych form – propozycja zależna od poziomu
    if (!parts.length) {
      parts = band === 'high' ? ['stosowanie pozytywnych wzmocnień', 'przypominanie o celu wykonywanego zadania']
        : band === 'mid' ? ['krótkie, proste instrukcje słowne', 'pokaz i modelowanie', 'dostosowanie tempa i stopnia trudności zadań']
          : ['praca indywidualna', 'pokaz i modelowanie', 'komunikacja wspomagająca i podpowiedź fizyczna'];
    } else if (length !== 'short') {
      if (band === 'mid' && !parts.some((p) => /tempa/.test(p))) parts.push('dostosowanie tempa i stopnia trudności zadań');
      if (band === 'high' && c.barriers.includes('konc')) parts.push('przypominanie o celu wykonywanego zadania');
    }
    if (length === 'short') parts = parts.slice(0, 3);
    const out = [`Zalecane ułatwienia: ${listPl(parts)}.`];
    if (length !== 'short') {
      const keys = uniq([focusAreas[0], ...c.barriers.filter((b) => b === 'motyw' || b === 'konc' || b === 'emocje'), ...focusAreas.slice(1), band === 'high' ? 'high' : band === 'low' ? 'low' : null].filter((k) => NEXT[k])).slice(0, 2);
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
    const p1 = [`poziom funkcjonowania ${c.who} plasuje się na ${lvl.word} poziomie.`];

    // mocne strony
    const bestWords = best.map((p) => AREA[p.id].gen);
    const extraStrong = c.items.filter((x) => x.v >= Math.max(4, Math.round(top)) && !bestIds.includes(x.area)).sort((a, b) => b.v - a.v);
    const strongInBest = c.items.filter((x) => x.v === D.MAX && bestIds.includes(x.area));
    let s = lvl.band === 'low' ? `Relatywnie najlepiej funkcjonuje ${inArea(listPl(bestWords), best.length)}` : `Najwyższy poziom prezentuje ${inArea(listPl(bestWords), best.length)}`;
    if (length !== 'short' && extraStrong[0]) s += `, a także ${itemS(extraStrong[0].id)}`;
    p1.push(s + '.');
    if (length !== 'short') {
      const self = c.items.find((x) => (x.id === 'o3.8' || x.id === 'o1.10') && x.v === D.MAX); // samorzecznictwo: granice, komunikowanie o sobie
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
