/** Las stats base de un ítem del catálogo, agrupadas como en el tooltip del juego. */
import type { ArchwingWeapon, BaseItem, Weapon, WeaponAttack } from "@shared/types";
import { getDamageTypeDefinition, type DamageType } from "@shared/types";
import { getDamageLabels } from "@lib/i18n/damage-labels";

export interface BaseStat {
  label: string;
  value: string;
  damageTypes?: DamageType[];
}

export interface BaseStatGroup {
  title?: string;
  rows: BaseStat[];
}

type Armed = Weapon | ArchwingWeapon;

const num = (value: number, digits = 2) => String(Number(value.toFixed(digits)));
const pct = (value: number, digits = 1) => `${num(value * 100, digits)}%`;

const BODY_STATS = [
  ["Health", "health"],
  ["Shield", "shield"],
  ["Armor", "armor"],
  ["Energy", "energy"],
  ["Sprint Speed", "sprint_speed"],
] as const;

export const attacksOf = (item: BaseItem): WeaponAttack[] => (item as Partial<Weapon>).stats?.attacks ?? [];

function attackGroups(item: Armed, index: number): BaseStatGroup[] {
  const { stats, kind } = item as Weapon;
  const attack = attacksOf(item)[index];
  const isMain = index === 0;
  const isMelee = kind === "melee" || kind === "archmelee";
  // Las stats del arma (cargador, multishot…) son del ataque principal.
  const own = isMain ? stats : undefined;
  const shots = own?.multishot || 1;
  const each = shots > 1 ? " / Projectile" : "";

  const general: BaseStat[] = [];
  const add = (label: string, value: number | string | null | undefined, format: (value: never) => string = String) => {
    if (value) general.push({ label, value: format(value as never) });
  };
  const upper = (text: string) => text.toUpperCase();
  add(isMelee ? "Attack Speed" : "Fire Rate", attack.speed, num);
  if (!isMelee) add("Multishot", own?.multishot, num);
  add("Magazine", own?.magazine_size);
  add("Reload", own?.reload_time, (v: number) => `${num(v)}s`);
  add("Accuracy", own?.accuracy, (v: number) => num(v, 1));
  add("Trigger", own?.trigger, upper);
  add("Noise", own?.noise, upper);
  add("Range", own?.range, (v: number) => `${num(v)}m`);
  add("Combo Duration", own?.combo_duration, (v: number) => `${num(v)}s`);
  add("Punch Through", attack.punch_through, (v: number) => `${num(v)}m`);
  if (attack.falloff) add("Falloff", `${num(attack.falloff.start)}m - ${num(attack.falloff.end)}m`);

  const labels = getDamageLabels();
  const damage = Object.entries(attack.damage ?? {}).flatMap(([type, value]) => (value ? [{ type, value }] : []));
  const total = damage.reduce((sum, { value }) => sum + value, 0) * shots;
  return [
    { title: attack.name, rows: general },
    {
      title: `Damage${each}`,
      rows: [
        { label: "Critical Chance", value: pct(attack.crit_chance ?? 0) },
        { label: "Critical Damage", value: `${num(attack.crit_mult ?? 0)}x` },
        { label: `Status${each}`, value: pct(attack.status_chance ?? 0) },
        ...damage.map(({ type, value }) => {
          const damageType = getDamageTypeDefinition(type)?.key;
          return { label: (damageType && labels[damageType as keyof typeof labels]) ?? type, value: num(value, 1), damageTypes: damageType && [damageType] };
        }),
        { label: "Total", value: num(total, 1) },
      ],
    },
  ];
}

export function baseStatGroups(item: BaseItem, attackIndex = 0): BaseStatGroup[] {
  if (attacksOf(item).length > 0) return attackGroups(item as Armed, attackIndex);
  const stats = (item as { stats?: Partial<Record<string, unknown>> }).stats ?? {};
  const rows = BODY_STATS.flatMap(([label, key]) => {
    const value = stats[key];
    return typeof value === "number" ? [{ label, value: num(value) }] : [];
  });
  return rows.length > 0 ? [{ rows }] : [];
}
