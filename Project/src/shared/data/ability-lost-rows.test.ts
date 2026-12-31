/**
 * Cinco renglones que el parser perdía (#68), sobre el dato real y con lo que la app muestra.
 */
import { describe, expect, it } from 'vitest';
import { abilityEntries } from '@lib/ability-entries';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import type { Warframe } from '@shared/types';
import { DataRegistry } from './DataRegistry';

const warframes = await new DataRegistry(new NodeAdapter()).getDataset<Warframe>('warframes');

const valueOf = (frame: string, ability: string, label: string) =>
  abilityEntries(warframes.find((item) => item.name === frame)!).find((entry) => entry.name === ability)!
    .groups.flatMap((group) => group.rows).find((row) => row.label === label)?.value;

describe('renglones que el parser perdía', () => {
  it.each([
    // El dado va después del valor: multiplica por lo que salga.
    ['Koumei', 'Kumihimo', 'Damage', '25x ⚀'],
    ['Koumei', 'Omamori', 'Number Of Charms', '1x ⚀'],
    ['Koumei', 'Bunraku', 'Status / Enemy', '1x ⚀'],
    ['Nova', 'Antimatter Drop', 'Orb Damage', '200'],
    ['Trinity', 'Well Of Life', 'Immortality Cooldown', '60'],
  ])('%s · %s · %s', (frame, ability, label, expected) => {
    expect(valueOf(frame, ability, label)).toBe(expected);
  });
});
