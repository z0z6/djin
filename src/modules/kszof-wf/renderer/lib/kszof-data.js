/* KSzOF-WF – dane narzędzia (jedno źródło dla arkuszy .docx, aplikacji desktopowej i Androida).
 *
 * Kwestionariusz szkolnej oceny funkcjonalnej z wychowania fizycznego – uproszczona wersja trzech arkuszy
 * (SP klasy I–III, SP klasy IV–VIII, szkoła specjalna przysposabiająca do pracy). Narzędzie autorskie,
 * kryterialne, bez norm: wynik opisuje funkcjonowanie i postępy ucznia, nie jest oceną szkolną
 * ani narzędziem do porównywania uczniów.
 *
 * Uproszczenia względem arkuszy źródłowych (2026):
 *  – jedna wspólna lista pozycji dla trzech arkuszy (pole v), poprawione literówki w tytule;
 *  – w arkuszach IV–VIII i SPdP (identycznych) połączono pozycje powtarzające się: „świadomie uczestniczy…”
 *    (to opis poziomu 1 skali), umiejętności z piłką (8 → 6 pozycji), „powraca po przerwie” (jest w obszarze IV),
 *    „wykonuje znane polecenie” (jest w obszarze III); dodano brakującą pozycję III.1;
 *  – 12 kolumn terminów zastąpiono dowolną liczbą terminów obserwacji w aplikacji (na wydruku 4 kolumny).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.KS = root.KS || {}).data = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const META = {
    short: 'KSzOF-WF',
    name: 'Kwestionariusz szkolnej oceny funkcjonalnej z wychowania fizycznego',
    edition: 'wydanie 1.0 (uproszczone), grudzień 2026',
    stateOfLaw: 'stan prawny na 14 grudnia 2026 r.',
    rule: 'Wpisuje się najbardziej typowy, aktualny poziom wykonania w warunkach dostosowanych do ucznia. Wynik służy opisowi funkcjonowania i postępów; nie jest oceną szkolną ani narzędziem do porównywania uczniów.'
  };

  // Arkusze (wersje kwestionariusza)
  const VERSIONS = [
    { id: 'k13', short: 'I–III', name: 'Szkoła podstawowa – klasy I–III', sheet: 'WYCHOWANIE FIZYCZNE · KLASY I–III', hint: 'I etap edukacyjny – arkusz krótszy: 26 pozycji w 7 obszarach.' },
    { id: 'k48', short: 'IV–VIII', name: 'Szkoła podstawowa – klasy IV–VIII', sheet: 'WYCHOWANIE FIZYCZNE · KLASY IV–VIII', hint: 'II etap edukacyjny – pełny arkusz: 43 pozycje, w tym umiejętności z piłką i przyborami.' },
    { id: 'pdp', short: 'SPdP', name: 'Szkoła specjalna przysposabiająca do pracy', sheet: 'WYCHOWANIE FIZYCZNE · SZKOŁA PRZYSPOSABIAJĄCA DO PRACY', hint: 'Te same pozycje co w arkuszu IV–VIII; opisy i zalecenia uwzględniają aktywność ruchową dorosłych.' }
  ];

  // Skala wykonania (1–5) z arkuszy. qualifier – poziom trudności 0–4 (do kolorów i sortowania; nie jest kodem ICF).
  const SCALE = [
    { value: 5, label: 'samodzielnie', long: 'wykonuje czynność samodzielnie w warunkach dostosowanych do swoich możliwości' },
    { value: 4, label: 'z niewielką pomocą', long: 'wykonuje czynność przy niewielkiej pomocy, podpowiedzi lub przypomnieniu' },
    { value: 3, label: 'ze znaczną pomocą', long: 'wykonuje czynność przy znacznej lub częstej pomocy' },
    { value: 2, label: 'z pełnym wsparciem', long: 'podejmuje lub wykonuje czynność wyłącznie przy pełnym i ciągłym wsparciu osoby dorosłej' },
    { value: 1, label: 'nie wykonuje jeszcze', long: 'nie wykonuje jeszcze czynności; świadomie uczestniczy przez obecność, obserwację lub inną możliwą do rozpoznania reakcję' }
  ];
  const NA = { value: 'N', label: 'nie obserwowano / nie dotyczy' };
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
  const it = (id, text, v = ALL, group) => ({ id, text, v, group: group || '' });

  // Obszary I–VII; pp – powiązanie z wymaganiami podstawy programowej (oznaczenia z arkuszy).
  const AREAS = [
    {
      id: 'w1', no: 1, roman: 'I', name: 'Aktywność i uczestnictwo w zajęciach', pp: 'przekrojowo, szczególnie WF.5 i WF.6',
      observe: 'Nauczyciel obserwuje, czy uczeń zauważa proponowaną aktywność, włącza się w nią w dostępny dla siebie sposób, utrzymuje udział i kończy działanie, a także czy sam inicjuje znane aktywności.',
      law: 'zauważanie aktywności, włączanie się, utrzymanie udziału, inicjatywa',
      items: [
        it('w1.1', 'Reaguje na zaproszenie do aktywności ruchowej.'),
        it('w1.2', 'Włącza się w zabawę lub ćwiczenie w dostępny dla siebie sposób.'),
        it('w1.3', 'Celowo wykonuje element proponowanego zadania.', OLD),
        it('w1.4', 'Utrzymuje udział przez czas dostosowany do swoich możliwości i kończy aktywność.'),
        it('w1.5', 'Samodzielnie inicjuje znaną aktywność ruchową.', OLD)
      ]
    },
    {
      id: 'w2', no: 2, roman: 'II', name: 'Świadomość ciała, mobilność i umiejętności ruchowe', pp: 'WF.1–WF.5, WF.7 i WF.10',
      observe: 'Nauczyciel obserwuje świadomość ciała, zmianę pozycji, przemieszczanie się, orientację w przestrzeni, równowagę, koordynację oraz umiejętności z piłką i przyborami. Pozycję, przybór, odległość i tempo dostosowuje do ucznia.',
      law: 'części ciała, pozycja, lokomocja, przestrzeń, równowaga, koordynacja, piłka i przybory, sprawność',
      items: [
        it('w2.1', 'Rozpoznaje lub wskazuje podstawowe części własnego ciała.', ALL, 'A. Świadomość ciała i mobilność'),
        it('w2.2', 'Wykonuje celowy ruch wskazaną częścią ciała.', ALL, 'A. Świadomość ciała i mobilność'),
        it('w2.3', 'Przyjmuje i zmienia pozycję ciała odpowiednio do swoich możliwości.', ALL, 'A. Świadomość ciała i mobilność'),
        it('w2.4', 'Przemieszcza się celowo w dostępny dla siebie sposób.', ALL, 'A. Świadomość ciała i mobilność'),
        it('w2.5', 'Rozumie i stosuje określenia przestrzenne: nad, pod, obok, w, między, przed, za.', ALL, 'A. Świadomość ciała i mobilność'),
        it('w2.6', 'Rozpoczyna i zatrzymuje ruch na sygnał, zmienia kierunek lub tempo.', OLD, 'A. Świadomość ciała i mobilność'),
        it('w2.7', 'Utrzymuje równowagę i pokonuje dostosowaną przeszkodę lub prosty tor.', ALL, 'A. Świadomość ciała i mobilność'),
        it('w2.8', 'Naśladuje ruch i wykonuje krótką sekwencję ruchową.', ALL, 'A. Świadomość ciała i mobilność'),
        it('w2.9', 'Chwyta, przekłada, toczy, rzuca, łapie lub kopie przedmiot w dostępny dla siebie sposób.', ['k13'], 'B. Piłka i przybory'),
        it('w2.10', 'Celowo chwyta, utrzymuje, przekłada i wypuszcza przedmiot.', OLD, 'B. Piłka i przybory'),
        it('w2.11', 'Toczy, podaje lub rzuca piłkę w kierunku partnera albo celu.', OLD, 'B. Piłka i przybory'),
        it('w2.12', 'Łapie lub zatrzymuje toczącą się albo podawaną piłkę.', OLD, 'B. Piłka i przybory'),
        it('w2.13', 'Kopie piłkę w kierunku partnera albo celu.', OLD, 'B. Piłka i przybory'),
        it('w2.14', 'Kozłuje lub odbija piłkę w dostępny dla siebie sposób.', OLD, 'B. Piłka i przybory'),
        it('w2.15', 'Prowadzi lub uderza piłkę przyborem, np. kijem albo rakietką.', OLD, 'B. Piłka i przybory'),
        it('w2.16', 'Podejmuje ćwiczenia kształtujące prawidłową postawę, siłę i wytrzymałość, dostosowując wysiłek do swoich możliwości.', ALL, 'C. Sprawność i gra'),
        it('w2.17', 'Łączy opanowane umiejętności w zabawach, torach przeszkód i mini grach.', OLD, 'C. Sprawność i gra')
      ]
    },
    {
      id: 'w3', no: 3, roman: 'III', name: 'Komunikowanie potrzeb, wyboru i odmowy', pp: 'szczególnie WF.6',
      observe: 'Nauczyciel obserwuje rozumienie komunikatów oraz wyrażanie gotowości, wyboru, zgody, odmowy, potrzeby pomocy lub przerwy, zmęczenia i bólu – każdym dostępnym uczniowi sposobem (mowa, gest, symbol, AAC, mimika, zachowanie).',
      law: 'mowa, gest, symbol, AAC, mimika i jednoznaczne zachowanie',
      items: [
        it('w3.1', 'Reaguje na prosty komunikat lub polecenie.'),
        it('w3.2', 'Sygnalizuje gotowość, wybór, zgodę albo odmowę udziału w aktywności.'),
        it('w3.3', 'Sygnalizuje potrzebę pomocy lub przerwy oraz zmęczenie, ból albo dyskomfort.'),
        it('w3.4', 'Samodzielnie inicjuje komunikat związany z przebiegiem zajęć.', OLD)
      ]
    },
    {
      id: 'w4', no: 4, roman: 'IV', name: 'Uwaga oraz regulacja sensoryczna i emocjonalna', pp: 'WF.2–WF.4 i WF.11',
      observe: 'Nauczyciel obserwuje kierowanie uwagi, przechodzenie między aktywnościami i korzystanie ze sposobów wyciszenia – w warunkach dostosowanych pod względem czasu, liczby i intensywności bodźców.',
      law: 'warunki dostosowane pod względem czasu, liczby i intensywności bodźców',
      items: [
        it('w4.1', 'Zauważa sygnał rozpoczęcia, przerwania lub zakończenia aktywności.', OLD),
        it('w4.2', 'Kieruje i utrzymuje uwagę na zadaniu, pokazie lub przedmiocie przez czas dostosowany do swoich możliwości.'),
        it('w4.3', 'Przechodzi między aktywnościami i wraca do działania po przerwie lub wzroście napięcia.'),
        it('w4.4', 'Korzysta z proponowanych sposobów wyciszenia, np. ćwiczeń ruchowych lub oddechowych.')
      ]
    },
    {
      id: 'w5', no: 5, roman: 'V', name: 'Współdziałanie i uczestnictwo społeczne', pp: 'WF.5 i WF.9',
      observe: 'Nauczyciel obserwuje udział w aktywności z innymi, czekanie na swoją kolej, współdziałanie, przestrzeganie reguł i zasad fair play.',
      law: 'aktywność z innymi, kolejka, współpraca, reguły, fair play',
      items: [
        it('w5.1', 'Podejmuje aktywność obok innych osób, w parze lub w grupie.'),
        it('w5.2', 'Czeka na swoją kolej i dzieli przestrzeń oraz sprzęt z innymi.'),
        it('w5.3', 'Współdziała z innymi przy wspólnym zadaniu ruchowym.', OLD),
        it('w5.4', 'Przestrzega ustalonych reguł zabawy lub gry oraz zasad fair play.'),
        it('w5.5', 'Reaguje na sukces i niepowodzenie tak, że może dalej uczestniczyć; kulturalnie kibicuje.', OLD)
      ]
    },
    {
      id: 'w6', no: 6, roman: 'VI', name: 'Samodzielność w czynnościach związanych z zajęciami', pp: 'szczególnie WF.8',
      observe: 'Nauczyciel obserwuje rutynę rozpoczęcia i zakończenia zajęć, zmianę stroju, korzystanie ze sprzętu, porządkowanie miejsca ćwiczeń i higienę oraz zakres potrzebnej pomocy.',
      law: 'rutyna zajęć, strój i obuwie, sprzęt, porządek, higiena',
      items: [
        it('w6.1', 'Przygotowuje się do zajęć zgodnie z ustaloną rutyną rozpoczęcia i zakończenia.'),
        it('w6.2', 'Wykonuje dostępne dla siebie czynności przy zmianie stroju lub obuwia.', OLD),
        it('w6.3', 'Korzysta ze sprzętu zgodnie z przeznaczeniem i odkłada go na ustalone miejsce.'),
        it('w6.4', 'Dba o porządek i wykonuje dostępne czynności higieniczne po zajęciach.', OLD)
      ]
    },
    {
      id: 'w7', no: 7, roman: 'VII', name: 'Zdrowie, bezpieczeństwo i samorzecznictwo', pp: 'WF.6–WF.8',
      observe: 'Nauczyciel obserwuje reagowanie na sygnały bezpieczeństwa, pozostawanie w wyznaczonej przestrzeni, bezpieczne korzystanie ze sprzętu, reagowanie na sygnały organizmu oraz komunikowanie granic.',
      law: 'sygnały bezpieczeństwa, przestrzeń, sprzęt, sygnały organizmu, granice',
      items: [
        it('w7.1', 'Reaguje na sygnał „STOP” lub inny ustalony sygnał bezpieczeństwa.'),
        it('w7.2', 'Pozostaje w wyznaczonej przestrzeni i zachowuje bezpieczny dystans od osób, sprzętu i przeszkód.', OLD),
        it('w7.3', 'Korzysta ze sprzętu bezpiecznie i unika rozpoznanych sytuacji niebezpiecznych.'),
        it('w7.4', 'Reaguje na zmęczenie, ból lub dyskomfort: ogranicza wysiłek, korzysta z odpoczynku albo pomocy.'),
        it('w7.5', 'Sygnalizuje zgodę albo brak zgody na dotyk i pomoc fizyczną.', OLD)
      ]
    }
  ];

  // Bariery w funkcjonowaniu (zaznaczane w terminie obserwacji)
  const BARRIERS = [
    { id: 'motor', name: 'trudności motoryczne' },
    { id: 'kom', name: 'trudności komunikacyjne' },
    { id: 'motyw', name: 'niska motywacja' },
    { id: 'sensor', name: 'nadwrażliwość sensoryczna' },
    { id: 'spol', name: 'trudności społeczne' },
    { id: 'konc', name: 'trudności z koncentracją' }
  ];

  // Skuteczne formy wsparcia (zaznaczane w terminie obserwacji)
  const SUPPORTS = [
    { id: 'model', name: 'modelowanie' },
    { id: 'slowna', name: 'instrukcja słowna' },
    { id: 'pokaz', name: 'pokaz' },
    { id: 'fizyczne', name: 'wsparcie fizyczne' },
    { id: 'muzyka', name: 'aktywność przy muzyce' },
    { id: 'indyw', name: 'praca indywidualna' },
    { id: 'para', name: 'praca w parze' },
    { id: 'wzmoc', name: 'wzmocnienia pozytywne' },
    { id: 'behaw', name: 'wsparcie behawioralne' }
  ];

  // Zasady formułowania opisu
  const WRITING_RULES = [
    'Opisuj to, co uczeń robi na zajęciach wychowania fizycznego w naturalnych sytuacjach – nie wynik pojedynczej próby.',
    'Zaczynaj od mocnych stron i tego, co uczeń wykonuje samodzielnie; trudności opisuj przez rodzaj i zakres potrzebnej pomocy.',
    'Wskazuj warunki: co ułatwia aktywność (formy wsparcia, przybory, muzyka, praca w parze), a co ją utrudnia (bariery).',
    'Opisuj postęp względem samego ucznia – porównuj kolejne terminy obserwacji, nie innych uczniów.',
    'Unikaj etykiet, ocen wartościujących i opisów wyłącznie deficytowych; brak postępu nie jest oceniany negatywnie.',
    'Pisz językiem zrozumiałym dla rodziców; kończ praktycznymi wskazaniami do dalszej pracy.'
  ];

  // Źródła informacji
  const SOURCES = [
    { id: 'obs', text: 'obserwacja ucznia podczas zajęć wychowania fizycznego w kolejnych terminach' },
    { id: 'zabawy', text: 'obserwacja podczas zabaw ruchowych, przerw i zajęć pozalekcyjnych' },
    { id: 'naucz', text: 'informacje od nauczycieli, specjalistów i pomocy nauczyciela' },
    { id: 'rodz', text: 'rozmowa z rodzicami (opiekunami prawnymi)' },
    { id: 'dok', text: 'analiza dokumentacji: orzeczenia, IPET, WOPFU, zaleceń lekarskich' },
    { id: 'fizjo', text: 'informacje od fizjoterapeuty lub nauczyciela gimnastyki korekcyjnej' }
  ];

  // Podstawy prawne i merytoryczne
  const LAW = [
    'Ustawa z dnia 7 września 1991 r. o systemie oświaty (Dz.U. z 2025 r. poz. 881 z późn. zm.), art. 44i – opisowe oceny klasyfikacyjne uczniów z niepełnosprawnością intelektualną w stopniu umiarkowanym lub znacznym; art. 44f – ocenianie z wychowania fizycznego.',
    'Rozporządzenie Ministra Edukacji z dnia 11 marca 2026 r. w sprawie podstawy programowej wychowania przedszkolnego oraz podstawy programowej kształcenia ogólnego dla szkoły podstawowej, w tym dla uczniów z niepełnosprawnością intelektualną w stopniu umiarkowanym lub znacznym (Dz.U. 2026 poz. 378) – wymagania z wychowania fizycznego (oznaczenia WF w arkuszu).',
    'Rozporządzenie Ministra Edukacji z dnia 14 lipca 2026 r. w sprawie podstawy programowej kształcenia ogólnego dla branżowej szkoły I stopnia, szkoły specjalnej przysposabiającej do pracy oraz szkoły policealnej (Dz.U. 2026 poz. 1012).',
    'Rozporządzenie Ministra Edukacji Narodowej z dnia 9 sierpnia 2017 r. w sprawie warunków organizowania kształcenia, wychowania i opieki dla dzieci i młodzieży niepełnosprawnych, niedostosowanych społecznie i zagrożonych niedostosowaniem społecznym (Dz.U. 2020 poz. 1309 z późn. zm.) – § 6 (WOPFU, IPET).',
    'Rozporządzenie Ministra Edukacji Narodowej z dnia 9 sierpnia 2017 r. w sprawie zasad organizacji i udzielania pomocy psychologiczno-pedagogicznej (Dz.U. 2023 poz. 1798) – § 20 (obserwacja pedagogiczna).'
  ];

  const itemsFor = (versionId) => AREAS.map((a) => ({ ...a, items: a.items.filter((x) => x.v.includes(versionId)) }));
  const allItems = () => AREAS.flatMap((a) => a.items.map((x) => ({ ...x, area: a.id })));
  const levelOfMean = (mean) => (mean == null ? null : LEVELS.find((l) => mean >= l.from));

  return { META, VERSIONS, SCALE, NA, MIN, MAX, LEVELS, AREAS, BARRIERS, SUPPORTS, WRITING_RULES, SOURCES, LAW, itemsFor, allItems, levelOfMean };
});
