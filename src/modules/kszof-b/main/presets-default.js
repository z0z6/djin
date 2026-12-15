'use strict';
// Domyślne szkoły (arkusze kwestionariusza pionu B). Wszystkie pola można zmienić w Ustawieniach → Szkoły.
//   version     – arkusz kwestionariusza (k13 | k48 | pdp)
//   refStyle    – jak opisy nazywają ucznia (klucz z ocena.REF_STYLES)
//   institution – nagłówek dokumentu (nazwa i adres szkoły, każda linia osobno); puste = dane z profilu
//   extraFields – dodatkowe rubryki danych ucznia drukowane w metryczce

const preset = (id, name, fullName, o) => ({
  id, name, fullName,
  institution: '', city: '', signature: '',
  version: 'k48', refStyle: 'imie', place: 'w szkole', extraFields: [],
  ...o
});

const PRESETS = [
  preset('k13', 'SP I–III', 'Szkoła Podstawowa Specjalna – klasy I–III', { version: 'k13' }),
  preset('k48', 'SP IV–VIII', 'Szkoła Podstawowa Specjalna – klasy IV–VIII', { version: 'k48' }),
  preset('pdp', 'SzPdP I–III', 'Szkoła Specjalna Przysposabiająca do Pracy – klasy I–III', { version: 'pdp' })
];

module.exports = { PRESETS, preset };
