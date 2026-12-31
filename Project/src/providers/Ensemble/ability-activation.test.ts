/**
 * El aviso de activación (#255) contra el motor real: cada habilidad de cada warframe se activa con armas
 * equipadas, y lleva el aviso si y sólo si no mueve ningún atributo ni suma una instancia de daño.
 */
import { describe, expect, it } from 'vitest';
import { EnsembleStore } from '@core/intention/ensemble-store';
import { loadEngineData } from '@core/engine/bootstrap/engine-data';
import { breakDownBuild } from '@core/engine/output/build-breakdown';
import { changedAttributes } from '@core/engine/output/effect-support';
import { abilityEntries } from '@lib/ability-entries';
import { toOverrideAbilityId } from '@shared/data/ability-id';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { DataRegistry } from '@shared/data/DataRegistry';
import type { Warframe } from '@shared/types';
import type { Scene } from '@shared/types/scene';

const source = new NodeAdapter();
await loadEngineData(source);
const warframes = await new DataRegistry(source).getDataset<Warframe>('warframes');

const WEAPONS = {
  primary: '/Lotus/Weapons/Tenno/Rifle/Rifle',
  secondary: '/Lotus/Weapons/Tenno/Pistol/HeavyPistol',
  melee: '/Lotus/Weapons/Tenno/Melee/LongSword/LongSword',
} as const;

const NOTE = 'Activación · No implementado: no cambia ningún cálculo.';

/** What each weapon hits with, as Advanced lists it. */
const instances = (scene: Scene) =>
  JSON.stringify(breakDownBuild(scene, { conditionals: true }).entities.map((entity) => entity.instances));

function changes(warframe: Warframe, uniqueName: string) {
  const store = new EnsembleStore();
  store.setItem('warframe', warframe.unique_name);
  Object.entries(WEAPONS).forEach(([slot, weapon]) => store.setItem(slot as keyof typeof WEAPONS, weapon));
  const base = store.getState();
  store.setAbilities([{ uniqueName: toOverrideAbilityId(uniqueName) }]);
  const mounted = store.getState();
  return changedAttributes(base, mounted).size > 0 || instances(base) !== instances(mounted);
}

describe('aviso de habilidades que no cambian nada', () => {
  it('coincide con lo que mueve el motor', () => {
    const wrong: string[] = [];
    let silent = 0;
    for (const warframe of warframes) {
      abilityEntries(warframe).slice(1).forEach((entry, index) => {
        const ability = warframe.abilities[index];
        // Las diferidas (#249) ya dicen «No implementado».
        if (ability.support?.status === 'not_implemented') return;
        const moves = changes(warframe, ability.unique_name);
        if (!moves) silent++;
        if (entry.notes.includes(NOTE) === moves) wrong.push(`${warframe.name} · ${entry.name}`);
      });
    }
    expect(silent).toBeGreaterThan(0);
    expect(wrong).toEqual([]);
  }, 180_000);
});
