/** Una melee lista, además del golpe normal, slide, slam, pesado y slam pesado (#214). */
import { describe, it, expect } from 'vitest';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { loadEngineData } from '../bootstrap/engine-data';
import { breakDownBuild } from '../output/build-breakdown';
import { onfoot } from '../fixtures/builds';

await loadEngineData(new NodeAdapter());

const SKANA = '/Lotus/Weapons/Tenno/Melee/LongSword/SkanaPrime';
const CAUSTACYST = '/Lotus/Weapons/Infested/InfestedLich/Melee/CodaCaustacyst/CodaCaustacyst';
const PRESSURE_POINT = '/Lotus/Upgrades/Mods/Melee/WeaponMeleeDamageMod';

/** El daño total de cada golpe de la melee, por el nombre del ataque. */
const hits = (uniqueName: string, mods = {}) => {
  const [weapon] = breakDownBuild(onfoot({ melee: { uniqueName, rank: 30, mods } }, []), { conditionals: false }).entities;
  return Object.fromEntries(weapon.instances!.filter(({ kind }) => kind === 'hit')
    .map(({ attack = 'Hit', damage }) => [attack, Math.round(Object.values(damage!).reduce((sum, value) => sum + value!, 0))]));
};

describe('ataques de melee', () => {
  it('lista cada ataque con su daño base', () => {
    expect(hits(SKANA)).toEqual({ Hit: 210, 'Slide Attack': 210, 'Slam Attack': 420, 'Heavy Attack': 1050, 'Heavy Slam Attack': 630 });
  });

  it('los mods de la build alcanzan a todos', () => {
    expect(hits(SKANA, { 0: { uniqueName: PRESSURE_POINT, level: 5 } }))
      .toEqual({ Hit: 462, 'Slide Attack': 462, 'Slam Attack': 924, 'Heavy Attack': 2310, 'Heavy Slam Attack': 1386 });
  });

  it('el multiplicador sin stance queda sólo en el golpe normal', () => {
    expect(hits(CAUSTACYST)).toMatchObject({ Hit: 570, 'Slide Attack': 570, 'Heavy Attack': 1710 });
  });
});
