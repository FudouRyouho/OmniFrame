import { describe, expect, it } from 'vitest';
import type { EntityBreakdown, StatFormula } from '@providers/Ensemble/use-build-breakdown';
import { sectionsOf, type Piece } from './formula-text';

const stat = (attribute: string, over: Partial<StatFormula>): StatFormula => ({ attribute, base: 0, terms: [], scaledBy: [], value: 0, ...over });
const weapon = (stats: StatFormula[], path: EntityBreakdown['path'] = { total: 0, averageCrit: 1, averageShot: 0 }): EntityBreakdown =>
  ({ id: 'w', slot: 'primary', uniqueName: 'w', stats, path });
const written = (pieces: Piece[]) => pieces.map(({ text }) => text).join('');
const rowsOf = (entity: EntityBreakdown) => sectionsOf(entity).flatMap(({ rows }) => rows);
const expression = (one: StatFormula, rest: StatFormula[] = []) =>
  written(rowsOf(weapon([one, ...rest])).find(({ id }) => id === one.attribute)!.expression);

describe('sectionsOf: la expresión de cada stat', () => {
  it('base y porcentajes, cada número con su pieza', () => {
    const crit = stat('WEAPON_ADD_CRIT_CHANCE', {
      base: 5, value: 25, terms: [{ bucket: 'mods_add_pct', amount: 187, source: 'a' }, { bucket: 'mods_add_pct', amount: 213, source: 'b' }],
    });
    const row = rowsOf(weapon([crit]))[0];
    expect(row).toMatchObject({ label: 'crit chance', value: '25%' });
    expect(written(row.expression)).toBe('5% × (1 + 187% + 213%)');
    expect(row.expression.filter(({ source }) => source)).toEqual([{ text: '187%', source: 'a' }, { text: '213%', source: 'b' }]);
  });

  it('lo que suma a la base va antes del porcentaje y lo plano, después', () => {
    expect(expression(stat('WEAPON_ADD_CRIT_MULT', {
      base: 2, terms: [{ bucket: 'base_flat', amount: 0.6 }, { bucket: 'mods_add_pct', amount: -15 }, { bucket: 'total_flat', amount: 1.2 }],
    }))).toBe('(2x + 0.6x) × (1 − 15%) + 1.2x');
  });

  it('un pool sin base empieza por sus sumandos', () => {
    expect(expression(stat('WEAPON_ADD_STATUS_DAMAGE', {
      value: 170, terms: [{ bucket: 'total_flat', amount: 90 }, { bucket: 'total_flat', amount: 80 }],
    }))).toBe('90% + 80%');
  });

  it('un factor multiplica la suma entera', () => {
    expect(expression(stat('AVATAR_ADD_SHIELD_MAX', {
      base: 300, terms: [{ bucket: 'total_flat', amount: 50 }, { bucket: 'multiplicative', amount: 0.2 }],
    }))).toBe('(300 + 50) × 0.2x');
  });

  it('un tipo de daño: lo que trae el arma, sus mods y los pools que lo multiplican', () => {
    const damage = stat('WEAPON_ADD_DAMAGE', { base: 100, value: 265 });
    const faction = stat('GAMEPLAY_MULT_FACTION_DAMAGE', { base: 100, value: 100 });
    const pools = ['WEAPON_ADD_DAMAGE', 'GAMEPLAY_MULT_FACTION_DAMAGE'];
    const slash = stat('WEAPON_ADD_SLASH_DAMAGE', { base: 100, value: 265, scaledBy: pools });
    const viral = stat('WEAPON_ADD_VIRAL_DAMAGE', {
      scaledBy: pools, terms: [{ bucket: 'share', amount: 60, source: 'a' }, { bucket: 'share', amount: 165, source: 'b' }],
    });
    // El pool que no cambia nada no se escribe.
    expect(expression(slash, [damage, faction])).toBe('100 × 2.65x');
    expect(expression(viral, [slash, damage, faction])).toBe('100 × (60% + 165%) × 2.65x');
  });

  it('sin nada que la modifique, la stat queda sin expresión', () => {
    expect(expression(stat('WEAPON_ADD_ACCURACY', { base: 20, value: 20 }))).toBe('');
  });
});

