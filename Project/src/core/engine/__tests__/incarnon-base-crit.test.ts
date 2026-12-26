/**
 * Perks Incarnon "Base Critical Damage Multiplier by +Nx" — #189.
 *
 * El texto suma N al multiplicador base (`BASE_FLAT`, token `WEAPON_BASE_CRIT_MULT`), no N %.
 */
import { loadEngineData } from '../bootstrap/engine-data';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { describe, it, expect } from 'vitest';
import { consume } from '../output/consume';
import { soma, SOMA_PRIME } from '../fixtures/builds';
import evolutions from '../../../../public/data/incarnon-evolutions.override.json';

await loadEngineData(new NodeAdapter());

type Stat = { label?: string; upgrade_type?: string | null };

/** Todos los stats del override, sin importar la forma del perk que los contiene. */
function collectStats(node: unknown): Stat[] {
  if (!node || typeof node !== 'object') return [];
  const own = 'upgrade_type' in node ? [node as Stat] : [];
  return [...own, ...Object.values(node).flatMap(collectStats)];
}

const baseCritStats = collectStats(evolutions).filter((s) =>
  /Base Critical Damage Multiplier/i.test(s.label ?? ''),
);

describe('Perks incarnon de crítico base (#189)', () => {
  it('los 20 perks que dicen "Base" usan el token que suma a la base', () => {
    expect(baseCritStats).toHaveLength(20);
    expect(baseCritStats.filter((s) => s.upgrade_type !== 'WEAPON_BASE_CRIT_MULT')).toEqual([]);
  });

  it('Soma Prime + Zeroed In: +0.6x se suma a la base del crítico', () => {
    const node = (perks: Record<number, string>) =>
      consume(soma({ perks })).weapon(SOMA_PRIME).node('WEAPON_ADD_CRIT_MULT');
    const without = node({});
    const withPerk = node({ 4: 'zeroed_in' });
    expect(withPerk.base_flat).toBeCloseTo(0.6, 5);
    expect(withPerk.final).toBeCloseTo(without.final + 0.6, 5);
  });
});
