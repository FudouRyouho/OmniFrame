/**
 * La Saryn medida en el juego, reducida a lo que el motor modela. Lo que se fija no son los números de
 * la build —de eso se ocupan los otros tests— sino que la explicación dé el mismo resultado que el motor.
 */
import { loadEngineData } from '../bootstrap/engine-data';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { describe, it, expect } from 'vitest';
import { breakDownBuild, type EntityBreakdown, type StatFormula } from '../output/build-breakdown';
import { bearerAt, writeLoadoutBearer } from '@shared/types/scene-compose';
import { onfoot, soma } from '../fixtures/builds';

await loadEngineData(new NodeAdapter());

const MOD = {
  BLIND_RAGE: '/Lotus/Upgrades/Mods/Warframe/DualStat/CorruptedPowerEfficiencyWarframe',
  GALVANIZED_SAVVY: '/Lotus/Upgrades/Mods/Shotgun/WeaponStatusChanceSPMod',
  GALVANIZED_HELL: '/Lotus/Upgrades/Mods/Shotgun/WeaponFireIterationsSPMod',
  PRIMED_RAVAGE: '/Lotus/Upgrades/Mods/Shotgun/Expert/WeaponCritDamageModExpert',
  PRIMED_CHILLING_GRASP: '/Lotus/Upgrades/Mods/Shotgun/Expert/WeaponFreezeDamageModExpert',
  SHOTGUN_ELEMENTALIST: '/Lotus/Upgrades/Mods/Shotgun/ShotgunStatusDamageDuoMod',
  ACID_SHELLS: '/Lotus/Upgrades/Mods/Shotgun/Event/ProjectNightwatch/SobekNightwatchMod',
  PRIMED_PRESSURE_POINT: '/Lotus/Upgrades/Mods/Melee/Expert/WeaponMeleeDamageModExpert',
  PRIMED_FEVER_STRIKE: '/Lotus/Upgrades/Mods/Melee/Expert/WeaponToxinDamageModExpert',
  CONDITION_OVERLOAD: '/Lotus/Upgrades/Mods/Melee/WeaponDamageIfVictimProcActive',
};
const ROAR = '/Lotus/Powersuits/PowersuitAbilities/RhinoRoarAbility';
const EMERALD = {
  uniqueName: '/Lotus/Types/Gameplay/NarmerSorties/ArchonCrystalGreen', effectId: 'emerald-toxin-status-damage', isTauforged: true,
};

const saryn = onfoot({
  warframe: {
    uniqueName: '/Lotus/Powersuits/Saryn/SarynPrime', rank: 30,
    mods: { 0: { uniqueName: MOD.BLIND_RAGE, level: 10 } },
    shards: [EMERALD, EMERALD],
    abilities: [{ uniqueName: ROAR }],
  },
  primary: {
    uniqueName: '/Lotus/Weapons/Grineer/KuvaLich/LongGuns/Sobek/KuvaSobek', rank: 40, activeProfile: 'base',
    mods: {
      0: { uniqueName: MOD.GALVANIZED_SAVVY, level: 10 },
      1: { uniqueName: MOD.GALVANIZED_HELL, level: 10 },
      2: { uniqueName: MOD.ACID_SHELLS, level: 5 },
      3: { uniqueName: MOD.PRIMED_RAVAGE, level: 10 },
      5: { uniqueName: MOD.PRIMED_CHILLING_GRASP, level: 10 },
      6: { uniqueName: MOD.SHOTGUN_ELEMENTALIST, level: 5 },
    },
  },
  melee: {
    uniqueName: '/Lotus/Weapons/Tenno/Melee/Axe/DualInfestedAxesWeapon', rank: 30, activeProfile: 'base',
    mods: {
      3: { uniqueName: MOD.PRIMED_PRESSURE_POINT, level: 10 },
      4: { uniqueName: MOD.CONDITION_OVERLOAD, level: 5 },
      5: { uniqueName: MOD.PRIMED_FEVER_STRIKE, level: 10 },
    },
  },
});

