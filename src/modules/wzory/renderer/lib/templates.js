'use strict';
// Biblioteka wzorów Djina: dokumenty, które szkoła przygotowuje przy kształceniu specjalnym
// i pomocy psychologiczno-pedagogicznej. Układ na podstawie przepisów i przykładowych dokumentów
// publikowanych przez MEN, ORE i kuratoria oświaty. Przepisy nie narzucają obowiązkowych wzorów –
// szkoła może je dowolnie zmieniać.
//
// Treść sekcji: "## podtytuł", "- punkt", "| tabela |", **pogrubienie**; znaczniki {{KLUCZ}} wypełnia
// Djin lokalnie (dane ucznia – IPET.privacy.valuesFor, pozostałe – pola formularza).
// Sekcja z `ai` może zostać napisana z dokumentu źródłowego (moduł „Z dokumentu źródłowego”).
(function (root, factory) {
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else root.WZORY = Object.assign(root.WZORY || {}, { templates: m });
})(typeof self !== 'undefined' ? self : this, function () {
  const ROZP_WARUNKI = 'rozporządzenie Ministra Edukacji Narodowej z dnia 9 sierpnia 2017 r. w sprawie warunków organizowania kształcenia, wychowania i opieki dla dzieci i młodzieży niepełnosprawnych, niedostosowanych społecznie i zagrożonych niedostosowaniem społecznym';
  const ROZP_PPP = 'rozporządzenie Ministra Edukacji Narodowej z dnia 9 sierpnia 2017 r. w sprawie zasad organizacji i udzielania pomocy psychologiczno-pedagogicznej w publicznych przedszkolach, szkołach i placówkach';
  const ORIGIN = 'Układ wzorowany na przykładowych dokumentach publikowanych przez kuratoria oświaty i ORE. Przepisy nie narzucają obowiązkowego wzoru – dostosuj go do zasad swojej szkoły.';

  const CATEGORIES = [
    { id: 'zespol', title: 'Zespół i rodzice', hint: 'Spotkania zespołu, zawiadomienia, protokoły, kopie dokumentów' },
    { id: 'ppp', title: 'Pomoc psychologiczno-pedagogiczna', hint: 'Formy pomocy, informacje dla rodziców' },
    { id: 'ocena', title: 'Ocena i dostosowania', hint: 'Efektywność pomocy, dostosowania wymagań' },
    { id: 'poradnia', title: 'Współpraca z poradnią', hint: 'Informacja o funkcjonowaniu ucznia dla PPP' }
  ];

  const CELE = [
    'opracowanie wielospecjalistycznej oceny poziomu funkcjonowania ucznia (WOPFU) i indywidualnego programu edukacyjno-terapeutycznego (IPET)',
    'okresowa wielospecjalistyczna ocena poziomu funkcjonowania ucznia i ocena efektywności IPET',
    'modyfikacja indywidualnego programu edukacyjno-terapeutycznego',
    'ustalenie form, sposobów i okresu udzielania pomocy psychologiczno-pedagogicznej'
  ];

  const MIEJSCE_DATA = '{{MIEJSCOWOSC}}, dnia {{DATA}}';
  const SZKOLA_HEAD = '**{{SZKOLA}}**';

  const TEMPLATES = [
    {
      id: 'zawiadomienie_zespol', category: 'zespol', icon: 'mail', color: 'var(--indigo)',
      title: 'Zawiadomienie rodziców o spotkaniu zespołu', short: 'Zawiadomienie o spotkaniu',
      desc: 'Termin i cel spotkania zespołu nauczycieli i specjalistów – z informacją o prawie udziału rodziców.',
      basis: `Dyrektor zawiadamia rodziców o terminie każdego spotkania zespołu i możliwości uczestniczenia w nim – ${ROZP_WARUNKI}.`,
      fields: [
        { key: 'TERMIN', label: 'Data spotkania', type: 'date' },
        { key: 'GODZINA', label: 'Godzina', type: 'time', value: '14:00' },
        { key: 'MIEJSCE', label: 'Miejsce (sala)', type: 'text', placeholder: 'np. gabinet pedagoga (sala 12)' },
        { key: 'CEL', label: 'Cel spotkania', type: 'select', options: CELE },
        { key: 'PRZEWODNICZACY', label: 'Koordynator zespołu', type: 'text', placeholder: 'imię i nazwisko' }
      ],
      sections: [
        { key: 'naglowek', content: `${MIEJSCE_DATA}\n${SZKOLA_HEAD}\n\nSzanowni Państwo\n**{{RODZICE}}**\nrodzice / opiekunowie prawni ucznia **{{UCZEN}}**, klasa {{KLASA}}` },
        { key: 'tresc', title: 'Zawiadomienie', content: 'Uprzejmie zawiadamiam, że w dniu **{{TERMIN}}** o godz. **{{GODZINA}}** odbędzie się spotkanie zespołu nauczycieli, wychowawców grup wychowawczych i specjalistów prowadzących zajęcia z Państwa dzieckiem. Miejsce spotkania: {{MIEJSCE}}. Spotkanie prowadzi koordynator zespołu – {{PRZEWODNICZACY}}.\n\nCel spotkania: {{CEL}}.\n\nMają Państwo prawo uczestniczyć w spotkaniu zespołu, a także w opracowaniu i modyfikacji programu oraz w dokonywaniu wielospecjalistycznych ocen. Na Państwa wniosek w spotkaniu może uczestniczyć także inna osoba, w szczególności lekarz, psycholog, pedagog, logopeda lub inny specjalista.\n\nW razie braku możliwości przybycia w wyznaczonym terminie prosimy o kontakt w celu ustalenia innego terminu.' },
        { key: 'podpis', content: 'Z poważaniem\n\n…………………………………………\n{{DYREKTOR}}, dyrektor szkoły\n\n## Potwierdzenie otrzymania zawiadomienia\nOtrzymałam/otrzymałem zawiadomienie o terminie spotkania zespołu.\n\nData i czytelny podpis rodzica/opiekuna: ……………………………………………' }
      ]
    },
    {
      id: 'protokol_zespol', category: 'zespol', icon: 'list', color: 'var(--text-3)',
      title: 'Protokół ze spotkania zespołu', short: 'Protokół zespołu',
      desc: 'Obecni, porządek spotkania, ustalenia i zadania – z miejscem na podpisy.',
      basis: `Spotkania zespołu odbywają się w miarę potrzeb, nie rzadziej niż dwa razy w roku szkolnym – ${ROZP_WARUNKI}.`,
      fields: [
        { key: 'TERMIN', label: 'Data spotkania', type: 'date' },
        { key: 'PRZEWODNICZACY', label: 'Koordynator zespołu', type: 'text' },
        { key: 'OBECNI', label: 'Obecni (każda osoba w nowym wierszu: imię i nazwisko; funkcja)', type: 'rows', cols: ['Imię i nazwisko', 'Funkcja', 'Podpis'], placeholder: 'Anna Nowak; wychowawca\nJan Kowal; psycholog' },
        { key: 'PORZADEK', label: 'Porządek spotkania', type: 'textarea', value: '- Omówienie funkcjonowania ucznia na podstawie obserwacji i diagnoz\n- Wielospecjalistyczna ocena poziomu funkcjonowania ucznia\n- Ocena efektywności dotychczasowej pomocy\n- Ustalenia do IPET\n- Sprawy różne' },
        { key: 'USTALENIA', label: 'Ustalenia i wnioski', type: 'textarea', ai: true, placeholder: 'Co ustalono, kto odpowiada, do kiedy' }
      ],
      sections: [
        { key: 'metryczka', title: 'Dane', content: `${SZKOLA_HEAD}\nProtokół ze spotkania zespołu dla ucznia: **{{UCZEN}}**, klasa {{KLASA}}\nOrzeczenie nr {{NR_ORZECZENIA}} z dnia {{DATA_ORZECZENIA}}\nData spotkania: {{TERMIN}} · Koordynator: {{PRZEWODNICZACY}}\nObecność rodzica/opiekuna: tak / nie` },
        { key: 'obecni', title: 'Obecni', content: '{{OBECNI}}' },
        { key: 'porzadek', title: 'Porządek spotkania', content: '{{PORZADEK}}' },
        { key: 'ustalenia', title: 'Przebieg, ustalenia i wnioski', content: '{{USTALENIA}}', ai: 'Streszczenie ustaleń zespołu: wnioski z oceny funkcjonowania, decyzje dotyczące form pomocy, zadania z osobami odpowiedzialnymi i terminami (jeśli wynikają z materiału).' },
        { key: 'podpis', content: 'Protokołował(a): ……………………………………    Koordynator zespołu: ……………………………………' }
      ]
    },
    {
      id: 'kopia_potwierdzenie', category: 'zespol', icon: 'doc', color: 'var(--green)',
      title: 'Potwierdzenie odbioru kopii WOPFU / IPET', short: 'Odbiór kopii',
      desc: 'Rodzice otrzymują kopię wielospecjalistycznej oceny i programu – z datą i podpisem.',
      basis: `Rodzice otrzymują kopię wielospecjalistycznej oceny poziomu funkcjonowania ucznia i kopię IPET – ${ROZP_WARUNKI}.`,
      fields: [
        { key: 'DOKUMENTY', label: 'Przekazane dokumenty', type: 'select', options: ['kopię wielospecjalistycznej oceny poziomu funkcjonowania ucznia (WOPFU) oraz kopię indywidualnego programu edukacyjno-terapeutycznego (IPET)', 'kopię wielospecjalistycznej oceny poziomu funkcjonowania ucznia (WOPFU)', 'kopię indywidualnego programu edukacyjno-terapeutycznego (IPET)', 'kopię zmodyfikowanego indywidualnego programu edukacyjno-terapeutycznego (IPET)'] },
        { key: 'Z_DNIA', label: 'Dokument z dnia', type: 'date' }
      ],
      sections: [
        { key: 'naglowek', content: `${MIEJSCE_DATA}\n${SZKOLA_HEAD}` },
        { key: 'tresc', title: 'Potwierdzenie odbioru', content: 'Potwierdzam odbiór {{DOKUMENTY}} z dnia {{Z_DNIA}}, opracowanych dla ucznia **{{UCZEN}}**, ur. {{DATA_URODZENIA}}, klasa {{KLASA}}, rok szkolny {{ROK_SZKOLNY}}.' },
        { key: 'podpis', content: 'Data odbioru: ……………………    Czytelny podpis rodzica/opiekuna prawnego: ……………………………………\n\nPrzekazał(a): ……………………………………' }
      ]
    },
    {
      id: 'wniosek_specjalista', category: 'zespol', icon: 'people', color: 'var(--purple)',
      title: 'Wniosek rodzica o udział specjalisty w spotkaniu zespołu', short: 'Udział specjalisty',
      desc: 'Rodzic prosi o udział w spotkaniu zespołu innej osoby – lekarza, psychologa, terapeuty.',
      basis: `Na wniosek rodzica w spotkaniu zespołu mogą uczestniczyć inne osoby, w szczególności lekarz, psycholog, pedagog, logopeda lub inny specjalista – ${ROZP_WARUNKI}.`,
      fields: [
        { key: 'OSOBA', label: 'Kogo rodzic zaprasza (imię, nazwisko, funkcja)', type: 'text' },
        { key: 'TERMIN', label: 'Spotkanie w dniu', type: 'date' }
      ],
      sections: [
        { key: 'naglowek', content: `${MIEJSCE_DATA}\n\n{{RODZICE}}\n(rodzice / opiekunowie prawni)\n\nDyrektor\n${SZKOLA_HEAD}` },
        { key: 'tresc', title: 'Wniosek', content: 'Zwracam się z prośbą o umożliwienie udziału w spotkaniu zespołu dotyczącym mojego dziecka **{{UCZEN}}**, klasa {{KLASA}}, zaplanowanym na dzień {{TERMIN}}, następującej osoby: **{{OSOBA}}**.' },
        { key: 'podpis', content: '……………………………………\nczytelny podpis rodzica/opiekuna' }
      ]
    },
    {
      id: 'informacja_formy', category: 'ppp', icon: 'bell', color: 'var(--orange)',
      title: 'Informacja dla rodziców o formach pomocy psychologiczno-pedagogicznej', short: 'Formy pomocy – informacja',
      desc: 'Ustalone formy, okres i wymiar godzin pomocy – tabela do przekazania rodzicom.',
      basis: `Dyrektor niezwłocznie informuje pisemnie rodziców o ustalonych formach, okresie udzielania pomocy i wymiarze godzin – ${ROZP_PPP}. Uczniowi z orzeczeniem formy pomocy ustala się w IPET.`,
      fields: [
        { key: 'FORMY', label: 'Formy pomocy (każda w nowym wierszu: forma; okres; wymiar godzin; prowadzący)', type: 'rows', cols: ['Forma pomocy', 'Okres', 'Wymiar godzin', 'Prowadzący'], placeholder: 'zajęcia rewalidacyjne; od 1.09 do 26.06; …… godz. tygodniowo; pedagog specjalny\nzajęcia logopedyczne; cały rok szkolny; …… godz. tygodniowo; logopeda' }
      ],
      sections: [
        { key: 'naglowek', content: `${MIEJSCE_DATA}\n${SZKOLA_HEAD}\n\nSzanowni Państwo\n**{{RODZICE}}**` },
        { key: 'tresc', title: 'Informacja o ustalonych formach pomocy', content: 'Informuję, że dla ucznia **{{UCZEN}}**, klasa {{KLASA}}, w roku szkolnym {{ROK_SZKOLNY}} ustalono następujące formy, okres udzielania i wymiar godzin pomocy psychologiczno-pedagogicznej:\n\n{{FORMY}}\n\nWymiar godzin zajęć wynika z arkusza organizacji szkoły. Pomoc jest dobrowolna i nieodpłatna. W razie pytań prosimy o kontakt z wychowawcą lub pedagogiem.' },
        { key: 'podpis', content: '……………………………………\n{{DYREKTOR}}, dyrektor szkoły\n\nOtrzymałam/otrzymałem: ……………………………… (data, podpis rodzica)' }
      ]
    },
    {
      id: 'notatka_rodzic', category: 'ppp', icon: 'edit', color: 'var(--teal)',
      title: 'Notatka ze spotkania z rodzicem', short: 'Notatka – rodzic',
      desc: 'Krótki zapis rozmowy: temat, ustalenia, kolejne kroki.',
      basis: 'Dokumentacja współpracy z rodzicami – zgodnie ze statutem i zasadami prowadzenia dokumentacji w szkole.',
      fields: [
        { key: 'TERMIN', label: 'Data spotkania', type: 'date' },
        { key: 'UCZESTNICY', label: 'Uczestnicy', type: 'text', placeholder: 'np. matka ucznia, wychowawca, pedagog' },
        { key: 'TEMAT', label: 'Temat', type: 'text' },
        { key: 'USTALENIA', label: 'Przebieg i ustalenia', type: 'textarea', ai: true }
      ],
      sections: [
        { key: 'metryczka', content: `${SZKOLA_HEAD}\nUczeń: **{{UCZEN}}**, klasa {{KLASA}}\nData spotkania: {{TERMIN}} · Uczestnicy: {{UCZESTNICY}}\nTemat: {{TEMAT}}` },
        { key: 'ustalenia', title: 'Przebieg i ustalenia', content: '{{USTALENIA}}', ai: 'Rzeczowa notatka: zgłoszone sprawy, przekazane informacje, ustalenia i dalsze kroki (bez ocen osobistych).' },
        { key: 'podpis', content: 'Sporządził(a): ……………………………………    Podpis rodzica: ……………………………………' }
      ]
    },
    {
      id: 'ocena_efektywnosci', category: 'ocena', icon: 'check', color: 'var(--green)',
      title: 'Ocena efektywności pomocy udzielanej uczniowi', short: 'Ocena efektywności',
      desc: 'Czy zajęcia przynoszą efekty? Wnioski i zalecenia do modyfikacji IPET.',
      basis: `Zespół dokonuje oceny efektywności pomocy udzielanej uczniowi i w miarę potrzeb modyfikuje program – ${ROZP_WARUNKI}.`,
      fields: [
        { key: 'OKRES_OCENY', label: 'Okres, którego dotyczy ocena', type: 'text', placeholder: 'np. I półrocze roku szkolnego 2026/2027' },
        { key: 'ZAJECIA', label: 'Formy pomocy i efekty (każda w nowym wierszu: forma; efekty; ocena: wysoka / zadowalająca / niska)', type: 'rows', cols: ['Forma pomocy', 'Osiągnięte efekty', 'Efektywność'] }
      ],
      sections: [
        { key: 'metryczka', title: 'Dane ucznia', content: `${SZKOLA_HEAD}\nUczeń: **{{UCZEN}}**, klasa {{KLASA}}, rok szkolny {{ROK_SZKOLNY}}\nOrzeczenie nr {{NR_ORZECZENIA}} z dnia {{DATA_ORZECZENIA}} · Okres oceny: {{OKRES_OCENY}}` },
        { key: 'formy', title: '1. Formy pomocy i ich efekty', content: '{{ZAJECIA}}' },
        { key: 'postepy', title: '2. Postępy ucznia', content: '……', ai: 'Postępy ucznia w obszarach funkcjonowania (komunikacja, samodzielność, funkcjonowanie społeczne, poznawcze, emocjonalne, ruchowe) – tylko to, co wynika z materiału.' },
        { key: 'trudnosci', title: '3. Utrzymujące się trudności i bariery', content: '……', ai: 'Trudności i bariery, które się utrzymują, oraz czynniki utrudniające postępy.' },
        { key: 'wnioski', title: '4. Wnioski i zalecenia do modyfikacji IPET', content: '……', ai: 'Wnioski: które formy kontynuować, zmienić lub zakończyć; propozycje celów i metod do IPET; wskazówki dla rodziców.' },
        { key: 'podpis', content: 'Podpisy członków zespołu: ……………………………………………………………' }
      ]
    },
    {
      id: 'dostosowania', category: 'ocena', icon: 'wand', color: 'var(--purple)',
      title: 'Dostosowanie wymagań edukacyjnych i warunków nauki', short: 'Dostosowania',
      desc: 'Organizacja pracy, metody, sposoby sprawdzania i oceniania – dla nauczycieli uczących.',
      basis: 'Nauczyciel dostosowuje wymagania edukacyjne do indywidualnych potrzeb ucznia na podstawie orzeczenia i IPET – rozporządzenie w sprawie oceniania i ustawa o systemie oświaty (art. 44c).',
      fields: [
        { key: 'PRZEDMIOT', label: 'Przedmiot / zajęcia', type: 'text', placeholder: 'np. wszystkie zajęcia edukacyjne' }
      ],
      sections: [
        { key: 'metryczka', title: 'Dane ucznia', content: `${SZKOLA_HEAD}\nUczeń: **{{UCZEN}}**, klasa {{KLASA}}, rok szkolny {{ROK_SZKOLNY}}\nNa podstawie orzeczenia nr {{NR_ORZECZENIA}} z dnia {{DATA_ORZECZENIA}} ({{PORADNIA}}) · Zajęcia: {{PRZEDMIOT}}` },
        { key: 'organizacja', title: '1. Organizacja pracy na zajęciach', content: '- miejsce w pobliżu nauczyciela, z ograniczeniem bodźców rozpraszających\n- stały, przewidywalny plan zajęć (także w formie wizualnej)\n- krótsze polecenia, podawane pojedynczo, z upewnieniem się, że zostały zrozumiane', ai: 'Dostosowania organizacji pracy wynikające z zaleceń i opisu funkcjonowania ucznia.' },
        { key: 'metody', title: '2. Metody i formy pracy', content: '- konkretne przykłady, pomoce wizualne i manipulacyjne\n- dzielenie zadań na etapy, więcej czasu na wykonanie\n- częste powtarzanie i utrwalanie, wzmocnienia pozytywne', ai: 'Metody i formy pracy dopasowane do potrzeb ucznia (z zaleceń poradni i dokumentu).' },
        { key: 'sprawdzanie', title: '3. Sposoby sprawdzania wiadomości i umiejętności', content: '- krótsze sprawdziany, mniej zadań, większa czcionka\n- możliwość odpowiedzi ustnej zamiast pisemnej (lub odwrotnie)\n- wydłużony czas pracy', ai: 'Sposoby sprawdzania wiedzy i umiejętności dostosowane do ucznia.' },
        { key: 'ocenianie', title: '4. Kryteria oceniania', content: '- docenianie wysiłku, zaangażowania i postępów\n- ocenianie treści wypowiedzi, nie formy (np. przy trudnościach grafomotorycznych)', ai: 'Zasady oceniania uwzględniające możliwości ucznia.' },
        { key: 'podpis', content: 'Zapoznałam/zapoznałem się (nauczyciele uczący): ……………………………………………………' }
      ]
    },
    {
      id: 'informacja_ppp', category: 'poradnia', icon: 'school', color: 'var(--accent)',
      title: 'Informacja o funkcjonowaniu ucznia dla poradni psychologiczno-pedagogicznej', short: 'Informacja dla PPP',
      desc: 'Opis funkcjonowania w szkole do wniosku o wydanie (kolejnego) orzeczenia lub opinii.',
      basis: 'Do wniosku o wydanie orzeczenia dołącza się m.in. informacje i dokumenty szkoły o funkcjonowaniu ucznia; przy kolejnym orzeczeniu na następny etap edukacyjny – także WOPFU i IPET (procedura obowiązująca od 13.04.2026).',
      fields: [
        { key: 'CEL_WNIOSKU', label: 'Cel', type: 'select', options: ['wniosek o wydanie orzeczenia o potrzebie kształcenia specjalnego', 'wniosek o wydanie kolejnego orzeczenia (następny etap edukacyjny)', 'wniosek o wydanie opinii', 'diagnoza w poradni'] }
      ],
      sections: [
        { key: 'metryczka', title: 'Dane ucznia', content: `${SZKOLA_HEAD}\nUczeń: **{{UCZEN}}**, ur. {{DATA_URODZENIA}}, klasa {{KLASA}}, rok szkolny {{ROK_SZKOLNY}}\nCel: {{CEL_WNIOSKU}}` },
        { key: 'funkcjonowanie', title: '1. Funkcjonowanie ucznia w szkole', content: '……', ai: 'Opis funkcjonowania w szkole: komunikacja, funkcjonowanie poznawcze, emocjonalno-społeczne, samodzielność, motoryka, zachowanie – rzeczowo, na podstawie materiału.' },
        { key: 'mocne', title: '2. Mocne strony, zainteresowania i uzdolnienia', content: '……', ai: 'Mocne strony, zainteresowania, uzdolnienia i to, co motywuje ucznia.' },
        { key: 'trudnosci', title: '3. Trudności i bariery', content: '……', ai: 'Trudności i bariery w funkcjonowaniu i uczestnictwie w życiu szkoły.' },
        { key: 'pomoc', title: '4. Udzielana pomoc i jej efekty', content: '……', ai: 'Formy pomocy udzielane dotychczas (zajęcia, dostosowania) i ich efekty.' },
        { key: 'podpis', content: 'Sporządził(a): ……………………………………    Dyrektor: {{DYREKTOR}} ……………………………………' }
      ]
    }
  ];

  // Dokumenty z Asystenta IPET, które Djin może przygotować z dokumentu źródłowego
  const IPET_TARGETS = ['wopfu', 'ipet', 'ocena_icf', 'ocena_efekt', 'zalecenia_dom'];

  function byId(id) { return TEMPLATES.find((t) => t.id === id) || null; }

  // Wiersze „a; b; c” → tabela w formacie dokumentu
  function rowsToTable(text, cols) {
    const rows = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean).map((l) => l.split(/\s*;\s*/));
    if (!rows.length) return '';
    const n = Math.max(cols.length, ...rows.map((r) => r.length));
    const head = Array.from({ length: n }, (_, i) => cols[i] || '');
    const line = (r) => '| ' + Array.from({ length: n }, (_, i) => (r[i] || '').replace(/\|/g, '/')).join(' | ') + ' |';
    return [line(head), ...rows.map(line)].join('\n');
  }

  // Wartości pól formularza (tabele, daty) gotowe do wstawienia
  function fieldValues(t, values) {
    const out = {};
    for (const f of t.fields || []) {
      let v = values[f.key] != null ? values[f.key] : f.value || '';
      if (f.type === 'rows') v = rowsToTable(v, f.cols || []) || (f.cols ? rowsToTable(f.cols.map(() => '……').join(';'), f.cols) : '');
      if (f.type === 'date' && /^\d{4}-\d{2}-\d{2}$/.test(v)) { const [y, m, d] = v.split('-'); v = `${d}.${m}.${y}`; }
      out[f.key] = v;
    }
    return out;
  }

  // Wstawia wartości: najpierw pola formularza, potem dane ucznia i szkoły; brak wartości → „……”
  function fillText(text, vals) {
    return String(text || '').replace(/\{\{\s*([A-Z_]+)\s*\}\}/g, (m, k) => (vals[k] != null && String(vals[k]).trim() ? String(vals[k]) : '……'));
  }

  function build(t, values, studentVals) {
    const vals = { ...(studentVals || {}), ...fieldValues(t, values || {}) };
    return {
      title: t.title,
      sections: t.sections.map((s) => ({ key: s.key, title: s.title || '', content: fillText(s.content, vals) }))
    };
  }

  return { CATEGORIES, TEMPLATES, IPET_TARGETS, ORIGIN, byId, build, fillText, fieldValues, rowsToTable };
});
