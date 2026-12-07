import test from 'node:test';
import assert from 'node:assert/strict';
import { interval, products, match } from '../web/model.mjs';
test('estimates, avoided and reversed dates never imply duration', () => {
  const r = {
      kind: 'shortage',
      status: 'active_confirmed',
      start: '2026-01-01',
      reported: '2026-01-02',
      estimate: '2026-02-03',
    },
    d = '2026-01-04';
  assert.equal(interval(r, d).days, 3);
  for (const status of ['anticipated_shortage', 'avoided_shortage', 'resolved'])
    assert.equal(interval({ ...r, status }, d).days, null);
  assert.equal(
    interval({ ...r, status: 'resolved', end: '2025-11-30' }, d).days,
    null,
  );
  assert.equal(interval({ ...r, status: 'resolved', end: r.start }, d).days, 0);
});
test('leading zero and accents', () => {
  const g = products([
    {
      din: '00123456',
      brand: 'Exémple',
      ingredient: '',
      maker: '',
      strength: '',
      form: '',
    },
  ])[0];
  assert.ok(match(g, '00123456') && match(g, 'exemple'));
});

import {ingredientPeers} from '../web/model.mjs';
test('ingredient wording keeps combination punctuation and excludes missing DINs',()=>{
  const g=(key,ingredient)=>({key,latest:{din:key,ingredient}});
  const a=g('1','A + B'),b=g('2','a  + b');
  assert.deepEqual(ingredientPeers([a,b,g('3','AB'),g('','A + B')],a),[b]);
});
