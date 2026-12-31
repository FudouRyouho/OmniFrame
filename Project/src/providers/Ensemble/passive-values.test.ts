/**
 * Las pasivas sobre el dato real: el texto sale de `passives.json` y cada hueco de
 * `passives-stats.override.json`. Los valores son de las cartas capturadas y, sin carta, de la wiki.
 */
import { describe, expect, it } from 'vitest';
import { EnsembleStore } from '@core/intention/ensemble-store';
import { loadEngineData } from '@core/engine/bootstrap/engine-data';
import { scaleAbilityStat } from '@core/engine/formulas/ability/ability-scaling';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { DataRegistry } from '@shared/data/DataRegistry';
import { abilityEntries } from '@lib/ability-entries';
import type { Warframe } from '@shared/types';
import { createViewModelSource } from './view-model-source';
import { abilityAxesOf } from './use-ability-values';

const source = new NodeAdapter();
await loadEngineData(source);
const warframes = await new DataRegistry(source).getDataset<Warframe>('warframes');

const INTENSIFY = { uniqueName: '/Lotus/Upgrades/Mods/Warframe/AvatarAbilityStrengthMod', level: 5 };

function passiveOf(name: string, mods: typeof INTENSIFY[] = []) {
  const warframe = warframes.find((item) => item.name === name)!;
  const store = new EnsembleStore();
  store.setItem('warframe', warframe.unique_name);
  mods.forEach((mod, slot) => store.setMod('warframe', slot, mod));
  const axes = abilityAxesOf(createViewModelSource(store)())!;
  return abilityEntries(warframe, (stat) => scaleAbilityStat(stat, axes))[0].text;
}

describe('pasivas con el dato real', () => {
  it('ningún warframe se queda sin el texto de su pasiva', () => {
    const empty = warframes.filter((warframe) => !abilityEntries(warframe)[0].text).map((warframe) => warframe.name);
    expect(empty).toEqual([]);
  });

  it('cada hueco tiene exactamente un valor, con su nombre', () => {
    for (const warframe of warframes) {
      const holes = [...(warframe.passive_description ?? '').matchAll(/\|(?!DT_)(\w+)\|/g)].map(([, hole]) => hole);
      const labels = (warframe.passive_stats ?? []).map((stat) => stat.label.split(':')[0]);
      expect(labels, warframe.name).toEqual(holes);
    }
  });

  it('la velocidad de Khora crece con la fuerza y el resto no se mueve', () => {
    expect(passiveOf('Khora')).toContain('15%');
    expect(passiveOf('Khora', [INTENSIFY])).toContain('19.5%');
    expect(passiveOf('Ash', [INTENSIFY])).toBe(passiveOf('Ash'));
  });
});
