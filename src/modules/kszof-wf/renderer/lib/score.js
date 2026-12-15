/* KSzOF-WF – liczenie profilu wykonania (skala 1–5) i postępów między terminami obserwacji. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./kszof-data.js'));
  else (root.KS = root.KS || {}).score = factory(root.KS.data);
})(typeof self !== 'undefined' ? self : this, function (D) {
  'use strict';

  const round = (x, n = 2) => Math.round(x * 10 ** n) / 10 ** n;
  const isVal = (v) => typeof v === 'number' && v >= D.MIN && v <= D.MAX;

  // Poziom trudności 0–4 (do kolorów): 5 → 0, 1 → 4
  function qualifierOf(mean) {
    if (mean == null || Number.isNaN(mean)) return null;
    const l = D.levelOfMean(mean);
    return l ? D.MAX - l.value : null;
  }
  const levelLabel = (mean) => { const l = D.levelOfMean(mean); return l ? l.label : ''; };
  const qualifierLabel = (q) => (q == null ? '' : (D.LEVELS.find((l) => l.value === D.MAX - q) || {}).label || '');

  // Najbliższy poziom skali (do doboru opisu z banku)
  function levelOf(mean) {
    if (mean == null || Number.isNaN(mean)) return null;
    return Math.max(D.MIN, Math.min(D.MAX, Math.round(mean)));
  }
  const percentOf = (mean) => (mean == null ? null : Math.round(((mean - D.MIN) / (D.MAX - D.MIN)) * 100));

  // answers: { itemId: 1..5 | 'N' }
  function areaProfile(versionId, answers) {
    const A = answers || {};
    return D.itemsFor(versionId).map((a) => {
      const vals = a.items.map((x) => A[x.id]).filter(isVal);
      const mean = vals.length ? vals.reduce((s, v) => s + v, 0) / vals.length : null;
      const q = qualifierOf(mean);
      return {
        id: a.id, no: a.no, roman: a.roman, name: a.name,
        total: a.items.length,
        answered: vals.length,
        na: a.items.filter((x) => A[x.id] === 'N').length,
        mean: mean == null ? null : round(mean),
        percent: percentOf(mean),
        qualifier: q,
        qualifierLabel: levelLabel(mean),
        strengths: a.items.filter((x) => A[x.id] === D.MAX).map((x) => x.id),
        difficulties: a.items.filter((x) => isVal(A[x.id]) && A[x.id] <= 2).map((x) => x.id)
      };
    });
  }

  function overall(profile) {
    const done = profile.filter((p) => p.mean != null);
    if (!done.length) return null;
    const mean = done.reduce((s, p) => s + p.mean, 0) / done.length;
    const sorted = [...done].sort((a, b) => b.mean - a.mean);
    return {
      mean: round(mean),
      percent: percentOf(mean),
      qualifier: qualifierOf(mean),
      label: levelLabel(mean),
      best: sorted.filter((p) => p.mean >= sorted[0].mean - 0.25).slice(0, 3).map((p) => p.id),
      weakest: [...sorted].reverse().filter((p) => p.mean <= sorted[sorted.length - 1].mean + 0.25 && p.mean < 4.5).slice(0, 3).map((p) => p.id)
    };
  }

  function completion(versionId, answers) {
    const items = D.itemsFor(versionId).flatMap((a) => a.items);
    const A = answers || {};
    const filled = items.filter((x) => A[x.id] !== undefined && A[x.id] !== null && A[x.id] !== '').length;
    return { filled, total: items.length };
  }

  // Porównanie dwóch terminów: zmiana średnich w obszarach i pozycje, które się zmieniły.
  function compare(versionId, before, after) {
    const pa = areaProfile(versionId, before);
    const pb = areaProfile(versionId, after);
    const items = D.itemsFor(versionId).flatMap((a) => a.items.map((x) => ({ ...x, area: a.id })));
    const B = before || {}, A = after || {};
    const changed = items.filter((x) => isVal(B[x.id]) && isVal(A[x.id]) && B[x.id] !== A[x.id])
      .map((x) => ({ id: x.id, area: x.area, text: x.text, from: B[x.id], to: A[x.id], delta: A[x.id] - B[x.id] }));
    const areas = pb.map((b, i) => {
      const a = pa[i];
      const delta = a.mean != null && b.mean != null ? round(b.mean - a.mean) : null;
      return { id: b.id, no: b.no, roman: b.roman, name: b.name, from: a.mean, to: b.mean, delta, trend: delta == null ? null : delta >= 0.25 ? 'up' : delta <= -0.25 ? 'down' : 'same' };
    });
    const oa = overall(pa), ob = overall(pb);
    return {
      areas,
      improved: changed.filter((x) => x.delta > 0),
      declined: changed.filter((x) => x.delta < 0),
      overall: oa && ob ? { from: oa.mean, to: ob.mean, delta: round(ob.mean - oa.mean) } : null
    };
  }

  return { qualifierOf, qualifierLabel, levelLabel, levelOf, percentOf, areaProfile, overall, completion, compare, round, isVal };
});
