'use strict';
// Testy bez Electrona: dane arkuszy WF, profil i postępy, dobór opisów, dokumenty (ocena, wyniki, WOPFU), prywatność, agent AI na atrapie modelu.
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const LIB = path.join(__dirname, '..', '..', '..', 'src', 'modules', 'kszof-b', 'renderer', 'lib');
const D = require(path.join(LIB, 'kszof-data.js'));
const S = require(path.join(LIB, 'score.js'));
const G = require(path.join(LIB, 'diagnostics.js'));
const B = require(path.join(LIB, 'bank.js'));
const O = require(path.join(LIB, 'ocena.js'));
const P = require(path.join(LIB, 'privacy.js'));
const T = require(path.join(LIB, 'prompts.js'));
const Q = require(path.join(LIB, 'questionnaire.js'));
const R = require(path.join(LIB, 'render.js'));

let passed = 0, failed = 0;
const tests = [];
const test = (name, fn) => tests.push([name, fn]);

const SETTINGS = { template: { font: 'Times New Roman', fontSize: 12, lineSpacing: 1.5, marginCm: 2.5, justify: true, firstLineIndent: true, numberSections: true, header: 'SOSW nr 1' }, profile: { city: 'Kraków', name: 'Anna Nowak', title: 'pedagog specjalny' }, presets: [] };
const textOf = (m) => m.blocks.map((b) => (b.kind === 'chart' ? [b.deltaLabel || '', ...b.rows.map((r) => `${r.label} ${r.display} ${r.delta || ''}`)].join('\n') : b.rows ? b.rows.flat().join(' ') : b.runs.map((r) => r.text).join(''))).join('\n');

// Uczennica obserwowana w dwóch terminach (IX 2026 i I 2027) – w styczniu o 1 poziom lepiej w obszarach I–III
function sample(version = 'k48', docType = 'funkcjonalna') {
  const op = O.emptyOcena('t1', { version, docType });
  Object.assign(op.person, { firstName: 'Zofia', lastName: 'Wiśniewska', gender: 'k', birthDate: '2014-03-15', pesel: '14231512345', address: 'ul. Lipowa 7, 30-001 Kraków' });
  op.terms[0].month = '2026-09';
  const t2 = O.addTerm(op, '2027-01', op.terms[0]);
  D.itemsFor(version).forEach((a, i) => a.items.forEach((x, j) => {
    const v = 1 + ((i + j) % 4);
    op.terms[0].answers[x.id] = v;
    t2.answers[x.id] = i < 3 ? Math.min(5, v + 1) : v;
  }));
  op.terms[0].barriers = ['kom', 'konc']; t2.barriers = ['kom'];
  t2.supports = ['model', 'plan']; t2.supportOther = 'podpowiedź wizualna';
  op.diagnosis.orzeczenie = ['ni-umiarkowany', 'autyzm'];
  op.envNote = 'Hałas w dużej sali nasila niepokój.';
  op.strengths = 'Chętnie śpiewa i rysuje, Zofia lubi zajęcia plastyczne.';
  op.notes = 'Wiśniewskiej pomaga plan obrazkowy.';
  return op;
}

