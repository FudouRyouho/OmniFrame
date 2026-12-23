# Insumos de la cosecha: forma, volumen y límites

Base del contrato de fallos (#121). Las dos cosechas miden sus insumos en cada corrida y escriben el
detalle por campo en `data/reports/inputs-wiki.json` e `inputs-raw.json` (no versionados). El reporte
**no rechaza nada**.

## Primera medición (2026-12-23)

Una sola corrida en Linux, `node:22`. Sirve como referencia, no como umbral. Medir no cambió la salida:
los JSON de ambas cosechas son idénticos byte a byte a los de `master` en la misma sesión.

| Insumo | Registros |
|---|---|
| `wiki.*` (habilidades, armas, mods, warframes, arcanos, enemigos) | 343 · 879 · 1555 · 133 · 92 · 1046 |
| `api.*` (15 categorías de PublicExport) | de 6 (`Drones`) a 4920 (`Customs`) |
| `manifest` · `patchlogs` · `relics` | 20736 · 914 · 841 |
| `wikia.*` (armas, warframes, mods, arcanos, compañeros, archwings) | 919 · 127 · 1583 · 179 · 42 · 5 |
| `wikia.versions` · `wikia.vaultData` | 1577 · 173 |
| `wikia.ducats` | 0 |
| `emitted.*` (16 categorías que consume `Project/`) | de 5 (`Archwing`) a 1839 (`Mods`) |

## Limitaciones conocidas

| Insumo | Límite |
|---|---|
| `emitted.Enemy` | Copia congelada de 2019: DE ya no publica `ExportEnemies` (#99). Se informa en cada corrida. |
| `wikia.ducats` | Vacío a propósito: el scraper recortado fija `ducats: []`. |
| Drops | No se piden; no se miden. |
| Caché del build anterior y `All.json` previo | Opcionales; todavía no se miden. |
| Imágenes e insumos propios de la generación | Todavía no se miden. |

## A tener en cuenta

- Las dos vías de la wiki no traen los mismos volúmenes (armas 879 y 919, arcanos 92 y 179). No son
  comparables sin revisar qué filtra cada una.
- El reporte se sobrescribe: todavía no hay comparación automática entre corridas.
- Que un campo esté en el 100 % de los registros hoy no prueba que sea obligatorio en la fuente.
