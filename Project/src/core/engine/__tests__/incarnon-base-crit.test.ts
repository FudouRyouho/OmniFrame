/**
 * Perks Incarnon "Base Critical Damage Multiplier by +Nx" — #189.
 *
 * El texto suma N al multiplicador base (`BASE_FLAT`, token `WEAPON_BASE_CRIT_MULT`), no N %.
 */
import { loadEngineData } from '../bootstrap/engine-data';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { describe, it, expect } from 'vitest';
import { consume } from '../output/consume';
import { onfoot, soma, SOMA_PRIME } from '../fixtures/builds';
import evolutions from '../../../../public/data/incarnon-evolutions.override.json';

await loadEngineData(new NodeAdapter());

const BRONCO = '/Lotus/Weapons/Tenno/Pistol/HandShotGun';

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

// Perks whose text omits "Base" but add units to the base value. Assumption pending measurement (#189).
const NO_BASE_PERKS: [string, string, string][] = [
  ['angstrum-incarnon-genesis', 'paladin_virtue', 'WEAPON_BASE_CRIT_MULT'],
  ['angstrum-incarnon-genesis', 'critical_parallel', 'WEAPON_BASE_CRIT_MULT'],
  ['atomos-incarnon-genesis', 'paladin_virtue', 'WEAPON_BASE_CRIT_MULT'],
  ['bronco-incarnon-genesis', 'rain_of_lead', 'WEAPON_BASE_MULTISHOT'],
  ['furis-incarnon-genesis', 'stormburst', 'WEAPON_BASE_MULTISHOT'],
];

type Genesis = { evolutions: Record<string, Record<string, { stats?: Stat[] }>> };

describe('Incarnon perks that add units (#189)', () => {
  it.each(NO_BASE_PERKS)('%s %s uses %s', (genesis, perk, token) => {
    const tiers = (evolutions as unknown as Record<string, Genesis>)[genesis].evolutions;
    const stats = Object.values(tiers).flatMap((tier) => tier[perk]?.stats ?? []);
    const units = stats.filter((s) => /Critical Damage Multiplier|Multishot/.test(s.label ?? ''));
    expect(units.map((s) => s.upgrade_type)).toEqual([token]);
  });

  it('Bronco + Rain of Lead: +2 multishot on the base, not +2 %', () => {
    const node = (perks: Record<number, string>) =>
      consume(onfoot({ secondary: { uniqueName: BRONCO, rank: 30, evolutionPerks: perks } }, []))
        .weapon(BRONCO).node('WEAPON_ADD_MULTISHOT');
    const without = node({});
    const withPerk = node({ 4: 'rain_of_lead' });
    expect(withPerk.base_flat).toBeCloseTo(2, 5);
    expect(withPerk.final).toBeCloseTo(without.final + 2, 5);
  });
});

// Last-shot bonuses: the engine has no condition for them, so they must not apply permanently.
const LAST_SHOT_PERKS: [string, string][] = [
  ['burston-incarnon-genesis', 'forceful_finality'],
  ['torid-incarnon-genesis', 'final_fusillade'],
];

describe('Incarnon last-shot multishot (#189)', () => {
  it.each(LAST_SHOT_PERKS)('%s %s declares no token for it', (genesis, perk) => {
    const tiers = (evolutions as unknown as Record<string, Genesis>)[genesis].evolutions;
    const stats = Object.values(tiers).flatMap((tier) => tier[perk]?.stats ?? []);
    const multishot = stats.filter((s) => /Multishot/.test(s.label ?? ''));
    expect(multishot.map((s) => s.upgrade_type)).toEqual([null]);
  });
});
