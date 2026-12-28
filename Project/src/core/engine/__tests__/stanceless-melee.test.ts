/** The class multiplier travels from `weapons.json` to the listed hit (#208). */
import { describe, it, expect } from 'vitest';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { loadEngineData } from '../bootstrap/engine-data';
import { consume } from '../output/consume';
import { listInstances } from '../output/build-instances';
import { nikana } from '../fixtures/builds';
import { ItemRepository } from '../resolve/hydration/ItemRepository';

await loadEngineData(new NodeAdapter());

const CODA_CAUSTACYST = '/Lotus/Weapons/Infested/InfestedLich/Melee/CodaCaustacyst/CodaCaustacyst';

describe('stanceless melee', () => {
  it('a scythe hydrates with the multiplier of its class', () => {
    expect(ItemRepository.getDNA(CODA_CAUSTACYST)?.stanceless_multiplier).toBe(2);
  });

  it('a nikana keeps its hit as it is', () => {
    const [hit] = listInstances(consume(nikana(false)).snapshot());
    expect(Object.values(hit.damage ?? {}).reduce((n, v) => n + v, 0)).toBeCloseTo(198, 0);
  });
});