const PRIMARY = 'squad.0.primary', MELEE = 'squad.0.melee', WARFRAME = 'squad.0.warframe';
const entityOf = (breakdown: ReturnType<typeof breakDownBuild>, id: string) => breakdown.entities.find((e) => e.id === id)!;
const statOf = (entity: EntityBreakdown, attribute: string) => entity.stats.find((s) => s.attribute === attribute)!;

/** La fórmula escrita en `StatFormula`, hecha cuenta. */
function solve({ base, terms, scaledBy }: StatFormula, entity: EntityBreakdown, baseDamage: number): number {
  const sum = (bucket: string) => terms.filter((t) => t.bucket === bucket).reduce((total, t) => total + t.amount, 0);
  const factor = terms.filter((t) => t.bucket === 'multiplicative').reduce((total, t) => total * t.amount, 1);
  const pools = scaledBy.reduce((total, pool) => total * (statOf(entity, pool).value / statOf(entity, pool).base), 1);
  const whole = base + (baseDamage * sum('share')) / 100;
  return ((whole + sum('base_flat')) * (1 + sum('mods_add_pct') / 100) + sum('total_flat')) * factor * pools;
}

describe.each([true, false])('breakDownBuild, condiciones %s', (conditionals) => {
  const breakdown = breakDownBuild(saryn, { conditionals });

  it('cada fórmula da el número del motor', () => {
    const innate: Record<string, number> = { [PRIMARY]: 0, [MELEE]: 0 };
    for (const id of [PRIMARY, MELEE]) {
      innate[id] = entityOf(breakdown, id).stats.filter((s) => s.scaledBy.length > 0).reduce((total, s) => total + s.base, 0);
      expect(innate[id]).toBeGreaterThan(0);
    }
    for (const entity of breakdown.entities) {
      for (const stat of entity.stats) expect(solve(stat, entity, innate[entity.id] ?? 0)).toBeCloseTo(stat.value, 4);
    }
  });

  it('cada pieza de la build figura una vez, también las que el motor no usa', () => {
    expect(breakdown.sources).toHaveLength(13);
    expect(new Set(breakdown.sources.map(({ id }) => id)).size).toBe(13);
    expect(breakdown.sources.find((s) => s.uniqueName === MOD.ACID_SHELLS)).toMatchObject({ landsIn: [], dps: {} });
  });
});

