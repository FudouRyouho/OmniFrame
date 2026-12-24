import { describe, expect, it } from 'vitest';
import type { BaseItem } from '@shared/types';
import { baseStatGroups } from './base-stats';

const attack = (over: object) => ({
  name: 'Normal Attack', damage: { impact: 26, slash: 8, puncture: 6 }, crit_chance: 0.15, crit_mult: 2, status_chance: 0.1125, speed: 4.67,
  falloff: { start: 18, end: 25, reduction: 0.7 }, punch_through: 0, ...over,
});
const shotgun = {
  domain: 'weapon', kind: 'primary', name: 'Boar Prime',
  stats: {
    magazine_size: 20, reload_time: 2.75, multishot: 8, accuracy: 5, noise: 'Alarming', trigger: 'Auto',
    attacks: [attack({}), attack({ name: 'Incarnon Form', damage: { heat: 100, slash: 0 }, falloff: null, punch_through: 1.5 })],
  },
} as unknown as BaseItem;
const flat = (item: BaseItem, index?: number) =>
  baseStatGroups(item, index).map(({ title, rows }) => [title, Object.fromEntries(rows.map(({ label, value }) => [label, value]))]);

describe('baseStatGroups', () => {
  it('el ataque principal suma las stats del arma y multiplica el total por los proyectiles', () => {
    expect(flat(shotgun)).toEqual([
      ['Normal Attack', {
        'Fire Rate': '4.67', Multishot: '8', Magazine: '20', Reload: '2.75s', Accuracy: '5', Trigger: 'AUTO', Noise: 'ALARMING', Falloff: '18m - 25m',
      }],
      ['Damage / Projectile', {
        'Critical Chance': '15%', 'Critical Damage': '2x', 'Status / Projectile': '11.3%', Impact: '26', Slash: '8', Puncture: '6', Total: '320',
      }],
    ]);
  });

  it('un ataque alternativo muestra sólo lo suyo', () => {
    const [general, damage] = flat(shotgun, 1);
    expect(general).toEqual(['Incarnon Form', { 'Fire Rate': '4.67', 'Punch Through': '1.5m' }]);
    expect(damage[0]).toBe('Damage');
    expect(damage[1]).toMatchObject({ Status: '11.3%', Heat: '100', Total: '100' });
    expect(damage[1]).not.toHaveProperty('Slash');
  });

  it('un cuerpo muestra las stats que tiene, y un ítem sin stats, nada', () => {
    const body = { domain: 'companion', kind: 'sentinel', name: 'Carrier', stats: { health: 350, shield: 0, armor: 50 } };
    expect(flat(body as unknown as BaseItem)).toEqual([[undefined, { Health: '350', Shield: '0', Armor: '50' }]]);
    expect(baseStatGroups({ name: 'X' } as BaseItem)).toEqual([]);
  });
});
