import {test} from 'node:test';
import assert from 'node:assert/strict';
import {incomingPath} from '../src/graphics.ts';

test('An incoming spell travels from the foe to the foreground and grows on approach', () => {
  for (const [width, height] of [[304, 210], [366, 510], [710, 392]]) {
    const size = Math.min(width, height);
    const origin = incomingPath(0, height, size);
    const middle = incomingPath(.25, height, size);
    const impact = incomingPath(.5, height, size);
    assert.ok(origin.y > height * .4 && origin.y < height * .5);
    assert.ok(origin.y < middle.y && middle.y < impact.y);
    assert.ok(impact.y > height * .85 && impact.y < height);
    assert.ok(origin.scale < middle.scale && middle.scale < impact.scale);
    assert.deepEqual(incomingPath(.9, height, size), impact);
  }
});
