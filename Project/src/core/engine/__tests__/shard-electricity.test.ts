/**
 * The Violet shard's primary electricity (#258): its own value, plus one bonus for each Crimson, Azure or
 * Violet shard equipped, itself included, whose size follows the tier of the Violet shard giving it.
 */
import { describe, expect, it } from 'vitest';
import { loadEngineData } from '@core/engine/bootstrap/engine-data';
import { breakDownBuild } from '@core/engine/output/build-breakdown';
import { DamageCombiner } from '@core/engine/resolve/hydration/DamageCombiner';
import { EnsembleStore } from '@core/intention/ensemble-store';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';

await loadEngineData(new NodeAdapter());

const shard = (color: string) => `/Lotus/Types/Gameplay/NarmerSorties/ArchonCrystal${color}`;
const VIOLET = { uniqueName: shard('Violet'), effectId: 'violet-primary-electricity-damage' };
const CRIMSON = { uniqueName: shard('Amar'), effectId: 'crimson-ability-strength' };
const AZURE = { uniqueName: shard('Boreal'), effectId: 'azure-armor' };
const TOPAZ = { uniqueName: shard('Orange'), effectId: 'topaz-radiation-ability-damage' };

/** Electricity of a hit, in percent of the damage the weapon has without shards. */
function electricity(slot: 'primary' | 'secondary', shards: { uniqueName: string; effectId: string; isTauforged: boolean }[]) {
  const weapons = { primary: '/Lotus/Weapons/Tenno/Rifle/Rifle', secondary: '/Lotus/Weapons/Tenno/Pistol/HeavyPistol' };
  const hit = (equipped: typeof shards) => {
    const store = new EnsembleStore();
    store.setItem('warframe', '/Lotus/Powersuits/Volt/Volt');
    store.setItem(slot, weapons[slot]);
    equipped.forEach((entry, index) => store.setShard(index, entry));
    const entity = breakDownBuild(store.getState(), { conditionals: false }).entities.find((e) => e.slot === slot)!;
    return entity.instances![0].damage!;
  };
  const base = Object.values(hit([])).reduce((sum, value) => sum + value!, 0);
  return ((hit(shards).electricity ?? 0) / base) * 100;
}

const tau = <T>(entry: T) => ({ ...entry, isTauforged: true });
const normal = <T>(entry: T) => ({ ...entry, isTauforged: false });

describe('Violet shard primary electricity', () => {
  it('counts itself', () => {
    expect(electricity('primary', [tau(VIOLET)])).toBeCloseTo(60);
    expect(electricity('primary', [normal(VIOLET)])).toBeCloseTo(40);
  });

  it('sizes the bonus by the tier of the Violet shard, not of the counted one', () => {
    // 45 + 5 x 15, and 30 + 5 x 10.
    expect(electricity('primary', [tau(VIOLET), tau(CRIMSON), tau(AZURE), normal(CRIMSON), normal(AZURE)])).toBeCloseTo(120);
    expect(electricity('primary', [normal(VIOLET), tau(CRIMSON), tau(AZURE), tau(CRIMSON), tau(AZURE)])).toBeCloseTo(80);
  });

  // Measured in game: Baza Prime without mods, 38.4 -> 57.6 -> 76.8 electricity over 16 base damage.
  it.each([false, true])('gives 360% with three normal, one Tauforged and an Azure shard (Tauforged: %s)', (azureTier) => {
    const shards = [normal(VIOLET), normal(VIOLET), normal(VIOLET), tau(VIOLET), { ...AZURE, isTauforged: azureTier }];
    expect(electricity('primary', shards)).toBeCloseTo(360);
  });

  it('gives 480% with three normal and two Tauforged Violet shards', () => {
    expect(electricity('primary', [normal(VIOLET), normal(VIOLET), normal(VIOLET), tau(VIOLET), tau(VIOLET)])).toBeCloseTo(480);
  });

  it('does not count other colors and does not reach the secondary', () => {
    expect(electricity('primary', [tau(VIOLET), tau(TOPAZ)])).toBeCloseTo(60);
    expect(electricity('secondary', [tau(VIOLET)])).toBe(0);
  });

  it('combines after the mods, with the innate elements in HCET order', () => {
    // The wiki's example: cold innate, heat valence, a toxin mod and the shard's electricity.
    const combined = DamageCombiner.combine(
      { WEAPON_ADD_HEAT_DAMAGE: 30, WEAPON_ADD_COLD_DAMAGE: 100 },
      [{ type: 'WEAPON_ADD_TOXIN_DAMAGE', percentage: 90, index: 0 }],
      [{ type: 'WEAPON_ADD_ELECTRICITY_DAMAGE', percentage: 60, index: 0 }],
    );
    expect(Object.keys(combined).sort()).toEqual(['WEAPON_ADD_GAS_DAMAGE', 'WEAPON_ADD_MAGNETIC_DAMAGE']);
  });
});
