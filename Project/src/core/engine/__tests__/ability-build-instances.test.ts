/** A damage ability of the build is listed as an instance, with its damage and statuses (#213). */
import { describe, expect, it } from 'vitest';
import { EnsembleStore } from '@core/intention/ensemble-store';
import { loadEngineData } from '../bootstrap/engine-data';
import { breakDownBuild } from '../output/build-breakdown';
import { RHINO } from '../fixtures/builds';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';

await loadEngineData(new NodeAdapter());

const STOMP = '/Lotus/Powersuits/PowersuitAbilities/RhinoStompAbility';

const warframe = () => {
  const store = new EnsembleStore();
  store.setItem('warframe', RHINO);
  store.setAbilities([{ uniqueName: STOMP, slot: 4 }]);
  return breakDownBuild(store.getState(), { conditionals: false }).entities.find((e) => e.slot === 'warframe')!;
};

describe('abilities as damage instances', () => {
  it('lists the damage an ability of the build deals', () => {
    const [stomp] = warframe().abilityInstances ?? [];
    expect(stomp).toMatchObject({ kind: 'ability', cause: `Ability:${STOMP}` });
    const [[type, value]] = Object.entries(stomp.damage!);
    expect(value).toBeGreaterThan(0);
    expect(stomp.statuses).toEqual([{ type, perHit: 1 }]);
  });
});
