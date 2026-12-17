import test from 'node:test';
import assert from 'node:assert/strict';
import {encounter, gearId, gearPrice, GEAR_SLOTS, HERO_IDS} from '../src/content.ts';
import {Battle, buyGear, equipGear, newRun, nextEnemyMove, resumeWave, stats, wavePower} from '../src/engine.ts';
import {compareGear, weaponAdvice} from '../src/camp.ts';
import {decode, serialize} from '../src/saves.ts';

test('Each wave has its own repeatable seal locations and sequence, keeping marked foes and guardians intact', () => {
  const layouts = new Set(), sequences = new Set(), immunitySteps = new Set(), elements = new Set();
  for (let wave = 1; wave <= 32; wave++) {
    const positions = [], actions = [], immune = [];
    for (let step = 1; step <= 32; step++) {
      const foe = encounter(wave, step);
      assert.deepEqual(foe, encounter(wave, step));
      assert.equal(foe.essence, step === 32 ? 3 : [7,19,27].includes(step) ? 1 : 0);
      if (step === 32) {
        assert.deepEqual(foe, encounter(wave, step, true));
        continue;
      }
      if (foe.seals.length) {
        assert.equal(foe.essence, 0);
        assert.ok(!foe.seals.includes(foe.affinity?.resists));
        assert.notEqual(foe.seals[0], actions.at(-1));
        positions.push(step);
        actions.push(foe.seals[0]);
      }
      if (foe.affinity?.immune) {
        assert.equal(foe.seals.length, 0);
        assert.notEqual(foe.affinity.weak, foe.affinity.resists);
        immune.push(step);
        immunitySteps.add(step);
        elements.add(foe.affinity.resists);
      }
    }
    assert.equal(immune.length, wave < 5 ? 0 : 1);
    assert.equal(positions.length, wave === 1 ? 1 : wave < 9 ? 3 : 5);
    assert.equal(new Set(actions).size, Math.min(4, positions.length));
    layouts.add(positions.join());
    sequences.add(actions.join());
  }
  assert.equal(layouts.size, 32);
  assert.equal(sequences.size, 32);
  assert.equal(immunitySteps.size, 12);
  assert.deepEqual(elements, new Set(['ember', 'rime', 'storm']));
});

test('All palettes of each newcomer share one distinct attack pattern and affinity', () => {
  const patterns = new Map();
  for (let wave = 4; wave <= 32; wave++) for (let step = 1; step < 32; step++) {
    const e = encounter(wave, step);
    if (!e.art.startsWith('newcomer-')) continue;
    assert.ok(e.pattern && e.affinity);
    const signature = [e.moves, e.affinity, e.healLimit, e.pattern];
    if (patterns.has(e.art)) assert.deepEqual(signature, patterns.get(e.art));
    patterns.set(e.art, signature);
  }
  assert.equal(patterns.size, 8);
  assert.equal(new Set([...patterns.values()].map(([moves]) => moves.join())).size, 8);
  const foe = encounter(20, 5);
  const run = {...newRun('hexweaver'), foeHp: Math.floor(foe.hp / 2), enemyTurns: 1};
  assert.equal(nextEnemyMove(run, foe), 'mend');
  run.enemyHeals = 1;
  assert.equal(nextEnemyMove(run, foe), 'steel');
  assert.equal(encounter(16, 5).moves[1], 'drain');
});

function atCamp(hero = 'nightblade') {
  return {...newRun(hero), wave:13, level:50, phase:'fallen', hp:0, gold:6500, support:'haste', spellRanks:{haste:1}};
}

test('Gear previews are non-mutating and match all actual equipped stat changes and power', () => {
  for (const hero of HERO_IDS) for (const slot of GEAR_SLOTS) {
    const r = atCamp(hero), relic = {slot,tier:12,relic:true};
    r.inventory.push(relic);
    equipGear(r,relic,slot);
    const gear = {slot,tier:13,relic:false};
    const before = structuredClone(r);
    const result = compareGear(r,gear);
    assert.deepEqual(r,before);
    assert.ok(!result.owned && !result.equipped);
    assert.ok(result.changes.some(x => x.delta < 0));
    if (slot === 'weapon') assert.equal(result.power,1);
    assert.ok(buyGear(r,gear));
    assert.equal(r.gold, before.gold - gearPrice(gear));
    assert.equal(compareGear(r,gear).owned,true);
    equipGear(r,gear,slot);
    const expected = stats(before);
    for (const {key,delta} of result.changes) expected[key] += delta;
    assert.deepEqual(stats(r),expected);
    assert.equal(wavePower(r),result.power);
    assert.deepEqual(compareGear(r,gear).changes,[]);
  }
});

test('The camp prefers a free upgrade, then suggests a full-price purchase only if necessary', () => {
  const r = atCamp();
  const gear = {slot:'weapon',tier:13,relic:false};
  const owned = {slot:'weapon',tier:12,relic:true};
  assert.deepEqual(weaponAdvice(r), {gear, owned:false, cost:3721});
  r.inventory.push(owned);
  assert.deepEqual(weaponAdvice(r),{gear:owned,owned:true,cost:0});
  equipGear(r,owned,'weapon');
  assert.equal(weaponAdvice(r).cost,3721);
  assert.ok(buyGear(r,gear));
  assert.equal(weaponAdvice(r).cost,0);
  equipGear(r,gear,'weapon');
  assert.equal(weaponAdvice(r),null);
  const relic = {...gear,relic:true};
  r.inventory.push(relic);
  assert.equal(weaponAdvice(r).gear,relic);
  resumeWave(r);
  assert.equal(weaponAdvice(r),null);
});

test('Fatal hits survive reloads, are cleared on retry and cannot be forged from healing or retreat', () => {
  for (const move of ['steel','heavy','ember','rime','storm','drain']) {
    const r = newRun('vanguard');
    Object.assign(r,{hp:1, wait:0, enemyGauge:1});
    const events = [], b = new Battle(r,e=>events.push(e));
    b.foe.moves = [move];
    b.player.spd = .01;
    b.tick(1.05);
    const hit = events.find(e=>e.type === 'hurt');
    assert.deepEqual(r.finalBlow, {move, damage:hit.damage});
    const loaded = decode(serialize(r)).run;
    assert.deepEqual(loaded.finalBlow,r.finalBlow);
    assert.equal(decode(serialize({...loaded,retreated:true})),null);
    assert.equal(decode(serialize({...loaded,finalBlow:{move:'mend',damage:7}})),null);
    resumeWave(loaded);
    assert.equal(loaded.finalBlow,null);
  }
});

test('A previous-version elite finishes with its original HP and broken seal, then switches to the new layout', () => {
  const r = atCamp(), old = encounter(13, 6, true);
  Object.assign(r,{step:6,hp:100,wait:0,phase:'fight',foeHp:old.hp,broken:1});
  delete r.legacyEncounter;
  delete r.finalBlow;
  const live = decode(serialize(r)).run;
  assert.equal(live.legacyEncounter,true);
  const loaded = decode(serialize(live)).run;
  const b = new Battle(loaded,()=>{});
  assert.deepEqual(b.foe,old);
  assert.notDeepEqual(b.foe.seals, encounter(13,6).seals);
  loaded.foeHp = 1;
  loaded.playerGauge = 1;
  b.tick(.8);
  assert.equal(loaded.legacyEncounter,false);
  assert.equal(loaded.step,7);
  assert.deepEqual(b.foe,encounter(13,7));
  assert.ok(decode(serialize(loaded)));
});
