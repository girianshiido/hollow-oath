import {encounter, type EnemyMove} from './content.ts';
import {Battle, newRun, stats, type BattleEvent} from './engine.ts';

export interface Subject {
  wave:number; step:number; sheet:string; hp:number; speed:number; moves:readonly EnemyMove[]; sky:number;
}

export const SUBJECTS:readonly Subject[] = [
  {wave:1, sheet:'demo-mossfang', step:1, hp:270, speed:.71, moves:['steel','steel','heavy'], sky:1},
  {wave:1, sheet:'demo-pikeman', step:2, hp:310, speed:.62, moves:['steel','heavy','steel'], sky:2},
  {wave:1, sheet:'demo-wraith', step:12, hp:280, speed:.66, moves:['ember','rime','storm'], sky:3},
  {wave:1, sheet:'demo-crown', step:32, hp:535, speed:.76, moves:['steel','storm','steel','ember'], sky:1}
];
export const POSES = ['Rest', 'Breath', 'Windup', 'Attack', 'Recoil', 'Fallen', 'Invocation', 'Weakened'] as const;
export type Pose = typeof POSES[number];

const prototypes = new Map(SUBJECTS.map(s => [encounter(s.wave,s.step).art,s]));

export function sheetFor(key:string) {
  return prototypes.get(key)?.sheet ?? 'motion-'+key;
}

export function roster():Subject[] {
  const found = new Map<string, Subject>();
  for (let wave=1; wave<=32; wave++) for (let step=1; step<=32; step++) {
    const foe = encounter(wave,step);
    const previous=found.get(foe.art);
    if (previous && (foe.hue!==0 || encounter(previous.wave,previous.step).hue===0)) continue;
    const model = SUBJECTS[foe.boss ? 3 : foe.arcane ? 2 : 1]!;
    found.set(foe.art, prototypes.get(foe.art) ?? {...model, wave, step, sky:wave, sheet:sheetFor(foe.art)});
  }
  return [...found].sort(([a],[b]) => Number(a.startsWith('boss'))-Number(b.startsWith('boss')) ||
    a.localeCompare(b,'en',{numeric:true})).map(([,s])=>s);
}

export function frameFor(subject:Subject,pose:Pose) {
  return cellFor(subject.sheet,pose);
}

export function cellFor(sheet:string,pose:Pose) {
  if(sheet.startsWith('motion-')){
    const boss = sheet.startsWith('motion-boss-');
    const size = boss ? 448 : 416, cols = boss ? 4 : 3;
    const index = pose==='Invocation' ? (boss ? 5 : 3) : pose==='Weakened' ? (boss ? 6 : 4) :
      pose==='Fallen' && boss ? 7 : POSES.indexOf(pose);
    return {sheet, x:index%cols*size, y:Math.floor(index/cols)*size, size, dx:0, dy:0};
  }
  // The stag's last cell is an invocation. Its fallen pose has a separate canvas.
  const boss = sheet==='demo-crown';
  const single = boss && pose==='Fallen';
  const index = single ? 0 : pose==='Invocation' ? (boss ? 5 : 3) : pose==='Weakened' ? 4 : POSES.indexOf(pose);
  const x = index % 3 * 512, y = Math.floor(index / 3) * 512;
  const dx = sheet==='demo-pikeman' ? [-10,-10,-2,8,2,12][index]! : 0;
  const dy = sheet==='demo-mossfang' ? [0,0,9,-10,18,68][index]! : single ? -8 : 0;
  return {sheet:single ? 'demo-fallen' : sheet, x, y, size:512, dx, dy};
}

export function previewBattle(subject:Subject, send:(event: BattleEvent)=>void) {
  const run = newRun('vanguard');
  run.level = 12;
  run.wait = 1.28;
  run.hp = stats(run).hp;
  run.mp = stats(run).mp;
  const battle = new Battle(run, send, () => .5);
  battle.foe = {...encounter(subject.wave,subject.step), chapter:false, hp:subject.hp, spd:subject.speed,
    atk:29, def:24, res:20, moves:subject.moves, seals:[], affinity:undefined,
    xp:0, gold:0, essence:0};
  run.foeHp = subject.hp;
  return battle;
}

// Keep the contact readable if two hits coincide. A delayed reaction cannot
// overwrite a windup just before the enemy strikes.
export class PoseClock {
  time = 0;
  attackAt = -Infinity;
  hurtAt = -Infinity;
  deathAt = Infinity;
  move: EnemyMove = 'steel';

  duration:number;
  constructor(duration=1280) { this.duration = duration; }
  advance(ms:number) { this.time += ms; }
  get finished() { return this.time - this.deathAt >= this.duration; }
  get opacity() { return Math.min(1, Math.max(0, (this.deathAt + this.duration - this.time) / (this.duration * .34))); }
  react(event:BattleEvent) {
    if (event.type === 'hurt') {
      this.move = event.move;
      this.attackAt = this.time;
      if (this.time - this.hurtAt < 90) this.hurtAt = this.time + 290;
    }
    if (event.type === 'enemy-heal' && !event.drain) {
      this.move='mend';
      this.attackAt=this.time;
    }
    if (event.type === 'hit' && event.damage>0 && event.affinity!=='immune') {
      const travel = event.strike === 'ember' || event.strike === 'rime' ? 147 : 0;
      this.hurtAt = Math.max(this.time + travel, this.attackAt + 290);
    }
    if (event.type === 'kill') this.deathAt = this.time;
  }
  pose(battle:Battle): Pose {
    const {foe,run} = battle;
    const dying=this.time-this.deathAt;
    const extra=foe.boss && foe.art!=='boss-1';
    if (run.foeHp===0) {
      if (dying >= (extra ? 450 : Math.min(410,this.duration*.43))) return 'Fallen';
      if (extra && dying>=285) return 'Weakened';
    }
    if (this.time - this.attackAt < 290)
      return foe.boss && this.move !== 'steel' && this.move !== 'heavy' ? 'Invocation' : 'Attack';
    if (run.foeHp === 0 && this.time >= this.hurtAt) return 'Recoil';
    if (foe.boss && run.intent && run.intent!=='heavy' && run.castWait < .56) return 'Invocation';
    const until = run.intent ? run.castWait : (1 - run.enemyGauge) / foe.spd;
    const winding = !run.wait && (run.intent || until <= .36);
    const sinceHit = this.time - this.hurtAt;
    if (sinceHit >= 0 && sinceHit < 205 && !(winding && until + sinceHit/1000 < .29)) return 'Recoil';
    if (winding) return 'Windup';
    if (extra && run.foeHp<foe.hp*.2 && Math.floor(this.time/590)%2) return 'Weakened';
    return Math.floor(this.time / 590) % 2 ? 'Breath' : 'Rest';
  }
}
