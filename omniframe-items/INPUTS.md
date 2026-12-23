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
| Imágenes | Opcionales: la cobertura se informa en la generación, no la detiene. |

## A tener en cuenta

- Las dos vías de la wiki no traen los mismos volúmenes (armas 879 y 919, arcanos 92 y 179). No son
  comparables sin revisar qué filtra cada una.
- El reporte se sobrescribe: todavía no hay comparación automática entre corridas.
- Que un campo esté en el 100 % de los registros hoy no prueba que sea obligatorio en la fuente.

## Forma exigida en la carga

Definida en `contract.mjs`: solo los campos que nuestro código lee y que estaban en el 100 % de los
registros al medir. Una ausencia, un JSON roto, cero registros o un registro sin esos campos detienen la
carga con la ruta y el comando que lo regenera.

| Insumo | Campos exigidos |
|---|---|
| `data/json/<categoría>.json` (las 16) | `uniqueName`, `name`, `category` |
| `data/abilities.json` | `name` |
| `data/weapons.json` | `weaponClass` |
| `data/mods.json` | `maxRank` |
| `data/warframes.json` | `energy`, `initialEnergy`, `maxRank`, `playstyle`, `themes` |
| `data/arcanes.json` | `upgradeTypes` |
| `data/enemies.json` | `wikiFaction` |

Opcional: `data/cache/.export.json`. Si falta se avisa; si está roto, falla.

## Escritura de la cosecha wiki

`pnpm run build` comprueba las seis fuentes contra esa forma antes de escribir: si una falla, se
conservan los archivos anteriores. Los archivos se preparan aparte y se intercambian al final; el
intercambio de los seis no es un único paso atómico.

**Sin medir:** los registros por submódulo de la wiki (8 de armas, uno por facción). El cero se exige
por fuente, no por submódulo.

## Miniaturas de la wiki

La consulta de URLs de imagen no codificaba los títulos: un `&` en el nombre de un archivo cortaba la
lista y el resto del lote se perdía sin error, distinto en cada corrida. Ahora los títulos se codifican,
se exige respuesta para cada uno y los submódulos se unen en orden fijo. Frente a la cosecha anterior hay
147 miniaturas más y ninguna menos; dos corridas seguidas dan el mismo resultado.

## Cosecha raw y generación

- **Cosecha raw:** ningún insumo puede venir con cero registros, salvo `wikia.ducats`. Las categorías se
  comprueban antes de escribir y se escriben juntas. No son parte de esa escritura `warnings.json`, los
  sellos de caché ni la copia de `Enemy.json`.
- **Generación:** un dataset vacío, o ningún ataque con spread, detiene la escritura de los nueve datasets.
  El informe de cambios de la fuente se escribe después; si falta el anterior, se avisa.
