import {test} from 'node:test';
import assert from 'node:assert/strict';
import {encounter} from '../src/content.ts';
import {newRun,resumeWave} from '../src/engine.ts';
import {discoveries} from '../src/discoveries.ts';
import {achievementHistory,deleteSlot,writeSlot,serialize,decode} from '../src/saves.ts';
import {emptyProfile,furthestEncounter} from '../src/achievements.ts';

function storage(t){
  const values=new Map();
  const prior=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    get length(){return values.size;},key:i=>[...values.keys()][i]??null,
    setItem:(k,v)=>values.set(k,v),getItem:k=>values.get(k)??null,removeItem:k=>values.delete(k)
  }});
  t.after(()=>{if(prior)Object.defineProperty(globalThis,'localStorage',prior);else delete globalThis.localStorage;});
  return values;
}
const entries=()=>discoveries(achievementHistory().other.best.furthest);

test('Only seen forms are listed, including the current enemy, with one entry per family',()=>{
  assert.deepEqual(discoveries(0),[]);
  assert.equal(discoveries(31).some(d=>d.boss),false);
  assert.equal(discoveries(32).at(-1).art,'boss-1');
  for(const n of [1,3,14,31,32,97,101,128,321,980,1023,1024]){
    const all=discoveries(n);
    const expected=new Set();
    for(let i=0;i<n;i++){
      const foe=encounter(1+Math.floor(i/32),1+i%32);
      expected.add(foe.art+'-'+foe.hue);
    }
    assert.equal(new Set(all.map(e=>e.art)).size,all.length);
    for(const entry of all)for(const {wave,step} of entry.forms){
      const foe=encounter(wave,step);
      assert.equal(foe.art,entry.art);
      assert.ok(expected.delete(foe.art+'-'+foe.hue));
    }
    assert.equal(expected.size,0);
  }
  assert.equal(discoveries(1024).length,64);
  assert.equal(discoveries(1024).filter(d=>d.boss).length,32);
});

test('Defeat at a guardian, retry, export and deletion keep shared discoveries',t=>{
  storage(t);
  const a=newRun('vanguard'), b=newRun('nightblade');
  a.furthest=0;
  assert.ok(writeSlot(a.runId,a));
  assert.equal(entries().length,0);
  a.furthest=1;
  assert.ok(writeSlot(a.runId,a));
  assert.equal(entries().length,1);
  Object.assign(b,{step:32,foeHp:encounter(1,32).hp,hp:0,phase:'fallen'});
  assert.ok(writeSlot(b.runId,b));
  assert.equal(entries().at(-1).art,'boss-1');
  resumeWave(b);
  assert.ok(writeSlot(b.runId,b));
  assert.equal(b.step,1);
  assert.equal(decode(serialize(b)).run.furthest,32);
  assert.ok(deleteSlot(b.runId));
  assert.equal(entries().at(-1).art,'boss-1');
  assert.equal(achievementHistory().other.best.waves,0);
});

test('Existing saves and archived waves are recovered without estimating progress from total kills',t=>{
  const db=storage(t);
  const a=newRun('vanguard');
  a.kills=9000;
  Object.assign(a,{wave:2,step:3,foeHp:encounter(2,3).hp});
  db.set('hollow-oath.slot.1',serialize(a));
  assert.equal(achievementHistory().other.best.furthest,35);
  const old=emptyProfile();
  delete old.best.furthest;
  old.best.waves=4;
  db.set('hollow-oath.chronicle.run-old-archive',JSON.stringify(old));
  assert.equal(entries().at(-1).art,'boss-4');
  assert.equal(furthestEncounter({...a,essenceClaims:[32]}),35);
  for(const bad of [65,-1,1.5,'32'])assert.equal(decode(serialize({...a,furthest:bad})),null);
});
