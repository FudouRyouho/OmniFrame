/**
 * @domain Engine / Contracts
 * @SSoT docs/domains/engine/design/damage-flow-model.md
 *
 * Qué hace nacer un golpe: suceso → regla → producto. Una habilidad o un arcano se describe con datos;
 * si alguno necesitara un `if` con su nombre, lo que está mal es este contrato.
 *
 * **Termina siempre, y es por construcción:** las reglas se aplican sólo a los golpes del arma. Lo que
 * nace de una regla no dispara ninguna, que es lo que la fuente dice de un Extra Hit.
 */
import type { DamageType } from '@shared/types';

/** Un golpe nuevo por una parte de lo que emitió el que lo disparó. Hereda su crítico. */
export interface ShareProduct {
  kind: 'share';
  type: DamageType;
  /** 0,6 = 60 % del daño emitido: con mods y crítico, antes de mirar al enemigo. Ya escalado. */
  share: number;
  /** Si pone siempre su propio estado o lo tira con la chance del arma. */
  status: 'guaranteed' | 'weapon';
}

/**
 * Repite lo primero que el golpe hizo nacer; si no hizo nacer nada, repite el golpe. El golpe vuelve a
 * tirar crítico; lo que nació de él ya lo heredó, y sale igual (`ingame-tests/extra-hit.md`).
 */
export interface RepeatProduct {
  kind: 'repeat';
}

export interface HitRule {
  /** De dónde sale: `Ability:<unique_name>` o `Arcane:<unique_name>`. */
  id: string;
  /** 0..1. */
  chance: number;
  /** Sólo la dispara un crítico de este nivel exacto (1 = amarillo). Ausente = cualquier golpe. */
  crit_tier?: number;
  product: ShareProduct | RepeatProduct;
}
