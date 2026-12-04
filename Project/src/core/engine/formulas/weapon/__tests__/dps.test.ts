import { describe, expect, it } from "vitest";
import { averageShot, weaponDps } from "../dps";

describe("weaponDps", () => {
  it("mantiene los disparos por cargador al aumentar multishot", () => {
    const input = { fireRate: 2, magSize: 10, reloadTime: 5 };
    const single = weaponDps({ ...input, multishot: 1, damagePerShot: averageShot(100, 1, 1) });
    const double = weaponDps({ ...input, multishot: 2, damagePerShot: averageShot(100, 1, 2) });

    expect(single).toEqual({ burst: 200, sustained: 100 });
    expect(double).toEqual({ burst: 400, sustained: 200 });
  });

  it("conserva el DPS con multishot 1 y recarga normal", () => {
    expect(weaponDps({ damagePerShot: 120, fireRate: 3, magSize: 12, multishot: 1, reloadTime: 2 }))
      .toEqual({ burst: 360, sustained: 240 });
  });
});
