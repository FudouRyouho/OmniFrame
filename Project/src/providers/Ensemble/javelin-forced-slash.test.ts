/** Each javelin forces a Slash status on top of its 10 % status chance, on both Excalibur (#188). */
import { describe, expect, it } from 'vitest';
import { AbilityRepository } from '@core/engine/resolve/hydration/AbilityRepository';
import { loadEngineData } from '@core/engine/bootstrap/engine-data';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';

await loadEngineData(new NodeAdapter());

const JAVELINS = [
  '/Lotus/Powersuits/PowersuitAbilities/RadialJavelinAbility',
  '/Lotus/Powersuits/PowersuitAbilities/UmbraRadialJavelinAbility',
];

describe('radial javelin forced slash', () => {
  it.each(JAVELINS)('%s declares it on its damage emission', (ability) => {
    const forced = AbilityRepository.getEmissions(ability, '', []).map(({ instance }) => instance.forcedProcs);
    expect(forced).toContainEqual(['slash']);
  });
});
