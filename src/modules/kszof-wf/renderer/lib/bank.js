/* KSzOF-WF – domyślny bank opisów funkcjonowania na zajęciach wychowania fizycznego i bank zaleceń.
 * Kategorie = obszary I–VII arkusza (w1–w7), podobszary powiązane z pozycjami kwestionariusza (items),
 * warianty = poziomy wykonania 5…1 (level). Użytkownik może bank zmieniać w aplikacji.
 * Znaczniki: {osoba} – sposób nazywania ucznia (podmiot zdania, mianownik), [męska|żeńska] – forma zależna od płci.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else (root.KS = root.KS || {}).bank = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // indeks = poziom (1–5)
  const LABELS = ['', 'nie wykonuje jeszcze', 'z pełnym wsparciem', 'ze znaczną pomocą', 'z niewielką pomocą', 'samodzielnie'];

  // texts: [poziom 5, 4, 3, 2, 1]
  const sub = (id, name, items, texts) => ({
    id, name, items,
    variants: texts.map((text, i) => ({ id: `${id}-L${5 - i}`, level: 5 - i, label: LABELS[5 - i], text })).filter((v) => v.text)
  });
  const cat = (id, name, subs) => ({ id, name, subs });

  const LIBRARY = [
    cat('w1', 'Aktywność i uczestnictwo w zajęciach', [
      sub('w1-wlaczanie', 'Włączanie się w aktywność', ['w1.1', 'w1.2', 'w1.3'], [
        '{osoba} chętnie reaguje na zaproszenie do ćwiczeń i zabaw ruchowych, samodzielnie włącza się w proponowaną aktywność i celowo wykonuje kolejne elementy zadania.',
        '{osoba} włącza się w zabawy i ćwiczenia po krótkiej zachęcie lub przypomnieniu; elementy zadania wykonuje celowo, gdy nauczyciel wskaże, od czego zacząć.',
        '{osoba} włącza się w aktywność ruchową, gdy dorosły jest blisko, pokazuje zadanie i kilkakrotnie zachęca do udziału; wybrane elementy zadania wykonuje wspólnie z nim.',
        '{osoba} uczestniczy w zabawach i ćwiczeniach, gdy dorosły prowadzi [go|ją] przez całe zadanie – podaje przybór, pokazuje ruch i pomaga go wykonać.',
        'Na obecnym etapie {osoba} uczestniczy w zajęciach przez obecność i obserwację: śledzi wzrokiem ćwiczących, reaguje na muzykę, głos nauczyciela lub ruch przyborów.'
      ]),
      sub('w1-wytrwalosc', 'Utrzymanie udziału i kończenie aktywności', ['w1.4'], [
        '{osoba} pozostaje w aktywności przez czas dostosowany do swoich możliwości i kończy ją w uzgodniony sposób, także gdy zadanie wymaga wysiłku.',
        '{osoba} utrzymuje udział przez większość zadania; przy dłuższych lub trudniejszych ćwiczeniach potrzebuje krótkiej zachęty, by dokończyć.',
        '{osoba} pozostaje w aktywności przez krótki czas; dłuższy udział umożliwiają podział zadania na krótkie etapy, częste przerwy i bieżąca zachęta dorosłego.',
        '{osoba} pozostaje w aktywności przez krótkie chwile, gdy dorosły ćwiczy razem z [nim|nią] i stale podtrzymuje działanie.',
        'Na obecnym etapie {osoba} jest obecn[y|a] podczas aktywności grupy i reaguje na nią, ale nie podejmuje jeszcze dłuższego udziału.'
      ]),
      sub('w1-inicjatywa', 'Inicjatywa w aktywności ruchowej', ['w1.5'], [
        '{osoba} z własnej inicjatywy podejmuje znane zabawy i ćwiczenia, np. wybiera przybór, zaprasza do gry kolegę lub proponuje ćwiczenie.',
        '{osoba} podejmuje znaną aktywność ruchową, gdy nauczyciel przypomni o możliwości wyboru lub wskaże dostępny sprzęt.',
        '{osoba} inicjuje aktywność rzadko – zwykle wtedy, gdy dorosły przygotuje przybory i zaproponuje dwie znane możliwości do wyboru.',
        '{osoba} podejmuje aktywność ruchową wyłącznie wtedy, gdy rozpocznie ją dorosły i poprowadzi [go|ją] przez pierwsze ruchy.',
        'Na obecnym etapie {osoba} nie inicjuje jeszcze aktywności ruchowej; zainteresowanie okazuje spojrzeniem, uśmiechem lub zbliżeniem się do ćwiczących.'
      ])
    ]),
    cat('w2', 'Świadomość ciała, mobilność i umiejętności ruchowe', [
      sub('w2-cialo', 'Świadomość ciała i orientacja w przestrzeni', ['w2.1', 'w2.2', 'w2.5'], [
        '{osoba} rozpoznaje i wskazuje części swojego ciała, celowo porusza wskazaną częścią ciała oraz rozumie i stosuje w ćwiczeniach określenia przestrzenne (nad, pod, obok, przed, za, między).',
        '{osoba} wskazuje podstawowe części ciała i wykonuje nimi ruch na polecenie; określenia przestrzenne stosuje po pokazie lub krótkiej podpowiedzi.',
        '{osoba} wskazuje wybrane części ciała i porusza nimi, gdy nauczyciel nazywa je i jednocześnie pokazuje; określenia przestrzenne rozumie w znanych zabawach, wsparte gestem.',
        '{osoba} wykonuje ruch wskazaną częścią ciała, gdy dorosły prowadzi ten ruch dotykiem; w przestrzeni sali porusza się za dorosłym.',
        'Na obecnym etapie {osoba} reaguje na dotyk i masaż poszczególnych części ciała, np. spojrzeniem, uśmiechem lub ruchem.'
      ]),
      sub('w2-pozycja', 'Pozycja ciała, przemieszczanie się i reagowanie na sygnał', ['w2.3', 'w2.4', 'w2.6'], [
        '{osoba} samodzielnie przyjmuje i zmienia pozycje ciała, celowo przemieszcza się w dostępny dla siebie sposób, rozpoczyna i zatrzymuje ruch na sygnał oraz zmienia kierunek i tempo.',
        '{osoba} zmienia pozycję i przemieszcza się celowo; zatrzymanie na sygnał, zmiana kierunku lub tempa wymaga czasem przypomnienia lub pokazu.',
        '{osoba} przyjmuje wybrane pozycje i przemieszcza się po sali z częstą pomocą – trzymając dłoń dorosłego, korzystając z poręczy lub sprzętu; na sygnał zatrzymuje się po powtórzeniu polecenia.',
        '{osoba} zmienia pozycję i przemieszcza się wyłącznie z pełnym wsparciem dorosłego lub sprzętu prowadzonego przez dorosłego; współpracuje przy zmianie pozycji w miarę swoich możliwości.',
        'Na obecnym etapie {osoba} nie zmienia jeszcze samodzielnie pozycji; reaguje na zmianę pozycji i ruch, np. napięciem ciała, mimiką lub głosem.'
      ]),
      sub('w2-rownowaga', 'Równowaga, koordynacja i sekwencje ruchowe', ['w2.7', 'w2.8'], [
        '{osoba} utrzymuje równowagę w pozycji statycznej i w ruchu, pokonuje dostosowane przeszkody i tory oraz naśladuje ruchy i wykonuje krótkie sekwencje ruchowe.',
        '{osoba} pokonuje przeszkody i prosty tor oraz wykonuje krótkie sekwencje ruchowe po pokazie; przy nowych lub trudniejszych elementach potrzebuje podpowiedzi lub asekuracji.',
        '{osoba} pokonuje niskie przeszkody i naśladuje pojedyncze ruchy przy częstej pomocy i asekuracji dorosłego; sekwencje ruchów wykonuje krok po kroku, z pokazem.',
        '{osoba} utrzymuje równowagę i wykonuje ruchy naśladowcze wyłącznie z pełnym wsparciem fizycznym dorosłego, który prowadzi ruch i zapewnia asekurację.',
        'Na obecnym etapie {osoba} nie wykonuje jeszcze ćwiczeń równoważnych ani naśladowczych; obserwuje pokaz i reaguje na ruch dorosłego.'
      ]),
      sub('w2-pilka', 'Umiejętności manipulacyjne, z piłką i przyborami', ['w2.9', 'w2.10', 'w2.11', 'w2.12', 'w2.13', 'w2.14', 'w2.15'], [
        '{osoba} sprawnie posługuje się piłką i przyborami dostosowanymi do swoich możliwości: chwyta, podaje, rzuca do celu, łapie, kopie, kozłuje lub odbija piłkę i prowadzi ją przyborem.',
        '{osoba} wykonuje podstawowe czynności z piłką i przyborami: podaje, rzuca, łapie i kopie piłkę; celność i płynność ruchów poprawia po podpowiedzi lub pokazie.',
        '{osoba} chwyta, toczy i rzuca piłkę oraz zatrzymuje ją przy częstej pomocy dorosłego, z dostosowanym przyborem (np. większą, lżejszą lub miękką piłką) i z niewielkiej odległości.',
        '{osoba} chwyta, przekłada i wypuszcza piłkę lub przybór, gdy dorosły prowadzi ruch metodą „ręka w rękę”.',
        'Na obecnym etapie {osoba} nie posługuje się jeszcze piłką ani przyborami; dotyka ich, ogląda je i reaguje na ich dźwięk lub ruch.'
      ]),
      sub('w2-sprawnosc', 'Sprawność, postawa i wysiłek', ['w2.16'], [
        '{osoba} chętnie podejmuje ćwiczenia kształtujące prawidłową postawę, siłę i wytrzymałość, wykonuje je poprawnie i dostosowuje wysiłek do swoich możliwości.',
        '{osoba} wykonuje ćwiczenia ogólnorozwojowe i korekcyjne; o prawidłowej postawie i tempie pracy przypomina sobie po krótkiej podpowiedzi nauczyciela.',
        '{osoba} wykonuje wybrane ćwiczenia ogólnorozwojowe przy częstym pokazie i pomocy; wysiłek dorosły dawkuje, planując krótkie serie i przerwy.',
        '{osoba} wykonuje ćwiczenia wyłącznie w formie ćwiczeń wspomaganych, prowadzonych przez dorosłego.',
        'Na obecnym etapie {osoba} uczestniczy w ćwiczeniach biernie, gdy dorosły porusza [jego|jej] kończynami lub zmienia [jego|jej] pozycję; reaguje na ruch i dotyk.'
      ]),
      sub('w2-gra', 'Łączenie umiejętności w zabawach i grach', ['w2.17'], [
        '{osoba} łączy opanowane umiejętności ruchowe podczas zabaw, torów przeszkód i mini gier, dostosowując ruch do przebiegu zabawy.',
        '{osoba} wykorzystuje opanowane umiejętności w znanych zabawach i mini grach; w nowych grach potrzebuje przypomnienia, co ma robić.',
        '{osoba} wykonuje w zabawie lub grze pojedyncze, wcześniej przećwiczone ruchy, gdy dorosły wskazuje moment i sposób działania.',
        '{osoba} uczestniczy w zabawie lub grze, gdy dorosły prowadzi [go|ją] przez kolejne elementy, np. razem z [nim|nią] podaje piłkę.',
        'Na obecnym etapie {osoba} nie łączy jeszcze umiejętności w zabawie; jest obecn[y|a] przy grze i reaguje na jej przebieg.'
      ])
    ]),
    cat('w3', 'Komunikowanie potrzeb, wyboru i odmowy', [
      sub('w3-rozumienie', 'Rozumienie komunikatów i poleceń', ['w3.1'], [
        '{osoba} rozumie polecenia i komunikaty związane z przebiegiem zajęć i reaguje na nie bez dodatkowej pomocy.',
        '{osoba} rozumie proste polecenia; przy dłuższych lub nowych komunikatach potrzebuje powtórzenia, gestu lub pokazu.',
        '{osoba} reaguje na krótkie, znane polecenia wsparte gestem, obrazkiem lub pokazem, często po kilkakrotnym powtórzeniu.',
        '{osoba} reaguje na pojedyncze, dobrze znane słowa lub sygnały, gdy dorosły jednocześnie pokazuje i fizycznie prowadzi działanie.',
        'Na obecnym etapie {osoba} reaguje głównie na ton głosu, dotyk, muzykę i znane rytuały zajęć.'
      ]),
      sub('w3-wybor', 'Wyrażanie gotowości, wyboru, zgody i odmowy', ['w3.2'], [
        '{osoba} w czytelny sposób sygnalizuje gotowość do ćwiczeń, dokonuje wyboru aktywności lub przyboru oraz wyraża zgodę albo odmowę udziału.',
        '{osoba} wyraża wybór i odmowę po pytaniu nauczyciela, np. słowem, gestem lub symbolem.',
        '{osoba} dokonuje wyboru spośród dwóch pokazanych możliwości (przyborów, obrazków), gdy dorosły kilkakrotnie zapyta i poczeka na odpowiedź.',
        '{osoba} sygnalizuje zgodę lub odmowę zachowaniem (odwróceniem się, odsunięciem, uśmiechem); dorosły odczytuje je dzięki dobrej znajomości ucznia.',
        'Na obecnym etapie {osoba} wyraża stan i nastawienie głównie mimiką, napięciem ciała lub głosem; dorośli uważnie je obserwują.'
      ]),
      sub('w3-potrzeby', 'Sygnalizowanie potrzeb i inicjowanie komunikatu', ['w3.3', 'w3.4'], [
        '{osoba} samodzielnie prosi o pomoc lub przerwę, informuje o zmęczeniu, bólu lub dyskomforcie i sam[|a] rozpoczyna rozmowę o przebiegu zajęć.',
        '{osoba} sygnalizuje potrzebę pomocy, przerwy lub zmęczenie, gdy nauczyciel zapyta, jak się czuje; komunikaty inicjuje sporadycznie.',
        '{osoba} sygnalizuje potrzeby przy częstym wsparciu dorosłego, np. z użyciem karty „PRZERWA”, symbolu lub gestu, który dorosły przypomina.',
        '{osoba} sygnalizuje zmęczenie lub dyskomfort głównie zachowaniem; dorosły pomaga przekazać komunikat i reaguje na niego.',
        'Na obecnym etapie {osoba} nie przekazuje jeszcze potrzeb w sposób zamierzony; dorośli rozpoznają je po zmianie zachowania, mimiki lub oddechu.'
      ])
    ]),
    cat('w4', 'Uwaga oraz regulacja sensoryczna i emocjonalna', [
      sub('w4-uwaga', 'Uwaga i reagowanie na sygnały', ['w4.1', 'w4.2'], [
        '{osoba} zauważa sygnały rozpoczęcia, przerwania i zakończenia ćwiczeń oraz utrzymuje uwagę na zadaniu i pokazie przez czas dostosowany do swoich możliwości.',
        '{osoba} skupia uwagę na zadaniu przez większą część ćwiczenia; przy wielu bodźcach (hałas, liczna grupa) potrzebuje przywołania lub zbliżenia się nauczyciela.',
        '{osoba} skupia uwagę krótko; koncentrację podtrzymują krótkie zadania, wyraźne sygnały (gwizdek, gest, obrazek) i częste kierowanie uwagi przez dorosłego.',
        '{osoba} kieruje uwagę na zadanie przez krótkie chwile, gdy dorosły pracuje z [nim|nią] indywidualnie, blisko i z atrakcyjnym przyborem.',
        'Na obecnym etapie {osoba} kieruje uwagę głównie na wyraziste bodźce: muzykę, ruch kolorowych przyborów, głos znanej osoby.'
      ]),
      sub('w4-regulacja', 'Przechodzenie między aktywnościami i wyciszanie się', ['w4.3', 'w4.4'], [
        '{osoba} spokojnie przechodzi między ćwiczeniami, wraca do działania po przerwie lub zdenerwowaniu i samodzielnie korzysta z poznanych sposobów wyciszenia.',
        '{osoba} przechodzi między ćwiczeniami po zapowiedzi zmiany; po wzroście napięcia korzysta z ćwiczeń oddechowych lub ruchowych, gdy nauczyciel je przypomni.',
        '{osoba} wymaga zapowiedzi zmian (słowem, obrazkiem) i częstej pomocy dorosłego przy przejściu do kolejnego ćwiczenia; wycisza się z pomocą ustalonych sposobów.',
        '{osoba} przechodzi między aktywnościami i uspokaja się wyłącznie przy stałej obecności dorosłego, który prowadzi ćwiczenie wyciszające.',
        'Na obecnym etapie {osoba} reaguje na zmiany i nadmiar bodźców silnym napięciem; potrzebuje spokojnego miejsca, przewidywalnej organizacji zajęć i obecności znanej osoby.'
      ])
    ]),
    cat('w5', 'Współdziałanie i uczestnictwo społeczne', [
      sub('w5-wspoldzialanie', 'Aktywność z innymi i współdziałanie', ['w5.1', 'w5.2', 'w5.3'], [
        '{osoba} chętnie ćwiczy w parze i w grupie, czeka na swoją kolej, dzieli się sprzętem i przestrzenią oraz współdziała z innymi przy wspólnym zadaniu.',
        '{osoba} ćwiczy w parze i w małej grupie, gdy zadania i role są jasno określone; o czekaniu na kolej i dzieleniu się sprzętem przypomina sobie po krótkiej podpowiedzi.',
        '{osoba} ćwiczy obok innych lub w parze z dorosłym; czekanie na swoją kolej i współdziałanie z rówieśnikiem wymagają częstej pomocy.',
        '{osoba} akceptuje obecność innych podczas ćwiczeń, gdy dorosły jest przy [nim|niej] i pośredniczy w kontakcie z rówieśnikami.',
        'Na obecnym etapie {osoba} ćwiczy w kontakcie indywidualnym z dorosłym; obecność grupy obserwuje z bezpiecznej dla siebie odległości.'
      ]),
      sub('w5-reguly', 'Reguły, fair play i reagowanie na wynik', ['w5.4', 'w5.5'], [
        '{osoba} przestrzega reguł zabaw i gier, postępuje zgodnie z zasadami fair play, spokojnie przyjmuje wygraną i przegraną oraz kulturalnie kibicuje innym.',
        '{osoba} przestrzega znanych reguł zabawy; w sytuacji przegranej lub sporu potrzebuje krótkiego przypomnienia zasad, by dalej uczestniczyć.',
        '{osoba} stosuje proste reguły zabawy, gdy dorosły na bieżąco je przypomina i pokazuje; trudne emocje po przegranej wycisza z pomocą dorosłego.',
        '{osoba} uczestniczy w zabawie z regułami, gdy dorosły prowadzi [go|ją] przez kolejne etapy i pomaga przyjąć jej wynik.',
        'Na obecnym etapie {osoba} nie stosuje jeszcze reguł zabawy; uczestniczy w niej przez obecność i reakcję na jej przebieg.'
      ])
    ]),
    cat('w6', 'Samodzielność w czynnościach związanych z zajęciami', [
      sub('w6-rutyna', 'Rutyna zajęć, strój i obuwie', ['w6.1', 'w6.2'], [
        '{osoba} zna rutynę rozpoczęcia i zakończenia zajęć, samodzielnie przygotowuje się do ćwiczeń oraz zmienia strój i obuwie.',
        '{osoba} przygotowuje się do zajęć i zmienia strój po przypomnieniu lub z niewielką pomocą przy trudniejszych czynnościach, np. sznurowaniu butów.',
        '{osoba} przygotowuje się do zajęć z częstą pomocą dorosłego; przy zmianie stroju korzysta z planu obrazkowego i wykonuje wybrane czynności.',
        '{osoba} współpracuje przy przygotowaniu do zajęć i zmianie stroju, które wykonuje dorosły, np. podaje rękę, wsuwa stopę do buta.',
        'Na obecnym etapie {osoba} rozpoznaje rytuał rozpoczęcia zajęć (np. muzykę, powitanie) i reaguje na niego; czynności przygotowawcze wykonuje dorosły.'
      ]),
      sub('w6-sprzet', 'Sprzęt, porządek i higiena po zajęciach', ['w6.3', 'w6.4'], [
        '{osoba} korzysta ze sprzętu zgodnie z przeznaczeniem, odkłada go na ustalone miejsce, dba o porządek i samodzielnie wykonuje czynności higieniczne po zajęciach.',
        '{osoba} używa sprzętu właściwie i odkłada go po przypomnieniu; czynności higieniczne po zajęciach wykonuje z niewielką pomocą.',
        '{osoba} wybiera i odkłada przybory oraz wykonuje czynności higieniczne przy częstej pomocy i podpowiedziach dorosłego.',
        '{osoba} odkłada przybory i wykonuje czynności higieniczne wspólnie z dorosłym, który prowadzi kolejne kroki.',
        'Na obecnym etapie {osoba} nie porządkuje jeszcze sprzętu; obserwuje sprzątanie i reaguje na zakończenie zajęć.'
      ])
    ]),
    cat('w7', 'Zdrowie, bezpieczeństwo i samorzecznictwo', [
      sub('w7-bezpieczenstwo', 'Sygnały bezpieczeństwa i bezpieczne zachowanie', ['w7.1', 'w7.2', 'w7.3'], [
        '{osoba} natychmiast reaguje na sygnał „STOP” i inne ustalone sygnały, pozostaje w wyznaczonej przestrzeni, zachowuje bezpieczny dystans i korzysta ze sprzętu bezpiecznie.',
        '{osoba} reaguje na sygnały bezpieczeństwa i przestrzega zasad korzystania ze sprzętu; w sytuacjach ekscytacji potrzebuje krótkiego przypomnienia.',
        '{osoba} reaguje na sygnał „STOP” po powtórzeniu lub geście dorosłego; bezpieczne korzystanie ze sprzętu i pozostawanie w wyznaczonym miejscu wymagają częstego nadzoru.',
        '{osoba} zatrzymuje się i korzysta ze sprzętu bezpiecznie tylko przy stałej obecności i fizycznym wsparciu dorosłego.',
        'Na obecnym etapie {osoba} nie rozpoznaje jeszcze sygnałów bezpieczeństwa; bezpieczeństwo podczas zajęć zapewnia stała obecność dorosłego.'
      ]),
      sub('w7-organizm', 'Reagowanie na sygnały organizmu i granice', ['w7.4', 'w7.5'], [
        '{osoba} rozpoznaje zmęczenie, ból i dyskomfort, sam[|a] ogranicza wysiłek, korzysta z odpoczynku lub pomocy oraz wyraźnie sygnalizuje zgodę albo brak zgody na dotyk i pomoc fizyczną.',
        '{osoba} reaguje na zmęczenie, gdy nauczyciel zapyta o samopoczucie; zgodę na pomoc fizyczną wyraża po pytaniu dorosłego.',
        '{osoba} korzysta z odpoczynku, gdy dorosły zauważy oznaki zmęczenia i zaproponuje przerwę; zgodę lub brak zgody na dotyk sygnalizuje, gdy dorosły zapyta i poczeka na odpowiedź.',
        '{osoba} reaguje na dotyk zachowaniem, które dorosły odczytuje i uwzględnia; o wysiłku i odpoczynku decyduje dorosły, obserwując oddech, kolor skóry i zachowanie.',
        'Na obecnym etapie {osoba} nie sygnalizuje jeszcze zmęczenia ani granic; dorośli odczytują je z zachowania i stale kontrolują intensywność wysiłku.'
      ])
    ])
  ];

  // Zalecenia według obszaru – dobierane, gdy średnia w obszarze < 4 (pierwsze zawsze, drugie przy średniej < 3)
  const RECOMMENDATIONS = {
    w1: [
      'Planowanie krótkich, atrakcyjnych zadań ruchowych z wyraźnym początkiem i końcem; stopniowe wydłużanie czasu udziału.',
      'Wykorzystywanie zainteresowań ucznia (ulubione przybory, muzyka) jako zachęty do włączania się w aktywność.',
      'Dawanie możliwości wyboru aktywności spośród dwóch znanych propozycji, by wzmacniać inicjatywę.'
    ],
    w2: [
      'Kontynuacja ćwiczeń świadomości ciała, równowagi i koordynacji z asekuracją i stopniowym zwiększaniem trudności.',
      'Stosowanie przyborów dostosowanych (większe, lżejsze, miękkie piłki, niższe przeszkody) i krótkich dystansów.',
      'Codzienne ćwiczenia kształtujące postawę i wytrzymałość, z dawkowaniem wysiłku zgodnie z zaleceniami lekarskimi.'
    ],
    w3: [
      'Ustalenie i konsekwentne stosowanie na zajęciach sposobu sygnalizowania przerwy, pomocy, bólu i odmowy (gest, symbol, karta, AAC).',
      'Wspieranie poleceń słownych gestem, pokazem lub obrazkiem i sprawdzanie ich zrozumienia.',
      'Stwarzanie sytuacji wyboru (przybór, ćwiczenie, partner) i oczekiwanie na odpowiedź ucznia.'
    ],
    w4: [
      'Ograniczanie nadmiaru bodźców (hałas, liczebność grupy), stała struktura zajęć i zapowiadanie zmian.',
      'Wprowadzanie krótkich ćwiczeń oddechowych i wyciszających oraz stałego miejsca odpoczynku w sali.',
      'Stosowanie wyraźnych, stałych sygnałów rozpoczęcia, przerwy i zakończenia ćwiczenia.'
    ],
    w5: [
      'Ćwiczenia w parach i małych grupach z jasno określonymi rolami, ze stopniowym zwiększaniem udziału rówieśników.',
      'Uczenie reguł zabaw i zasad fair play przez pokaz, powtarzanie i pozytywne wzmocnienia.',
      'Przygotowanie ucznia do sytuacji przegranej i oczekiwania na kolej (zapowiedź, wspólne omówienie).'
    ],
    w6: [
      'Stosowanie stałej rutyny rozpoczęcia i zakończenia zajęć, wspartej planem obrazkowym.',
      'Ćwiczenie samodzielności przy zmianie stroju i obuwia ze stopniowym wycofywaniem pomocy; we współpracy z rodzicami – wygodny strój i obuwie na rzepy.',
      'Włączanie ucznia w przygotowanie i porządkowanie sprzętu oraz czynności higieniczne po zajęciach.'
    ],
    w7: [
      'Ćwiczenie reagowania na sygnał „STOP” w zabawach i utrwalanie zasad bezpiecznego korzystania ze sprzętu.',
      'Uczenie rozpoznawania i sygnalizowania zmęczenia oraz korzystania z odpoczynku; bieżąca kontrola intensywności wysiłku.',
      'Każdorazowe pytanie o zgodę na pomoc fizyczną i dotyk oraz respektowanie odmowy.'
    ]
  };

  const GENERAL_RECOMMENDATIONS = [
    'Współpraca nauczyciela wychowania fizycznego z wychowawcą, specjalistami (fizjoterapeutą) i rodzicami, z jednolitym sposobem wspierania ucznia.',
    'Kolejna obserwacja z wykorzystaniem kwestionariusza w następnym okresie i porównanie wyników z obecnymi.'
  ];

  return { LIBRARY, RECOMMENDATIONS, GENERAL_RECOMMENDATIONS, LEVEL_LABELS: LABELS };
});