describe('sectionsOf: el trayecto', () => {
  const stats = [
    stat('WEAPON_ADD_CRIT_CHANCE', { base: 50, value: 50 }), stat('WEAPON_ADD_CRIT_MULT', { base: 3, value: 3 }),
    stat('WEAPON_ADD_MULTISHOT', { base: 2, value: 2 }), stat('WEAPON_ADD_FIRE_RATE', { base: 4, value: 4 }),
    stat('WEAPON_ADD_MAGAZINE_MAX', { base: 8, value: 8 }), stat('WEAPON_ADD_HEAT_DAMAGE', { base: 10, value: 10, scaledBy: ['WEAPON_ADD_DAMAGE'] }),
    stat('WEAPON_ADD_DAMAGE', { base: 10, value: 10 }),
  ];
  const gun = weapon(stats, { total: 10, averageCrit: 2, averageShot: 40, gun: { burst: 160, sustained: 80, reloadTime: 2, cadence: { shotsPerSecond: 4, chargeTime: 0, wait: "fire-rate" } } });
  const melee = weapon(stats, { total: 10, averageCrit: 2, averageShot: 20 });
  const path = (entity: EntityBreakdown) => Object.fromEntries(sectionsOf(entity).find(({ title }) => title === 'DPS')!.rows.map(({ label, value, expression: e }) => [label, `${value} = ${written(e)}`]));

  it('un arma de fuego llega al DPS sostenido', () => {
    expect(path(gun)).toEqual({
      'average critical': '2x = 1 + 50% × (3x − 1)',
      'average shot': '40 = 10 × 2x × 2',
      'burst DPS': '160 = 40 × 4',
      'sustained DPS': '80 = 40 × 8 / (8 / 4 + 2s reload)',
    });
  });

  it('shows the shots per second behind a charged shot and a bow', () => {
    const dps = { burst: 100, sustained: 50, reloadTime: 2 };
    const gunWith = (cadence: { shotsPerSecond: number; chargeTime: number; wait: 'fire-rate' | 'reload' }) =>
      path(weapon(stats, { total: 10, averageCrit: 2, averageShot: 40, gun: { ...dps, cadence } }));

    expect(gunWith({ shotsPerSecond: 2.5, chargeTime: 0.15, wait: 'fire-rate' })).toMatchObject({
      'shots per second': '2.5 = 1 / (0.15s charge + 1 / 4)',
      'burst DPS': '100 = 40 × 2.5',
      'sustained DPS': '50 = 40 × 8 / (8 / 2.5 + 2s reload)',
    });
    expect(gunWith({ shotsPerSecond: 0.4, chargeTime: 0.5, wait: 'reload' })).toMatchObject({
      'shots per second': '0.4 = 1 / (0.5s charge + 2s reload)',
      'sustained DPS': '50 = 40 × 0.4',
    });
  });

  it('una melee llega al golpe: su DPS no se conoce', () => {
    expect(path(melee)).toEqual({ 'average critical': '2x = 1 + 50% × (3x − 1)', 'average hit': '20 = 10 × 2x' });
  });

  it('un warframe sólo tiene stats', () => {
    const { path: _, ...frame } = weapon([stat('AVATAR_ADD_HEALTH_MAX', { base: 100, value: 100 }), stat('AVATAR_ADD_ABILITY_RANGE', { base: 100, value: 100 })]);
    expect(sectionsOf(frame).map(({ title, rows }) => [title, ...rows.map(({ label }) => label)])).toEqual([[undefined, 'health'], ['Ability', 'range']]);
  });

  it('un arma se reparte como el panel de stats, y al final su DPS', () => {
    expect(sectionsOf(melee).map(({ title }) => title)).toEqual([undefined, 'Damage', 'DPS']);
    expect(sectionsOf(melee)[1].rows.map(({ label }) => label)).toEqual(['crit chance', 'crit multiplier', 'heat', 'damage', 'total']);
  });
});
