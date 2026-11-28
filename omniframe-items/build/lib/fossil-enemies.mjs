import { readFile, writeFile } from 'node:fs/promises'

// El snapshot queda intacto; el raw conserva la serialización histórica de master.
export async function copyFossilEnemies(destination) {
  const fossil = JSON.parse(await readFile(new URL('../../snapshots/Enemy.json', import.meta.url), 'utf8'))
  await writeFile(destination, JSON.stringify(fossil))
}
