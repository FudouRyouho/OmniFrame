---
Estado: "referencia"
Rol: "Manual técnico de la arquitectura de vistas y centralización de componentes"
Impacto_ID: "UI-UX-Views"
Fidelidad_Fisica: "Project/src/shared/components/items/"
Fecha_de_creacion: "2026-04-18"
Fecha_de_actualizacion: "2026-12-24"
---

# Equipment Views Architecture

## Estructura de Capas

Lo que comparten Equipment y Arsenal vive en `shared/components`; lo que usa un solo dominio, en ese dominio.

| Responsabilidad       | Ubicación Física                             |
| :-------------------- | :------------------------------------------- |
| **Vistas de colección** | `Project/src/shared/components/items/views/` |
| **Grilla (Layout)**   | `Project/src/shared/components/items/ItemsGrid.tsx` |
| **Hook de Carga**     | `Project/src/shared/hooks/data/use-items.ts` |
| **Hook de Filtros**   | `Project/src/domains/equipment/hooks/use-items-filters.ts` |
| **Cartas y tooltips** | `Project/src/shared/components/items/cards/` |
| **Detalle de warframe, arma y compañero** | `Project/src/domains/equipment/detail/` |
| **Detalle de mod, arcano, vehículo y arma de archwing** | `Project/src/shared/components/items/specs/` |
| **Piezas de stats y habilidades** | `Project/src/shared/components/items/specs/` |
| **Toolbar y filtros** | `Project/src/shared/components/filters/`     |

## Vistas de colección

`OmniView` recibe la fuente (`source`) y elige la vista. La usan las rutas de Equipment y `ArsenalSwapView`.

| Vista | Qué muestra |
| :--- | :--- |
| `ModsView` | mods, con `ModCard` |
| `ArcanesView` | arcanos, con `ArcaneCard` |
| `ItemsView` | todo lo demás (warframes, armas, compañeros, vehículos), con `ItemCard` |

## Cartas (`shared/components/items/cards/`)

`ItemCard` es la carta del inventario y abre `ItemTip` con las stats base. `ModCard` y `ArcaneCard` tienen
su propia forma, la del juego, y no comparten base con `ItemCard`.

## Detalle

`ItemDetailView` (`domains/equipment/detail/`) es una sola vista para warframe, arma y compañero. Muestra
valores base, sin build:

- **`ItemFacts`**: tipo, maestría, comercio, aura y polaridades.
- **`BaseStatTable`**: las stats de `lib/format/base-stats.ts`. Al señalar otra versión muestra los dos valores.
- **`AbilityTabs`**: las habilidades de a una, sólo en warframe.
- **Versiones y mods propios**: salen de `lib/item-versions.ts`.

Mod, arcano, vehículo y arma de archwing conservan cada uno su vista en `specs/`.

## Piezas compartidas con Arsenal (`shared/components/items/specs/`)

- **`BaseStatTable`**: stats base del catálogo; la usan `ItemTip` y el detalle.
- **`StatTable`**: stats calculadas por el motor; la usan las pantallas del Arsenal.
- **`AbilityBar`**: la barra de habilidades con tooltip. Comparte `lib/ability-entries.ts` con `AbilityTabs`.

`item-details-panel.tsx`, `item-details-popover.tsx` y `popovers/popovers/mod-details-popover.tsx` no los usa
ninguna pantalla.

## Filtros (`shared/components/filters/`)

`OmniToolbar` reúne filtros, orden y búsqueda. Las categorías de cada colección son datos
(`filter-categories.ts`) y las dibujan `CategoryFilters` y `FilterGroup`.

El ícono de una categoría no tiene fuente única: `filter-categories.ts`, `upgrade-offers.ts`, `ItemFacts.tsx`
y `mods.css` escriben cada uno la ruta. `lib/i18n/category-icons.ts` es el mapa pensado para eso y no lo
consume ninguna pantalla (`OQ-DATA-13`).

## Hooks de Datos

- **`shared/hooks/data/use-items.ts`**: carga y cacheo de datasets mediante `DataRegistry`.
- **`domains/equipment/hooks/use-items-filters.ts`**: filtrado, búsqueda y orden. Vive en el dominio equipment, no en shared.

---

### Notas de Integridad

Un componente de ítem va en `shared/components/items/` si lo usan dos dominios. Si lo usa uno solo, va en ese dominio.
