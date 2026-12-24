/** Los slots de cada ítem en la pantalla de Upgrade, y el índice con el que los guarda la build. */
import type { LoadoutSlot } from "@shared/types/scene-compose";
import type { ModSlotKind } from "@shared/compat/mod-compat";

export type UpgradeSlot = { uid: string; label: string } & (
  | { kind: "mod"; accepts: ModSlotKind; index: number }
  | { kind: "arcane"; index: number }
  /** Existe en el juego y el arsenal todavía no lo soporta. */
  | { kind: "unavailable" }
);

const AURA: UpgradeSlot = { uid: "aura", label: "Aura", kind: "mod", accepts: "aura", index: 100 };
const EXILUS: UpgradeSlot = { uid: "exilus", label: "Exilus", kind: "mod", accepts: "exilus", index: 101 };
const STANCE: UpgradeSlot = { uid: "stance", label: "Stance", kind: "unavailable" };

const general = (count: number): UpgradeSlot[] =>
  Array.from({ length: count }, (_, index) => ({
    uid: `mod_${index}`, label: `Mod ${index + 1}`, kind: "mod", accepts: "general", index,
  }));

const arcanes = (count: number): UpgradeSlot[] =>
  Array.from({ length: count }, (_, index) => ({
    uid: `arcane_${index}`, label: count > 1 ? `Arcane ${index + 1}` : "Arcane", kind: "arcane", index,
  }));

export const UPGRADE_SLOTS: Record<LoadoutSlot, UpgradeSlot[]> = {
  warframe: [AURA, EXILUS, ...general(8), ...arcanes(2)],
  primary: [EXILUS, ...general(8), ...arcanes(1)],
  secondary: [EXILUS, ...general(8), ...arcanes(1)],
  melee: [STANCE, EXILUS, ...general(8), ...arcanes(1)],
  companion: general(10),
  companion_weapon: general(8),
};
