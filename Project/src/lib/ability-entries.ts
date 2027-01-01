import { resolveDamageTypeTag, type Ability, type AbilityStatEntry, type AbilitySupport, type DamageType, type Warframe } from "@shared/types";
import { resolveUpgradeEntry } from "@shared/types/modifier";
import { resolveLocalImageUrl } from "@lib/image-url";
import type { BaseStatGroup } from "@lib/format/base-stats";

export interface AbilityEntry {
  name: string;
  /** Vacío cuando los datos no alcanzan para mostrarlo. */
  text: string;
  icon?: string;
  /** Lo que la app todavía no hace de ella, una línea por marca. */
  notes: string[];
  /** Los números base o, si se pasa cómo resolverlos, los de la build. */
  groups: BaseStatGroup[];
}

/** Da los valores de un renglón: uno, o los dos de un rango. `slot` es la posición de su habilidad (0 a 3). */
export type AbilityResolver = (stat: AbilityStatEntry, slot?: number) => readonly number[];

const baseOf: AbilityResolver = ({ base_value }) => (Array.isArray(base_value) ? base_value : [base_value]);
const write = (value: number | undefined) => (typeof value === "number" ? String(Number(value.toFixed(2))) : "?");

/** Un texto con huecos (`|PERCENT|`) cuyo valor nadie resuelve todavía. */
const hasUnresolvedValue = (text: string) => /\|(?!DT_)\w+\|/.test(text);

/** `Damage: <DT_SLASH> |val1|` → la etiqueta, sus tipos de daño y el valor. */
function abilityGroups({ stats }: Ability, resolve: AbilityResolver, slot: number): BaseStatGroup[] {
  return (stats?.groups ?? []).map((group) => ({
    title: group.label,
    rows: group.stats.map((stat) => {
      // El icono del dado no es adorno: el valor se multiplica por lo que salga.
      const label = stat.label.replace(/<KOUMEI_DICE_\d>/g, "⚀");
      const values = resolve(stat, slot);
      const damageTypes = [...label.matchAll(/<(DT_\w+)>/g)]
        .map(([, tag]) => resolveDamageTypeTag(tag))
        .filter((type): type is DamageType => !!type);
      const [name, ...rest] = label.replace(/<\w+>\s*/g, "").split(":");
      const value = rest.join(":").replace(/\|val(\d)\|/g, (_, index: string) => write(values[Number(index) - 1]));
      return { label: name.trim(), value: value.trim(), damageTypes };
    }),
  }));
}

/** Cada hueco toma, en orden, el valor de su renglón; si sobra alguno, el texto sigue sin resolver. */
function fillHoles(text: string, stats: AbilityStatEntry[], resolve: AbilityResolver) {
  let next = 0;
  return text.replace(/\|(?!DT_)\w+\|/g, (hole) => {
    const stat = stats[next++];
    return stat ? write(resolve(stat)[0]) : hole;
  });
}

function supportNotes(support: AbilitySupport | undefined): string[] {
  if (!support) return [];
  const own = support.status && `${support.status === "partial" ? "Parcial · " : ""}No implementado: ${support.missing}`;
  const augments = (support.augments ?? []).map(({ name, missing }) => `${name} · No implementado: ${missing}`);
  return [...(own ? [own] : []), ...augments];
}

/** Activarla mueve algo si un renglón declara su atributo o suma un golpe; las diferidas ya lo dicen. */
function activationNotes({ stats, support }: Ability): string[] {
  const applies = stats?.groups?.some((group) => group.stats.some(({ upgrade_type, extra_hit }) =>
    extra_hit || [upgrade_type ?? []].flat().some((token) => resolveUpgradeEntry(token))));
  return applies || support?.status === "not_implemented" ? [] : ["Activación · No implementado: no cambia ningún cálculo."];
}

/** La pasiva y las habilidades de un warframe, en el orden del juego. */
export function abilityEntries(warframe: Warframe, resolve: AbilityResolver = baseOf): AbilityEntry[] {
  const passive = fillHoles(warframe.passive_description ?? "", warframe.passive_stats ?? [], resolve);
  return [
    { name: "Passive", text: hasUnresolvedValue(passive) ? "" : passive, notes: supportNotes(warframe.passive_support), groups: [] },
    ...warframe.abilities.map((ability, slot) => ({
      name: ability.name,
      text: ability.description,
      notes: [...supportNotes(ability.support), ...activationNotes(ability)],
      icon: resolveLocalImageUrl(ability.image_name),
      groups: abilityGroups(ability, resolve, slot),
    })),
  ];
}
