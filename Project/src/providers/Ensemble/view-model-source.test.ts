/**
 * La lente D1: la UI ve lo mismo que la consola, y el motor corre una vez por cambio de build.
 */
import { describe, it, expect } from 'vitest';
import { EnsembleStore } from '@core/intention/ensemble-store';
import { loadEngineData } from '@core/engine/bootstrap/engine-data';
import { consume } from '@core/engine/output/consume';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import type { BaseItem } from '@shared/types';
import type { LoadoutSlot } from '@shared/types/scene-compose';
import { project } from '@shared/view-model';
import { createViewModelSource } from './view-model-source';
import { abilityAxesOf } from './use-ability-values';

const source = new NodeAdapter();
await loadEngineData(source);
const [warframes, weapons, companions] = (await Promise.all(
  ['warframes', 'weapons', 'companions'].map((name) => source.read(name)),
)) as BaseItem[][];

const VOLT = '/Lotus/Powersuits/Volt/Volt';
const SOMA_PRIME = '/Lotus/Weapons/Tenno/LongGuns/PrimeSoma/PrimeSomaRifle';
const ARGON_SCOPE = { uniqueName: '/Lotus/Upgrades/Mods/Rifle/Event/CritChanceWhileAimingRifleMod', level: 5 };
const SERRATION = { uniqueName: '/Lotus/Upgrades/Mods/Rifle/WeaponDamageAmountMod', level: 10 };

describe('createViewModelSource', () => {
  it('sin nada equipado no hay entidades', () => {
    expect(createViewModelSource(new EnsembleStore())()).toEqual({ entities: [] });
  });

  it('equipar un mod mueve las stats, y coinciden con la proyección directa de la escena', () => {
    const store = new EnsembleStore();
    const read = createViewModelSource(store);
    store.setItem('warframe', VOLT);
    store.setItem('primary', SOMA_PRIME);
    const before = read();
    store.setMod('primary', 0, SERRATION);
    const after = read();
    expect(after.entities.map((entity) => entity.channel)).toEqual(['warframe', 'primary']);
    expect(after.entities[1].stats).not.toEqual(before.entities[1].stats);
    expect(after).toEqual(project(consume(store.getState(), { flags: {} }).snapshot()));
  });

  it('un bono condicional no se suma: el arsenal muestra la build en reposo', () => {
    const store = new EnsembleStore();
    const read = createViewModelSource(store);
    store.setItem('primary', SOMA_PRIME);
    const before = read();
    store.setMod('primary', 0, ARGON_SCOPE);
    const allConditions = project(consume(store.getState()).snapshot());
    expect(allConditions.entities[0].stats).not.toEqual(before.entities[0].stats);
    expect(read().entities[0].stats).toEqual(before.entities[0].stats);
  });

  it('devuelve la misma referencia mientras la build no cambia', () => {
    const store = new EnsembleStore();
    const read = createViewModelSource(store);
    store.setItem('warframe', VOLT);
    const first = read();
    expect(read()).toBe(first);
    store.setItem('primary', SOMA_PRIME);
    expect(read()).not.toBe(first);
  });

  // Un ítem que el motor no pudiera leer tiraría en el render y dejaría la app en blanco.
  it('todo lo que el arsenal ofrece para equipar llega al contrato con stats', () => {
    const offers: [LoadoutSlot, BaseItem[]][] = [
      ['warframe', warframes],
      ['primary', weapons.filter((weapon) => weapon.kind === 'primary')],
      ['secondary', weapons.filter((weapon) => weapon.kind === 'secondary')],
      ['melee', weapons.filter((weapon) => weapon.kind === 'melee')],
      ['companion', companions],
    ];
    const failures: string[] = [];
    for (const [slot, items] of offers) {
      expect(items.length, slot).toBeGreaterThan(0);
      for (const item of items) {
        const store = new EnsembleStore();
        store.setItem(slot, item.unique_name);
        try {
          const { entities } = createViewModelSource(store)();
          if (!entities[0]?.stats.length) failures.push(`${slot}: ${item.name} sin stats`);
        } catch (error) {
          failures.push(`${slot}: ${item.name} — ${(error as Error).message}`);
        }
      }
    }
    expect(failures).toEqual([]);
  });
});

describe('abilityAxesOf', () => {
  const INTENSIFY = { uniqueName: '/Lotus/Upgrades/Mods/Warframe/AvatarAbilityStrengthMod', level: 5 };

  it('los ejes salen de las stats del warframe, donde 1 es la base', () => {
    const store = new EnsembleStore();
    const read = createViewModelSource(store);
    expect(abilityAxesOf(read())).toBeNull();
    store.setItem('warframe', VOLT);
    expect(abilityAxesOf(read())).toEqual({ strength: 1, duration: 1, range: 1, efficiency: 1 });
    store.setMod('warframe', 0, INTENSIFY);
    expect(abilityAxesOf(read())!.strength).toBeCloseTo(1.3);
  });
});
