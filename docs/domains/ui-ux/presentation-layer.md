---
Estado: "referencia"
Rol: "Mapa del borde de salida (información/datos → píxeles) y diagnóstico del plano de formateo"
Impacto_ID: "UI-UX-Presentation"
Fidelidad_Fisica: "Project/src/lib/"
Fecha_de_creacion: "2026-04-18"
Fecha_de_actualizacion: "2026-12-24"
Dependencias:
  - "docs/semantic/upgrade-tokens.md"
  - "docs/governance/open-questions.md"
---

# Presentation Layer (borde de salida)

> **Estado real:** las pantallas muestran stats por **dos rutas**: la del motor y la del catálogo. Cada una
> tiene su proyector y su tabla. Si deben converger es `OQ-DATA-10`; este doc sólo mapea lo que **es**.

## Topología: tres fuentes, un borde

```
RUTA INFORMACIÓN (atraviesa el motor):
  0 → A → B → C → D (project, contrato neutro) → toStatEntries → StatTable

RUTA CATÁLOGO (valores base, sin build):
  0 (DataRegistry) → baseStatGroups / abilityEntries → BaseStatTable

RUTA CHROME (nombre, imagen, descripción, íconos):
  0 (DataRegistry) ──────────────────────────────► UI
```

Es el par espejo de "0" (borde de entrada, `OQ-DATA-9`). La confluencia de información y chrome la resuelve
la UI leyendo D y 0 directo: una capa intermedia (**Capa E**) está descartada (`DC-OQ-ENGINE-10`).

## Trazo — `crit chance` de un arma (ruta información)

| Estrato | Archivo / función | Qué hace |
| :--- | :--- | :--- |
| **0** | `core/engine/resolve/hydration/ItemRepository.ts` `getDNA()` | escribe el token canónico `WEAPON_ADD_CRIT_CHANCE = crit_chance × 100` |
| **C1** | `core/engine/resolve/hydration/StaticHydrator.ts` `createBaseEntity` | crea el `AttributeNode` **puro**, sin metadata de presentación |
| **C** | `core/engine/formulas/weapon/weapon-crit.ts` | resuelve `node.final` |
| **D** | `shared/view-model/index.ts` `project()` | tira los 4 buckets; adjunta `unit`+`category` por lookup → `{ id, value, unit, category }` (`StatViewModel` = contrato **neutro**, sin label) |
| **D1** | `providers/Ensemble/use-view-model.ts` `useViewModel` | binding reactivo |
| **Borde** | `lib/format/stat-entry.ts` `toStatEntries` | adjunta la label y formatea el valor según su unidad |
| **UI** | `shared/components/items/specs/StatTable.tsx` | render |

El mismo dato por la **ruta catálogo** (sin motor): `lib/format/base-stats.ts` `baseStatGroups` lee
`attack.crit_chance`, lo redondea y escribe la label; lo dibuja `BaseStatTable`.

## Dónde está cada vocabulario

| Fuente | Keyed por | Label de crit chance | Quién la usa |
| :--- | :--- | :--- | :--- |
| `lib/format/stat-presentation.ts` | **tokens D-6** ([upgrade-tokens.md](../../semantic/upgrade-tokens.md)) | `CRIT CHANCE` | la ruta información |
| `lib/format/base-stats.ts` | campos del catálogo | `Critical Chance` | la ruta catálogo: `ItemTip` y el detalle |
| `lib/i18n/stat-labels.ts` | claves de catálogo (`crit_chance`) | `CRIT CHANCE` | `lib/item-details.ts`, que no alcanza ninguna pantalla |

`FormattedText` (tags `DT_*` → ícono) está anclado a `damage-types.md` y lo comparten las tres rutas. Escribe
el nombre del daño sólo si el texto no lo trae después del tag.

## Forma del plano (lo que es hoy)

Todo `lib/*` es el **plano de formateo** (utilidad ortogonal, espejo de "0" en la entrada —
`DC-OQ-ENGINE-10-A`), no un eslabón de la cadena. Piezas:

- `lib/format/stat-presentation.ts` — label, `category` y `unit` keyed por token D-6. Lo consumen `project()` y `toStatEntries`, no el motor.
- `lib/format/stat-entry.ts` · `stat-groups.ts` — del contrato neutro a filas y grupos de `StatTable`.
- `lib/format/base-stats.ts` — stats base de un ítem del catálogo, por ataque.
- `lib/ability-entries.ts` — pasiva y habilidades de un warframe: nombre, texto, ícono y números base.
- `lib/presentation/FormattedText.tsx` + `icons/` — tags semánticos → íconos.
- `lib/i18n/` — tablas de labels e íconos fijos (`damage-labels`, `faction-icons`, `stat-labels`, `category-icons`).
- `lib/item-details.ts` — proyector anterior de la ruta catálogo. Sólo lo usan `item-details-panel`, `item-details-popover` y `mod-details-popover`, que no monta ninguna pantalla.
- `lib/image-url.ts` — straddlea dos bordes (chrome de entrada + URL display de salida); ver `OQ-DATA-10`.

## Lo abierto (no se decide acá)

- **`OQ-DATA-10`** — si las dos rutas de stats convergen a un proyector único.
- **`OQ-DATA-13`** — el ícono de una categoría no tiene fuente única.

El rename de `ViewModelContract` (cut C→D display) queda diferido, bajo valor.

**Estado UI-local** (slot seleccionado, hover, nav): **no participa del flujo del dato** — es selector de
*qué entidad/lista proyectar*, ortogonal. No es entrada de D. Ver `OQ-UI-2`.
