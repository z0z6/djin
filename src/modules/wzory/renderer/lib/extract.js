'use strict';
// Wersja bez AI: Djin wybiera z dokumentu źródłowego zdania pasujące do sekcji nowego dokumentu
// (słowa kluczowe tematów). Nauczyciel sprawdza i uzupełnia – nic nie jest wysyłane poza komputer.
(function (root, factory) {
  const m = factory();
  if (typeof module === 'object' && module.exports) module.exports = m;
  else root.WZORY = Object.assign(root.WZORY || {}, { extract: m });
})(typeof self !== 'undefined' ? self : this, function () {
  const strip = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l');

  const THEMES = {
    mocne: ['mocne', 'mocna', 'mocnych', 'zainteres', 'lubi', 'chetnie', 'uzdolni', 'dobrze radzi', 'motyw', 'potrafi', 'samodzielnie wykonuje', 'pasj', 'sukces'],
    trudnosci: ['trudnos', 'problem', 'barier', 'ogranicz', 'nie potrafi', 'wymaga pomocy', 'zaburz', 'deficyt', 'obnizon', 'slab', 'nie radzi'],
    komunikacja: ['mow', 'komunik', 'wypowiedz', 'rozumie', 'aac', 'gest', 'slownik', 'artykul', 'jezyk', 'piktogram'],
    poznawcze: ['uwag', 'pamiec', 'koncentr', 'mysleni', 'czyta', 'pisz', 'licz', 'poznawcz', 'spostrzeg', 'tempo pracy'],
    spoleczne: ['rowiesn', 'grup', 'relacj', 'kontakt', 'emocj', 'zachowa', 'spoleczn', 'wspolprac', 'agresj', 'leku'],
    samodzielnosc: ['samodziel', 'samoobslug', 'ubiera', 'toalet', 'jedzen', 'higien', 'czynnosci dnia'],
    ruchowe: ['ruch', 'motor', 'sprawnos', 'chod', 'rownowag', 'grafomotor', 'koordynacj', 'fizyczn', 'manual'],
    pomoc: ['zajeci', 'terapi', 'rewalid', 'logoped', 'wsparci', 'pomoc', 'dostosow', 'specjalist', 'integracj sensor', 'psycholog'],
    zalecenia: ['zaleca', 'wskazan', 'nalezy', 'powin', 'kontynu', 'rekomend', 'warto', 'proponuj', 'zaleceni'],
    postepy: ['postep', 'popraw', 'nauczyl', 'opanowal', 'rozwin', 'lepiej', 'wzrost', 'osiagn', 'efekt'],
    organizacja: ['miejsc', 'plan dnia', 'polecen', 'przerw', 'czas', 'tempo', 'bodzc', 'organizacj'],
    ocenianie: ['ocen', 'sprawdzian', 'kartkow', 'odpowiedz', 'kryteri', 'wymagan'],
    rodzina: ['rodzic', 'dom', 'rodzin', 'matk', 'ojc', 'opiekun']
  };

  // Tematy sekcji na podstawie jej klucza, tytułu i opisu dla AI
  function themesFor(section) {
    const t = strip(`${section.key || ''} ${section.title || ''} ${section.ai || ''}`);
    const out = [];
    const add = (k) => { if (!out.includes(k)) out.push(k); };
    if (/mocn|zainteres|uzdolni|predyspoz/.test(t)) add('mocne');
    if (/trudnos|barier|przyczyn|niepowodz/.test(t)) add('trudnosci');
    if (/komunik|porozum|mow/.test(t)) add('komunikacja');
    if (/poznaw|ucz sie|nauk/.test(t)) add('poznawcze');
    if (/spoleczn|emocj|zachow|relacj/.test(t)) add('spoleczne');
    if (/samodziel|osobist/.test(t)) add('samodzielnosc');
    if (/ruch|motor|fizyczn/.test(t)) add('ruchowe');
    if (/pomoc|wsparci|zajec|form|metod|program|dzialan/.test(t)) add('pomoc');
    if (/wniosk|zalecen|wskazow|modyfik|ustalen/.test(t)) add('zalecenia');
    if (/postep|efekt|efektyw/.test(t)) add('postepy');
    if (/organizac|warunk/.test(t)) add('organizacja');
    if (/sprawdz|ocenian|kryteri/.test(t)) add('ocenianie');
    if (/rodzic|dom|rodzin/.test(t)) add('rodzina');
    if (/funkcjonow|obszar|poziom|potrzeb|icf|diagnoz/.test(t)) { add('komunikacja'); add('poznawcze'); add('spoleczne'); add('samodzielnosc'); add('ruchowe'); }
    if (!out.length) add('zalecenia');
    return out;
  }

  function sentences(text) {
    return String(text || '').replace(/\r/g, '').split(/\n+/).flatMap((l) => l.split(/(?<=[.!?])\s+(?=[A-ZŁŚŻŹĆŃÓĘĄ{])/u))
      .map((s) => s.replace(/^[-•*\d.)\s]+/, '').trim()).filter((s) => s.length >= 25 && s.length <= 420 && /[a-ząęółśżźćń]{3}/.test(s));
  }

  // sections: [{ key, title, ai }] → { key: treść }
  function draft(sourceText, sections, { max = 6 } = {}) {
    const all = sentences(sourceText);
    const used = new Set();
    const out = {};
    for (const s of sections) {
      const themes = themesFor(s);
      const scored = all.map((x, i) => {
        const n = strip(x);
        let score = 0;
        for (const th of themes) for (const w of THEMES[th]) if (n.includes(w)) score += 1;
        if (used.has(i)) score -= 0.5;
        // zalecenia trafiają do sekcji z zaleceniami, nie do opisu funkcjonowania
        if (!themes.includes('zalecenia') && /^(zaleca|nalezy|wskazane|warto|proponuj)/.test(n)) score -= 2;
        return { i, x, score };
      }).filter((r) => r.score >= 1).sort((a, b) => b.score - a.score || a.i - b.i).slice(0, max).sort((a, b) => a.i - b.i);
      scored.forEach((r) => used.add(r.i));
      out[s.key] = scored.length ? scored.map((r) => '- ' + r.x).join('\n') : '……';
    }
    return out;
  }

  return { draft, sentences, themesFor };
});
