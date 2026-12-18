import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {scenery} from '../src/scenery.ts';
import {WAVES} from '../src/content.ts';

test('Each chapter has a dedicated WebP landscape and four distinct weather and light cues', () => {
  const chapters = new Set();
  for (let first = 1; first <= WAVES.length; first += 4) {
    const skies = [0, 1, 2, 3].map(offset => scenery(first + offset));
    const {art} = skies[0];
    assert.ok(!chapters.has(art));
    chapters.add(art);
    const file = readFileSync(new URL('../public/art/' + art + '.webp', import.meta.url));
    assert.equal(file.toString('ascii', 8, 12), 'WEBP');
    assert.equal(new Set(skies.map(s => s.weather + s.light)).size, 4);
    for (const sky of skies) {
      assert.equal(sky.art, art);
      assert.ok(sky.focus >= 0 && sky.focus <= 100);
      for (const c of [sky.light, sky.particles]) assert.match(c, /^#[0-9a-f]{6}$/i);
    }
  }
  assert.equal(chapters.size, 8);
});
