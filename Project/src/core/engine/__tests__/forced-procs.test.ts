/** An ability can force a status on top of its status chance; the emission declares it (#188). */
import { describe, expect, it } from 'vitest';
import { AbilityRepository } from '../resolve/hydration/AbilityRepository';

AbilityRepository.load({
  javelin: { groups: [{ stats: [
    { label: 'Damage: <DT_PUNCTURE> |val1|', base_value: 100, status_chance: 0.1, forced_procs: ['slash'] },
    { label: 'Wave Damage: <DT_IMPACT> |val1|', base_value: 50 },
  ] }] },
});

describe('forced procs', () => {
  it('travels with the emission, apart from its status chance', () => {
    const [javelin, wave] = AbilityRepository.getEmissions('javelin', '', []);
    expect(javelin.instance.forcedProcs).toEqual(['slash']);
    expect(javelin.instance.statusChance).toBe(0.1);
    expect(wave.instance.forcedProcs).toBeUndefined();
  });
});
