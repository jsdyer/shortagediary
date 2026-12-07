export const states = {
  active_confirmed: ['Actual shortage', '#006858'],
  anticipated_shortage: ['Anticipated', '#966111'],
  resolved: ['Resolved', '#6245a1'],
  avoided_shortage: ['Avoided', '#427698'],
  to_be_discontinued: ['Planned discontinuation', '#a04d21'],
  discontinued: ['Discontinued', '#843527'],
  reversed: ['Discontinuation reversed', '#566578'],
};
export const norm = (s) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
export const dateOk = (s) =>
  !!s &&
  s >= '1900-01-01' &&
  s <= '2100-12-31' &&
  Number.isFinite(Date.parse(s));
export function interval(r, asof) {
  const start = r.start,
    end =
      r.status === 'resolved'
        ? r.end
        : r.status === 'active_confirmed' && !r.end
          ? asof
          : '';
  if (
    r.kind === 'shortage' &&
    ['active_confirmed', 'resolved'].includes(r.status) &&
    dateOk(start) &&
    dateOk(end) &&
    start <= end &&
    end <= asof &&
    (r.status !== 'active_confirmed' || !r.end)
  )
    return {
      start,
      end,
      days: (Date.parse(end) - Date.parse(start)) / 86400000,
      elapsed: r.status === 'active_confirmed',
    };
  return {
    start: dateOk(r.reported) && r.reported <= asof ? r.reported : '',
    days: null,
  };
}
export function products(rows) {
  const groups = new Map();
  for (const r of rows) {
    const key = r.din || r.kind + r.id;
    if (!groups.has(key)) groups.set(key, { key, rows: [] });
    groups.get(key).rows.push(r);
  }
  for (const g of groups.values()) {
    g.rows.sort(
      (a, b) =>
        b.reported.localeCompare(a.reported) || Number(b.id) - Number(a.id),
    );
    g.latest = g.rows[0];
    g.terms = [
      ...new Set(
        g.rows.flatMap((r) => [
          r.din,
          r.brand,
          r.ingredient,
          r.maker,
          r.strength,
          r.form,
        ]),
      ),
    ]
      .map(norm)
      .join(' ');
  }
  return [...groups.values()].sort(
    (a, b) =>
      a.latest.brand.localeCompare(b.latest.brand) ||
      a.key.localeCompare(b.key),
  );
}
export function match(g, q) {
  const text = q.trim();
  if (/^\d[\d -]*$/.test(text)) {
    const t = norm(text);
    return g.latest.din.includes(t) || g.rows.some((r) => r.id === t);
  }
  return text.split(/\s+/).every((s) => g.terms.includes(norm(s)));
}

// Keep ingredient punctuation and combination order. Only compare the most
// recently filed label for each DIN, without inferring equivalence.
export function ingredientPeers(groups, current) {
  const key = value => (value || '').normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase();
  const wanted = key(current.latest.ingredient);
  if (!wanted || ['unknown','n/a','none','-'].includes(wanted)) return [];
  return groups.filter(g => g.latest.din && g.key !== current.key && key(g.latest.ingredient) === wanted);
}