describe('cuánto aporta cada pieza', () => {
  const on = breakDownBuild(saryn, { conditionals: true });
  const off = breakDownBuild(saryn, { conditionals: false });
  const source = (breakdown: typeof on, uniqueName: string) => breakdown.sources.find((s) => s.uniqueName === uniqueName)!;

  it('sin la pieza el DPS es el que dice el multiplicador', () => {
    const primary = bearerAt(saryn, 'primary')!;
    const mods = { ...primary.mods };
    delete mods[3];
    const rest = breakDownBuild(writeLoadoutBearer(saryn, 'primary', { ...primary, mods }), { conditionals: true });
    expect(source(on, MOD.PRIMED_RAVAGE).dps[PRIMARY]).toBeCloseTo(entityOf(on, PRIMARY).path!.gun!.burst / entityOf(rest, PRIMARY).path!.gun!.burst, 9);
  });

  it('Galvanized Hell: con condiciones multiplica por (1 + 230%) y en reposo por (1 + 110%)', () => {
    expect(source(on, MOD.GALVANIZED_HELL).dps[PRIMARY]).toBeCloseTo(3.3, 6);
    expect(source(off, MOD.GALVANIZED_HELL).dps[PRIMARY]).toBeCloseTo(2.1, 6);
  });

  it('Roar multiplica las dos armas y Blind Rage llega a ellas a través de Roar', () => {
    expect(Object.keys(source(on, ROAR).dps).sort()).toEqual([MELEE, PRIMARY]);
    expect(source(on, MOD.BLIND_RAGE).landsIn.every(({ entity }) => entity === WARFRAME)).toBe(true);
    expect(source(on, MOD.BLIND_RAGE).dps[PRIMARY]).toBeGreaterThan(1);
  });

  it('en una melee la velocidad de ataque cuenta, aunque su DPS no se conozca', () => {
    const berserker = '/Lotus/Upgrades/Mods/Melee/WeaponCritFireRateBonusMod';
    const melee = bearerAt(saryn, 'melee')!;
    const fast = writeLoadoutBearer(saryn, 'melee', { ...melee, mods: { ...melee.mods, 6: { uniqueName: berserker, level: 5 } } });
    const breakdown = breakDownBuild(fast, { conditionals: true });
    expect(source(breakdown, berserker).dps[MELEE]).toBeGreaterThan(1);
    expect(entityOf(breakdown, MELEE).path).toMatchObject({ total: expect.any(Number) });
    expect(entityOf(breakdown, MELEE).path!.gun).toBeUndefined();
  });

  it('el trayecto se rehace con los números de las stats', () => {
    const primary = entityOf(on, PRIMARY), value = (attribute: string) => statOf(primary, attribute).value, { path } = primary;
    const total = primary.stats.filter((s) => s.scaledBy.length > 0).reduce((sum, s) => sum + s.value, 0);
    const { burst, sustained, reloadTime } = path!.gun!;
    expect(path!.total).toBeCloseTo(total, 6);
    expect(path!.averageCrit).toBeCloseTo(1 + (value('WEAPON_ADD_CRIT_CHANCE') / 100) * (value('WEAPON_ADD_CRIT_MULT') - 1), 6);
    expect(path!.averageShot).toBeCloseTo(total * path!.averageCrit * value('WEAPON_ADD_MULTISHOT'), 4);
    expect(burst).toBeCloseTo(path!.averageShot * value('WEAPON_ADD_FIRE_RATE'), 4);
    const magazine = value('WEAPON_ADD_MAGAZINE_MAX');
    expect(sustained).toBeCloseTo((path!.averageShot * magazine) / (magazine / value('WEAPON_ADD_FIRE_RATE') + reloadTime), 4);
  });

  it('lo que sólo sube los DoT aterriza en el arma y no le cambia el DPS', () => {
    const shards = on.sources.filter(({ kind }) => kind === 'shard');
    expect(shards).toHaveLength(2);
    for (const shard of shards) {
      expect(shard.landsIn).toContainEqual({ entity: PRIMARY, attribute: 'GAMEPLAY_ADD_TOXIN_STATUS_DAMAGE' });
      expect(shard.dps).toEqual({});
    }
  });

  it('Condition Overload supone en el objetivo los tipos de estado de cada arma, y sólo con condiciones', () => {
    expect(source(on, MOD.CONDITION_OVERLOAD).dps[MELEE]).toBeGreaterThan(1);
    expect(source(off, MOD.CONDITION_OVERLOAD).dps).toEqual({});
    expect(entityOf(on, MELEE).assumedStatusTypes).toBeGreaterThan(0);
    expect(entityOf(off, MELEE).assumedStatusTypes).toBeUndefined();
  });
});

describe('perks de Incarnon', () => {
  it('se identifican por tier y su término dice de cuál sale', () => {
    const build = soma({ perks: { 4: 'zeroed_in' } });
    const perk = breakDownBuild(build, { conditionals: true }).sources.find(({ kind }) => kind === 'perk')!;
    expect(perk).toMatchObject({ id: 'squad.0.primary:perk:4', uniqueName: 'zeroed_in' });
    expect(perk.landsIn).toEqual([{ entity: 'squad.0.primary', attribute: 'WEAPON_ADD_CRIT_MULT' }]);
    expect(perk.dps['squad.0.primary']).toBeGreaterThan(1);
  });
});
