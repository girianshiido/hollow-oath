import {encounter, type EnemyMove} from './content.ts';
import {Battle, newRun, stats, type BattleEvent} from './engine.ts';

export const SUBJECTS = [
  {sheet:'demo-mossfang', step:1, hp:270, speed:.71, moves:['steel','steel','heavy'], sky:1},
  {sheet:'demo-pikeman', step:2, hp:310, speed:.62, moves:['steel','heavy','steel'], sky:2},
  {sheet:'demo-wraith', step:12, hp:280, speed:.66, moves:['ember','rime','storm'], sky:3},
  {sheet:'demo-crown', step:32, hp:535, speed:.76, moves:['steel','storm','steel','ember'], sky:1}
] as const;
export type Subject = typeof SUBJECTS[number];
export const POSES = ['Rest', 'Breath', 'Windup', 'Attack', 'Recoil', 'Fallen', 'Invocation'] as const;
export type Pose = typeof POSES[number];

// The seventh image is separate. On the stag's sheet cell 5 is the invocation.
export function frameFor(subject: Subject, pose: Pose) {
  const boss = subject.step === 32;
  const single = boss && pose === 'Fallen';
  const index = single ? 0 : pose === 'Invocation' ? 5 : POSES.indexOf(pose);
  const x = index % 3 * 512, y = Math.floor(index / 3) * 512;
  // Offsets are measured in the original cells, not scaled to the bounding box
  // of each pose. In particular a fallen wolf must stay low to the ground.
  const dx = subject.step === 2 ? [-10,-10,-2,8,2,12][index]! : 0;
  const dy = subject.step === 1 ? [0,0,9,-10,18,68][index]! : single ? -8 : 0;
  return {sheet:single ? 'demo-fallen' : subject.sheet, x, y, dx, dy};
}

export function previewBattle(subject:Subject, send:(event: BattleEvent)=>void) {
  const run = newRun('vanguard');
  run.level = 12;
  run.wait = 1.28;
  run.hp = stats(run).hp;
  run.mp = stats(run).mp;
  const battle = new Battle(run, send, () => .5);
  battle.foe = {...encounter(1,subject.step), hp:subject.hp, spd:subject.speed,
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

  advance(ms:number) { this.time += ms; }
  get finished() { return this.time - this.deathAt >= 1280; }
  get opacity() { return Math.min(1, Math.max(0, (this.deathAt + 1280 - this.time) / 520)); }
  react(event:BattleEvent) {
    if (event.type === 'hurt') {
      this.move = event.move;
      this.attackAt = this.time;
      if (this.time - this.hurtAt < 90) this.hurtAt = this.time + 290;
    }
    if (event.type === 'hit') {
      const travel = event.strike === 'ember' || event.strike === 'rime' ? 147 : 0;
      this.hurtAt = Math.max(this.time + travel, this.attackAt + 290);
    }
    if (event.type === 'kill' || event.type === 'fallen') this.deathAt = this.time;
  }
  pose(battle:Battle): Pose {
    const {foe,run} = battle;
    if (run.foeHp === 0 && this.time - this.deathAt >= 410) return 'Fallen';
    if (this.time - this.attackAt < 290)
      return foe.boss && this.move !== 'steel' ? 'Invocation' : 'Attack';
    if (run.foeHp === 0 && this.time >= this.hurtAt) return 'Recoil';
    if (foe.boss && run.intent && run.castWait < .56) return 'Invocation';
    const until = run.intent ? run.castWait : (1 - run.enemyGauge) / foe.spd;
    const winding = !run.wait && (run.intent || until <= .36);
    const sinceHit = this.time - this.hurtAt;
    if (sinceHit >= 0 && sinceHit < 205 && !(winding && until + sinceHit/1000 < .29)) return 'Recoil';
    if (winding) return 'Windup';
    return Math.floor(this.time / 590) % 2 ? 'Breath' : 'Rest';
  }
}
