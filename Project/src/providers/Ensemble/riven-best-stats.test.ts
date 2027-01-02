/** The best stats a Riven can have for a build, by sustained DPS (#294). */
import { beforeAll, describe, expect, it } from 'vitest';
import { loadEngineData } from '@core/engine/bootstrap/engine-data';
import { EnsembleStore } from '@core/intention/ensemble-store';
import { traitRule, rivenProblems } from '@lib/riven';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { bestRivenStats } from './riven-best-stats';

const source = new NodeAdapter();
let mods: { name: string; unique_name: string; stats: { rank?: number } }[];

beforeAll(async () => {
  await loadEngineData(source);
  mods = (await source.read('mods')) as typeof mods;
});

const searchOn = (names: string[] = []) => {
  const store = new EnsembleStore();
  store.setItem('secondary', '/Lotus/Weapons/Tenno/Pistol/HeavyPistol');
  names.forEach((name, i) => {
    const mod = mods.find((m) => m.name === name)!;
    store.setMod('secondary', i, { uniqueName: mod.unique_name, level: mod.stats.rank ?? 0 });
  });
  return bestRivenStats({ scene: store.getState(), channel: 'secondary', weapon: 'Lex', rivenClass: 'pistol' });
};

describe('bestRivenStats', () => {
  it('returns five savable Rivens, best first, each above the build without one', () => {
    const { baseline, results } = searchOn(['Hornet Strike']);
    expect(results).toHaveLength(5);
    expect(results.map((r) => r.output)).toEqual([...results.map((r) => r.output)].sort((a, b) => b - a));
    for (const { riven, output } of results) {
      expect(rivenProblems(riven, 'pistol')).toEqual([]);
      expect(output).toBeGreaterThan(baseline);
      expect(riven.traits.filter((t) => !t.curse).some((t) => traitRule(t.trait).notComputed)).toBe(false);
    }
  });

  it('gives equal results one place, listing every set of positives', () => {
    const { results } = searchOn();
    expect(new Set(results.map((r) => r.output.toFixed(3))).size).toBe(results.length);
    const third = results.find((r) => r.ties.length > 1)!.ties.map((set) => set.at(-1));
    expect(third).toEqual(expect.arrayContaining(['heat', 'cold', 'toxin']));
  });

  it('groups the negatives that cost nothing instead of ranking them', () => {
    const [best] = searchOn().results;
    const curse = best.riven.traits.find((t) => t.curse)!;
    expect(best.negatives).toContain(curse.trait);
    expect(best.negatives.length).toBeGreaterThan(1);
    expect(best.negatives).not.toContain('impact');
    expect(best.negatives).not.toContain('zoom');
  });

  it('depends on what the build already has', () => {
    const ids = (names: string[]) => searchOn(names).results.map((r) => r.riven.traits.filter((t) => !t.curse).map((t) => t.trait).join());
    expect(ids([])).not.toEqual(ids(['Hornet Strike', 'Barrel Diffusion', 'Lethal Torrent']));
  });
});
