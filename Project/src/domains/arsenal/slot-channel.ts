/**
 * @domain Arsenal / Slot ↔ Channel
 * @status activo
 *
 * SSoT del mapeo entre los IDs de slot de la UI del Arsenal (`primary_weapon`, …) y los canales de la
 * build (`primary`, …). No duplicar: un consumidor que se arme su propio mapa diverge.
 *
 * Un slot ausente no se puede equipar todavía. Archwing, archgun y necramech faltan porque el motor
 * no carga sus datasets.
 */
import type { LoadoutSlot } from "@shared/types/scene-compose";

export const SLOT_TO_ENSEMBLE_CHANNEL: Partial<Record<string, LoadoutSlot>> = {
  warframe: "warframe",
  primary_weapon: "primary",
  secondary_weapon: "secondary",
  melee_weapon: "melee",
  companion: "companion",
  companionWeapon: "companion_weapon",
};
