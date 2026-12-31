/**
 * @domain Shared / Types / Ability
 * @SSoT docs/data/schemas/abilities/formula-patterns.md
 */

import type { DamageType } from './damage';

export type AbilityUpgradeBy =
  | 'AVATAR_ABILITY_STRENGTH'
  | 'AVATAR_ABILITY_RANGE'
  | 'AVATAR_ABILITY_DURATION'
  | 'AVATAR_ABILITY_EFFICIENCY'
  | 'ENERGY_COST'
  | 'ENERGY_DRAIN';

export const UPGRADE_BY_OPTIONS: Array<{
  value: AbilityUpgradeBy;
  label: string;
  description: string;
}> = [
  {
    value: 'AVATAR_ABILITY_STRENGTH',
    label: 'Ability Strength',
    description: 'Escala con el modificador de Ability Strength del Warframe.',
  },
  {
    value: 'AVATAR_ABILITY_RANGE',
    label: 'Ability Range',
    description: 'Escala con el modificador de Ability Range del Warframe.',
  },
  {
    value: 'AVATAR_ABILITY_DURATION',
    label: 'Ability Duration',
    description: 'Escala con el modificador de Ability Duration del Warframe.',
  },
  {
    value: 'AVATAR_ABILITY_EFFICIENCY',
    label: 'Ability Efficiency',
    description: 'Escala con Ability Efficiency. Raro — usar ENERGY_COST para costes de activación.',
  },
  {
    value: 'ENERGY_COST',
    label: 'Energy Cost',
    description: 'Coste de activación. Fórmula: (2 − EFF) × base. Mínimo 25% del base.',
  },
  {
    value: 'ENERGY_DRAIN',
    label: 'Energy Drain',
    description: 'Drain por segundo. Fórmula: (2 − EFF) × base / DUR.',
  },
];

export interface AbilityStatEntry {
  label: string;
  base_value: number | [number, number];
  upgrade_by?: AbilityUpgradeBy | AbilityUpgradeBy[];
  upgrade_type?: string | string[];
  cap?: number | [number, number];
  floor?: number | [number, number];
  helminth_base?: number;
  helminth_cap?: number;
  inverse?: boolean;
  /** The card's multiplier is 1 plus a bonus (`1.5x` = +50%), and only the bonus scales. */
  bonus?: boolean;
  /** Share of `base_value` per damage type; adds up to 1. Without it, a multi-type stat emits nothing. */
  damage_split?: Partial<Record<DamageType, number>>;
  /** 0..1. Absent means the ability always procs. */
  status_chance?: number;
  /** The stat is a share of every weapon hit, dealt as a new hit of the label's damage type. */
  extra_hit?: ExtraHit;
}

export interface ExtraHit {
  /** Always applies its own status, or rolls it with the weapon's status chance. */
  status: 'guaranteed' | 'weapon';
  /** Multiplies the share on melee weapons. */
  melee?: number;
}

export interface AbilityGroup {
  id?: string;
  label?: string;
  default_active?: boolean;
  exclusive?: boolean;
  stats: AbilityStatEntry[];
}

export interface AbilityStatsData {
  name: string;
  description: string;
  image_name: string;
  groups: AbilityGroup[];
}

/** Lo que una habilidad o pasiva hace y la app todavía no (`ability-deferred.json`, #249). Se puede usar igual. */
export interface AbilitySupport {
  status?: 'partial' | 'not_implemented';
  missing?: string;
  augments?: { name: string; missing: string }[];
}

export interface Ability {
  support?: AbilitySupport;
  unique_name: string;
  name: string;
  description: string;
  image_name: string;
  key?: number;
  cost?: number;
  cost_type?: 'energy' | 'shield' | 'time';
  powersuit?: string;
  introduced?: string;
  subsumable?: boolean;
  augments?: string[];
  weapon?: string;
  card_image?: string;
  preview?: string;
  preview_fallback?: string;
  stats?: AbilityStatsData;
}
