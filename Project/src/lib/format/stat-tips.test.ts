import { describe, expect, it } from "vitest";
import type { StatViewModel } from "@shared/view-model";
import { toArsenalEntries } from "./stat-entry";

const stat = (id: string, value: number) => ({ id, value, unit: "" }) as StatViewModel;

// Kullervo Prime, as captured in the game's upgrade screen.
const kullervo = [
  stat("AVATAR_ADD_HEALTH_MAX", 1205),
  stat("AVATAR_ADD_SHIELD_MAX", 0),
  stat("AVATAR_ADD_ARMOUR", 725),
  stat("AVATAR_ADD_ENERGY_MAX", 712.5),
  stat("AVATAR_ADD_ABILITY_DURATION", 127.5),
  stat("AVATAR_ADD_ABILITY_EFFICIENCY", 45),
  stat("AVATAR_ADD_SHIELD_RECHARGE_RATE", 100),
];

const tipOf = (stats: StatViewModel[], id: string) => toArsenalEntries(stats).find(({ key }) => key === id)?.tip;

describe("arsenal stat tooltips", () => {
  it("reads health as text only", () => {
    expect(tipOf(kullervo, "AVATAR_ADD_HEALTH_MAX")).toEqual({
      text: ["How much damage can be sustained before becoming incapacitated."],
      details: [],
    });
  });

  it("derives the shield gate and recharge from the build", () => {
    expect(tipOf(kullervo, "AVATAR_ADD_SHIELD_MAX")?.details).toEqual([
      "On Shield break become invulnerable for 0.3s or until any shields are regained. Increase invulnerability duration by increasing Max Shields.",
      "Shields recharge automatically after damage is taken, with a delay of 1 seconds",
      "Shields recharge at a rate of 15 per second. Rate scales with Max Shields.",
    ]);
  });

  it("scales the recharge rate with max shields and its bonus", () => {
    const stats = [...kullervo.slice(0, 1), stat("AVATAR_ADD_SHIELD_MAX", 900), stat("AVATAR_ADD_SHIELD_RECHARGE_RATE", 150),
      stat("AVATAR_ADD_ABILITY_EFFICIENCY", 100)];
    expect(tipOf(stats, "AVATAR_ADD_SHIELD_MAX")?.details[2]).toBe(
      "Shields recharge at a rate of 90 per second. Rate scales with Max Shields.",
    );
  });

  it("derives the damage reduction from armor", () => {
    expect(tipOf(kullervo, "AVATAR_ADD_ARMOUR")?.text[0]).toBe("Reduces damage to Health by 70.7%.");
  });

  it("shows starting energy and regeneration", () => {
    expect(tipOf(kullervo, "AVATAR_ADD_ENERGY_MAX")?.details).toEqual([
      "Start missions with <ENERGY>712.5 Energy",
      "Energy recovers at <ENERGY>0 per second",
    ]);
    expect(tipOf([...kullervo, stat("AVATAR_FLAT_ENERGY_REGEN", 0.6)], "AVATAR_ADD_ENERGY_MAX")?.details[1])
      .toBe("Energy recovers at <ENERGY>0.6 per second");
  });

  it("derives cast and channeled costs from efficiency and duration", () => {
    expect(tipOf(kullervo, "AVATAR_ADD_ABILITY_EFFICIENCY")?.details).toEqual([
      "Abilities cost 155% of their initial value",
      "Channeled Abilities cost 121.6% of their initial value. Ability Duration affects the cost.",
    ]);
  });

  it("stops both costs at their floor", () => {
    const stats = [stat("AVATAR_ADD_ABILITY_EFFICIENCY", 190), stat("AVATAR_ADD_ABILITY_DURATION", 40)];
    expect(tipOf(stats, "AVATAR_ADD_ABILITY_EFFICIENCY")?.details[0]).toBe("Abilities cost 25% of their initial value");
    expect(tipOf(stats, "AVATAR_ADD_ABILITY_EFFICIENCY")?.details[1]).toContain("cost 25%");
  });

  it("leaves other bearers without tooltips", () => {
    expect(tipOf([stat("AVATAR_ADD_HEALTH_MAX", 300)], "AVATAR_ADD_HEALTH_MAX")).toBeUndefined();
  });

  it("keeps the recharge bonus off the stat column", () => {
    expect(toArsenalEntries(kullervo).map(({ key }) => key)).not.toContain("AVATAR_ADD_SHIELD_RECHARGE_RATE");
  });
});
