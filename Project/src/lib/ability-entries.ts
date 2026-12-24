import { resolveDamageTypeTag, type Ability, type DamageType, type Warframe } from "@shared/types";
import { resolveLocalImageUrl } from "@lib/image-url";
import type { BaseStatGroup } from "@lib/format/base-stats";

export interface AbilityEntry {
  name: string;
  /** Vacío cuando los datos no alcanzan para mostrarlo. */
  text: string;
  icon?: string;
  /** Los números base, sin build. */
  groups: BaseStatGroup[];
}

/** Un texto con huecos (`|PERCENT|`) cuyo valor nadie resuelve todavía. */
const hasUnresolvedValue = (text: string) => /\|(?!DT_)\w+\|/.test(text);

/** `Damage: <DT_SLASH> |val1|` → la etiqueta, sus tipos de daño y el valor. */
function abilityGroups({ stats }: Ability): BaseStatGroup[] {
  return (stats?.groups ?? []).map((group) => ({
    title: group.label,
    rows: group.stats.map(({ label, base_value: base }) => {
      const values = Array.isArray(base) ? base : [base];
      const damageTypes = [...label.matchAll(/<(DT_\w+)>/g)]
        .map(([, tag]) => resolveDamageTypeTag(tag))
        .filter((type): type is DamageType => !!type);
      const [name, ...rest] = label.replace(/<\w+>\s*/g, "").split(":");
      const value = rest.join(":").replace(/\|val(\d)\|/g, (_, index: string) => String(values[Number(index) - 1] ?? "?"));
      return { label: name.trim(), value: value.trim(), damageTypes };
    }),
  }));
}

/** La pasiva y las habilidades de un warframe, en el orden del juego. */
export function abilityEntries(warframe: Warframe): AbilityEntry[] {
  const passive = warframe.passive_description ?? "";
  return [
    { name: "Passive", text: hasUnresolvedValue(passive) ? "" : passive, groups: [] },
    ...warframe.abilities.map((ability) => ({
      name: ability.name,
      text: ability.description,
      icon: resolveLocalImageUrl(ability.image_name),
      groups: abilityGroups(ability),
    })),
  ];
}
