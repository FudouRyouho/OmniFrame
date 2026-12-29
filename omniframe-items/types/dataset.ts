/**
 * Forma de los datasets que produce la generación y consume la app.
 *
 * Sólo entra un tipo si la generación lo usa: lo que la app deriva de los datos (iconos, alias, efectos,
 * entidades hidratadas) vive en `Project/src/shared/types`, que además reexporta éstos.
 *
 * Son sólo tipos: así nada de este paquete llega a la app compilada.
 */

// ─── Taxonomía ───────────────────────────────────────────────────────────────

export type ItemDomain = 'warframe' | 'weapon' | 'companion' | 'mod' | 'arcane' | 'vehicle';

export type ItemKind = 
  | 'warframe' 
  | 'primary' | 'secondary' | 'melee' 
  | 'mod' | 'arcane' 
  | 'sentinel' | 'pet' | 'hound' | 'moa' 
  | 'archgun' | 'archmelee' 
  | 'necramech' | 'archwing';

export type ItemFamily = 
  | 'warframe' | 'prime' | 'kuva' | 'tenet' | 'prisma' | 'wraith' | 'vandal' 
  | 'robotic' | 'beast' | 'infested'
  | 'companion' | 'companion weapon'
  | 'mod' | 'augment' | 'exilus' | 'stance'
  | 'arcane' | 'vehicle' | 'unknown'
  // Weapon Types
  | 'rifle' | 'shotgun' | 'pistol' | 'dual_pistols' | 'melee' | 'polearm' | 'sword' | 'dagger' | 'hammer' | 'bow' | 'launcher' | 'sniper_rifle' | 'thrown'
  | string; // Fallback para tipos dinámicos de warframe-items

/**
 * Taxonomia canonica de polarity types.
 *
 * Unifica AP_ANY y AP_UNIVERSAL del fork bajo el nombre canonico 'omni'.
 */
export type PolarityType =
  | 'madurai'
  | 'vazarin'
  | 'naramon'
  | 'zenurik'
  | 'unairu'
  | 'penjaga'
  | 'umbra'
  | 'omni'

// ─── Daño y ataques ──────────────────────────────────────────────────────────

export type DamageType =
  | 'impact' | 'puncture' | 'slash'
  | 'heat' | 'cold' | 'electricity' | 'toxin'
  | 'blast' | 'corrosive' | 'gas' | 'magnetic' | 'radiation' | 'viral'
  | 'void' | 'tau' | 'true' | 'none';

export type DamageMap = Partial<Record<DamageType, number>> & { [key: string]: number | undefined }

export type WeaponShotType = 'AoE' | 'Projectile' | 'Hit-Scan' | 'Thrown' | 'DoT' | 'unknown'

export interface WeaponAttack {
  name: string
  damage?: DamageMap
  total_damage?: number
  crit_chance?: number | null
  crit_mult?: number | null
  status_chance?: number | null
  speed?: number | null
  shot_type?: WeaponShotType | null
  flight?: number | null
  falloff?: { start: number; end: number; reduction: number } | null
  slide?: string | null
  charge_time?: number | null
  punch_through?: number | null
  /**
   * Dispersión del cono en grados, sin mods. El par —no el escalar `accuracy` del arma—
   * es el dato del que sale todo: `accuracy = 100 / ((min + max) / 2)`, una media que
   * pierde la dispersión (dos armas con el mismo `accuracy` pueden abrir muy distinto).
   *
   * Viene de `Module:Weapons/data` vía omniframe-items; el Public Export no lo publica.
   * `null` = la fuente no lo trae para este ataque, y ausente ≠ 0 (0 sería puntería
   * perfecta). Los AoE no lo llevan a propósito: no responden a modificadores de precisión.
   */
  min_spread?: number | null
  max_spread?: number | null
}

// ─── Estadísticas ────────────────────────────────────────────────────────────

/**
 * Estadísticas de combate (para armas y ataques).
 */
export interface CombatStats {
  damage: DamageMap;
  total_damage: number;
  crit_chance: number;
  crit_mult: number;
  status_chance: number;
  
  fire_rate?: number;
  magazine_size?: number;
  reload_time?: number;
  multishot?: number;
  accuracy?: number;
  noise?: string;
  trigger?: string;
  disposition?: number;
  
  range?: number;
  attack_speed?: number;
  combo_duration?: number;
  follow_through?: number;
  blocking_angle?: number;
  /** Melee only: damage per impact of the first neutral hit without a stance, set by its weapon class. */
  stanceless_multiplier?: number;
  /** Melee only: total damage of the first heavy attack, before combo. */
  heavy_attack_damage?: number;
  
  attacks?: WeaponAttack[];
}

/**
 * Estadísticas de supervivencia (para Warframes, Compañeros, Vehículos).
 */
export interface LivingStats {
  health: number;
  shield: number;
  armor: number;
  energy?: number;
  sprint_speed?: number;
}

/**
 * Estadísticas de Mods.
 */
export interface ModStats {
  base_drain: number;
  rank: number;
  upgrade_types: string[];
  level_stats?: Array<{ stats?: string[] | null }>;
}

// ─── Mods y arcanos ──────────────────────────────────────────────────────────

export type ModClass = 'Primed' | 'Galvanized' | 'Archon' | 'Amalgam' | 'Riven';

export type ArcaneCategory = 'warframe' | 'primary' | 'secondary' | 'melee' | 'amp' | 'operator' | 'unknown'
export type ArcaneCompatName = 'warframe' | 'primary' | 'shotgun' | 'bow' | 'secondary' | 'kitgun' | 'melee' | 'zaw' | 'amp' | 'operator' | 'unknown'
