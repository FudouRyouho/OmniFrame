/**
 * Stacking sources in the static mode: every source at its own cap (#190, #191).
 */
import { describe, it, expect } from 'vitest';
import { loadEngineData } from '../bootstrap/engine-data';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { consume } from '../output/consume';
import { cedo, soma, onfoot, SOMA_PRIME, CEDO_PRIME } from '../fixtures/builds';
import evolutions from '../../../../public/data/incarnon-evolutions.override.json';

await loadEngineData(new NodeAdapter());

type Stat = { label?: string; upgrade_type?: string | null; max_stacks?: number };

function collectStats(node: unknown): Stat[] {
  if (!node || typeof node !== 'object') return [];
  const own = 'upgrade_type' in node ? [node as Stat] : [];
  return [...own, ...Object.values(node).flatMap(collectStats)];
}

const capInLabel = (stat: Stat) => stat.label?.match(/Stacks (?:up to )?(\d+)x/i)?.[1];
const stacking = collectStats(evolutions).filter((s) => s.upgrade_type && capInLabel(s));

const FURIS = '/Lotus/Weapons/Tenno/Pistol/AutoPistol';

describe('Incarnon perks with stacks (#190)', () => {
  it('every one declares the cap its text states', () => {
    expect(stacking.length).toBeGreaterThan(20);
    expect(stacking.filter((s) => s.max_stacks !== Number(capInLabel(s)))).toEqual([]);
  });

  const fireRate = (context?: Parameters<typeof consume>[1]) => consume(
    onfoot({ secondary: { uniqueName: FURIS, rank: 30, evolutionPerks: { 4: 'headcracker' } } }, []), context,
  ).weapon(FURIS).node('WEAPON_ADD_FIRE_RATE');

  it('Headcracker: the cap by default, the declared stacks otherwise, nothing at rest', () => {
    expect(fireRate().mods_add_pct).toBeCloseTo(50, 5);
    const declared = { variables: { [`stack_decay:incarnon:${FURIS}:headcracker`]: 3 } };
    expect(fireRate(declared).mods_add_pct).toBeCloseTo(15, 5);
    expect(fireRate({ flags: {} }).mods_add_pct).toBeCloseTo(0, 5);
  });

  it('Fresh Havoc: stacks add to the base damage', () => {
    const node = consume(soma({ perks: { 4: 'fresh_havoc' } })).weapon(SOMA_PRIME).node('WEAPON_ADD_DAMAGE');
    expect(node.base_flat).toBeCloseTo(12, 5);
    expect(node.mods_add_pct).toBeCloseTo(0, 5);
  });
});

describe('Galvanized Condition Overload (#191)', () => {
  // Cedo Prime carries Galvanized Savvy: +40% per status type and stack, two stacks, over 165% of mods.
  const damage = (variables: Record<string, number>) =>
    consume(cedo(true), { variables }).weapon(CEDO_PRIME).node('WEAPON_ADD_DAMAGE').mods_add_pct;

  it('counts its stacks at the cap by default', () => {
    expect(damage({ status_type_count: 2 })).toBeCloseTo(165 + 40 * 2 * 2, 0);
  });

  it('adds nothing at rest, even with status types on the target', () => {
    const atRest = consume(cedo(true), { flags: {}, variables: { status_type_count: 2 } });
    expect(atRest.weapon(CEDO_PRIME).node('WEAPON_ADD_DAMAGE').mods_add_pct).toBeCloseTo(165, 0);
  });

  it('keeps the declared stacks', () => {
    expect(damage({ status_type_count: 2, active_stacks: 1 })).toBeCloseTo(165 + 40 * 2, 0);
  });
});
