/**
 * @domain Engine / Resolve / Umbrales de build
 * @SSoT docs/semantic/conditions.md §Umbral
 *
 * Las condiciones `with_<stat>_over|below_N` no dependen del combate: salen de las stats que la build
 * resuelve. Se contestan acá y la condición se reescribe antes de que el motor la evalúe.
 */
import { conditionTokens, type ConditionInput } from "@shared/types/condition";
import type { AttributeId, Modifier, SimulationEntity } from "../contracts";

export interface Threshold {
  comparison: "over" | "below";
  limit: number;
}

/** De quién es la stat que mide el umbral: del warframe o del arma que recibe el efecto. */
const STATS: Record<string, { attribute: AttributeId; of: "warframe" | "target" }> = {
  energy_max: { attribute: "AVATAR_ADD_ENERGY_MAX", of: "warframe" },
  armor: { attribute: "AVATAR_ADD_ARMOUR", of: "warframe" },
  crit_chance: { attribute: "WEAPON_ADD_CRIT_CHANCE", of: "target" },
};

const TOKEN = new RegExp(`^with_(${Object.keys(STATS).join("|")})_(over|below)_(\\d+)$`);

export const thresholdMet = ({ comparison, limit }: Threshold, value: number): boolean =>
  comparison === "over" ? value > limit : value < limit;

export const isThreshold = (token: string): boolean => TOKEN.test(token);

/** Clave de la respuesta: el mismo token puede cumplirse en un arma y no en otra. */
const answerKey = (modifier: Modifier, token: string): string => `${modifier.target_entity}:${token}`;

/** Qué umbrales cumple cada receptor, leído de las entidades ya resueltas. */
export function meetThresholds(
  modifiers: readonly Modifier[], entities: readonly SimulationEntity[],
): Map<string, boolean> {
  const warframe = entities.find((entity) => entity.channel === "warframe");
  const answers = new Map<string, boolean>();
  for (const modifier of modifiers) {
    for (const token of conditionTokens(modifier.condition)) {
      const [, stat, comparison, limit] = TOKEN.exec(token) ?? [];
      if (!stat) continue;
      const { attribute, of } = STATS[stat];
      const owner = of === "warframe" ? warframe : entities.find(({ id }) => id === modifier.target_entity);
      const value = owner?.attributes[attribute]?.final;
      answers.set(answerKey(modifier, token), value !== undefined && thresholdMet(
        { comparison: comparison as Threshold["comparison"], limit: Number(limit) }, value,
      ));
    }
  }
  return answers;
}

/**
 * Reescribe cada condición con los umbrales ya contestados: el cumplido desaparece de la condición y
 * el incumplido se lleva al modifier (o su alternativa, en un `any`). `answer` devuelve `undefined`
 * para el token que hay que dejar como está.
 */
export function applyThresholds(
  modifiers: readonly Modifier[], answer: (key: string, token: string) => boolean | undefined,
): Modifier[] {
  return modifiers.flatMap((modifier) => {
    const tokens = conditionTokens(modifier.condition);
    const answered = new Map(tokens.filter(isThreshold).map((token) => [token, answer(answerKey(modifier, token), token)]));
    if (![...answered.values()].some((value) => value !== undefined)) return [modifier];

    const any = typeof modifier.condition === "object" && modifier.condition !== null && "any" in modifier.condition;
    const rest = tokens.filter((token) => answered.get(token) === undefined);
    const met = tokens.filter((token) => answered.get(token) === true);
    const unmet = tokens.filter((token) => answered.get(token) === false);

    if (any ? met.length > 0 : unmet.length === 0 && rest.length === 0) return [{ ...modifier, condition: undefined }];
    if (any ? rest.length === 0 : unmet.length > 0) return [];
    const condition: ConditionInput = any ? { any: rest } : { all: rest };
    return [{ ...modifier, condition }];
  });
}
