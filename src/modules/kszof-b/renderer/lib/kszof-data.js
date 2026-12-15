/* KSzOF-B – dane narzędzia (jedno źródło dla arkuszy .docx, aplikacji desktopowej i Androida).
 *
 * Kwestionariusz Szkolnej Oceny Funkcjonalnej ucznia z niepełnosprawnością intelektualną w stopniu umiarkowanym
 * lub znacznym – pion B: szkoła podstawowa klasy I–III, klasy IV–VIII, szkoła specjalna przysposabiająca do pracy
 * klasy I–III. Narzędzie kryterialne, bez norm: wynik opisuje funkcjonowanie i postępy ucznia, nie jest oceną
 * szkolną ani narzędziem do porównywania uczniów.
 *
 * Źródło: arkusz „KSzOF 2026 SP B IV–VIII (poprawiony)” – 8 obszarów, treść wskaźników bez zmian. Porządkowanie:
 *  – wskaźniki objęte w arkuszu jednym scalonym działem przypisano do pasujących działów (np. „Prace domowe
 *    i porządkowe”, „Pieniądze, zakupy i dokumenty”, „Grafomotoryka”); usunięto powtórzony wskaźnik
 *    „wyraża emocje…” (był bez działu w Edukacji społecznej i ponownie w Edukacji osobistej);
 *  – poprawiono sklejone wyrazy i literówki; „posługuje się nimi…” → „posługuje się przyborami i materiałami…”.
 * Arkusze wyprowadzone (do podmiany na arkusze źródłowe, gdy będą):
 *  – SP I–III (k13): wskaźniki IV–VIII bez treści typowych dla starszych uczniów (pole v bez 'k13');
 *  – SzPdP I–III (pdp): wszystkie wskaźniki IV–VIII oraz 5 wskaźników przygotowania do pracy (PDP).
 * Kolumny terminów zastąpiono dowolną liczbą terminów obserwacji w aplikacji (na wydruku 4 kolumny).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.KS = root.KS || {}).data = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const META = {
    short: 'KSzOF-B',
    name: 'Kwestionariusz Szkolnej Oceny Funkcjonalnej – pion B',
    target: 'ucznia z niepełnosprawnością intelektualną w stopniu umiarkowanym lub znacznym',
    edition: 'wydanie 2026',
    stateOfLaw: 'stan prawny na 15 grudnia 2026 r.',
    rule: 'Wpisuje się najbardziej typowy, aktualny poziom wykonania w warunkach dostosowanych do ucznia. Skala 1–5 jest szkolną skalą obserwacji poziomu wykonania i zakresu potrzebnego wsparcia; nie jest tożsama z trzystopniowym modelem poziomu wsparcia z podstawy programowej. Wynik służy opisowi funkcjonowania i postępów; nie jest oceną szkolną ani narzędziem do porównywania uczniów.'
  };

  // Arkusze (wersje kwestionariusza) – pion B
  const VERSIONS = [
    { id: 'k13', short: 'SP I–III', name: 'Szkoła podstawowa – klasy I–III', sheet: 'PION B · SZKOŁA PODSTAWOWA · KLASY I–III', hint: 'I etap edukacyjny – 119 wskaźników w 8 obszarach (bez treści typowych dla starszych uczniów).' },
    { id: 'k48', short: 'SP IV–VIII', name: 'Szkoła podstawowa – klasy IV–VIII', sheet: 'PION B · SZKOŁA PODSTAWOWA · KLASY IV–VIII', hint: 'II etap edukacyjny – pełny arkusz: 138 wskaźników w 8 obszarach.' },
    { id: 'pdp', short: 'SzPdP I–III', name: 'Szkoła specjalna przysposabiająca do pracy – klasy I–III', sheet: 'PION B · SZKOŁA SPECJALNA PRZYSPOSABIAJĄCA DO PRACY · KLASY I–III', hint: 'Wskaźniki arkusza IV–VIII oraz przygotowanie do pracy – 143 wskaźników.' }
  ];

  // Skala wykonania (1–5) z arkusza
  const SCALE = [
    { value: 5, label: 'samodzielnie', long: 'wykonuje czynność samodzielnie w warunkach dostosowanych do swoich możliwości' },
    { value: 4, label: 'z niewielką pomocą', long: 'wykonuje czynność przy niewielkiej pomocy, podpowiedzi lub przypomnieniu' },
    { value: 3, label: 'ze znaczną pomocą', long: 'wykonuje czynność przy znacznej lub częstej pomocy' },
    { value: 2, label: 'z pełnym wsparciem', long: 'podejmuje lub wykonuje czynność wyłącznie przy pełnym i ciągłym wsparciu osoby dorosłej' },
    { value: 1, label: 'nie wykonuje jeszcze', long: 'nie wykonuje jeszcze ocenianej czynności; świadomie uczestniczy przez obecność, obserwację lub inną możliwą do rozpoznania reakcję' }
  ];
  const NA = { value: 'N', label: 'nie obserwowano / nie nauczano (N/O)', long: 'umiejętność nie była jeszcze nauczana albo nie została zaobserwowana; oznaczenia nie wlicza się do wyniku' };
  const MIN = 1, MAX = 5;

  // Poziom wykonania obszaru (ze średniej 1–5)
  const LEVELS = [
    { value: 5, from: 4.5, label: 'wykonuje samodzielnie' },
    { value: 4, from: 3.5, label: 'potrzebuje niewielkiej pomocy' },
    { value: 3, from: 2.5, label: 'potrzebuje znacznej pomocy' },
    { value: 2, from: 1.5, label: 'potrzebuje pełnego wsparcia' },
    { value: 1, from: 0, label: 'na etapie świadomego uczestnictwa' }
  ];

  const ALL = ['k13', 'k48', 'pdp'];
  const OLD = ['k48', 'pdp'];
  const PDP = ['pdp'];
  const it = (id, text, v = ALL, group) => ({ id, text, v, group: group || '' });

  // Obszary przekrojowe szkolnej oceny funkcjonalnej I–VIII; group – dział
  const AREAS = [
    {
      id: 'o1', no: 1, roman: 'I', name: 'Porozumiewanie się', pp: 'obszar przekrojowy',
      observe: 'Nauczyciel obserwuje, jak uczeń reaguje na komunikaty, sygnalizuje potrzeby i wybory, nawiązuje kontakt, korzysta z komunikacji wspomagającej oraz – w zakresie swoich możliwości – słucha, czyta i pisze.',
      law: 'intencja komunikacyjna, rozumienie komunikatów, rozmowa, komunikacja o sobie, AAC, czytanie, pisanie',
      items: [
        it('o1.1', 'Reaguje na obecność, głos, dotyk, mimikę lub komunikat drugiej osoby.', ALL, 'Reagowanie i intencja komunikacyjna'),
        it('o1.2', 'Zwraca na siebie uwagę; sygnalizuje potrzebę, wybór, protest lub odmowę.', ALL, 'Reagowanie i intencja komunikacyjna'),
        it('o1.3', 'Kieruje uwagę partnera komunikacyjnego na osobę, przedmiot albo zdarzenie.', ALL, 'Reagowanie i intencja komunikacyjna'),
        it('o1.4', 'Reaguje na komunikaty werbalne i niewerbalne kierowane do niego lub do grupy.', ALL, 'Rozumienie komunikatów'),
        it('o1.5', 'Rozumie podstawowe pytania, informacje i instrukcje w sytuacjach codziennych.', ALL, 'Rozumienie komunikatów'),
        it('o1.6', 'Nawiązuje kontakt z rozmówcą w dostępny dla siebie sposób.', ALL, 'Rozmowa i relacja'),
        it('o1.7', 'Inicjuje, podtrzymuje i kończy kontakt lub rozmowę; czeka na swoją kolej.', ALL, 'Rozmowa i relacja'),
        it('o1.8', 'Prosi o pomoc, przekazuje informację, komentuje i informuje o sytuacji niebezpiecznej lub naruszającej granice.', ALL, 'Rozmowa i relacja'),
        it('o1.9', 'Przedstawia się i przekazuje podstawowe informacje o sobie.', ALL, 'Komunikacja o sobie'),
        it('o1.10', 'Komunikuje potrzeby, samopoczucie, emocje, opinię i wybór.', ALL, 'Komunikacja o sobie'),
        it('o1.11', 'Posługuje się dobranym sposobem komunikacji: gestem, symbolem, tablicą, książką komunikacyjną, urządzeniem AAC lub PJM.', ALL, 'Komunikacja wspomagająca i alternatywna (AAC)'),
        it('o1.12', 'Korzysta z symboli, piktogramów, planu aktywności lub innego systemu wizualnego, aby rozumieć i przekazywać informacje.', ALL, 'Komunikacja wspomagająca i alternatywna (AAC)'),
        it('o1.13', 'Słucha tekstu lub wypowiedzi i odpowiada na pytania dotyczące treści.', ALL, 'Słuchanie i czytanie'),
        it('o1.14', 'Rozpoznaje i odczytuje litery, wyrazy, zdania oraz dane osobowe.', ALL, 'Słuchanie i czytanie'),
        it('o1.15', 'Rozpoznaje głównych bohaterów oraz porządkuje podstawowe wydarzenia wysłuchanego lub odczytanego tekstu w zakresie swoich możliwości.', ALL, 'Słuchanie i czytanie'),
        it('o1.16', 'Przepisuje i zapisuje znaki, litery, wyrazy, zdania oraz krótkie teksty w dostępnej dla siebie formie, w tym po śladzie, ze słuchu lub z pamięci.', ALL, 'Pisanie użytkowe'),
        it('o1.17', 'Podpisuje się lub wskazuje własny podpis.', ALL, 'Pisanie użytkowe')
      ]
    },
    {
      id: 'o2', no: 2, roman: 'II', name: 'Edukacja środowiskowa', pp: 'podstawa programowa – edukacja środowiskowa',
      observe: 'Nauczyciel obserwuje orientację ucznia w najbliższym otoczeniu i przestrzeni publicznej, poznawanie przyrody, praktyczne posługiwanie się pojęciami matematycznymi, czasem i pieniędzmi oraz korzystanie z techniki i technologii cyfrowych.',
      law: 'orientacja w otoczeniu, przyroda i ekologia, pojęcia matematyczne, czas i pieniądze, technika, technologie cyfrowe',
      items: [
        it('o2.1', 'Zna miejscowość i region, w których mieszka lub się uczy.', ALL, 'Orientacja w środowisku i przestrzeni publicznej'),
        it('o2.2', 'Bezpiecznie korzysta z miejsc użyteczności publicznej i środków transportu.', ALL, 'Orientacja w środowisku i przestrzeni publicznej'),
        it('o2.3', 'Rozpoznaje podstawowe znaki drogowe i stosuje zasady bezpiecznego poruszania się.', ALL, 'Orientacja w środowisku i przestrzeni publicznej'),
        it('o2.4', 'Jest ciekawy świata.', ALL, 'Poznawanie świata i uczenie się'),
        it('o2.5', 'Obserwuje, naśladuje i wyciąga wnioski na miarę swoich możliwości.', ALL, 'Poznawanie świata i uczenie się'),
        it('o2.6', 'Rozpoznaje zjawiska pogodowe, pory roku oraz ich wpływ na codzienne czynności.', ALL, 'Przyroda i ekologia'),
        it('o2.7', 'Rozpoznaje wybrane rośliny, zwierzęta i środowiska przyrodnicze.', ALL, 'Przyroda i ekologia'),
        it('o2.8', 'Stosuje zachowania proekologiczne: oszczędza wodę i energię, segreguje odpady, dba o otoczenie.', ALL, 'Przyroda i ekologia'),
        it('o2.9', 'Rozpoznaje potrzeby zwierząt i reaguje na sytuacje ich krzywdzenia.', ALL, 'Przyroda i ekologia'),
        it('o2.10', 'Zauważa piękno i różnorodność przyrody oraz reaguje na nie w dostępny dla siebie sposób.', ALL, 'Przyroda i ekologia'),
        it('o2.11', 'Orientuje się w schemacie ciała i przestrzeni; stosuje określenia położenia.', ALL, 'Pojęcia matematyczne'),
        it('o2.12', 'Przelicza i tworzy zbiory w dostępnym zakresie; łączy liczbę z liczebnością.', ALL, 'Pojęcia matematyczne'),
        it('o2.13', 'Wykonuje praktyczne dodawanie i odejmowanie na konkretach lub z użyciem znaków.', ALL, 'Pojęcia matematyczne'),
        it('o2.14', 'Rozpoznaje figury, rytmy oraz następstwo zdarzeń.', ALL, 'Pojęcia matematyczne'),
        it('o2.15', 'Korzysta z kalkulatora w prostych sytuacjach praktycznych.', OLD, 'Pojęcia matematyczne'),
        it('o2.16', 'Posługuje się nazwami dni, miesięcy i pór roku oraz kalendarzem.', ALL, 'Czas, miary i pieniądze'),
        it('o2.17', 'Odczytuje czas w zakresie dostępnym dla siebie i wykorzystuje go w planie dnia.', ALL, 'Czas, miary i pieniądze'),
        it('o2.18', 'Rozpoznaje pieniądze, rozumie ich funkcję i uczestniczy w prostych zakupach.', ALL, 'Czas, miary i pieniądze'),
        it('o2.19', 'Stosuje określenia: wczoraj, dzisiaj, jutro.', ALL, 'Czas, miary i pieniądze'),
        it('o2.20', 'Rozpoznaje materiały, narzędzia i proste urządzenia oraz ich zastosowanie.', ALL, 'Technika'),
        it('o2.21', 'Planuje i wykonuje prostą pracę techniczną według instrukcji, wzoru lub własnego pomysłu.', ALL, 'Technika'),
        it('o2.22', 'Bezpiecznie korzysta z urządzeń codziennego użytku i prostych narzędzi.', ALL, 'Technika'),
        it('o2.23', 'Rozpoznaje wybrane zawody rzemieślnicze i usługi związane z naprawą sprzętu.', OLD, 'Technika'),
        it('o2.24', 'Obsługuje w dostępnym zakresie telefon, komputer lub tablet oraz podstawowe aplikacje.', ALL, 'Technologie cyfrowe'),
        it('o2.25', 'Tworzy prosty rysunek, tekst, zdjęcie lub inny komunikat cyfrowy.', ALL, 'Technologie cyfrowe'),
        it('o2.26', 'Stosuje zasady higieny cyfrowej i cyberbezpieczeństwa; zgłasza dorosłemu niepokojącą sytuację.', ALL, 'Technologie cyfrowe'),
        it('o2.27', 'Odróżnia świat realny od wirtualnego, w tym treści występujące w grach, reklamach i mediach społecznościowych.', OLD, 'Technologie cyfrowe'),
        it('o2.28', 'Korzysta z aplikacji przeglądarki internetowej w zakresie dostępnym dla siebie.', OLD, 'Technologie cyfrowe')
      ]
    },
    {
      id: 'o3', no: 3, roman: 'III', name: 'Edukacja społeczna', pp: 'podstawa programowa – edukacja społeczna',
      observe: 'Nauczyciel obserwuje relacje ucznia z rodziną i rówieśnikami, rozpoznawanie granic i sytuacji zagrożenia, funkcjonowanie w szkole i w życiu społecznym oraz – u starszych uczniów – gospodarowanie pieniędzmi i planowanie dalszej drogi.',
      law: 'rodzina i relacje, granice i bezpieczeństwo, dom i szkoła, obywatelstwo, pieniądze i dokumenty, praca i dalsza droga',
      items: [
        it('o3.1', 'Rozpoznaje członków rodziny i określa ich role.', ALL, 'Rodzina i relacje'),
        it('o3.2', 'Uczestniczy w obowiązkach domowych oraz rodzinnych tradycjach i rytuałach.', ALL, 'Rodzina i relacje'),
        it('o3.3', 'Rozpoznaje zasady obowiązujące w rodzinie i stosuje się do nich.', ALL, 'Rodzina i relacje'),
        it('o3.4', 'Podejmuje próby nawiązywania i utrzymywania relacji z rówieśnikami; okazuje wsparcie.', ALL, 'Rodzina i relacje'),
        it('o3.5', 'Odróżnia relację koleżeńską, przyjaźń, rodzinną i romantyczną w zakresie dostępnym dla siebie.', OLD, 'Rodzina i relacje'),
        it('o3.6', 'Dokonuje wyboru aktywności i osób, z którymi chce spędzać czas wolny.', ALL, 'Rodzina i relacje'),
        it('o3.7', 'Rozpoznaje sytuacje niekomfortowe, konfliktowe lub przemocowe.', ALL, 'Granice i bezpieczeństwo społeczne'),
        it('o3.8', 'Komunikuje własne granice i respektuje granice innych osób.', ALL, 'Granice i bezpieczeństwo społeczne'),
        it('o3.9', 'Zgłasza potrzebę pomocy zaufanej osobie.', ALL, 'Granice i bezpieczeństwo społeczne'),
        it('o3.10', 'Rozpoznaje sytuację konfliktową lub przemocową i podejmuje próbę bezpiecznego rozwiązania problemu.', OLD, 'Granice i bezpieczeństwo społeczne'),
        it('o3.11', 'Podaje lub wskazuje adres zamieszkania i numer kontaktowy w zakresie dostępnym dla siebie.', ALL, 'Dom i szkoła'),
        it('o3.12', 'Zna nazwę i adres szkoły, rozpoznaje pomieszczenia oraz pracowników.', ALL, 'Dom i szkoła'),
        it('o3.13', 'Korzysta z planu dnia lub zajęć i przestrzega zasad klasowych oraz szkolnych.', ALL, 'Dom i szkoła'),
        it('o3.14', 'Współpracuje z grupą, uczestniczy w podejmowaniu decyzji i podejmuje próbę akceptacji decyzji wspólnej.', ALL, 'Dom i szkoła'),
        it('o3.15', 'Zna podstawowe symbole narodowe, święta i ważne miejsca.', ALL, 'Obywatelstwo i życie społeczne'),
        it('o3.16', 'Zna stolicę Polski, wybrane państwa sąsiadujące oraz charakterystyczne cechy swojej miejscowości i regionu.', OLD, 'Obywatelstwo i życie społeczne'),
        it('o3.17', 'Rozpoznaje podstawowe instytucje i służby publiczne oraz wie, kiedy zwrócić się do nich o pomoc.', ALL, 'Obywatelstwo i życie społeczne'),
        it('o3.18', 'Rozpoznaje lokalne instytucje publiczne, punkty usługowe i miejsca wsparcia dla osób z niepełnosprawnościami.', OLD, 'Obywatelstwo i życie społeczne'),
        it('o3.19', 'Zna swoje prawa i obowiązki oraz respektuje prawa innych osób, w tym osób z niepełnosprawnościami.', OLD, 'Obywatelstwo i życie społeczne'),
        it('o3.20', 'Podejmuje udział w działaniach na rzecz klasy, szkoły lub społeczności lokalnej.', ALL, 'Obywatelstwo i życie społeczne'),
        it('o3.21', 'Rozumie, że wspólne wydatki rodziny są ograniczone i dotyczą różnych potrzeb.', OLD, 'Pieniądze, zakupy i dokumenty'),
        it('o3.22', 'Dokonuje prostego wyboru zakupowego, porównuje ceny i rozumie ograniczenia finansowe.', OLD, 'Pieniądze, zakupy i dokumenty'),
        it('o3.23', 'Podpisuje dokument w dostępnej dla siebie formie i wie, że przed podpisaniem należy zachować ostrożność.', OLD, 'Pieniądze, zakupy i dokumenty'),
        it('o3.24', 'Rozpoznaje i charakteryzuje wybrane zawody, odnosi je do swoich zainteresowań i możliwości oraz wskazuje osoby wspierające planowanie dalszej drogi edukacyjnej i zawodowej.', OLD, 'Praca i dalsza droga'),
        it('o3.25', 'Wykonuje proste czynności w pracowni lub na stanowisku pracy według instrukcji, wzoru albo planu obrazkowego.', PDP, 'Praca i dalsza droga'),
        it('o3.26', 'Przygotowuje i porządkuje stanowisko pracy oraz przestrzega zasad bezpieczeństwa i higieny pracy.', PDP, 'Praca i dalsza droga'),
        it('o3.27', 'Doprowadza powierzone zadanie do końca i ocenia jego efekt w dostępny dla siebie sposób.', PDP, 'Praca i dalsza droga'),
        it('o3.28', 'Współpracuje z innymi przy wykonywaniu zadań i przyjmuje polecenia od opiekuna praktyk lub przełożonego.', PDP, 'Praca i dalsza droga'),
        it('o3.29', 'Przestrzega ustalonego czasu pracy i przerw; sygnalizuje zmęczenie lub trudność w wykonaniu zadania.', PDP, 'Praca i dalsza droga')
      ]
    },
    {
      id: 'o4', no: 4, roman: 'IV', name: 'Edukacja osobista i zdrowotna', pp: 'podstawa programowa – edukacja osobista i zdrowotna',
      observe: 'Nauczyciel obserwuje samoświadomość ucznia, samoobsługę przy jedzeniu, ubieraniu i higienie, dbanie o zdrowie, wiedzę o dojrzewaniu i granicach ciała, prace domowe oraz reagowanie w sytuacjach zagrożenia.',
      law: 'samoświadomość, jedzenie, ubieranie i higiena, zdrowie, dojrzewanie, prace domowe, pierwsza pomoc',
      items: [
        it('o4.1', 'Rozpoznaje i komunikuje podstawowe informacje o sobie, w tym swoją płeć, cechy wyglądu i charakteru, mocne strony, umiejętności, potrzeby i preferencje – w zakresie dostępnym dla siebie.', ALL, 'Samoświadomość, emocje, potrzeby i decydowanie'),
        it('o4.2', 'Wyraża emocje w sposób akceptowany społecznie i korzysta ze wsparcia w trudnej sytuacji.', ALL, 'Samoświadomość, emocje, potrzeby i decydowanie'),
        it('o4.3', 'Dostrzega własne ograniczenia, w tym wynikające z niepełnosprawności, i korzysta z potrzebnego wsparcia.', OLD, 'Samoświadomość, emocje, potrzeby i decydowanie'),
        it('o4.4', 'Reaguje na informację zwrotną i podejmuje próbę poprawy wykonania zadania.', ALL, 'Samoświadomość, emocje, potrzeby i decydowanie'),
        it('o4.5', 'Sygnalizuje głód, pragnienie oraz potrzeby związane z posiłkiem.', ALL, 'Jedzenie i odżywianie'),
        it('o4.6', 'Spożywa posiłek w możliwie samodzielny i bezpieczny sposób.', ALL, 'Jedzenie i odżywianie'),
        it('o4.7', 'Posługuje się naczyniami i sztućcami; nakrywa do stołu i sprząta po posiłku.', ALL, 'Jedzenie i odżywianie'),
        it('o4.8', 'Rozpoznaje produkty sprzyjające zdrowiu, zasady higieny i bezpiecznego przechowywania żywności.', ALL, 'Jedzenie i odżywianie'),
        it('o4.9', 'Przygotowuje prosty posiłek według instrukcji, przepisu obrazkowego lub słownego.', ALL, 'Jedzenie i odżywianie'),
        it('o4.10', 'Dobiera ubiór do pogody i sytuacji; dba o czystość odzieży.', ALL, 'Ubieranie i higiena'),
        it('o4.11', 'Stosuje przybory i kosmetyki oraz wykonuje czynności higieniczne z zachowaniem kolejności.', ALL, 'Ubieranie i higiena'),
        it('o4.12', 'Korzysta z toalety i komunikuje potrzeby fizjologiczne.', ALL, 'Ubieranie i higiena'),
        it('o4.13', 'Przestrzega zasad intymności i prywatności podczas czynności osobistych.', ALL, 'Ubieranie i higiena'),
        it('o4.14', 'Rozpoznaje samopoczucie, dolegliwość i potrzebę odpoczynku; informuje o nich.', ALL, 'Zdrowie fizyczne i psychiczne'),
        it('o4.15', 'Stosuje podstawowe zasady profilaktyki, higieny, snu, odpoczynku i prawidłowej postawy, w tym zasady sanitarno-epidemiologiczne odpowiednio do sytuacji.', ALL, 'Zdrowie fizyczne i psychiczne'),
        it('o4.16', 'Rozpoznaje potrzebę odpoczynku i relaksu.', ALL, 'Zdrowie fizyczne i psychiczne'),
        it('o4.17', 'Przygotowuje się do wizyty u lekarza i stosuje się do przekazanych zaleceń.', ALL, 'Zdrowie fizyczne i psychiczne'),
        it('o4.18', 'Wskazuje części intymne i wie, że każda część ciała zasługuje na ochronę.', ALL, 'Dojrzewanie i zdrowie seksualne'),
        it('o4.19', 'Rozróżnia zachowania bezpieczne i przekraczające granice; wie, do kogo zwrócić się o pomoc.', ALL, 'Dojrzewanie i zdrowie seksualne'),
        it('o4.20', 'Rozpoznaje zmiany związane z dojrzewaniem i podstawowe różnice w budowie ciała.', OLD, 'Dojrzewanie i zdrowie seksualne'),
        it('o4.21', 'Zna zasady higieny w okresie dojrzewania.', OLD, 'Dojrzewanie i zdrowie seksualne'),
        it('o4.22', 'Rozumie, że bliskość wymaga zgody obu osób.', OLD, 'Dojrzewanie i zdrowie seksualne'),
        it('o4.23', 'Utrzymuje porządek w miejscu nauki i w domu; dobiera środki oraz narzędzia do czynności.', ALL, 'Prace domowe i porządkowe'),
        it('o4.24', 'Wykonuje proste prace porządkowe i pielęgnacyjne z zachowaniem bezpieczeństwa.', ALL, 'Prace domowe i porządkowe'),
        it('o4.25', 'Współuczestniczy w praniu, suszeniu, składaniu odzieży i innych czynnościach domowych.', OLD, 'Prace domowe i porządkowe'),
        it('o4.26', 'Bezpiecznie korzysta z urządzeń ułatwiających codzienne funkcjonowanie.', ALL, 'Prace domowe i porządkowe'),
        it('o4.27', 'Rozpoznaje sytuację zagrożenia i powiadamia dorosłego.', ALL, 'Pierwsza pomoc i sytuacje zagrożenia'),
        it('o4.28', 'Zna lub wybiera numer alarmowy w dostępny dla siebie sposób.', ALL, 'Pierwsza pomoc i sytuacje zagrożenia'),
        it('o4.29', 'Zna podstawowe elementy apteczki i wykorzystuje je przy drobnych skaleczeniach, z pomocą odpowiednią do możliwości.', OLD, 'Pierwsza pomoc i sytuacje zagrożenia'),
        it('o4.30', 'Zna zasady bezpiecznej ewakuacji.', ALL, 'Pierwsza pomoc i sytuacje zagrożenia')
      ]
    },
    {
      id: 'o5', no: 5, roman: 'V', name: 'Edukacja artystyczna', pp: 'podstawa programowa – edukacja artystyczna',
      observe: 'Nauczyciel obserwuje działania plastyczne ucznia, sprawność grafomotoryczną, udział w zajęciach muzycznych i tanecznych oraz w działaniach teatralnych i kulturalnych.',
      law: 'twórczość plastyczna, grafomotoryka, muzyka, rytm i taniec, teatr i kultura',
      items: [
        it('o5.1', 'Rozpoznaje i dobiera przybory oraz materiały plastyczne.', ALL, 'Twórczość plastyczna'),
        it('o5.2', 'Posługuje się przyborami i materiałami plastycznymi w dostępny i bezpieczny sposób.', ALL, 'Twórczość plastyczna'),
        it('o5.3', 'Tworzy pracę plastyczną z wykorzystaniem różnych technik: rysunku, malowania, kolażu, modelowania lub fotografii.', ALL, 'Twórczość plastyczna'),
        it('o5.4', 'Wyraża w pracy własne spostrzeżenia, emocje lub zainteresowania.', ALL, 'Twórczość plastyczna'),
        it('o5.5', 'Wykonuje pracę według instrukcji albo własnego pomysłu.', ALL, 'Twórczość plastyczna'),
        it('o5.6', 'Współtworzy pracę zespołową i prezentuje ją.', ALL, 'Twórczość plastyczna'),
        it('o5.7', 'Wykonuje ćwiczenia grafomotoryczne, stosuje prawidłowy dla siebie chwyt narzędzia i kontroluje nacisk.', ALL, 'Grafomotoryka'),
        it('o5.8', 'Rozpoznaje wybrane instrumenty i odtwarza prosty rytm.', ALL, 'Muzyka, rytm i taniec'),
        it('o5.9', 'Śpiewa, gra, porusza się lub tańczy przy muzyce w sposób dostosowany do możliwości.', ALL, 'Muzyka, rytm i taniec'),
        it('o5.10', 'Uczestniczy w działaniach muzycznych, rytmicznych lub tanecznych.', ALL, 'Muzyka, rytm i taniec'),
        it('o5.11', 'Rozpoznaje albo wykonuje hymn państwowy oraz wybrane pieśni patriotyczne z właściwą postawą.', ALL, 'Muzyka, rytm i taniec'),
        it('o5.12', 'Odgrywa rolę, inscenizuje ruchem treść utworu lub uczestniczy w działaniu teatralnym.', ALL, 'Teatr i kultura'),
        it('o5.13', 'Zna wybrane tradycje i elementy kultury lokalnej oraz narodowej.', ALL, 'Teatr i kultura')
      ]
    },
    {
      id: 'o6', no: 6, roman: 'VI', name: 'Etyka', pp: 'podstawa programowa – etyka',
      observe: 'Nauczyciel obserwuje, jak uczeń rozpoznaje zachowania dobre i krzywdzące, okazuje szacunek, pomaga innym, bierze odpowiedzialność za skutki swojego zachowania i przestrzega wspólnych zasad.',
      law: 'wartości i normy, relacje i odpowiedzialność',
      items: [
        it('o6.1', 'Rozpoznaje zachowania dobre, pomocne i krzywdzące w konkretnych sytuacjach.', ALL, 'Wartości i normy'),
        it('o6.2', 'Okazuje szacunek sobie, innym osobom, ich własności i wspólnemu dobru.', ALL, 'Wartości i normy'),
        it('o6.3', 'Dostrzega potrzeby innych oraz podejmuje próbę udzielenia pomocy.', ALL, 'Relacje i odpowiedzialność'),
        it('o6.4', 'Rozpoznaje skutki własnego zachowania i podejmuje próbę naprawienia szkody.', ALL, 'Relacje i odpowiedzialność'),
        it('o6.5', 'Przestrzega ustalonych zasad; akceptuje decyzje grupy z odpowiednim wsparciem.', ALL, 'Relacje i odpowiedzialność'),
        it('o6.6', 'Przeprasza albo podejmuje próbę naprawienia skutków swojego niewłaściwego zachowania.', ALL, 'Relacje i odpowiedzialność'),
        it('o6.7', 'Respektuje zasady obowiązujące w klasie, szkole i przestrzeni wspólnej.', ALL, 'Relacje i odpowiedzialność')
      ]
    },
    {
      id: 'o7', no: 7, roman: 'VII', name: 'Funkcjonowanie poznawcze podczas uczenia się', pp: 'obszar przekrojowy',
      observe: 'Nauczyciel obserwuje uwagę i gotowość ucznia do nauki, odbiór i rozumienie informacji, pamięć, rozwiązywanie prostych problemów oraz organizację własnego działania.',
      law: 'uwaga, percepcja, pamięć, myślenie, organizacja działania',
      items: [
        it('o7.1', 'Kieruje uwagę na osobę, przedmiot lub zadanie w czasie dostosowanym do swoich możliwości.', ALL, 'Uwaga i gotowość do uczenia się'),
        it('o7.2', 'Podejmuje aktywność po komunikacie, modelowaniu lub wskazówce.', ALL, 'Uwaga i gotowość do uczenia się'),
        it('o7.3', 'Odbiera i różnicuje informacje wzrokowe, słuchowe, dotykowe lub inne dostępne bodźce.', ALL, 'Percepcja i rozumienie informacji'),
        it('o7.4', 'Rozumie związek między komunikatem, sytuacją i oczekiwanym działaniem.', ALL, 'Percepcja i rozumienie informacji'),
        it('o7.5', 'Rozpoznaje wcześniej poznane osoby, przedmioty, symbole lub czynności.', ALL, 'Pamięć i uczenie się'),
        it('o7.6', 'Odtwarza poznaną czynność, sekwencję lub informację z pomocą odpowiednią do możliwości.', ALL, 'Pamięć i uczenie się'),
        it('o7.7', 'Dostrzega zależność przyczyna–skutek w sytuacji praktycznej.', ALL, 'Myślenie i rozwiązywanie problemów'),
        it('o7.8', 'Wybiera spośród dostępnych sposobów rozwiązania prostego problemu.', ALL, 'Myślenie i rozwiązywanie problemów'),
        it('o7.9', 'Rozpoczyna, kontynuuje i kończy zadanie z poziomem wsparcia odpowiednim do możliwości.', ALL, 'Organizacja działania'),
        it('o7.10', 'Korzysta z podpowiedzi, planu aktywności, instrukcji obrazkowej lub innego sposobu organizacji pracy.', ALL, 'Organizacja działania')
      ]
    },
    {
      id: 'o8', no: 8, roman: 'VIII', name: 'Regulacja zachowania i emocji', pp: 'obszar przekrojowy',
      observe: 'Nauczyciel obserwuje rozpoznawanie i wyrażanie emocji, sposoby samoregulacji, reakcje na trudność i zmianę, zachowanie w grupie oraz to, które warunki wsparcia pomagają uczniowi.',
      law: 'emocje, samoregulacja, reakcja na trudność, zachowanie społeczne, warunki wsparcia',
      items: [
        it('o8.1', 'Rozpoznaje i komunikuje własne emocje oraz potrzeby w dostępny dla siebie sposób.', ALL, 'Rozpoznawanie i wyrażanie emocji'),
        it('o8.2', 'Rozpoznaje podstawowe sygnały emocji u innych osób.', ALL, 'Rozpoznawanie i wyrażanie emocji'),
        it('o8.3', 'Korzysta z poznanych sposobów wyciszenia, odpoczynku lub obniżania napięcia.', ALL, 'Samoregulacja'),
        it('o8.4', 'Akceptuje zmianę, odmowę lub zakończenie aktywności z poziomem wsparcia odpowiednim do możliwości.', ALL, 'Samoregulacja'),
        it('o8.5', 'Podejmuje ponowną próbę wykonania zadania po niepowodzeniu albo korzysta z pomocy.', ALL, 'Reakcja na trudność'),
        it('o8.6', 'Sygnalizuje przeciążenie, dyskomfort, zmęczenie lub potrzebę przerwy.', ALL, 'Reakcja na trudność'),
        it('o8.7', 'Przestrzega ustalonych zasad i reaguje na przypomnienie w sposób adekwatny do możliwości.', ALL, 'Zachowanie społeczne'),
        it('o8.8', 'Czeka na swoją kolej, respektuje granice innych i podejmuje próbę rozwiązania konfliktu z pomocą.', ALL, 'Zachowanie społeczne'),
        it('o8.9', 'Reaguje korzystnie na stosowane dostosowania, np. przewidywalny plan, komunikat wizualny, ograniczenie bodźców lub przerwę.', ALL, 'Warunki wsparcia')
      ]
    }
  ];

  // Bariery w funkcjonowaniu (zaznaczane w terminie obserwacji)
  const BARRIERS = [
    { id: 'kom', name: 'trudności komunikacyjne' },
    { id: 'motor', name: 'trudności motoryczne i manualne' },
    { id: 'sensor', name: 'nadwrażliwość sensoryczna' },
    { id: 'konc', name: 'trudności z koncentracją uwagi' },
    { id: 'motyw', name: 'niska motywacja' },
    { id: 'emocje', name: 'trudności w regulacji emocji i zachowania' },
    { id: 'spol', name: 'trudności w relacjach społecznych' },
    { id: 'zmiany', name: 'trudności z przystosowaniem do zmian' },
    { id: 'zdrowie', name: 'męczliwość, stan zdrowia' }
  ];

  // Skuteczne formy wsparcia (zaznaczane w terminie obserwacji)
  const SUPPORTS = [
    { id: 'plan', name: 'plan dnia / aktywności (wizualny)' },
    { id: 'aac', name: 'komunikacja wspomagająca (symbole, AAC)' },
    { id: 'model', name: 'pokaz i modelowanie' },
    { id: 'slowna', name: 'krótka instrukcja słowna' },
    { id: 'etapy', name: 'podział zadania na etapy' },
    { id: 'konkret', name: 'konkrety i pomoce dydaktyczne' },
    { id: 'fizyczne', name: 'podpowiedź fizyczna' },
    { id: 'indyw', name: 'praca indywidualna' },
    { id: 'para', name: 'praca w parze lub małej grupie' },
    { id: 'bodzce', name: 'ograniczenie bodźców' },
    { id: 'przerwy', name: 'przerwy i wyciszenie' },
    { id: 'wzmoc', name: 'wzmocnienia pozytywne' },
    { id: 'behaw', name: 'wsparcie behawioralne' }
  ];

  // Zasady formułowania opisu
  const WRITING_RULES = [
    'Opisuj to, co uczeń robi w naturalnych sytuacjach szkolnych i domowych – nie wynik pojedynczej próby.',
    'Zaczynaj od mocnych stron i tego, co uczeń wykonuje samodzielnie; trudności opisuj przez rodzaj i zakres potrzebnej pomocy.',
    'Wskazuj warunki: co ułatwia funkcjonowanie (formy wsparcia, komunikacja wspomagająca, plan dnia), a co je utrudnia (bariery).',
    'Opisuj postęp względem samego ucznia – porównuj kolejne terminy obserwacji, nie innych uczniów.',
    'Unikaj etykiet, ocen wartościujących i opisów wyłącznie deficytowych; brak postępu nie jest oceniany negatywnie.',
    'Pisz językiem zrozumiałym dla rodziców; kończ praktycznymi wskazaniami do dalszej pracy.'
  ];

  // Źródła informacji
  const SOURCES = [
    { id: 'obs', text: 'obserwacja ucznia podczas zajęć edukacyjnych i rewalidacyjnych w kolejnych terminach' },
    { id: 'codz', text: 'obserwacja w sytuacjach codziennych: posiłki, przerwy, czynności samoobsługowe, wyjścia' },
    { id: 'naucz', text: 'informacje od nauczycieli, specjalistów, wychowawców i pomocy nauczyciela' },
    { id: 'rodz', text: 'rozmowa z rodzicami (opiekunami prawnymi)' },
    { id: 'dok', text: 'analiza dokumentacji: orzeczenia, IPET, WOPFU, opinii i zaleceń specjalistów' },
    { id: 'prace', text: 'analiza wytworów i prac ucznia' }
  ];

  // Podstawy prawne i merytoryczne
  const LAW = [
    'Ustawa z dnia 7 września 1991 r. o systemie oświaty (Dz.U. z 2025 r. poz. 881 z późn. zm.), art. 44i – opisowe oceny klasyfikacyjne uczniów z niepełnosprawnością intelektualną w stopniu umiarkowanym lub znacznym.',
    'Rozporządzenie Ministra Edukacji z dnia 11 marca 2026 r. w sprawie podstawy programowej wychowania przedszkolnego oraz podstawy programowej kształcenia ogólnego dla szkoły podstawowej, w tym dla uczniów z niepełnosprawnością intelektualną w stopniu umiarkowanym lub znacznym (Dz.U. 2026 poz. 378).',
    'Rozporządzenie Ministra Edukacji z dnia 14 lipca 2026 r. w sprawie podstawy programowej kształcenia ogólnego dla branżowej szkoły I stopnia, szkoły specjalnej przysposabiającej do pracy oraz szkoły policealnej (Dz.U. 2026 poz. 1012).',
    'Rozporządzenie Ministra Edukacji Narodowej z dnia 9 sierpnia 2017 r. w sprawie warunków organizowania kształcenia, wychowania i opieki dla dzieci i młodzieży niepełnosprawnych, niedostosowanych społecznie i zagrożonych niedostosowaniem społecznym (Dz.U. 2020 poz. 1309 z późn. zm.) – § 6 (WOPFU, IPET).',
    'Rozporządzenie Ministra Edukacji Narodowej z dnia 9 sierpnia 2017 r. w sprawie zasad organizacji i udzielania pomocy psychologiczno-pedagogicznej (Dz.U. 2023 poz. 1798) – § 20 (obserwacja pedagogiczna).'
  ];

  const itemsFor = (versionId) => AREAS.map((a) => ({ ...a, items: a.items.filter((x) => x.v.includes(versionId)) }));
  const allItems = () => AREAS.flatMap((a) => a.items.map((x) => ({ ...x, area: a.id })));
  const levelOfMean = (mean) => (mean == null ? null : LEVELS.find((l) => mean >= l.from));

  return { META, VERSIONS, SCALE, NA, MIN, MAX, LEVELS, AREAS, BARRIERS, SUPPORTS, WRITING_RULES, SOURCES, LAW, itemsFor, allItems, levelOfMean };
});
