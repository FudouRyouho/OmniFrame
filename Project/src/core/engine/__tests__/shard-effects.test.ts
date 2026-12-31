/**
 * Every shard effect that changes a number, with the value the wiki gives it
 * (`references/wiki/archon-shards/archon-shard.wikitext`, "Shard Buffs"). Volt with reference weapons.
 */
import { describe, expect, it } from 'vitest';
import { loadEngineData } from '@core/engine/bootstrap/engine-data';
import { breakDownBuild } from '@core/engine/output/build-breakdown';
import { EnsembleStore } from '@core/intention/ensemble-store';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';

await loadEngineData(new NodeAdapter());

const shard = (color: string, effectId: string, isTauforged = false) =>
  ({ uniqueName: `/Lotus/Types/Gameplay/NarmerSorties/ArchonCrystal${color}`, effectId, isTauforged });

type Shard = ReturnType<typeof shard>;

function read(slot: string, attribute: string, shards: Shard[], mods: string[] = []) {
  const store = new EnsembleStore();
  store.setItem('warframe', '/Lotus/Powersuits/Volt/Volt');
  store.setItem('primary', '/Lotus/Weapons/Tenno/Rifle/Rifle');
  store.setItem('secondary', '/Lotus/Weapons/Tenno/Pistol/HeavyPistol');
  store.setItem('melee', '/Lotus/Weapons/Tenno/Melee/LongSword/LongSword');
  shards.forEach((entry, index) => store.setShard(index, entry));
  mods.forEach((uniqueName, index) => store.setMod('warframe', index, { uniqueName, level: 10 }));
  const entity = breakDownBuild(store.getState(), { conditionals: true }).entities.find((e) => e.slot === slot)!;
  return entity.stats.find((stat) => stat.attribute === attribute)?.value ?? 0;
}

/** [color, effect, slot, attribute, normal, tauforged]: what one shard adds. */
const ADDED: [string, string, string, string, number, number][] = [
  ['Amar', 'crimson-ability-strength', 'warframe', 'AVATAR_ADD_ABILITY_STRENGTH', 10, 15],
  ['Amar', 'crimson-ability-duration', 'warframe', 'AVATAR_ADD_ABILITY_DURATION', 10, 15],
  ['Nira', 'amber-parkour-velocity', 'warframe', 'AVATAR_ADD_PARKOUR_VELOCITY', 15, 22.5],
  ['Boreal', 'azure-energy-max', 'warframe', 'AVATAR_ADD_ENERGY_MAX', 50, 75],
  ['Boreal', 'azure-health-max', 'warframe', 'AVATAR_ADD_HEALTH_MAX', 150, 225],
  ['Boreal', 'azure-shield-capacity', 'warframe', 'AVATAR_ADD_SHIELD_MAX', 150, 225],
  ['Boreal', 'azure-armor', 'warframe', 'AVATAR_ADD_ARMOUR', 150, 225],
  ['Green', 'emerald-corrosive-stacks', 'primary', 'GAMEPLAY_FLAT_CORROSIVE_MAX_STACKS', 2, 3],
  ['Green', 'emerald-toxin-status-damage', 'primary', 'GAMEPLAY_ADD_TOXIN_STATUS_DAMAGE', 30, 45],
];

/** [color, effect, slot, attribute, normal %, tauforged %]: relative to the value without shards. */
const SCALED: [string, string, string, string, number, number][] = [
  ['Amar', 'crimson-melee-critical-damage', 'melee', 'WEAPON_ADD_CRIT_MULT', 25, 37.5],
  ['Amar', 'crimson-primary-status-chance', 'primary', 'WEAPON_ADD_STATUS_CHANCE', 25, 37.5],
  ['Amar', 'crimson-secondary-critical-chance', 'secondary', 'WEAPON_ADD_CRIT_CHANCE', 25, 37.5],
  ['Violet', 'violet-melee-critical-damage-on-energy', 'melee', 'WEAPON_ADD_CRIT_MULT', 25, 37.5],
];

describe('shard effects against the wiki table', () => {
  it.each(ADDED)('%s %s', (color, effectId, slot, attribute, normal, tauforged) => {
    const base = read(slot, attribute, []);
    expect(read(slot, attribute, [shard(color, effectId)]) - base).toBeCloseTo(normal);
    expect(read(slot, attribute, [shard(color, effectId, true)]) - base).toBeCloseTo(tauforged);
  });

  it.each(SCALED)('%s %s', (color, effectId, slot, attribute, normal, tauforged) => {
    const percent = (isTauforged: boolean) =>
      (read(slot, attribute, [shard(color, effectId, isTauforged)]) / read(slot, attribute, []) - 1) * 100;
    expect(percent(false)).toBeCloseTo(normal);
    expect(percent(true)).toBeCloseTo(tauforged);
  });

  it('doubles the Violet melee critical damage above 500 max energy', () => {
    const PRIMED_FLOW = '/Lotus/Upgrades/Mods/Warframe/Expert/AvatarPowerMaxModExpert';
    const energy = [1, 2, 3, 4].map(() => shard('Boreal', 'azure-energy-max', true));
    const violet = shard('Violet', 'violet-melee-critical-damage-on-energy');
    expect(read('warframe', 'AVATAR_ADD_ENERGY_MAX', energy, [PRIMED_FLOW])).toBeGreaterThan(500);
    const base = read('melee', 'WEAPON_ADD_CRIT_MULT', energy, [PRIMED_FLOW]);
    expect((read('melee', 'WEAPON_ADD_CRIT_MULT', [...energy, violet], [PRIMED_FLOW]) / base - 1) * 100).toBeCloseTo(50);
  });
});
