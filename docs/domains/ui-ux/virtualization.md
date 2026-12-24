---
Estado: "referencia"
Rol: "Documentar el comportamiento de la virtualización de listas en la interfaz"
Impacto_ID: "UI-UX-Performance"
Fidelidad_Fisica: "Project/src/shared/components/items/ItemsGrid.tsx"
Fecha_de_creacion: "2026-04-18"
Fecha_de_actualizacion: "2026-12-24"
---

# UI Virtualization

## Estrategia: un umbral genérico, con override por vista

`ItemsGrid` es el único punto donde se decide virtualizar. No hay tabla de thresholds por dominio:
la regla es **un solo número** — `items.length > 200` — y la vista puede forzar cualquiera de los
dos modos pasando la prop `virtualized`.

- **Ubicación**: `Project/src/shared/components/items/ItemsGrid.tsx` (implementa con
  `useVirtualizer` de `@tanstack/react-virtual`; no existe un componente `VirtualizedItemsGrid` aparte).
- **Contrato**: recibe `items`, `isLoading`, callbacks de acción, y las opcionales `virtualized`,
  `overscan` (default 5) y `rowAspectRatio` (alto sobre ancho de la carta, default 1).
- **Resolución**: `virtualizedProp ?? items.length > 200`.

## Quién fuerza el modo

Ninguna vista. Todas virtualizan si superan 200 ítems; `ModsView` incluida.

## Limitaciones Técnicas

1.  **Alto fijo por fila**: sale del ancho de columna por `rowAspectRatio`. El default es 1
    (`ItemCard` es cuadrada); `ModsView` declara el de su carta.
2.  **Estado de Selección**: La virtualización no gestiona la posición del scroll tras una navegación. El estado de selección visual debe resolverse en la capa de la Vista o el Contexto.
3.  **Fuera de pantalla no hay carta**: sólo existen en el DOM las filas visibles y las de `overscan`.

---

### Notas de Mantenimiento

Si cambia el aspecto de una carta (`aspect-ratio`), cambiar también el `rowAspectRatio` de su vista: si no coinciden, las filas se pisan o dejan huecos.
