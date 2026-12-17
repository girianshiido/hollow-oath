import test from 'node:test';
import assert from 'node:assert/strict';
import {Battle, canRetreat, canShop, chooseSupport, newRun, resumeWave, retreatToCamp, stats} from '../src/engine.ts';
import {encounter, gearId, HERO_IDS} from '../src/content.ts';
import {profileFromRun} from '../src/achievements.ts';
import {decode, serialize} from '../src/saves.ts';

function encounterRun(hero = 'vanguard') {
  const r = newRun(hero);
  Object.assign(r, {wave: 12, step: 32, level: 50, gold: 1456, xp: 37, kills: 360, deaths: 9,
    essence: 24, essenceEarned: 32, wait: 0, encounterSeconds: 45, foeHp: encounter(12, 32).hp});
  assert.ok(chooseSupport(r, 'surge'));
  const weapon = {slot: 'weapon', tier: 10, relic: false};
  r.inventory.push(weapon);
  r.equipped.weapon = gearId(weapon);
  Object.assign(r.chronicle, {streak: 18, bestStreak: 24, cleanWaves: 3, cleanStreak: 2, bestCleanStreak: 3, gearFreeAttempt: false});
  return r;
}

test('Retreat is voluntary and counts active time against one living enemy only', () => {
  const r = encounterRun();
  r.wait = .5;
  r.encounterSeconds = 44.75;
  const battle = new Battle(r, () => {});
  battle.tick(.5);
  assert.equal(r.encounterSeconds, 44.75);
  assert.equal(retreatToCamp(r), false);
  battle.tick(.25);
  assert.equal(canRetreat(r), true);
  battle.tick(.125);
  assert.equal(r.phase, 'fight');
  assert.equal(canShop(r), false);
  assert.ok(canRetreat(decode(serialize(r)).run));
  const stronger = {slot: 'weapon', tier: 11, relic: false};
  r.inventory.push(stronger);
  r.equipped.weapon = gearId(stronger);
  assert.equal(canRetreat(r), false);
  assert.equal(retreatToCamp(r), false);
});

test('Neither a transition nor an unresolved choice can be skipped via camp', () => {
  for (const change of [{foeHp: 0}, {hp: 0}, {wait: .3}, {chapterIntro: true}, {interlude: 12},
    {phase: 'clear'}, {phase: 'victory'}, {phase: 'fallen'}, {support: null}, {journey: {pending: 1}}]) {
    const r = Object.assign(encounterRun(), change);
    const before = structuredClone(r);
    assert.equal(retreatToCamp(r), false);
    assert.deepEqual(r, before);
  }
  const r = encounterRun();
  r.step = 4;
  r.foeHp = 0;
  r.wait = .3;
  new Battle(r, () => {}).tick(.4);
  assert.equal(r.step, 5);
  assert.equal(r.encounterSeconds, 0);
  assert.equal(canRetreat(r), false);
});

test('Retreat keeps rewards and permanent spell, breaks streaks and grants no fall credit', () => {
  for (const hero of HERO_IDS) {
    const r = encounterRun(hero);
    const before = structuredClone(r);
    assert.ok(retreatToCamp(r));
    assert.equal(retreatToCamp(r), false);
    assert.equal(profileFromRun(r).totals.deaths, 9);
    assert.equal(r.chronicle.streak, 0);
    assert.equal(r.chronicle.cleanStreak, 0);
    assert.equal(r.chronicle.bestStreak, 24);
    assert.equal(r.chronicle.bestCleanStreak, 3);
    const restored = decode(serialize(r)).run;
    assert.ok(restored.retreated && canShop(restored));
    resumeWave(restored);
    assert.equal(restored.step, 1);
    assert.equal(restored.wave, 12);
    assert.equal(restored.encounterSeconds, 0);
    assert.equal(restored.hp, stats(restored).hp);
    assert.equal(restored.mp, stats(restored).mp);
    assert.ok(restored.chronicle.waveFallen);
    assert.ok(!canShop(restored) && !restored.retreated);
    for (const key of ['gold','xp','level','essence','essenceEarned','inventory','equipped','support','spellRanks','kills','deaths']) {
      assert.deepEqual(restored[key], before[key]);
    }
    assert.ok(decode(serialize(restored)));
    restored.hp = 1;
    restored.wait = 0;
    restored.enemyGauge = 1;
    new Battle(restored, () => {}).tick(.01);
    assert.equal(restored.deaths, 10);
    assert.equal(restored.retreated, false);
  }
});

test('Legacy saves have a fresh encounter clock and malformed retreat fields are rejected', () => {
  const r = encounterRun();
  delete r.encounterSeconds;
  delete r.retreated;
  const migrated = decode(serialize(r)).run;
  assert.equal(migrated.encounterSeconds, 0);
  assert.equal(migrated.retreated, false);
  for (const patch of [{encounterSeconds: -2}, {encounterSeconds: '45'}, {retreated: 1}, {retreated: true}]) {
    assert.equal(decode(serialize({...r,...patch})), null);
  }
});