test('dane: trzy arkusze pionu B, 8 obszarów z działami, unikalne id, liczba wskaźników', () => {
  assert.deepStrictEqual(D.VERSIONS.map((v) => v.id), ['k13', 'k48', 'pdp']);
  assert.strictEqual(D.AREAS.length, 8);
  assert.deepStrictEqual(D.AREAS.map((a) => a.roman), ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII']);
  const ids = D.allItems().map((x) => x.id);
  assert.strictEqual(new Set(ids).size, ids.length);
  for (const x of D.allItems()) assert.ok(x.v.length && x.v.every((v) => ['k13', 'k48', 'pdp'].includes(v)) && x.group, x.id);
  const count = (v) => D.itemsFor(v).reduce((s, a) => s + a.items.length, 0);
  assert.strictEqual(count('k13'), 119); assert.strictEqual(count('k48'), 138); assert.strictEqual(count('pdp'), 143);
  for (const v of D.VERSIONS) assert.ok(D.itemsFor(v.id).every((a) => a.items.length >= 2), v.id);
  // SzPdP = IV–VIII + przygotowanie do pracy; I–III ⊂ IV–VIII
  const of = (v) => new Set(D.itemsFor(v).flatMap((a) => a.items.map((x) => x.id)));
  const k13 = of('k13'), k48 = of('k48'), pdp = of('pdp');
  assert.ok([...k13].every((id) => k48.has(id)) && [...k48].every((id) => pdp.has(id)));
  assert.deepStrictEqual(D.SCALE.map((s) => s.value), [5, 4, 3, 2, 1]);
  const all = JSON.stringify(D);
  assert.ok(!/rozpoznajepodstawowe|Pisanie \/|`/.test(all), 'literówki z arkusza źródłowego');
  assert.strictEqual(D.allItems().filter((x) => /^Wyraża emocje w sposób akceptowany/.test(x.text)).length, 1, 'bez powtórzonego wskaźnika');
  // działy uporządkowane: „Pierwsza pomoc…” tylko z wskaźnikami o zagrożeniu
  const pp = D.allItems().filter((x) => x.group === 'Pierwsza pomoc i sytuacje zagrożenia');
  assert.ok(pp.length === 4 && pp.every((x) => /zagrożeni|alarmow|apteczk|ewakuacj/.test(x.text)), pp.map((x) => x.text).join(' | '));
});

test('bank zaleceń i generator: wszystkie obszary i wskaźniki mają frazy', () => {
  assert.deepStrictEqual(B.LIBRARY.map((c) => c.id), D.AREAS.map((a) => a.id));
  for (const a of D.AREAS) {
    assert.ok((B.RECOMMENDATIONS[a.id] || []).length >= 2, a.id);
    assert.ok(GEN.AREA[a.id] && GEN.AREA[a.id].gen, a.id);
  }
  for (const x of D.allItems()) assert.ok(GEN.ITEM[x.id] && GEN.ITEM[x.id][0] && GEN.ITEM[x.id][1], x.id);
  assert.deepStrictEqual(Object.keys(GEN.ITEM).filter((id) => !D.allItems().some((x) => x.id === id)), []);
  for (const b of D.BARRIERS) assert.ok(GEN.BARRIER[b.id], b.id);
  for (const b of D.SUPPORTS) assert.ok(GEN.SUPPORT[b.id], b.id);
});

test('profil: średnie 1–5, poziom wykonania, N nie liczy się', () => {
  assert.strictEqual(S.qualifierOf(5), 0); assert.strictEqual(S.qualifierOf(4.5), 0); assert.strictEqual(S.qualifierOf(4.49), 1);
  assert.strictEqual(S.qualifierOf(3), 2); assert.strictEqual(S.qualifierOf(2), 3); assert.strictEqual(S.qualifierOf(1.2), 4);
  const a = { 'o6.1': 5, 'o6.2': 3, 'o6.3': 'N' };
  const p = S.areaProfile('k13', a).find((x) => x.id === 'o6');
  assert.strictEqual(p.mean, 4); assert.strictEqual(p.answered, 2); assert.strictEqual(p.na, 1); assert.strictEqual(p.qualifierLabel, 'potrzebuje niewielkiej pomocy');
  assert.deepStrictEqual(p.strengths, ['o6.1']);
  assert.strictEqual(p.percent, 75);
  assert.strictEqual(S.completion('k13', a).filled, 3);
  assert.strictEqual(S.levelOf(0.4), 1); assert.strictEqual(S.levelOf(4.6), 5);
});

test('terminy: bieżący i porównawczy, postępy między terminami', () => {
  const op = sample();
  assert.strictEqual(op.terms.length, 2);
  assert.strictEqual(O.termLabel(O.currentTerm(op)), 'I 2027');
  assert.strictEqual(O.termLong(O.baselineTerm(op)), 'wrzesień 2026');
  const cmp = O.comparisonOf(op);
  assert.ok(cmp.areas.slice(0, 3).every((a) => a.trend === 'up'), 'obszary I–III w górę');
  assert.ok(cmp.areas.slice(3).every((a) => a.trend === 'same'));
  assert.ok(cmp.improved.length > 10 && !cmp.declined.length);
  const empty = O.addTerm(op, '2027-06');
  assert.strictEqual(O.termLabel(O.currentTerm(op)), 'I 2027', 'pusty termin nie jest terminem dokumentu');
  empty.answers['o1.1'] = 5;
  assert.strictEqual(O.termLabel(O.currentTerm(op)), 'VI 2027');
  op.terms = op.terms.filter((t) => t.id !== empty.id);
  op.docTerm = op.terms[0].id;
  assert.strictEqual(O.termLabel(O.currentTerm(op)), 'IX 2026');
  assert.strictEqual(O.comparisonOf(op), null, 'brak wcześniejszego terminu');
  // normalizacja: posortowane terminy, nieistniejący termin dokumentu
  op.terms.reverse(); op.docTerm = 'brak';
  O.normalize(op);
  assert.strictEqual(op.terms[0].month, '2026-09'); assert.strictEqual(op.docTerm, null);
  const txt = O.autoProgress(op);
  assert.ok(txt.startsWith('Porównanie obserwacji z września 2026 r. i stycznia 2027 r.: Zofia') && txt.includes('Zofia potrzebuje mniej pomocy w obszarach: porozumiewanie się, edukacja środowiskowa oraz edukacja społeczna'), txt);
});

test('personalizacja tekstów: płeć i sposób nazywania ucznia', () => {
  const op = sample();
  assert.strictEqual(O.autoPick(op, B.LIBRARY), 0, 'pion B nie ma banku gotowych opisów – opis powstaje w generatorze');
  assert.strictEqual(O.personalize('{osoba} jest [obecny|obecna] i sam[|a] pracuje.', op.person), 'Zofia jest obecna i sama pracuje.');
  assert.strictEqual(O.personalize('{osoba} jest [obecny|obecna] i sam[|a] pracuje.', { firstName: 'Jan', gender: 'm' }), 'Jan jest obecny i sam pracuje.');
});

test('wielkie litery: początek zdania tak, po skrótach nie', () => {
  assert.strictEqual(O.capitalizeSentences('ala biega. kot śpi, np. wybiera przybór, m.in. rzuca; z 2026 r. i dalej! pies szczeka.'), 'Ala biega. Kot śpi, np. wybiera przybór, m.in. rzuca; z 2026 r. i dalej! Pies szczeka.');
  assert.strictEqual(O.personalize('{osoba} proponuje ćwiczenie, np. wybiera przybór.', { firstName: 'Jan' }), 'Jan proponuje ćwiczenie, np. wybiera przybór.');
});

test('tekst obszaru: podmiot domyślny po powtórzonym imieniu', () => {
  const p = { firstName: 'Zofia', gender: 'k', refStyle: 'imie' };
  assert.strictEqual(O.dropRepeatedSubject('Zofia biega. Zofia skacze. Na obecnym etapie Zofia rzuca. Zofia łapie.', p), 'Zofia biega. Skacze. Na obecnym etapie Zofia rzuca. Zofia łapie.');
});

test('podsumowanie, postępy i wskazania bez AI', () => {
  const op = sample();
  const s = O.autoSummary(op);
  assert.ok(s.includes('w skali 1–5') && s.includes('widoczny jest postęp') && s.includes('plan dnia / aktywności (wizualny), pokaz i modelowanie oraz podpowiedź wizualna') && s.includes('Funkcjonowanie uczennicy'), s);
  const r = O.autoRecommendations(op).split('\n');
  assert.ok(r.length >= 4 && r.every((l) => l.startsWith('– ')));
  assert.ok(r.some((l) => l.includes('Dalsze stosowanie skutecznych form wsparcia')));
});

test('dokumenty: ocena opisowa, wyniki badania, informacja do WOPFU – DOCX i HTML', async () => {
  for (const dt of ['funkcjonalna', 'ocena', 'wyniki', 'wopfu']) {
    const op = sample('k48', dt);
    O.autoPick(op, B.LIBRARY);
    op.summary = 'Podsumowanie.'; op.recommendations = '– Wskazanie.'; op.progress = O.autoProgress(op); op.needs = 'Potrzeby.';
    const m = O.buildModel(op, B.LIBRARY, SETTINGS, dt === 'wyniki' ? { docType: 'wyniki' } : null);
    const text = textOf(m);
    assert.ok(text.includes(O.DOC_TYPES.find((d) => d.id === dt).title), dt);
    assert.ok(m.blocks.some((b) => b.kind === 'table'), dt + ' tabela');
    assert.ok(text.includes('Terminy obserwacji: IX 2026, I 2027'), dt + ' terminy');
    if (dt === 'ocena') { assert.ok(text.includes('Zmiana od IX 2026') && text.includes('Postępy') && text.includes('podpowiedź wizualna') && !text.includes('14231512345') && text.includes('ocena śródroczna')); }
    if (dt === 'funkcjonalna') assert.ok(text.includes('PESEL: 14231512345') && text.includes('Mocne strony, predyspozycje') && text.includes('Bariery i ograniczenia') && text.includes('Zalecenia do dalszej pracy') && !text.includes('ocena śródroczna'), text.slice(0, 600));
    if (dt === 'wopfu') assert.ok(text.includes('Indywidualne potrzeby rozwojowe') && text.includes('Zalecenia do indywidualnego programu'));
    if (dt === 'wyniki') {
      const t = m.blocks.filter((b) => b.kind === 'table');
      assert.strictEqual(t.length, 1 + 8 + 2, 'zestawienie + 8 obszarów + bariery + wsparcie');
      assert.deepStrictEqual(t[0].rows[0], ['Obszar (średnia 1–5)', 'IX 2026', 'I 2027', 'Zmiana']);
      assert.ok(t[0].rows[1][3].startsWith('+'), t[0].rows[1].join('|'));
      const barriers = t[9].rows;
      assert.deepStrictEqual(barriers.find((r) => r[0] === 'trudności z koncentracją uwagi'), ['trudności z koncentracją uwagi', 'x', '']);
      assert.ok(text.includes('Komunikacja wspomagająca i alternatywna (AAC)') && text.includes('Praca i dalsza droga'));
      // kolejność: tabela zestawienia zaraz po nagłówku i nocie, tabela obszaru I zaraz po jego nagłówku
      const hi = m.blocks.findIndex((x) => x.kind === 'heading' && x.runs[0].text.includes('Wyniki obserwacji'));
      assert.strictEqual(m.blocks[hi + 2].kind, 'table');
      const a1 = m.blocks.findIndex((x) => x.kind === 'subheading' && x.runs[0].text.startsWith('Obszar I –'));
      assert.strictEqual(m.blocks[a1 + 1].kind, 'table');
      assert.ok(m.blocks[a1 + 1].rows[1][0] === 'Reagowanie i intencja komunikacyjna' && m.blocks[a1 + 1].rows[2][0].startsWith('1. Reaguje na obecność'), m.blocks[a1 + 1].rows.slice(0, 3).join(' | '));
    }
    const buf = await R.renderDocx(m, { title: 'x' });
    assert.ok(buf.length > 4000 && buf[0] === 0x50);
    const html = R.renderHtml(m);
    assert.ok(html.includes('<table') && html.includes('Zofia Wiśniewska'));
  }
});

test('rodzaj dokumentu: domyślnie ocena funkcjonalna; „wyniki” i nieznany → ocena funkcjonalna', () => {
  assert.strictEqual(O.emptyOcena('n').docType, 'funkcjonalna');
  assert.deepStrictEqual(O.DOC_TYPES.map((d) => d.id), ['funkcjonalna', 'ocena', 'wopfu', 'wyniki']);
  assert.strictEqual(O.normalize(sample('k48', 'wyniki')).docType, 'funkcjonalna');
  assert.strictEqual(O.normalize(sample('k48', 'cos')).docType, 'funkcjonalna');
});

test('układ dokumentu: dane → wykres profilu → ocena opisowa → tabele wyników → wskazania; wyniki osobno', () => {
  const op = sample('k13', 'ocena');
  op.generated = { all: { text: GEN.generate(op), term: O.currentTerm(op).id } };
  op.recommendations = '– Wskazanie.';
  const m = O.buildModel(op, B.LIBRARY, SETTINGS);
  const idx = (pred) => m.blocks.findIndex(pred);
  const head = (t) => idx((b) => b.kind === 'heading' && b.runs[0].text.includes(t));
  const iName = idx((b) => b.kind === 'field' && b.runs[0].text.startsWith('Imię i nazwisko'));
  const iChart = idx((b) => b.kind === 'chart');
  const order = [iName, head('Profil wykonania – I 2027'), iChart, head('Ocena opisowa'), head('Wyniki obserwacji'), head('Wskazania do dalszej pracy'), head('Podstawa oceny')];
  const f = O.buildModel({ ...op, docType: 'funkcjonalna' }, B.LIBRARY, SETTINGS);
  const fh = (t) => f.blocks.findIndex((b) => b.kind === 'heading' && b.runs[0].text.includes(t));
  const ford = [f.blocks.findIndex((b) => b.kind === 'chart'), fh('Opis funkcjonowania'), fh('Wyniki obserwacji'), fh('Mocne strony'), fh('Zalecenia do dalszej pracy')];
  assert.ok(ford.every((x, k) => x >= 0 && (k === 0 || x > ford[k - 1])), 'ocena funkcjonalna: ' + ford.join(', '));
  assert.ok(order.every((x, k) => x >= 0 && (k === 0 || x > order[k - 1])), 'kolejność: ' + order.join(', '));
  const ch = m.blocks[iChart];
  assert.strictEqual(ch.rows.length, 9, '8 obszarów + ogółem');
  assert.ok(ch.rows[0].prev != null && ch.rows[0].delta.startsWith('+') && ch.deltaLabel === 'Zmiana od IX 2026');
  assert.ok(!textOf(m).includes('Data urodzenia'), 'bez daty urodzenia');
  const w = O.buildModel(op, B.LIBRARY, SETTINGS, { docType: 'wyniki' });
  assert.ok(textOf(w).includes('WYNIKI SZKOLNEJ OCENY FUNKCJONALNEJ') && !w.blocks.some((b) => b.kind === 'heading' && /Ocena opisowa|Opis funkcjonowania/.test(b.runs[0].text)));
  assert.ok(w.blocks.some((b) => b.kind === 'chart'));
  assert.strictEqual(O.fileBase(op, { docType: 'wyniki' }), `Wyniki KSzOF - Zofia Wiśniewska - ${op.date}`);
  // k13: bez wskaźników dla starszych uczniów
  assert.ok(!textOf(w).includes('Korzysta z kalkulatora') && !textOf(w).includes('Rozpoznaje zmiany związane z dojrzewaniem') && textOf(w).includes('Korzysta z toalety'));
});

test('pusty arkusz kwestionariusza: trzy arkusze z instrukcją', async () => {
  const m = Q.buildModel({ version: 'all', manual: true, settings: SETTINGS });
  const tables = m.blocks.filter((b) => b.kind === 'table');
  assert.strictEqual(tables.length, 3 * (1 + 8 + 2));
  assert.strictEqual(tables.filter((t) => t.rows[0].length === 1 + Q.TERM_COLS && t.rows[0][1] === '……/……').length, 3 * 10);
  const buf = await R.renderDocx(m);
  assert.ok(buf.length > 10000);
  assert.strictEqual(Q.fileBase('pdp'), 'KSzOF-B - arkusz SzPdP I–III');
  assert.ok(textOf(Q.buildModel({ version: 'k13' })).includes('PION B · SZKOŁA PODSTAWOWA · KLASY I–III'));
});

test('prywatność: materiał AI bez danych osobowych, strażnik wykrywa wycieki', async () => {
  const op = sample();
  op.sections.o1 = { items: {}, extra: 'Zofia Wiśniewska, PESEL 14231512345, mieszka przy ul. Lipowa 7.' };
  const material = O.aiMaterial(op, B.LIBRARY);
  const raw = JSON.stringify(material);
  assert.ok(!raw.includes('2014-03-15') && !raw.includes('Kraków'));
  assert.ok(material.postepy && material.postepy.porownanie === 'wrzesień 2026 → styczeń 2027');
  assert.deepStrictEqual(material.skuteczneFormyWsparcia, ['plan dnia / aktywności (wizualny)', 'pokaz i modelowanie', 'podpowiedź wizualna']);
  let sent = null;
  const run = async (req) => {
    sent = req;
    return { text: '```json\n' + JSON.stringify({ obszary: { o1: '«OSOBA» chętnie nawiązuje kontakt. «IMIĘ» lubi muzykę.' }, mocneStrony: 'Lubi rysować.', postepy: 'Widoczny postęp.', podsumowanie: '«OSOBA» funkcjonuje…', zalecenia: ['Ćwiczenia przy muzyce.', 'Krótkie zadania.'] }) + '\n```' };
  };
  const guarded = async (req) => { const leaks = P.findLeaks(req.system + req.prompt, op.person); if (leaks.length) throw new Error('Strażnik prywatności zablokował wysyłkę: ' + leaks.join(', ')); return run(req); };
  await assert.rejects(T.composeDocument(guarded, { material, person: op.person, refName: O.refName(op.person) }), /PESEL/);
  op.sections.o1.extra = 'Zofia pracuje chętnie, gdy Wiśniewskiej przypomina się zasady.';
  const r = await T.composeDocument(guarded, { material: O.aiMaterial(op, B.LIBRARY), person: op.person, refName: O.refName(op.person) });
  assert.ok(sent && !/Zofi|Wiśniewsk/.test(sent.prompt), 'w prompcie zostały dane');
  assert.ok(sent.system.includes('pion B') && !sent.system.includes('wychowania fizycznego'));
  assert.ok(r.areas.o1.startsWith('Zofia chętnie'));
  assert.strictEqual(r.progress, 'Widoczny postęp.');
  assert.strictEqual(r.recommendations.split('\n').length, 2);
  assert.deepStrictEqual(P.findLeaks('tekst bez danych', op.person), []);
});

test('magazyn danych: szkoły pionu B, motyw, zapis ocen', () => {
  const { Store } = require('../../../src/modules/kszof-b/main/store.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kszof-b-test-'));
  const s = new Store(dir);
  assert.strictEqual(s.library.length, 8);
  assert.deepStrictEqual(s.settings.presets.map((x) => x.version), ['k13', 'k48', 'pdp']);
  assert.strictEqual(s.settings.ai.provider, 'none');
  assert.strictEqual(s.settings.ui.accent, 'fiolet');
  assert.deepStrictEqual(s.settings.presets.map((x) => x.name), ['SP I–III', 'SP IV–VIII', 'SzPdP I–III']);
  s.saveOpinion(O.emptyOcena('x1'));
  const s2 = new Store(dir);
  assert.strictEqual(s2.data.opinions.length, 1);
  assert.ok(fs.existsSync(path.join(dir, 'kszof-b-dane.json')));
  fs.writeFileSync(path.join(dir, 'kszof-b-dane.json'), JSON.stringify({ settings: { ai: { provider: 'cos' } } }));
  assert.strictEqual(new Store(dir).settings.ai.provider, 'none');
});

test('diagnostyka: grupy pojedynczego wyboru i kategorie dodatkowe', () => {
  let sel = G.toggle('orzeczenie', [], 'ni-lekki');
  sel = G.toggle('orzeczenie', sel, 'ni-znaczny');
  assert.deepStrictEqual(sel, ['ni-znaczny']);
  assert.ok(G.diagText('dodatkowe', ['wysilek']).includes('ograniczenia wysiłku fizycznego'));
});

test('import kartoteki z tabeli', () => {
  const people = require(path.join(LIB, 'people-import.js')).textToPeople('Nazwisko\tImię\tOddział\tPESEL\nNowak\tAnna\tV b\t14231512345');
  assert.strictEqual(people.length, 1);
  assert.strictEqual(people[0].klass, 'V b');
  assert.strictEqual(people[0].gender, 'k');
});

const GEN = require(path.join(LIB, 'generator.js'));

// Uczeń na średnim poziomie: mocne porozumiewanie się i edukacja artystyczna, słabe funkcjonowanie poznawcze i regulacja
function midStudent(gender = 'm') {
  const op = O.emptyOcena('g1', { version: 'k48' });
  op.person.gender = gender;
  const t = op.terms[0];
  const V = { o1: [4, 4, 3, 4], o2: [3, 3, 2, 3], o3: [3, 3, 3, 2], o4: [2, 3, 2, 2], o5: [4, 4, 4, 3], o6: [3, 3, 3, 3], o7: [2, 2, 3, 2], o8: [2, 3, 2, 2] };
  for (const a of D.itemsFor('k48')) a.items.forEach((x, i) => { t.answers[x.id] = V[a.id][i % V[a.id].length]; });
  t.barriers = ['kom', 'zmiany']; t.supports = ['indyw', 'plan', 'aac'];
  return op;
}

test('generator: styl wzoru – poziom, mocne strony, trudności, bariery, ułatwienia', () => {
  const t = GEN.generate(midStudent()).split('\n');
  assert.strictEqual(t.length, 3);
  assert.ok(t[0].startsWith('– poziom funkcjonowania ucznia plasuje się na średnim poziomie. Najwyższy poziom prezentuje w obszarach edukacji artystycznej oraz porozumiewania się.'), t[0]);
  assert.ok(t[0].includes('Największe trudności dotyczą funkcjonowania poznawczego oraz regulacji zachowania i emocji.'), t[0]);
  assert.ok(/Widoczne są także ograniczenia w zakresie [^.]*bezpiecznego poruszania się po drodze/.test(t[0]), t[0]);
  assert.strictEqual(t[1], 'Bariery: trudności komunikacyjne oraz trudności z przystosowaniem się do zmian. Mogą one ograniczać porozumiewanie się z otoczeniem i przechodzenie między aktywnościami.');
  assert.ok(t[2].startsWith('Zalecane ułatwienia: praca indywidualna, stały plan dnia i aktywności w formie wizualnej, komunikacja wspomagająca (symbole, piktogramy, AAC) oraz dostosowanie tempa i stopnia trudności zadań. Wskazane jest stopniowe wydłużanie czasu koncentracji na zadaniu oraz rozwijanie umiejętności samoregulacji.'), t[2]);
  assert.ok(!/ruch|psychoruch|wychowani/.test(t.join(' ')), 'bez słownictwa WF');
  // uczennica, bez myślnika
  const f = GEN.generate(midStudent('k'), { dash: false });
  assert.ok(f.startsWith('Poziom funkcjonowania uczennicy'), f);
});

test('generator: trzy długości i pojedynczy obszar', () => {
  const op = midStudent();
  const len = (o) => GEN.generate(op, o).length;
  const [a, b, c] = ['short', 'normal', 'long'].map((length) => len({ length }));
  assert.ok(a < b && b < c, `${a} < ${b} < ${c}`);
  const short = GEN.generate(op, { length: 'short' });
  assert.ok(short.split(/[.!?]\s/).length <= 7 && !short.includes('Mogą one'), short);
  const long = GEN.generate(op, { length: 'long' });
  assert.ok(long.includes('W obszarze porozumiewania się potrzebuje niewielkiej pomocy') && long.includes('Warto także uwzględnić'), long);
  const o7 = GEN.generate(op, { scope: 'o7' });
  assert.ok(o7.startsWith('– w obszarze funkcjonowania poznawczego podczas uczenia się poziom funkcjonowania ucznia plasuje się na niskim poziomie.'), o7);
  assert.ok(o7.includes('Największe trudności dotyczą koncentracji uwagi') && o7.includes('wydłużanie czasu koncentracji na zadaniu'), o7);
  assert.ok(!/porozumiewania się/.test(o7));
  assert.ok(!/ i [a-ząćęłńóśźż ]+ i [a-ząćęłńóśźż]+ i /.test(GEN.generate(op, { length: 'long' })), 'potrójne „i” w wyliczeniu');
  for (const v of ['k13', 'k48', 'pdp']) for (const a of D.AREAS) {
    const x = sample(v);
    const txt = GEN.generate(x, { scope: a.id, length: 'long' }) + GEN.generate(x, { length: 'long' });
    assert.ok(!/[Ss]amodzielnie samodzielnie|undefined|null/.test(txt), `${v} ${a.id}: ${txt}`);
  }
  assert.throws(() => GEN.generate(O.emptyOcena('x')), /Najpierw oceń/);
  assert.throws(() => GEN.generate(op, { scope: 'o9' }), /nie występuje/);
});

test('generator: poziom wysoki i niski, brak barier', () => {
  const op = midStudent();
  for (const x of Object.keys(op.terms[0].answers)) op.terms[0].answers[x] = 5;
  op.terms[0].answers['o7.1'] = 3; op.terms[0].barriers = []; op.terms[0].supports = [];
  const hi = GEN.generate(op);
  assert.ok(hi.includes('na bardzo wysokim poziomie') && hi.includes('Mocną stroną ucznia jest umiejętność komunikowania samopoczucia, emocji i opinii') && hi.includes('Bariery: nie zaobserwowano'), hi);
  assert.ok(hi.includes('Zalecane ułatwienia: stosowanie pozytywnych wzmocnień'), hi);
  for (const x of Object.keys(op.terms[0].answers)) op.terms[0].answers[x] = 1;
  op.terms[0].answers['o1.1'] = 3;
  assert.ok(GEN.generate(op).includes('na bardzo niskim poziomie. Relatywnie najlepiej funkcjonuje'));
  assert.strictEqual(GEN.bulk, undefined, 'zestawienie zbiorcze usunięte');
});

test('generator z AI: szkic i wzór stylu w prompcie, bez danych osobowych', async () => {
  const op = sample();
  const draft = GEN.generate(op, { length: 'short' });
  let sent = null;
  const run = async (req) => { sent = req; return { text: '```json\n{"ocena": "– poziom funkcjonowania uczennicy plasuje się na średnim poziomie.\\n\\nBariery: brak.\\nZalecane ułatwienia: pokaz."}\n```' }; };
  const material = O.aiMaterial(op, B.LIBRARY);
  const text = await T.generateAssessment(run, { draft, material, length: 'short', scope: 'all', person: op.person, refName: O.refName(op.person) });
  assert.strictEqual(text.split('\n').length, 3);
  assert.ok(sent.prompt.includes('Wzór stylu') && sent.prompt.includes('bardzo zwięzła') && sent.prompt.includes('Zacznij od „– ”'));
  assert.deepStrictEqual(P.findLeaks(sent.system + sent.prompt, op.person), []);
});

test('dokument: opis funkcjonowania z generatora, bez powtórzenia barier', () => {
  const op = sample('k48', 'ocena');
  const cur = O.currentTerm(op);
  op.generated = {
    all: { text: GEN.generate(op, { length: 'normal' }), length: 'normal', term: cur.id },
    o7: { text: GEN.generate(op, { scope: 'o7', length: 'short' }), length: 'short', term: cur.id }
  };
  const m = O.buildModel(op, B.LIBRARY, SETTINGS);
  const text = textOf(m);
  assert.ok(text.includes('Ocena opisowa') && text.includes('Poziom funkcjonowania uczennicy plasuje się'), 'tekst bez „– ” i wielką literą');
  assert.ok(text.includes('VII. Funkcjonowanie poznawcze podczas uczenia się\nW obszarze funkcjonowania poznawczego'));
  assert.ok(!m.blocks.some((b) => b.kind === 'heading' && /Skuteczne formy wsparcia|Bariery w funkcjonowaniu/.test(b.runs[0].text)) && text.includes('Czynniki środowiskowe: bariery i ułatwienia'));
  const w = textOf(O.buildModel({ ...op, docType: 'wopfu' }, B.LIBRARY, SETTINGS));
  assert.ok(w.includes('Poziom funkcjonowania ucznia\nPoziom funkcjonowania uczennicy'));
  const f = textOf(O.buildModel({ ...op, docType: 'funkcjonalna' }, B.LIBRARY, SETTINGS));
  assert.ok(f.includes('SZKOLNA OCENA FUNKCJONALNA') && f.includes('Opis funkcjonowania\nPoziom funkcjonowania uczennicy') && !/wychowania fizycznego|WF/.test(f), JSON.stringify(f.match(/.{0,60}(wychowania fizycznego|WF|Opis funkcjonowania).{0,60}/g)));
  // ocena z wybranego (wcześniejszego) terminu
  const early = GEN.generate({ ...op, docTerm: op.terms[0].id });
  assert.notStrictEqual(early, op.generated.all.text);
});

test('zapis: zablokowany plik (Windows: antywirus, OneDrive) – ponawianie i zapis awaryjny', () => {
  const { writeFileDurable } = require('../../../src/modules/kszof-b/main/store.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kszof-b-lock-'));
  const file = path.join(dir, 'd.json');
  fs.writeFileSync(file, '{"stare":1}');
  let fails = 3;
  const fsx = { ...fs, renameSync: (a, b) => { if (fails-- > 0) { const e = new Error('EPERM: operation not permitted'); e.code = 'EPERM'; throw e; } return fs.renameSync(a, b); } };
  writeFileDurable(file, '{"nowe":1}', fsx);
  assert.strictEqual(fs.readFileSync(file, 'utf8'), '{"nowe":1}');
  // podmiana nigdy się nie udaje → nadpisanie w miejscu
  const always = { ...fs, renameSync: () => { const e = new Error('EBUSY'); e.code = 'EBUSY'; throw e; } };
  writeFileDurable(file, '{"awaryjnie":1}', always);
  assert.strictEqual(fs.readFileSync(file, 'utf8'), '{"awaryjnie":1}');
  assert.deepStrictEqual(fs.readdirSync(dir).filter((f) => f.endsWith('.tmp')), [], 'pozostał plik tymczasowy');
  // nie da się zapisać wcale → czytelny błąd
  const broken = { ...always, copyFileSync: () => { const e = new Error('EACCES'); e.code = 'EACCES'; throw e; } };
  assert.throws(() => writeFileDurable(file, 'x', broken), /Nie udało się zapisać danych \(EBUSY\).*OneDrive/);
  assert.strictEqual(fs.readFileSync(file, 'utf8'), '{"awaryjnie":1}', 'dane nie mogą zniknąć');
});

test('zapis i odczyt: kopia .bak, kopie dzienne, uszkodzony plik → odczyt z kopii', () => {
  const { Store } = require('../../../src/modules/kszof-b/main/store.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kszof-b-safe-'));
  const s1 = new Store(dir);
  s1.saveOpinion(O.emptyOcena('a'));
  s1.saveOpinion(O.emptyOcena('b'));
  assert.ok(fs.existsSync(path.join(dir, 'kszof-b-dane.json.bak')));
  assert.strictEqual(fs.readdirSync(path.join(dir, 'kopie')).length, 1, 'kopia dzienna');
  assert.strictEqual(new Store(dir).data.opinions.length, 2, 'odtworzenie po ponownym uruchomieniu');
  // przerwany zapis: pusty / ucięty plik główny
  fs.writeFileSync(path.join(dir, 'kszof-b-dane.json'), '{"opinions": [ {"id"');
  const s2 = new Store(dir);
  assert.ok(s2.restoredFrom && s2.restoredFrom.endsWith('.bak'));
  assert.strictEqual(s2.data.opinions.length, 1, 'dane z poprzedniego zapisu');
  assert.ok(fs.readdirSync(dir).some((f) => f.includes('.uszkodzony-')), 'uszkodzony plik zachowany');
  // brak pliku głównego, jest kopia
  fs.unlinkSync(path.join(dir, 'kszof-b-dane.json'));
  assert.ok(new Store(dir).data.opinions.length >= 1);
  // plik z BOM (zapisany np. Notatnikiem)
  fs.writeFileSync(path.join(dir, 'kszof-b-dane.json'), '﻿' + JSON.stringify({ opinions: [{ id: 'bom' }] }));
  assert.strictEqual(new Store(dir).data.opinions[0].id, 'bom');
});

test('kopia zapasowa: eksport i odtworzenie (z zachowaniem bieżących danych)', () => {
  const { Store } = require('../../../src/modules/kszof-b/main/store.js');
  const a = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'kszof-b-bk-')));
  const op = sample(); a.saveOpinion(op); a.updateSettings({ profile: { name: 'Anna Nowak' } });
  const text = a.exportText();
  const b = new Store(fs.mkdtempSync(path.join(os.tmpdir(), 'kszof-b-bk2-')));
  b.saveOpinion(O.emptyOcena('inna'));
  const r = b.restoreFromText(text);
  assert.strictEqual(r.opinions, 1);
  assert.strictEqual(b.data.opinions[0].person.lastName, 'Wiśniewska');
  assert.strictEqual(b.settings.profile.name, 'Anna Nowak');
  assert.ok(fs.readdirSync(b.backupDir).some((f) => f.startsWith('przed-odtworzeniem-')));
  assert.throws(() => b.restoreFromText('{"x":1}'), /To nie jest kopia/);
  assert.throws(() => b.restoreFromText('nie json'), /uszkodzony/);
});

test('scalenie kont z wersji 1.1–1.2 w jedne dane', () => {
  const { Store, consolidateAccounts } = require('../../../src/modules/kszof-b/main/store.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kszof-b-merge-'));
  const legacy = new Store(dir); legacy.saveOpinion(O.emptyOcena('stara'));
  const mk = (id, ops, name) => { const st = new Store(path.join(dir, 'uzytkownicy', id)); ops.forEach((o) => st.saveOpinion(o)); st.updateSettings({ profile: { name } }); fs.writeFileSync(path.join(st.dir, 'klucz.bin'), 'k-' + id); };
  const shared = O.emptyOcena('wspolna'); shared.person.firstName = 'Stara';
  mk('u1', [O.emptyOcena('x1'), shared], 'Marek');
  const newer = { ...JSON.parse(JSON.stringify(shared)), person: { ...shared.person, firstName: 'Nowa' } };
  mk('u2', [O.emptyOcena('x2')], 'Anna');
  const s2 = new Store(path.join(dir, 'uzytkownicy', 'u2')); newer.updatedAt = '2099-01-01T00:00:00Z'; s2.data.opinions.push(newer); s2.save();
  fs.writeFileSync(path.join(dir, 'konta.json'), JSON.stringify({ users: [{ id: 'u1', name: 'Marek', lastLogin: '2026-12-01' }, { id: 'u2', name: 'Anna', lastLogin: '2026-12-10' }], last: 'u2' }));
  const r = consolidateAccounts(dir);
  assert.deepStrictEqual(r, { users: 2, opinions: 4 });
  const st = new Store(dir);
  assert.deepStrictEqual(st.data.opinions.map((o) => o.id).sort(), ['stara', 'wspolna', 'x1', 'x2']);
  assert.strictEqual(st.data.opinions.find((o) => o.id === 'wspolna').person.firstName, 'Nowa', 'nowsza wersja oceny');
  assert.strictEqual(st.settings.profile.name, 'Anna', 'ustawienia z ostatnio używanego konta');
  assert.strictEqual(fs.readFileSync(path.join(dir, 'klucz.bin'), 'utf8'), 'k-u2');
  assert.ok(fs.existsSync(path.join(dir, 'konta-archiwum.json')) && !fs.existsSync(path.join(dir, 'konta.json')));
  assert.ok(fs.existsSync(path.join(dir, 'uzytkownicy')), 'archiwum kont zostaje');
  assert.strictEqual(consolidateAccounts(dir), null, 'tylko raz');
});

test('dokument bez kolorów interfejsu', () => {
  const op = sample(); O.autoPick(op, B.LIBRARY); op.attachResults = true;
  const html = R.renderHtml(O.buildModel(op, B.LIBRARY, SETTINGS));
  assert.ok(!/#0a84ff|#34c759|#2f9e44|var\(--/i.test(html));
});

test('dostawcy AI: łańcuch kont i klasyfikacja błędów (z Skryby)', () => {
  const { providerChain, classify } = require('../../../src/modules/kszof-b/main/ai/providers.js');
  const chain = providerChain({ provider: 'gemini', connected: { gemini: true, codex: true }, fallback: true, order: ['codex', 'gemini', 'claude-code'], plans: {}, detected: {} });
  assert.strictEqual(chain[0], 'gemini'); assert.ok(chain.includes('codex'));
  assert.strictEqual(classify({ id: 'gemini', name: 'Gemini' }, 'Individual quota reached').code, 'AI_LIMIT');
});


// ── 1.1 ──
function writeGguf(file, kv, tokens = 3000) {
  const parts = [];
  const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32LE(n); return b; };
  const u64 = (n) => { const b = Buffer.alloc(8); b.writeBigUInt64LE(BigInt(n)); return b; };
  const str = (t) => { const b = Buffer.from(t, 'utf8'); return Buffer.concat([u64(b.length), b]); };
  const entries = Object.entries(kv);
  parts.push(Buffer.from('GGUF', 'latin1'), u32(3), u64(0), u64(entries.length + 1));
  for (const [k, v] of entries) {
    parts.push(str(k));
    if (typeof v === 'string') parts.push(u32(8), str(v));
    else parts.push(u32(4), u32(v));
  }
  parts.push(str('tokenizer.ggml.tokens'), u32(9), u32(8), u64(tokens));
  for (let i = 0; i < tokens; i++) parts.push(str('tok' + i));
  parts.push(Buffer.alloc(1024));
  fs.writeFileSync(file, Buffer.concat(parts));
}

test('GGUF: rozpoznanie Gemma 4 MoE i Bieliku, Modelfile, odrzucenie mmproj', () => {
  const G = require('../../../src/modules/kszof-b/main/ai/gguf.js');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kszof-gguf-'));
  const g4 = path.join(dir, 'gemma-4-26B-A4B-it-Q4_K_M.gguf');
  writeGguf(g4, { 'general.architecture': 'gemma4', 'general.name': 'Gemma 4 26B A4B It', 'general.size_label': '26B-A4B', 'general.file_type': 15, 'gemma4.expert_count': 128, 'gemma4.expert_used_count': 8, 'gemma4.context_length': 262144, 'tokenizer.chat_template': '{{ bos_token }}…' }, 20000);
  const a = G.inspect(g4);
  assert.strictEqual(a.family, 'gemma4'); assert.ok(a.moe); assert.strictEqual(a.quant, 'Q4_K_M'); assert.strictEqual(a.params.ctx, 16384); assert.strictEqual(a.params.think, false);
  assert.ok(/^kszof-gemma4-26b-a4b-q4km$/.test(a.slug), a.slug);
  const bl = path.join(dir, 'Bielik-11B-v3.1-Instruct.Q4_K_M.gguf');
  writeGguf(bl, { 'general.architecture': 'llama', 'general.name': 'Bielik 11B v3.1 Instruct', 'general.file_type': 15, 'llama.context_length': 32768 });
  const b = G.inspect(bl);
  assert.strictEqual(b.family, 'bielik'); assert.strictEqual(b.params.temperature, 0.1);
  const mf = G.modelfile(b);
  assert.ok(mf.includes('FROM "') && mf.includes('PARAMETER stop "<|im_end|>"') && mf.includes('num_ctx 16384'));
  const mm = path.join(dir, 'mmproj-gemma-4.gguf');
  writeGguf(mm, { 'general.architecture': 'clip', 'general.name': 'mmproj' });
  assert.throws(() => G.inspect(mm), /projektora/);
  const bad = path.join(dir, 'zly.gguf'); fs.writeFileSync(bad, 'nie model');
  assert.throws(() => G.inspect(bad));
  assert.strictEqual(G.paramsForName('gemma4:26b').family, 'gemma4');
  assert.strictEqual(G.paramsForName('SpeakLeash/bielik-11b-v3.1-instruct:Q4_K_M').family, 'bielik');
});

test('LM Studio: model lokalny przez atrapę lms i serwer OpenAI (ładowanie z kontekstem, czat)', async () => {
  if (process.platform === 'win32') return; // atrapa „lms” to skrypt powłoki – tylko Linux/macOS
  const http = require('http');
  const seen = [];
  const srv = http.createServer((req, res) => {
    let body = '';
    req.on('data', (d) => { body += d; });
    req.on('end', () => {
      seen.push(req.method + ' ' + req.url + ' ' + body);
      res.setHeader('Content-Type', 'application/json');
      if (req.url === '/v1/models') return res.end(JSON.stringify({ data: [{ id: 'google/gemma-4-26b-a4b' }] }));
      if (req.url === '/v1/chat/completions') return res.end(JSON.stringify({ choices: [{ message: { content: '```json\n{"ok":true}\n```' } }] }));
      res.statusCode = 404; res.end('{}');
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  const bin = fs.mkdtempSync(path.join(os.tmpdir(), 'kszof-lms-'));
  const logf = path.join(bin, 'calls.txt');
  fs.writeFileSync(path.join(bin, 'lms'), `#!/bin/bash\necho "$@" >> "${logf}"\ncase "$1" in\n ls) echo '[{"type":"llm","modelKey":"google/gemma-4-26b-a4b","displayName":"Gemma 4 26B A4B","path":"lmstudio-community/gemma-4-26B-A4B-it-GGUF/gemma-4-26B-A4B-it-Q4_K_M.gguf","sizeBytes":17000000000}]';;\n ps) echo '[]';;\n load) exit 0;;\n server) exit 0;;\nesac\n`, { mode: 0o755 });
  const { LocalProvider } = require('../../../src/modules/kszof-b/main/ai/providers.js');
  const settings = { ai: { provider: 'local', paths: { lms: path.join(bin, 'lms') }, local: { engine: 'lmstudio', lmsModel: 'google/gemma-4-26b-a4b', lmsUrl: `http://127.0.0.1:${port}`, ctx: 16384 } } };
  const p = new LocalProvider(settings);
  const r = await p.run({ system: 's', prompt: 'p' });
  srv.close();
  assert.ok(r.text.includes('"ok"'));
  const calls = fs.readFileSync(logf, 'utf8');
  assert.ok(/load google\/gemma-4-26b-a4b --context-length 16384 --identifier kszof-b --yes/.test(calls), calls);
  const chat = JSON.parse(seen.find((x) => x.startsWith('POST /v1/chat/completions')).split(' ').slice(2).join(' '));
  assert.strictEqual(chat.model, 'kszof-b'); assert.strictEqual(chat.temperature, 0.5);
  const st = await require('../../../src/modules/kszof-b/main/ai/lmstudio.js').status(`http://127.0.0.1:${port + 1}`, path.join(bin, 'lms'));
  assert.ok(st.cli && st.models[0].name === 'google/gemma-4-26b-a4b' && st.models[0].size === 17000000000);
});

test('Ollama: parametry rodziny modelu (Gemma 4 bez myślenia, kontekst 16K)', async () => {
  const http = require('http');
  let got = null;
  const srv = http.createServer((req, res) => { let b = ''; req.on('data', (d) => { b += d; }); req.on('end', () => { if (req.url === '/api/chat') got = JSON.parse(b); res.end(JSON.stringify({ message: { content: '{"ok":true}' } })); }); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const { LocalProvider } = require('../../../src/modules/kszof-b/main/ai/providers.js');
  const p = new LocalProvider({ ai: { local: { engine: 'ollama', model: 'gemma4:26b', url: `http://127.0.0.1:${srv.address().port}`, ctx: 16384 } } });
  await p.run({ system: 's', prompt: 'p' });
  srv.close();
  assert.strictEqual(got.think, false); assert.strictEqual(got.options.num_ctx, 16384); assert.strictEqual(got.options.temperature, 0.5);
});

test('klucz API Claude bez SDK (https) – treść, nagłówki, błąd 401', async () => {
  const https = require('https');
  const { EventEmitter } = require('events');
  const orig = https.request;
  let sent = null;
  let status = 200;
  https.request = (opts, cb) => {
    const req = new EventEmitter();
    req.setTimeout = () => {};
    req.end = (data) => {
      sent = { opts, body: JSON.parse(String(data)) };
      const res = new EventEmitter(); res.statusCode = status; res.setEncoding = () => {};
      cb(res);
      res.emit('data', JSON.stringify(status === 200 ? { content: [{ type: 'text', text: '{"ok":true}' }], usage: {} } : { error: { message: 'invalid x-api-key' } }));
      res.emit('end');
    };
    return req;
  };
  try {
    const { ApiProvider } = require('../../../src/modules/kszof-b/main/ai/providers.js');
    const p = new ApiProvider({ ai: { apiModel: 'claude-sonnet-5-5' } }, () => 'sk-test');
    const r = await p.run({ system: 's', prompt: 'p' });
    assert.strictEqual(r.text, '{"ok":true}');
    assert.strictEqual(sent.opts.hostname, 'api.anthropic.com'); assert.strictEqual(sent.opts.headers['x-api-key'], 'sk-test');
    assert.strictEqual(sent.body.model, 'claude-sonnet-5-5');
    status = 401;
    await assert.rejects(p.run({ system: 's', prompt: 'p' }), /nieprawidłowy/);
  } finally { https.request = orig; }
});

test('daty: wpisywanie dd.mm.rrrr, bez roku, rok dwucyfrowy, maska, błędne daty', () => {
  const DT = require(path.join(LIB, 'dates.js'));
  const now = new Date('2026-12-15T12:00:00Z');
  const ok = { '15.12.2026': '2026-12-15', '15-12-2026': '2026-12-15', '15/12/2026': '2026-12-15', '15122026': '2026-12-15', '15.12.26': '2026-12-15', '3.9': '2026-09-03', '2026-12-15': '2026-12-15', '': '' };
  for (const [t, v] of Object.entries(ok)) assert.strictEqual(DT.parse(t, now), v, t);
  for (const t of ['31.02.2026', '32.01.2026', 'abc', '1.13.2026']) assert.strictEqual(DT.parse(t, now), null, t);
  assert.strictEqual(DT.mask('15122026'), '15.12.2026');
  assert.strictEqual(DT.mask('1512'), '15.12');
  assert.strictEqual(DT.format('2026-12-15'), '15.12.2026');
  const yrs = DT.yearOptions('2015-09', now);
  assert.ok(yrs[0] === 2028 && yrs.includes(2020) && yrs.includes(2015));
});

test('wykres profilu: siatka słupków, przyrost względem poprzedniego terminu, DOCX = HTML', async () => {
  const b = { kind: 'chart', max: 5, steps: 4, valueLabel: 'Średnia', deltaLabel: 'Zmiana od IX 2026', rows: [{ label: 'I. Test', value: 3, prev: 2.5, display: '3', delta: '+0,5' }, { label: 'II. Brak', value: null, prev: null, display: '—', delta: '—' }] };
  const g = R.chartGrid(b);
  assert.strictEqual(g.n, 20);
  const fills = Array.from({ length: g.n }, (_, i) => g.fill(b.rows[0], i));
  assert.strictEqual(fills.filter((f) => f === R.CHART.dark).length, 10, 'ciemne do 2,5 (20 pól po 0,25)');
  assert.strictEqual(fills.filter((f) => f === R.CHART.light).length, 2, 'jasny przyrost 2,5→3');
  assert.ok(Array.from({ length: g.n }, (_, i) => g.fill(b.rows[1], i)).every((f) => f === R.CHART.empty));
  const model = { blocks: [b], format: { font: 'Times New Roman', size: 12, lineSpacing: 1.5, marginCm: 2.5 } };
  const html = R.renderHtml(model);
  assert.ok(html.includes('k-chart') && html.includes('Zmiana od IX 2026') && html.includes(R.CHART.light));
  const JSZip = require('jszip');
  const zip = await JSZip.loadAsync(await R.renderDocx(model));
  const xml = await zip.file('word/document.xml').async('string');
  assert.ok(xml.includes('w:gridSpan w:val="4"') && xml.includes(`w:fill="${R.CHART.light}"`) && xml.includes('Zmiana od IX 2026'));
  assert.strictEqual((xml.match(/<w:gridCol /g) || []).length, 23, 'obszar + 20 + średnia + zmiana');
});

test('usuwanie danych badania: jeden termin albo całe badanie; dane ucznia zostają', () => {
  const op = sample('k14', 'ocena');
  op.generated = { all: { text: 'x', term: O.currentTerm(op).id }, w1: { text: 'y', term: op.terms[0].id } };
  op.progress = 'postępy'; op.recommendations = '– coś';
  const name = op.person.firstName, n = op.terms.length, cur = O.currentTerm(op).id;
  O.clearStudy(op, cur);
  assert.strictEqual(op.terms.length, n, 'termin zostaje, tylko bez odpowiedzi');
  const t = op.terms.find((x) => x.id === cur);
  assert.ok(!Object.keys(t.answers || {}).length && !op.generated.all && op.generated.w1, 'usunięta ocena tylko z tego terminu');
  O.clearStudy(op, null);
  assert.strictEqual(op.terms.length, 1);
  assert.ok(!Object.keys(op.terms[0].answers || {}).length && !op.progress && !op.recommendations && !Object.keys(op.generated || {}).length);
  assert.strictEqual(op.person.firstName, name, 'dane osobowe zachowane');
});

test('scalanie danych: bez duplikatów ocen i kartoteki, nowsza wersja wygrywa', () => {
  const MD = require(path.join(LIB, 'merge-data.js'));
  const a = { settings: { profile: { name: 'A' } }, opinions: [{ id: 'o1', updatedAt: '2026-10-01', v: 1 }], people: [{ firstName: 'Jan', lastName: 'Kos' }] };
  const b = { settings: { profile: { name: 'B' } }, opinions: [{ id: 'o1', updatedAt: '2026-11-01', v: 2 }, { id: 'o2', updatedAt: '2026-11-02' }], people: [{ firstName: 'Jan', lastName: 'Kos' }, { firstName: 'Ola', lastName: 'Lis' }] };
  const m = MD.mergeData([a, b]);
  assert.strictEqual(m.settings.profile.name, 'A');
  assert.strictEqual(m.opinions.length, 2);
  assert.strictEqual(m.opinions.find((o) => o.id === 'o1').v, 2);
  assert.strictEqual(m.people.length, 2);
});

(async () => {
  for (const [name, fn] of tests) {
    try { await fn(); passed++; console.log('  ✓', name); } catch (e) { failed++; console.log('  ✗', name, '\n    ', e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n     ') : e); }
  }
  console.log(`\n${passed} zaliczonych, ${failed} niezaliczonych`);
  process.exit(failed ? 1 : 0);
})();
