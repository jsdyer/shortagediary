import {
  $,
  el,
  box,
  button,
  options,
  read,
  ready,
  fail,
  download,
  num,
  link,
} from './common.mjs';
import { ingredientPeers, states, products, match, interval, dateOk } from './model.mjs';
async function chunk(name, fields) {
  if (!/^reports-[a-f0-9]{16}\.json\.gz$/.test(name))
    throw Error('Unexpected file');
  const r = await fetch('./data/' + name, {
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
  });
  if (!r.ok) throw Error('Missing edition');
  const bytes = new Uint8Array(await r.arrayBuffer());
  const stream = new Blob([bytes]).stream();
  const rows = await new Response(
    bytes[0] === 31
      ? stream.pipeThrough(new DecompressionStream('gzip'))
      : stream,
  ).json();
  return rows.map((v) => Object.fromEntries(fields.map((k, i) => [k, v[i]])));
}
const labels = {
  reported: 'Filed',
  updated: 'Last report update',
  anticipated: 'Anticipated start',
  start: 'Actual start',
  estimate: 'Estimated end',
  end: 'Reported actual end',
  planned: 'Planned discontinuation',
  stopped: 'Reported discontinuation',
};
function detail(g, meta) {
  const p = $('history');
  p.replaceChildren();
  if (!g) {
    p.append(
      el('h2', 'No matches in this edition'),
      el(
        'p',
        'Try another spelling, a DIN or a broader filter. An absent record gives no information about pharmacy stock.',
      ),
    );
    return;
  }
  const r = g.latest;
  p.append(
    el(
      'div',
      'Full history · ' + g.rows.length + ' reports · newest filing first',
      'eyebrow',
    ),
    el('h2', r.brand || r.ingredient || 'Unnamed product'),
    el(
      'p',
      [r.ingredient, r.strength, r.form, r.maker].filter(Boolean).join(' · '),
    ),
  );
  if (r.din)
    p.append(
      link(
        'Open DIN ' + r.din + ' in DIN Compare',
        '/dincompare/?din=' + r.din + '#provincial',
      ),
    );
  else p.append(el('p', 'No DIN supplied. This report stands alone.'));
  p.append(
    el(
      'p',
      'The heading uses the most recently filed matching product record across all years. Expand a row for names, dates and the source report number. Lines show actual intervals. Dots mark filing dates when there is no usable interval.',
      'sub gap',
    ),
  );
  const bars = g.rows.map((x) => interval(x, meta.edition)),
    dates = bars
      .flatMap((b) => [b.start, b.end])
      .filter(Boolean)
      .sort();
  if (dates.length)
    p.append(box('div', 'axis', dates[0], el('span', dates.at(-1))));
  const lo = Date.parse(dates[0]),
    span = Math.max(86400000, Date.parse(dates.at(-1)) - lo);
  g.rows.forEach((x, i) => {
    const b = bars[i],
      node = el('details', null, 'moment ' + x.status),
      head = el(
        'summary',
        (x.reported || 'Undated') + ' · ' + states[x.status][0] + ' · #' + x.id,
      );
    if (b.start) {
      const bar = el('i');
      bar.style.left =
        Math.min(98, (100 * (Date.parse(b.start) - lo)) / span) + '%';
      bar.style.background = states[x.status][1];
      if (b.days === null) {
        bar.style.width = '9px';
        bar.style.height = '9px';
        bar.style.top = '4px';
        bar.style.borderRadius = '50%';
      } else bar.style.width = (100 * b.days * 86400000) / span + '%';
      head.append(box('div', 'lane', bar));
    }
    let info =
      b.days === null
        ? 'Filed ' + (x.reported || 'date unknown')
        : [
            b.start,
            '→',
            b.end,
            '·',
            num(b.days),
            'days',
            b.elapsed ? 'through snapshot' : '',
          ].join(' ');
    if (b.days === null && ['resolved', 'active_confirmed'].includes(x.status))
      info += ' · no reliable duration from actual dates';
    if (x.kind === 'discontinuation' && dateOk(x.stopped))
      info += ' · listed date ' + x.stopped;
    if (x.status === 'anticipated_shortage' && dateOk(x.anticipated))
      info += ' · expected start ' + x.anticipated;
    head.append(el('span', info, 'compact'));
    node.append(
      head,
      el(
        'p',
        [x.brand, x.ingredient, x.strength, x.form, x.maker]
          .filter(Boolean)
          .join(' · '),
      ),
    );
    for (const [k, v] of Object.entries(labels))
      if (x[k])
        node.append(
          el(
            'p',
            v +
              ' · ' +
              x[k] +
              (!dateOk(x[k])
                ? ' (unusual source date, excluded)'
                : x[k] > meta.edition
                  ? ' (after snapshot)'
                  : ''),
          ),
        );
    if (x.tier3) node.append(el('p', 'Tier 3 flag recorded in this snapshot.'));
    const url =
      'https://healthproductshortages.ca/' +
      (x.kind === 'shortage' ? 'shortage/' + x.id : '');
    node.append(
      link(
        x.kind === 'shortage'
          ? 'Official shortage report #' + x.id
          : 'Find discontinuation #' + x.id + ' on the official site',
        url,
      ),
    );
    p.append(node);
  });
  p.append(
    button('Download this history as CSV', () =>
      download('shortage-history.csv', [
        ['snapshot', ...meta.fields],
        ...g.rows.map((x) => [meta.edition, ...meta.fields.map((k) => x[k])]),
      ]),
    ),
  );
}
async function main() {
  const [meta, cfg] = await Promise.all([read('status'), read('settings')]);
  const rows = (
    await Promise.all(meta.parts.map((n) => chunk(n, meta.fields)))
  ).flat();
  if (rows.length !== meta.count || rows.some((x) => !states[x.status]))
    throw Error('Edition mismatch');
  const groups = products(rows);
  $('asof').textContent =
    'Snapshot · ' + meta.edition + ' · ' + num(rows.length) + ' reports';
  $('audit').append(
    'Checked ' + meta.checked_at.slice(0, 10) + '. ',
    link('Original compressed snapshot', meta.source),
    ' · ',
    link('Edition, checksum and field order', './data/status.json'),
    ' · ',
    link(
      'Earlier CoolCode captures',
      'https://github.com/jsdyer/shortagediary/commits/main/web/data/status.json',
    ),
  );
  options($('status'), [
    ['', 'All statuses'],
    ...Object.entries(states).map(([k, v]) => [k, v[0]]),
  ]);
  options($('year'), [
    ['', 'All years'],
    ...new Set(
      rows
        .map((r) => r.reported.slice(0, 4))
        .filter(Boolean)
        .sort()
        .reverse(),
    ),
  ]);
  let current,
    limit = cfg.pageSize;
  function show() {
    const q = $('q').value,
      st = $('status').value,
      y = $('year').value,
      hits = [],
      counts = new Map();
    let total = 0;
    for (const g of groups) {
      if (!match(g, q)) continue;
      const rr = g.rows.filter(
        (r) => (!st || r.status === st) && r.reported.startsWith(y),
      );
      if (!rr.length) continue;
      hits.push(g);
      total += rr.length;
      for (const r of rr) counts.set(r.status, (counts.get(r.status) || 0) + 1);
    }
    if (!hits.includes(current)) current = hits[0];
    $('summary').textContent =
      num(total) +
      ' matching reports · ' +
      num(hits.length) +
      ' product histories';
    $('strip').replaceChildren();
    $('breakdown').replaceChildren();
    if (st)
      $('breakdown').append(
        button('Clear status', () => {
          $('status').value = '';
          show();
        }),
      );
    for (const [k, [label, color]] of Object.entries(states)) {
      const n = counts.get(k);
      if (!n) continue;
      const seg = el('i');
      seg.style.background = color;
      seg.style.width = (100 * n) / total + '%';
      $('strip').append(seg);
      const btn = button(label + ' · ' + num(n), () => {
        $('status').value = k;
        show();
      });
      const dot = el('span', null, 'swatch');
      dot.style.background = color;
      btn.prepend(dot);
      $('breakdown').append(btn);
    }
    $('list').replaceChildren(
      ...hits.slice(0, limit).map((g) => {
        const r = g.latest,
          b = button(r.brand || r.ingredient || 'Unnamed product', () => {
            current = g;
            show();
            if (innerWidth < 791) $('history').scrollIntoView();
          });
        b.append(
          el(
            'span',
            [r.din || 'No DIN', r.strength, r.form, g.rows.length + ' total']
              .filter(Boolean)
              .join(' · '),
          ),
        );
        b.setAttribute('aria-pressed', String(g === current));
        return b;
      }),
    );
    $('more').hidden = hits.length <= limit;
    detail(current, meta);
    if (current?.latest.ingredient) {
      const peers = ingredientPeers(groups, current);
      const panel = el('section', null, 'peers');
      panel.append(el('h3', 'Other DINs with the same ingredient wording'),
        el('p', current.latest.ingredient + ' · ' + num(peers.length) + ' other DINs across all years and statuses.'),
        el('p', 'Each entry shows the most recently filed report for that DIN in this snapshot. Strengths, forms and other details may differ. Matching text cannot establish interchangeability or local supply. Opening a history clears the filters.'));
      const list = el('div');
      let shown = 0;
      const more = button('Show more matching DINs', append);
      function append() {
        for (const g of peers.slice(shown, shown + 12)) {
          const r = g.latest;
          const pick = button([r.brand, r.strength, r.form, 'DIN ' + r.din].filter(Boolean).join(' · '), () => {
            search(r.din);
            $('history').tabIndex = -1;
            $('history').focus();
          });
          const note = el('span', [r.maker, r.reported, states[r.status][0], num(g.rows.length) + ' reports'].filter(Boolean).join(' · '));
          note.style.borderLeft = '5px solid ' + states[r.status][1];
          pick.append(note);
          list.append(pick);
          shown++;
        }
        more.hidden = shown >= peers.length;
      }
      append();
      panel.append(list, more);
      $('history').append(panel);
    }
  }
  function search(q) {
    $('q').value = q;
    $('status').value = $('year').value = '';
    limit = cfg.pageSize;
    current = null;
    show();
  }
  for (const [title, q] of cfg.examples)
    $('examples').append(button(title, () => search(q)));
  $('reset').onclick = () => search('');
  $('more').onclick = () => {
    limit += cfg.pageSize;
    show();
  };
  for (const id of ['q', 'status', 'year'])
    $(id).oninput = () => {
      current = null;
      limit = cfg.pageSize;
      show();
    };
  const requested = new URLSearchParams(location.hash.slice(1)).get('din');
  search(/^\d{8}$/.test(requested) ? requested : cfg.examples[0]?.[1] || '');
  ready(() => ({}));
  $('share').hidden = true;
}
main().catch(fail);
