/**
 * Damage on weapon swap (Vigorous Swap, Holster Amp) and on the first shot of each magazine (Primed and
 * Charged Chamber). Wiki rules, not measured in game.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { EnsembleStore } from '@core/intention/ensemble-store';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { loadEngineData } from '../bootstrap/engine-data';
import type { AttributeNode, SimulationEntity } from '../contracts';
import { listInstances } from '../output/build-instances';
import { consume } from '../output/consume';
import { RngProvider } from '../simulate/combat/RngProvider';
import { TimelineSimulator } from '../simulate/combat/TimelineSimulator';
import { syntheticHostile } from './hostile-entity';

const source = new NodeAdapter();
let mods: { name: string; unique_name: string; stats: { rank?: number } }[];

beforeAll(async () => {
  await loadEngineData(source);
  mods = (await source.read('mods')) as typeof mods;
});

const FRAME = '/Lotus/Powersuits/Excalibur/Excalibur';
const ITEMS = {
  primary: '/Lotus/Weapons/Tenno/Rifle/TennoSniperRifle',
  secondary: '/Lotus/Weapons/Tenno/Pistol/HeavyPistol',
  melee: '/Lotus/Weapons/Tenno/Melee/LongSword/LongSword',
} as const;

function build(slot: 'warframe' | 'primary', names: string[], flags?: Record<string, boolean>) {
  const store = new EnsembleStore();
  store.setItem('warframe', FRAME);
  for (const [channel, item] of Object.entries(ITEMS)) store.setItem(channel as keyof typeof ITEMS, item);
  names.forEach((name, index) => {
    const mod = mods.find((candidate) => candidate.name === name)!;
    store.setMod(slot, index, { uniqueName: mod.unique_name, level: mod.stats.rank ?? 0 });
  });
  return consume(store.getState(), flags && { flags }).snapshot();
}

describe('damage on weapon swap', () => {
  const impact = (entities: SimulationEntity[], channel: string) =>
    entities.find((e) => e.channel === channel)!.attributes['WEAPON_ADD_IMPACT_DAMAGE']!.final;

  it.each([['Vigorous Swap', 1.65], ['Holster Amp', 0.6]] as const)('%s adds to primary and secondary, not to melee', (name, bonus) => {
    const bare = build('warframe', [], {});
    const atRest = build('warframe', [name], {});
    const swapped = build('warframe', [name], { on_equip: true });
    for (const channel of ['primary', 'secondary']) {
      expect(impact(atRest, channel)).toBeCloseTo(impact(bare, channel));
      expect(impact(swapped, channel)).toBeCloseTo(impact(bare, channel) * (1 + bonus));
    }
    expect(impact(swapped, 'melee')).toBeCloseTo(impact(bare, 'melee'));
  });
});

describe('damage on the first shot of a magazine', () => {
  const rifle = (entities: SimulationEntity[]) => entities.find((e) => e.channel === 'primary')!;
  const total = (entity: SimulationEntity, id: string) =>
    Object.values(listInstances([entity]).find((i) => i.id === id)?.damage ?? {}).reduce((sum, v) => sum + v!, 0);

  it.each([
    [['Primed Chamber'], 2],
    [['Charged Chamber'], 1.4],
    [['Primed Chamber', 'Charged Chamber'], 2.4],
  ])('%s lists the buffed hit apart', (names, factor) => {
    const entity = rifle(build('primary', names));
    const hit = total(entity, `${entity.id}:hit`);
    expect(total(entity, `${entity.id}:first-shot`)).toBeCloseTo(hit * factor);
    expect(listInstances([entity]).find((i) => i.id === `${entity.id}:first-shot`)!.condition).toBe('on_first_shot_in_magazine');
  });

  it('a weapon without them lists nothing apart', () => {
    const entity = rifle(build('primary', []));
    expect(listInstances([entity]).some((i) => i.id.includes('first-shot'))).toBe(false);
  });

  const node = (value: number): AttributeNode => ({
    base: value, base_flat: 0, mods_add_pct: 0, total_flat: 0, multiplicative: 1, final: value,
  });
  /** 100 damage, one shot a second, no statuses. */
  const gun = (magazine: number, bonus: number) => ({
    id: 'gun', unique_name: 'gun', persistence: 'PE', tags: [],
    attributes: {
      WEAPON_ADD_IMPACT_DAMAGE: node(100), WEAPON_ADD_CRIT_MULT: node(1), WEAPON_ADD_MULTISHOT: node(1),
      WEAPON_ADD_FIRE_RATE: node(1), WEAPON_ADD_MAGAZINE_MAX: node(magazine), WEAPON_ADD_RELOAD_SPEED: node(1),
      ...(bonus ? { WEAPON_INIT_DAMAGE_MOD: node(bonus) } : {}),
    },
  }) as unknown as SimulationEntity;
  const dealt = (magazine: number, bonus: number) => {
    const result = TimelineSimulator.simulateBurst(gun(magazine, bonus), syntheticHostile({ health: 1e9 }), 7, 7, undefined, new RngProvider(42));
    return result.total_damage / result.shots_fired;
  };

  it('only the first shot of each magazine is buffed', () => {
    const plain = dealt(3, 0);
    expect(dealt(1, 100)).toBeCloseTo(plain * 2);
    // Seven seconds with a reload of one: six shots, two of them first.
    expect(dealt(3, 100)).toBeCloseTo(plain * (1 + 2 / 6));
  });
});
