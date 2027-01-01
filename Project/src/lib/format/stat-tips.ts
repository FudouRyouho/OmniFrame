/**
 * @domain Lib / Format — the arsenal tooltip of each warframe stat
 * @SSoT references/wiki/mechanics/shield.md
 *
 * The wording is the game's. Every number comes from an engine formula; this module only reads
 * the resolved stats and writes them down.
 */
import { playerGateDuration } from "@core/engine/formulas/defense/shield-gate";
import { SHIELD_RECHARGE_DELAY, shieldRechargeRate } from "@core/engine/formulas/defense/shield-recharge";
import { tennoDamageReductionFromArmor } from "@core/engine/formulas/warframe/armor-mitigation";
import { castCost, channeledCost } from "@core/engine/formulas/warframe/energy-cost";
import type { StatViewModel } from "@shared/view-model";

export interface StatTip {
  /** What the stat does. */
  text: string[];
  /** What this build gets out of it: the lines the game marks with a diamond. */
  details: string[];
}

const num = (value: number) => String(Number(value.toFixed(1)));

type Read = (id: string, unmodded?: number) => number;

const TIPS: Record<string, (read: Read) => StatTip> = {
  AVATAR_ADD_HEALTH_MAX: () => ({
    text: ["How much damage can be sustained before becoming incapacitated."],
    details: [],
  }),
  AVATAR_ADD_SHIELD_MAX: (read) => {
    const shields = read("AVATAR_ADD_SHIELD_MAX");
    const rate = shieldRechargeRate(shields, read("AVATAR_ADD_SHIELD_RECHARGE_RATE", 100) / 100);
    return {
      text: ["Shields reduce Damage by 50% for all Damage Types except <DT_POISON_COLOR>Toxin, which bypasses shields."],
      details: [
        `On Shield break become invulnerable for ${num(playerGateDuration(shields))}s or until any shields are regained. Increase invulnerability duration by increasing Max Shields.`,
        `Shields recharge automatically after damage is taken, with a delay of ${SHIELD_RECHARGE_DELAY} seconds`,
        `Shields recharge at a rate of ${num(rate)} per second. Rate scales with Max Shields.`,
      ],
    };
  },
  AVATAR_ADD_ARMOUR: (read) => ({
    text: [
      `Reduces damage to Health by ${num(tennoDamageReductionFromArmor(read("AVATAR_ADD_ARMOUR")) * 100)}%.`,
      "Shields are not affected by Armor.",
    ],
    details: [],
  }),
  AVATAR_ADD_ENERGY_MAX: (read) => ({
    text: ["Unused Mod Capacity increases the Warframe's Energy at the start of missions."],
    details: [
      `Start missions with <ENERGY>${num(read("AVATAR_ADD_ENERGY_MAX"))} Energy`,
      `Energy recovers at <ENERGY>${num(read("AVATAR_FLAT_ENERGY_REGEN"))} per second`,
    ],
  }),
  AVATAR_ADD_ABILITY_EFFICIENCY: (read) => {
    const efficiency = read("AVATAR_ADD_ABILITY_EFFICIENCY", 100) / 100;
    const duration = read("AVATAR_ADD_ABILITY_DURATION", 100) / 100;
    return {
      text: ["Modifies the Energy cost of Warframe Abilities. Energy cost cannot be reduced below 25% of its initial value."],
      details: [
        `Abilities cost ${num(castCost(efficiency) * 100)}% of their initial value`,
        `Channeled Abilities cost ${num(channeledCost(efficiency, duration) * 100)}% of their initial value. Ability Duration affects the cost.`,
      ],
    };
  },
};

/** The tooltips of a bearer's stats. Only a warframe has them: it is the one with ability stats. */
export function statTips(stats: StatViewModel[]): Map<string, StatTip> {
  if (!stats.some(({ id }) => id === "AVATAR_ADD_ABILITY_EFFICIENCY")) return new Map();
  const values = new Map(stats.map(({ id, value }) => [id, value]));
  const read: Read = (id, unmodded = 0) => values.get(id) ?? unmodded;
  return new Map(stats.flatMap(({ id }) => (TIPS[id] ? [[id, TIPS[id](read)] as const] : [])));
}
