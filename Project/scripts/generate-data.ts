/**
 * generate-data.ts
 * Pide los datasets a `omniframe-items` y les suma lo que depende de la app: datos faltantes, informe
 * de cambios y cobertura de imágenes.
 */
import fs from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { generateDatasets, type RuntimeDataArtifacts, type SourceItem } from 'omniframe-items/generate'

import {
  buildAuditEntries,
  createSourceChangeAuditReport,
  writeSourceChangeAuditReport,
  type GeneratedAuditEntryForAudit,
} from './pipeline/source-change-audit.ts'
import { findDataGaps, readOverrides, reportDataGaps, type DataGap } from './pipeline/data-gaps.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const projectRoot = path.resolve(__dirname, '..')
const outDir = path.resolve(projectRoot, 'public/data')
const auditDir = path.resolve(projectRoot, 'data/audits')
const sourceChangeAuditReportPath = path.join(auditDir, 'source-change-report.json')

await fs.mkdir(outDir, { recursive: true })
await fs.mkdir(auditDir, { recursive: true })

async function persistSourceChangeAuditReport(params: {
  sourceItems: SourceItem[]
  artifacts: RuntimeDataArtifacts
  dataGaps: DataGap[]
}): Promise<void> {
  const generatedAuditEntries: Array<GeneratedAuditEntryForAudit<unknown, string>> = [
    ...buildAuditEntries(params.artifacts.warframes),
    ...buildAuditEntries(params.artifacts.weapons),
    ...buildAuditEntries(params.artifacts.mods),
    ...buildAuditEntries(params.artifacts.arcanes),
    ...buildAuditEntries(params.artifacts.companions),
    ...buildAuditEntries(params.artifacts.archwingWeapons),
    ...buildAuditEntries(params.artifacts.vehicles),
    // El enemigo es plano (sin los cuatro pilares) y no lleva `kind`/`category` en el JSON emitido:
    // se los agrega **sólo** para el índice del audit, sin tocar el artefacto que se escribe a disco.
    ...buildAuditEntries(
      params.artifacts.enemies.map((enemy) => ({
        ...enemy,
        name: enemy.name ?? enemy.unique_name,
        kind: 'enemy' as const,
        category: 'Enemy',
      })),
    ),
  ]

  const sourceChangeAuditReport = await createSourceChangeAuditReport({
    reportFilePath: sourceChangeAuditReportPath,
    sourceItems: params.sourceItems,
    generatedEntries: generatedAuditEntries,
    dataGaps: params.dataGaps,
  })

  await writeSourceChangeAuditReport(sourceChangeAuditReportPath, sourceChangeAuditReport, true)
  console.log(`✓ source-change-report.json — ${sourceChangeAuditReport.totalItems} entries`)

  if (sourceChangeAuditReport.delta.mode === 'diff') {
    console.log(`  · delta.possibleChanges = ${sourceChangeAuditReport.delta.possibleChanges}`)
    console.log(`  · delta.changedFingerprint = ${sourceChangeAuditReport.delta.changedFingerprint}`)
    console.log(`  · delta.changedLastSourceUpdate = ${sourceChangeAuditReport.delta.changedLastSourceUpdate}`)
    console.log(`  · delta.newItems = ${sourceChangeAuditReport.delta.newItems}`)
    console.log(`  · delta.removedItems = ${sourceChangeAuditReport.delta.removedItems}`)
    for (const name of sourceChangeAuditReport.delta.removedNames) console.log(`    · ${name}`)
  }
}

/**
 * Tripwire del vínculo dato↔imagen.
 *
 * El dataset referencia sus imágenes **por nombre de archivo exacto** (`image_name` →
 * `/images/<image_name>` en `resolveLocalImageUrl`), y ese nombre lo decide upstream — más
 * `dedupImageNames`, que lo muta para resolver colisiones entre categorías. Nada garantiza que el
 * archivo exista: si el esquema cambia, el JSON apunta al vacío, la UI muestra un hueco y **ningún
 * proceso avisa**.
 *
 * Ya pasó: el swap del fork a upstream pristino cambió los nombres de `ash-f2c6f3ab3f.png` (esquema
 * del CDN warframestat.us) a `AckAndBrunt.png` (nombre de DE), y quedó sin detectar un mes porque
 * `get-img.mjs` sólo corre con `npm run generate:data`, no con `generate:data:json`.
 *
 * Sólo mira el destino: qué imágenes no tienen fuente lo informa `get:img`, que es quien la consulta.
 *
 * Reporta y no rompe: es señal, no un gate.
 */
async function reportImageAssetCoverage(artifacts: RuntimeDataArtifacts): Promise<void> {
  const publicDir = path.resolve(projectRoot, 'public/images')

  const imageNames = new Set<string>()
  for (const group of [
    artifacts.warframes, artifacts.weapons, artifacts.mods, artifacts.arcanes,
    artifacts.companions, artifacts.archwingWeapons, artifacts.vehicles,
  ]) {
    for (const item of group as Array<{ image_name?: string }>) {
      if (item.image_name) imageNames.add(item.image_name)
    }
  }

  const readNames = async (dir: string): Promise<Set<string> | null> => {
    try {
      return new Set(await fs.readdir(dir))
    } catch {
      return null // el directorio no existe en este entorno
    }
  }

  const inPublic = await readNames(publicDir)

  if (inPublic) {
    const missing = [...imageNames].filter((n) => !inPublic.has(n))
    if (missing.length) {
      const allMissing = missing.length === imageNames.size
      console.log(`⚠️  ${missing.length}/${imageNames.size} imágenes sin copiar a public/images`)
      console.log(
        allMissing
          ? '    NINGUNA resuelve — el esquema de nombres cambió o nunca se corrió. Correr: npm run get:img'
          : `    Correr: npm run get:img — ej.: ${missing.slice(0, 5).join(', ')}`,
      )
    } else {
      console.log(`✓ imágenes — ${imageNames.size} referencias resueltas en public/images`)
    }
  }
}

async function main(): Promise<void> {
  const overrides = await readOverrides(outDir)
  const { sourceItems, artifacts } = generateDatasets(outDir)
  const dataGaps = findDataGaps(overrides, artifacts)
  await persistSourceChangeAuditReport({ sourceItems, artifacts, dataGaps })
  await reportImageAssetCoverage(artifacts)
  reportDataGaps(dataGaps)

  console.log('Done.')
}

try {
  await main()
} catch (error) {
  console.error(`✗ generation failed. ${(error as Error).message}`)
  process.exit(1)
}
