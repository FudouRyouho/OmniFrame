/**
 * @domain Engine / Formulas / Warframe — what an ability costs
 * @SSoT references/wiki/mechanics/channeled-abilities.wikitext §Energy drain
 *
 * Both costs come back as a share of the base cost (1 = unmodded). `efficiency` and `duration`
 * are shares too: 0.45 is the 45% the arsenal shows.
 */
const MIN_COST = 0.25;
const MAX_CHANNELED_COST = 1.75;
const MAX_CAST_EFFICIENCY = 1.75;

export function castCost(efficiency: number): number {
  return Math.max(MIN_COST, 2 - Math.min(efficiency, MAX_CAST_EFFICIENCY));
}

/** Efficiency goes uncapped here: past 175% it still offsets a short duration. */
export function channeledCost(efficiency: number, duration: number): number {
  return Math.min(MAX_CHANNELED_COST, Math.max(MIN_COST, (2 - efficiency) / duration));
}
