/** The timeline fires what the weapon fires: its cadence, its magazine and its reload (#192). */
import { describe, expect, it } from 'vitest';
import { EnsembleStore } from '@core/intention/ensemble-store';
import { loadEngineData } from '@core/engine/bootstrap/engine-data';
import { consume } from '@core/engine/output/consume';
import { RHINO, SOMA_PRIME } from '@core/engine/fixtures/builds';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { TimelineSimulator } from '../simulate/combat/TimelineSimulator';
import { RngProvider } from '../simulate/combat/RngProvider';
import { syntheticHostile } from './hostile-entity';

await loadEngineData(new NodeAdapter());

const ACK_AND_BRUNT = '/Lotus/Weapons/Grineer/Melee/GrineerTylAxeAndBoar/RegorAxeShield';

const equipped = (slot: 'primary' | 'melee', uniqueName: string) => {
  const store = new EnsembleStore();
  store.setItem('warframe', RHINO);
  store.setItem(slot, uniqueName);
  return consume(store.getState(), { flags: {} }).snapshot().find((entity) => entity.unique_name === uniqueName)!;
};

const shots = (slot: 'primary' | 'melee', uniqueName: string, seconds: number) => {
  const weapon = equipped(slot, uniqueName);
  const target = syntheticHostile({ health: 1e15, faction: 'Tenno' });
  const run = TimelineSimulator.simulateBurst(weapon, target, seconds, seconds, undefined, new RngProvider(1));
  return { weapon, fired: run.shots_fired };
};

describe('combat clock', () => {
  it('fires at the weapon cadence until the magazine is empty, then reloads', () => {
    const { weapon, fired } = shots('primary', SOMA_PRIME, 30);
    const rate = weapon.attributes.WEAPON_ADD_FIRE_RATE!.final;
    const magazine = weapon.attributes.WEAPON_ADD_MAGAZINE_MAX!.final;
    const reload = weapon.innate_dna!.profiles!.base!.reload_time!;
    let expected = 0;
    while (expected / rate + Math.floor(expected / magazine) * reload <= 30 + 1e-9) expected++;
    expect(rate).toBeGreaterThan(10);
    expect(fired).toBe(expected);
  });

  it('a melee attacks at its attack speed', () => {
    const { weapon, fired } = shots('melee', ACK_AND_BRUNT, 30);
    const rate = (weapon.attributes.MELEE_ADD_ATTACK_SPEED ?? weapon.attributes.WEAPON_ADD_FIRE_RATE)!.final;
    expect(rate).not.toBe(1);
    expect(fired).toBe(Math.floor(30 * rate + 1e-9) + 1);
  });
});
