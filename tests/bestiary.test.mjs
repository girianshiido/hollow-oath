import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {encounter} from '../src/content.ts';
import {cellFor, roster, sheetFor, frameFor, POSES, PoseClock, previewBattle, SUBJECTS} from '../src/bestiary.ts';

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


test('The gallery covers the entire campaign, including all named recolours and bosses',()=>{
  const keys=new Set(), sheets=new Set(), cells=new Set();
  for(let w=1;w<=32;w++)for(let n=1;n<=32;n++)keys.add(encounter(w,n).art);
  assert.equal(keys.size,64);
  const list=roster();
  assert.equal(list.length,64);
  for(const s of list){
    const foe=encounter(s.wave,s.step);
    assert.ok(keys.delete(foe.art));
    assert.equal(s.sheet,sheetFor(foe.art));
    const clock=new PoseClock(), battle=previewBattle(s,e=>clock.react(e)), poses=new Set();
    while(!clock.finished && clock.time<25000){
      clock.advance(16);
      if(!Number.isFinite(clock.deathAt))battle.tick(.016);
      poses.add(clock.pose(battle));
    }
    const expected=POSES.slice(0,foe.boss?(foe.art==='boss-1'?7:8):6);
    assert.deepEqual(poses,new Set(expected),foe.art);
    for(const pose of expected){
      const {x,y,size,sheet}=cellFor(s.sheet,pose);
      const bytes=readFileSync(new URL('../public/art/'+sheet+'.webp',import.meta.url));
      assert.ok(bytes[20]&16,sheet+' has transparency');
      assert.ok(x>=0 && x+size<=bytes.readUIntLE(24,3)+1,sheet);
      assert.ok(y>=0 && y+size<=bytes.readUIntLE(27,3)+1,sheet);
      sheets.add(sheet);
      cells.add([sheet,x,y].join(':'));
    }
  }
  assert.equal(keys.size,0);
  assert.equal(sheets.size,65);
  assert.equal(cells.size,447);
});

test('Campaign timing respects immunities, healing, heavy strikes and the existing encounter breaks',()=>{
  const boss=previewBattle(SUBJECTS[3],()=>{}), c=new PoseClock(900);
  c.react({type:'hit',strike:'steel',affinity:'immune',damage:0});
  assert.equal(c.pose(boss),'Rest');
  c.react({type:'hurt',move:'heavy',damage:12,arcane:false,blocked:0});
  assert.equal(c.pose(boss),'Attack');
  c.advance(320);
  c.react({type:'enemy-heal',drain:false,amount:12});
  assert.equal(c.pose(boss),'Invocation');
  for(const [index,duration] of [[0,720],[3,900]]){
    const b=previewBattle(SUBJECTS[index],()=>{}), clock=new PoseClock(duration);
    b.run.foeHp=0;
    clock.react({type:'hit',strike:'rime',damage:500});
    clock.react({type:'kill',xp:1,gold:1,essence:0,firstClear:true});
    clock.advance(160);
    assert.equal(clock.pose(b),'Recoil');
    clock.advance(310);
    assert.equal(clock.pose(b),'Fallen');
    assert.equal(clock.opacity,1);
    clock.advance(duration-470);
    assert.equal(clock.opacity,0);
  }
});
