import { gearId, type Gear, type Stats } from './content.ts';
import { canShop, purchasePrice, stats, wavePower, weaponRank, type Run } from './engine.ts';

// Use the battle calculations so rounding, relic bonuses and rank penalties match
// what the player will actually get. Never change inventory or HP in a preview.
export function compareGear(run: Run, gear: Gear) {
  const id = gearId(gear);
  const owned = run.inventory.some(item => gearId(item) === id);
  const equipped = run.equipped[gear.slot] === id;
  const preview = {...run, inventory: owned ? run.inventory : [...run.inventory, gear],
    equipped: {...run.equipped, [gear.slot]: id}};
  const before = stats(run), after = stats(preview);
  const changes = (Object.keys(before) as (keyof Stats)[]).filter(key => before[key] !== after[key])
    .map(key => ({key, delta: after[key] - before[key]}));
  return {owned, equipped, changes, power: wavePower(preview)};
}

// When the equipped weapon is behind, first offer a free improvement. At equal
// rank the relic wins. Never suggest paying for a duplicate or replacing it.
export function weaponAdvice(run: Run) {
  if (!canShop(run)) return null;
  const rank = weaponRank(run);
  const best = run.inventory.filter(item => item.slot === 'weapon')
    .sort((a,b) => b.tier - a.tier || Number(b.relic) - Number(a.relic))[0];
  const equipped = run.inventory.find(item => gearId(item) === run.equipped.weapon);
  const upgrade = best && (best.tier > rank || (best.tier === rank && (!equipped || (best.relic && !equipped.relic))));
  if (upgrade) return {gear: best, owned: true, cost: 0};
  if (rank === run.wave && equipped) return null;
  const gear: Gear = {slot:'weapon', tier:run.wave, relic:false};
  return {gear, owned:false, cost:purchasePrice(run, gear)};
}
