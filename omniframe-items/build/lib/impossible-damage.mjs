/** Ningún daño del juego se acerca; por encima es memoria sin inicializar que DE publica (gaps.md §G-6). */
const MAX_DAMAGE = 1e6

/**
 * Quita el `damage` derivado de un `damagePerShot` imposible, también en los componentes. El crudo de
 * DE queda intacto. Sin `damage` el ítem queda como cuando DE publicaba todos esos valores en 0.
 */
export function dropImpossibleDamage(categories) {
  let dropped = 0
  const walk = (item) => {
    if (item.damage && item.damagePerShot?.some((value) => Math.abs(value) > MAX_DAMAGE)) {
      delete item.damage
      dropped++
    }
    for (const component of item.components ?? []) if (component && typeof component === 'object') walk(component)
  }
  for (const items of Object.values(categories)) items.forEach(walk)
  return dropped
}
