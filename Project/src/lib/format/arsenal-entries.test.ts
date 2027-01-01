import { describe, it, expect } from "vitest";
import type { StatViewModel } from "@shared/view-model";
import { toArsenalEntries } from "./stat-entry";
import { groupStats } from "./stat-groups";

const stat = (id: string, value: number): StatViewModel => ({ id, value, unit: "" });
const rows = (stats: StatViewModel[]) => toArsenalEntries(stats).map(({ label, value }) => `${label} ${value}`);

describe("toArsenalEntries", () => {
  // Captura del arsenal (Coda Bassocyst): total 37.015,1. El juego muestra los tipos redondeados.
  it("closes the damage group with the total of every projectile instead of the base damage", () => {
    const stats = [
      stat("WEAPON_ADD_DAMAGE", 500), stat("WEAPON_ADD_MULTISHOT", 3.32443),
      stat("WEAPON_ADD_RADIATION_DAMAGE", 50.4), stat("WEAPON_ADD_BLAST_DAMAGE", 2090.9),
      stat("WEAPON_ADD_VIRAL_DAMAGE", 6937.5), stat("WEAPON_ADD_MAGNETIC_DAMAGE", 2055.6),
    ];
    expect(rows(stats)).not.toContain("DAMAGE 500");
    const total = groupStats(toArsenalEntries(stats)).at(-1)!.rows.at(-1)!;
    expect(total.label).toBe("TOTAL");
    expect(Math.abs(Number(total.value) - 37015.1)).toBeLessThan(1);
  });

  it("counts one hit for a weapon without multishot", () => {
    const stats = [stat("WEAPON_ADD_DAMAGE", 90), stat("WEAPON_ADD_SLASH_DAMAGE", 60), stat("WEAPON_ADD_IMPACT_DAMAGE", 30)];
    expect(rows(stats).at(-1)).toBe("TOTAL 90");
  });

  // A percent of a physical damage the weapon does not have adds nothing, and the game lists no row (#285).
  it("lists no damage type the weapon does not deal", () => {
    const stats = [
      stat("WEAPON_ADD_DAMAGE", 140), stat("WEAPON_ADD_SLASH_DAMAGE", 0),
      stat("WEAPON_ADD_IMPACT_DAMAGE", 126), stat("WEAPON_ADD_PUNCTURE_DAMAGE", 14),
      stat("WEAPON_FLAT_PUNCH_THROUGH", 0),
    ];
    const listed = rows(stats);
    expect(listed).not.toContainEqual(expect.stringContaining("SLASH"));
    expect(listed).toContainEqual(expect.stringContaining("PUNCH THROUGH"));
    expect(listed.at(-1)).toBe("TOTAL 140");
  });

  it("adds no total to a bearer that is not a weapon", () => {
    expect(rows([stat("AVATAR_ADD_HEALTH_MAX", 100)])).toEqual([expect.not.stringContaining("TOTAL")]);
  });
});
