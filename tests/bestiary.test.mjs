import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {frameFor, POSES, PoseClock, previewBattle, SUBJECTS} from '../src/bestiary.ts';

test('The preview shows every pose in normal play, then hands off to the next opponent',()=>{
  let duration=0;
  for(const s of SUBJECTS){
    const clock=new PoseClock(), seen=new Set(), frames=new Set();
    const battle=previewBattle(s,event=>clock.react(event));
    assert.equal(battle.run.hp,battle.player.hp);
    assert.equal(battle.run.mp,battle.player.mp);
    while(!clock.finished && clock.time<25000){
      clock.advance(16);
      if(!Number.isFinite(clock.deathAt))battle.tick(.016);
      const pose=clock.pose(battle);
      seen.add(pose);
      const {sheet,x,y}=frameFor(s,pose);
      frames.add(sheet+':'+x+':'+y);
    }
    assert.equal(battle.run.foeHp,0);
    assert.ok(battle.run.hp>0);
    assert.equal(clock.opacity,0);
    assert.deepEqual(seen,new Set(POSES.slice(0,battle.foe.boss?7:6)));
    assert.equal(seen.size,frames.size);
    duration+=clock.time;
  }
  assert.ok(duration>40000 && duration<60000);
});
test('Every preview cell fits its transparent WebP atlas',()=>{
  const sheets=new Map();
  for(const subject of SUBJECTS){
    for(const pose of POSES.slice(0,subject.step===32?7:6)){
      const {sheet,x,y}=frameFor(subject,pose);
      if(!sheets.has(sheet))sheets.set(sheet,readFileSync(new URL('../public/art/'+sheet+'.webp',import.meta.url)));
      const bytes=sheets.get(sheet);
      assert.equal(bytes.toString('ascii',12,16),'VP8X');
      assert.ok(bytes[20]&16);
      assert.ok(x>=0 && x+512<=bytes.readUIntLE(24,3)+1);
      assert.ok(y>=0 && y+512<=bytes.readUIntLE(27,3)+1);
    }
  }
  assert.equal(sheets.size,5);
});
test('Projectile travel precedes recoil, and a simultaneous hit preserves the attack',()=>{
  const clock=new PoseClock(), b=previewBattle(SUBJECTS[0],()=>{});
  clock.react({type:'hit',strike:'ember',damage:15});
  clock.advance(146);assert.equal(clock.pose(b),'Rest');
  clock.advance(1);assert.equal(clock.pose(b),'Recoil');
  clock.react({type:'hurt',move:'steel',arcane:false,damage:14,blocked:0});
  assert.equal(clock.pose(b),'Attack');
  clock.advance(290);assert.equal(clock.pose(b),'Recoil');
});
