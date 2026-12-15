/* KSzOF-B – bank zaleceń (wskazań do dalszej pracy) dla obszarów I–VIII kwestionariusza pionu B.
 * LIBRARY – lista obszarów (kategorie banku); opisy powstają w generatorze (generator.js), więc kategorie
 * nie mają gotowych wariantów opisu. Użytkownik może zalecenia zmieniać w aplikacji (Ustawienia → Zalecenia).
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.KS = root.KS || {}).bank = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // indeks = poziom (1–5)
  const LABELS = ['', 'nie wykonuje jeszcze', 'z pełnym wsparciem', 'ze znaczną pomocą', 'z niewielką pomocą', 'samodzielnie'];
  const cat = (id, name) => ({ id, name, subs: [] });

  const LIBRARY = [
    cat('o1', 'Porozumiewanie się'),
    cat('o2', 'Edukacja środowiskowa'),
    cat('o3', 'Edukacja społeczna'),
    cat('o4', 'Edukacja osobista i zdrowotna'),
    cat('o5', 'Edukacja artystyczna'),
    cat('o6', 'Etyka'),
    cat('o7', 'Funkcjonowanie poznawcze podczas uczenia się'),
    cat('o8', 'Regulacja zachowania i emocji')
  ];

  const RECOMMENDATIONS = {
    o1: [
      'Ustalenie i konsekwentne stosowanie przez wszystkich nauczycieli i rodziców jednego sposobu komunikacji ucznia (gest, symbol, tablica, książka komunikacyjna, urządzenie AAC).',
      'Wspieranie komunikatów słownych gestem, obrazkiem lub symbolem i sprawdzanie ich zrozumienia; stwarzanie sytuacji wyboru i oczekiwanie na odpowiedź ucznia.',
      'Codzienne ćwiczenia czytania i pisania funkcjonalnego na materiale z życia ucznia (imię, podpis, plan dnia, etykiety, listy zakupów).'
    ],
    o2: [
      'Uczenie orientacji w otoczeniu w realnych sytuacjach: wyjścia do sklepu, na pocztę, przystanek, z utrwalaniem zasad bezpieczeństwa na drodze.',
      'Kształtowanie pojęć matematycznych na konkretach i w czynnościach praktycznych: przeliczanie, ważenie, mierzenie, płacenie, korzystanie z kalendarza i zegara.',
      'Praca z prostymi narzędziami i urządzeniami oraz z tabletem lub komputerem według instrukcji obrazkowej, z utrwalaniem zasad bezpieczeństwa w sieci.'
    ],
    o3: [
      'Ćwiczenie umiejętności społecznych w parach i małych grupach z jasno określonymi rolami; stopniowe zwiększanie udziału rówieśników.',
      'Uczenie rozpoznawania granic, sytuacji niekomfortowych i sposobów proszenia o pomoc z wykorzystaniem historyjek społecznych i scenek.',
      'Udział w życiu klasy, szkoły i społeczności lokalnej: drobne obowiązki, uroczystości, wyjścia do instytucji, praktyczne zakupy.'
    ],
    o4: [
      'Ćwiczenie czynności samoobsługowych (jedzenie, ubieranie, higiena) w stałej kolejności, z planem obrazkowym i stopniowym wycofywaniem pomocy; we współpracy z rodzicami.',
      'Uczenie rozpoznawania i komunikowania samopoczucia, dolegliwości i potrzeby odpoczynku oraz zasad ochrony intymności.',
      'Włączanie ucznia w proste prace domowe i porządkowe oraz ćwiczenie zachowania w sytuacjach zagrożenia (powiadomienie dorosłego, numer alarmowy, ewakuacja).'
    ],
    o5: [
      'Proponowanie różnorodnych technik plastycznych i materiałów, z możliwością wyboru i wyrażania w pracy własnych emocji i zainteresowań.',
      'Codzienne ćwiczenia grafomotoryczne i manualne dostosowane do możliwości ucznia (pogrubione przybory, nakładki, szablony).',
      'Wykorzystywanie muzyki, rytmu, tańca i dramy jako sposobu ekspresji oraz włączania ucznia w działania grupowe.'
    ],
    o6: [
      'Omawianie konkretnych sytuacji z życia klasy: co jest dobre, pomocne, a co krzywdzi; wzmacnianie zachowań prospołecznych.',
      'Uczenie sposobów przepraszania i naprawiania skutków własnego zachowania z pomocą dorosłego, bez zawstydzania.',
      'Stałe, proste i wizualnie przedstawione zasady klasowe, konsekwentnie przypominane przed sytuacjami trudnymi.'
    ],
    o7: [
      'Krótkie zadania o wyraźnym początku i końcu, podawane w małych porcjach; stopniowe wydłużanie czasu pracy.',
      'Wspieranie organizacji pracy planem aktywności, instrukcją obrazkową i stałym miejscem pracy.',
      'Uczenie na konkretach, z wielokrotnym powtarzaniem w różnych sytuacjach, aby utrwalać i uogólniać umiejętności.'
    ],
    o8: [
      'Ustalenie z uczniem sposobu sygnalizowania przeciążenia i potrzeby przerwy oraz stałego miejsca wyciszenia.',
      'Zapowiadanie zmian i zakończenia aktywności (plan, timer, symbol), aby zmniejszać napięcie związane ze zmianą.',
      'Uczenie nazywania emocji i sposobów ich regulacji (oddech, przerwa, ulubiony przedmiot) oraz pozytywne wzmacnianie prób samoregulacji.'
    ]
  };

  const GENERAL_RECOMMENDATIONS = [
    'Współpraca nauczycieli, specjalistów i rodziców, z jednolitym sposobem komunikacji i wspierania ucznia w szkole i w domu.',
    'Kolejna obserwacja z wykorzystaniem kwestionariusza w następnym okresie i porównanie wyników z obecnymi.'
  ];

  return { LIBRARY, RECOMMENDATIONS, GENERAL_RECOMMENDATIONS, LEVEL_LABELS: LABELS };
});
