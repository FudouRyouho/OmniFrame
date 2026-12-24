/**
 * Qué ítems van en cada canal del arsenal. El catálogo guarda juntas las armas, las piezas con las que
 * se construyen y otras cosas que no se equipan.
 */
import type { BaseItem } from '@shared/types';
import type { LoadoutSlot } from '@shared/types/scene-compose';

/** `part`: pieza de un ítem modular. Corresponde al canal, pero armar el ítem no está implementado. */
export type ItemFit = 'fits' | 'part' | 'no';

const PARTS: Partial<Record<LoadoutSlot, string[]>> = {
  secondary: ['Kitgun Component'],
  melee: ['Zaw Component'],
  companion: ['Pet Resource', 'Pet Parts'],
};

/** Tipos que el catálogo clasifica como arma y no van en los tres canales de armas del warframe. */
const NOT_LOADOUT_WEAPONS = new Set([
  'Companion Weapon', 'Arch-Melee', 'Amp', 'K-Drive Component', 'Conservation Prey', 'Kitgun Component', 'Zaw Component',
]);

export function itemFit(slot: LoadoutSlot, item: BaseItem): ItemFit {
  const type = item.type ?? '';
  if (PARTS[slot]?.includes(type)) return 'part';
  switch (slot) {
    case 'warframe':
    case 'companion':
      return item.domain === slot ? 'fits' : 'no';
    case 'companion_weapon':
      return type === 'Companion Weapon' ? 'fits' : 'no';
    default:
      return item.kind === slot && !NOT_LOADOUT_WEAPONS.has(type) ? 'fits' : 'no';
  }
}
