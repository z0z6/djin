'use strict';
// Role w SOSW i kafelki. Rola wybrana na pierwszym ekranie decyduje, które kafelki widać na start;
// pozostałe włącza się w „Dostosuj kafelki”. `id` kafelka jest stałe i niepowtarzalne – po nim zapisuje się wybór.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.ROLE = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  // Kolory: biały napis na kafelku ma kontrast co najmniej 4,5:1 (test)
  const GROUPS = [
    { id: 'uczniowie', title: 'Uczniowie', acc: '#a8326e', acc2: '#bf4683' },
    { id: 'zespol', title: 'IPET, WOPFU i dokumenty zespołu', acc: '#5b3fd0', acc2: '#7456e4' },
    { id: 'kszof', title: 'Kwestionariusz KSzOF', acc: '#0a7268', acc2: '#0d8277', pion: true },
    { id: 'pisma', title: 'Inne pisma', acc: '#a9480f', acc2: '#bd5517' }
  ];

  // doc – ustalony druk z katalogu Asystenta IPET, ks – ustalony druk KSzOF. Oba pytają tylko o ucznia („Dla kogo?”).
  const doc = (id, title, icon, d, hint) => ({ id, group: 'zespol', module: 'ipet', title, icon, hint, doc: d, start: { action: 'new-scan', doc: d } });
  const ks = (id, title, icon, hint, docType, period, pion) => ({ id, group: 'kszof', title, icon, hint, pion, opinion: true, start: { action: 'new', docType, period } });
  const TILES = [
    { id: 'people', group: 'uczniowie', module: 'wzory', title: 'Dodaj uczniów', icon: 'userPlus', hint: 'Z orzeczeń, opinii, wykazów klas – skan, zdjęcie, Word', start: { action: 'people' } },
    { id: 'students', group: 'uczniowie', module: 'ipet', title: 'Moi uczniowie', icon: 'users', hint: 'Karty uczniów i wszystkie ich dokumenty', start: { action: 'students' } },
    { id: 'usun', group: 'uczniowie', screen: 'usuwanie', title: 'Usuń dane', icon: 'trash', hint: 'Wybrani uczniowie, dokumenty albo wszystko naraz', start: { action: 'usuwanie' } },

    doc('ipet', 'IPET', 'map', 'ipet', 'Indywidualny program edukacyjno-terapeutyczny'),
    doc('wopfu', 'WOPFU', 'compass', 'wopfu', 'Wielospecjalistyczna ocena poziomu funkcjonowania ucznia'),
    doc('wstepna', 'Ocena wstępna', 'eye', 'ocena_icf', 'Szkolna ocena funkcjonalna nowego ucznia – 9 obszarów ICF'),
    doc('oc-pedagog', 'Ocena pedagoga', 'heart', 'ocena_ped', 'Ocena funkcjonalna – pedagog specjalny, wychowawca'),
    doc('oc-psycholog', 'Ocena psychologa', 'mind', 'ocena_psych', 'Ocena funkcjonalna – psycholog'),
    doc('oc-logopeda', 'Ocena logopedy', 'speech', 'ocena_logo', 'Ocena funkcjonalna – logopeda'),
    doc('oc-fizjo', 'Ocena fizjoterapeuty', 'figure', 'ocena_fizjo', 'Ocena funkcjonalna – fizjoterapeuta'),
    doc('profil-si', 'Profil sensoryczny', 'waves', 'ocena_si', 'Obserwacja integracji sensorycznej'),
    doc('pr-rewalidacja', 'Program rewalidacji', 'target', 'program_rewal', 'Program zajęć rewalidacyjnych'),
    doc('pr-kes', 'Program umiejętności społecznych', 'users', 'program_kes', 'Zajęcia rozwijające umiejętności społeczne i komunikacyjne'),
    doc('pr-aac', 'Program AAC', 'speech', 'program_aac', 'Rozwijanie komunikacji wspomagającej i alternatywnej'),
    doc('dla-rodzicow', 'Wskazówki dla rodziców', 'home', 'zalecenia_dom', 'Do pracy z dzieckiem w domu'),
    doc('efektywnosc', 'Ocena efektywności', 'check', 'ocena_efekt', 'Ocena efektywności pomocy i modyfikacja IPET'),

    ks('ks-wopfu', 'Informacja do WOPFU', 'compass', 'Wkład nauczyciela do oceny zespołu i zalecenia do IPET', 'wopfu', 'okresowa (WOPFU)'),
    ks('ks-srodroczna', 'Ocena śródroczna', 'half', 'Opisowa ocena po pierwszym półroczu', 'ocena', 'śródroczna'),
    ks('ks-roczna', 'Ocena roczna', 'sun', 'Opisowa ocena na koniec roku szkolnego', 'ocena', 'roczna'),
    ks('ks-funkcjonalna', 'Ocena funkcjonalna', 'clipboard', 'Pełna szkolna ocena funkcjonalna z kwestionariusza', 'funkcjonalna', 'okresowa (WOPFU)', 'b'),
    { id: 'ks-oceny', group: 'kszof', title: 'Moje oceny', icon: 'folder', hint: 'Zaczęte i gotowe oceny z kwestionariusza', start: { action: 'list' } },
    { id: 'ks-druk', group: 'kszof', title: 'Pusty kwestionariusz', icon: 'sheet', hint: 'Arkusz do druku i wypełnienia ręcznie', start: { action: 'forms' } },

    { id: 'wzory', group: 'pisma', module: 'wzory', title: 'Wzory urzędowe', icon: 'books', hint: 'Zawiadomienia, protokoły, informacje dla rodziców i poradni', start: { action: 'library' } },
    { id: 'szablony', group: 'pisma', module: 'wzory', title: 'Moje szablony', icon: 'stamp', hint: 'Pisma, dla których szkoła nie ma ustalonego druku: szablon z Worda, skanu lub zdjęcia', start: { action: 'own' } },
    { id: 'zrodlo', group: 'pisma', module: 'wzory', title: 'Z dokumentu źródłowego', icon: 'flask', hint: 'Opinia PPP, poprzedni IPET, notatki → nowy dokument', start: { action: 'source' } },
    { id: 'komplet', group: 'pisma', module: 'wzory', title: 'Komplet dla kilku uczniów', icon: 'stack', hint: 'Kilka pism naraz, każdy uczeń w swoim folderze', desktop: true, start: { action: 'batch' } }
  ];

  const BASE = ['people', 'students', 'usun', 'ipet', 'wopfu', 'wzory', 'szablony', 'zrodlo'];
  const KS = ['ks-wopfu', 'ks-srodroczna', 'ks-roczna', 'ks-oceny', 'ks-druk'];
  const ROLES = [
    { id: 'wychowawca', name: 'Wychowawca', sub: 'nauczyciel pionu B', icon: 'users', color: '#5b3fd0', pion: 'b', tiles: [...BASE, 'wstepna', ...KS, 'komplet'] },
    { id: 'wf', name: 'Nauczyciel WF', sub: 'wychowanie fizyczne', icon: 'figure', color: '#0a7268', pion: 'wf', tiles: ['people', 'students', 'usun', ...KS, 'wzory', 'szablony'] },
    { id: 'pedagog', name: 'Pedagog specjalny', sub: 'rewalidacja', icon: 'heart', color: '#a8326e', tiles: [...BASE, 'oc-pedagog', 'pr-rewalidacja', 'pr-kes'] },
    { id: 'psycholog', name: 'Psycholog', sub: 'diagnoza i wsparcie', icon: 'mind', color: '#2c5fb8', tiles: [...BASE, 'oc-psycholog', 'pr-kes'] },
    { id: 'logopeda', name: 'Logopeda', sub: 'mowa i AAC', icon: 'speech', color: '#a9480f', tiles: [...BASE, 'oc-logopeda', 'pr-aac'] },
    { id: 'fizjo', name: 'Fizjoterapeuta', sub: 'rehabilitacja ruchowa', icon: 'waves', color: '#23703a', tiles: [...BASE, 'oc-fizjo', 'profil-si'] },
    { id: 'si', name: 'Terapeuta SI', sub: 'integracja sensoryczna', icon: 'sparkles', color: '#7a4bb0', tiles: [...BASE, 'profil-si'] },
    { id: 'koordynator', name: 'Koordynator zespołu', sub: 'wszystkie dokumenty', icon: 'grid', color: '#4a4166', tiles: TILES.map((t) => t.id) }
  ];

  const roleOf = (id) => ROLES.find((r) => r.id === id) || null;
  const tileOf = (id) => TILES.find((t) => t.id === id) || null;
  // pion KSzOF: ustalony przez rolę albo wybrany przełącznikiem
  const pionOf = (role, chosen) => (role && role.pion) || (chosen === 'wf' ? 'wf' : 'b');
  const available = (t, pion, android) => !(t.desktop && android) && !(t.pion && t.pion !== pion);
  function isOn(t, role, custom) { const v = (custom || {})[t.id]; return typeof v === 'boolean' ? v : !!role && role.tiles.includes(t.id); }

  return { GROUPS, TILES, ROLES, roleOf, tileOf, pionOf, available, isOn };
});
