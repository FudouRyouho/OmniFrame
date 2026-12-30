/** La cadencia de un arma de carga suma el tiempo de carga; los arcos, además, recargan cada disparo (#129). */
import { describe, it, expect } from 'vitest';
import { NodeAdapter } from '@shared/data/adapters/NodeAdapter';
import { loadEngineData } from '../bootstrap/engine-data';
import { breakDownBuild } from '../output/build-breakdown';
import { onfoot } from '../fixtures/builds';

await loadEngineData(new NodeAdapter());

const OPTICOR = '/Lotus/Weapons/Corpus/LongGuns/CrpBFG/CrpBFG';
const LANKA = '/Lotus/Weapons/ClanTech/Energy/Railgun';
const DREAD = '/Lotus/Weapons/Tenno/Bows/StalkerBow';
const SPEED_TRIGGER = '/Lotus/Upgrades/Mods/Rifle/WeaponFireRateMod';

const gun = (uniqueName: string, activeProfile: string, mods = {}) => {
  const scene = onfoot({ primary: { uniqueName, rank: 30, mods, activeProfile } }, []);
  return breakDownBuild(scene, { conditionals: false }).entities[0].path!;
};

/** Disparos por segundo detrás del burst DPS. */
const rate = (...args: Parameters<typeof gun>) => {
  const path = gun(...args);
  return path.gun!.burst / path.averageShot;
};

describe('charge weapon cadence', () => {
  it('adds the charge time to the shot interval', () => {
    expect(rate(OPTICOR, 'charged_shot')).toBeCloseTo(1 / 3, 4);
  });

  it('gives a radial attack the cadence of the shot that fires it', () => {
    expect(rate(OPTICOR, 'charged_shot_aoe')).toBeCloseTo(1 / 3, 4);
  });

  it('shortens both charge and interval with fire rate mods', () => {
    expect(rate(OPTICOR, 'charged_shot', { 0: { uniqueName: SPEED_TRIGGER, level: 5 } })).toBeCloseTo(1.6 / 3, 4);
  });

  it('uses only the charge time when the weapon ignores fire rate', () => {
    expect(rate(LANKA, 'charged_shot')).toBeCloseTo(1, 4);
    expect(rate(LANKA, 'partially_charged_shot')).toBeCloseTo(1 / 0.33, 4);
  });

  it('counts a reload after every bow shot, so sustained equals burst', () => {
    expect(rate(DREAD, 'charged_shot')).toBeCloseTo(1 / 1.2, 4);
    expect(rate(DREAD, 'uncharged_shot')).toBeCloseTo(1 / 0.7, 4);
    const { gun: dps } = gun(DREAD, 'charged_shot');
    expect(dps!.sustained).toBeCloseTo(dps!.burst, 4);
  });

  it('treats the incarnon form of a bow as a magazine weapon', () => {
    expect(rate(DREAD, 'incarnon_form_charged_shot')).toBeCloseTo(1 / (0.6 + 1 / 1.5), 4);
  });
});
