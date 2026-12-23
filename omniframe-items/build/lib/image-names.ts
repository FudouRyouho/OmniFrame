import { createHash } from 'node:crypto'

import type { ImageManifest, Item, Warnings } from '../../harvest/build/types/shared.ts'

const PRIORITY: Record<string, number> = {
  Warframes: -1, Archwing: 0, Primary: 1, Secondary: 2, Melee: 3,
  'Arch-Gun': 4, 'Arch-Melee': 5, Railjack: 7, Sentinels: 8, SentinelWeapons: 8,
  Pets: 9, Mods: 10, Arcanes: 11, Relics: 12, Quests: 13, Gear: 14,
  Resources: 15, Fish: 16, Skins: 17, Glyphs: 18, Sigils: 19, Node: 20,
  Enemy: 21, Misc: 22,
}

/**
 * Derivado de `Build.dedupImageNames` de upstream: deja un `imageName` por imagen. Muta `data` in-place.
 *
 * Upstream renombra con la categoría y no mira si ese nombre ya está tomado: con tres mods del mismo
 * basename, el segundo y el tercero terminaban en el mismo archivo y uno mostraba el arte del otro
 * (#100). Acá el que llega después lleva además un número.
 */
export function dedupImageNames(
  data: Record<string, Item[]>,
  manifest: ImageManifest,
  warnings: Pick<Warnings, 'failedImage'>,
  customCategories: string[],
): void {
  const items = Object.values(data).flat()
  const noImage = items.filter((i) => !i.imageName)
  const hasImage = items.filter((i) => i.imageName)

  const itemsByImageName: Record<string, Item[]> = {}
  for (const item of hasImage) {
    if (warnings.failedImage.includes(item.name)) {
      item.imageName = 'missing.png'
      noImage.push(item)
      continue
    }
    ;(itemsByImageName[item.imageName] ??= []).push(item)
  }

  const hashMap = manifest.reduce<Record<string, string>>((acc, entry) => {
    const hash = entry.textureLocation.split('!')[1] ?? createHash('md5').update(entry.textureLocation).digest('hex')
    acc[entry.uniqueName] = hash
    return acc
  }, {})

  const textureByName = new Map<string, string | undefined>()
  const relicRegex = /Relic(?:Lith|Meso|Neo|Axi)[A-D]/
  const processedItems: Item[] = []
  for (const imageName of Object.keys(itemsByImageName)) {
    const group = itemsByImageName[imageName]!
    if (group.length === 1) {
      processedItems.push(...group)
      continue
    }

    // Components, Generic y Relics comparten imagen a propósito; OmegaMod es la base de los rivens.
    if (
      imageName.includes('Component') ||
      imageName.includes('Generic') ||
      relicRegex.test(imageName) ||
      imageName.includes('OmegaMod')
    ) {
      processedItems.push(...group)
      continue
    }

    group.sort((a, b) => {
      if (
        (a.productCategory || b.productCategory) &&
        customCategories.includes(a.productCategory ?? b.productCategory ?? '')
      ) {
        return (
          (PRIORITY[a.productCategory ?? a.category] ?? Infinity) -
          (PRIORITY[b.productCategory ?? b.category] ?? Infinity)
        )
      }
      return (PRIORITY[a.category] ?? Infinity) - (PRIORITY[b.category] ?? Infinity)
    })

    const mainItem = group[0]!
    processedItems.push(mainItem)

    const seen = new Set<string>([mainItem.uniqueName])
    for (const item of group.slice(1)) {
      // No se renombran duplicados exactos: el dedupe del stringify los elimina al escribir.
      const texture = hashMap[item.uniqueName]
      if (!seen.has(item.uniqueName) && texture !== hashMap[mainItem.uniqueName]) {
        item.imageName = freeName(imageName, item.category, texture)
      }
      processedItems.push(item)
      seen.add(item.uniqueName)
    }
  }

  /** `<nombre><categoría>`, y con `2`, `3`… si ese nombre ya es de otra textura. */
  function freeName(imageName: string, category: string, texture: string | undefined): string {
    const index = imageName.indexOf('.')
    for (let n = 1; ; n++) {
      const name = `${imageName.slice(0, index)}${category}${n === 1 ? '' : n}${imageName.slice(index)}`
      const taken = name in itemsByImageName || (textureByName.has(name) && textureByName.get(name) !== texture)
      if (taken) continue
      textureByName.set(name, texture)
      return name
    }
  }

  for (const key of Object.keys(data)) data[key] = []

  for (const item of [...processedItems, ...noImage]) {
    if (item.productCategory && customCategories.includes(item.productCategory)) {
      data[item.productCategory]!.push(item)
      continue
    }
    data[item.category]!.push(item)
  }
}
