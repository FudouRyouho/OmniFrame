---
Estado: "referencia"
Rol: "Definir el rol de la UI shell y sus responsabilidades"
Impacto_ID: "UI-UX-Shell"
Fidelidad_Fisica: "Project/src/providers/Shell/"
Fecha_de_creacion: "2026-04-01"
Fecha_de_actualizacion: "2026-12-24"
---

# Shell And Navigation

## Principios

- la UI renderiza, no calcula
- la UI no redefine semantica de datos
- la UI consume estado resuelto por providers y capas de datos
- el shell global debe poder mostrar el layout activo sin acoplarse al motor
- toolbars, vistas y filtros visibles no convierten por si solos un vocabulario visual en contrato taxonomico compartido
- `subCategory` puede existir como lenguaje de UI mientras la semantica inferior compartida siga abierta en integration/data

## Piezas actuales

- HUD basico
- menu/dialogo principal
- `EquipmentLayout` con rutas anidadas bajo `/equipment/*` (7 sub-rutas)
- `OmniToolbar`: la barra comun de una coleccion (pestañas, filtros, orden y busqueda); la usan Equipment y Swap
- `FilterState` (`search`, `order`, `category`, `family`): lo guardan `EquipmentContext` y `ArsenalSwapContext`, y la barra lo lee por `FilterContext`
- los filtros de cada coleccion son datos (`filter-categories.ts`) que dibuja un solo componente (`CategoryFilters`); el nombre del filtro señalado va arriba de su fila
- un solo pie (`HubFooter`): las acciones de la vista segun `footerKind`, y Back
- 7 vistas de equipment operativas con datos reales bajo `domains/equipment/view/`
- `EquipmentView` — reemplazada por arquitectura de vistas en `view/*` (Completado)
- `domains/arcanes/` — eliminada

## Pendientes estructurales

- mantener una sola barra: una coleccion nueva suma sus filtros como datos, no una toolbar propia
- caja de layout activo en HUD
- estado de cada pantalla: `./status.md` §1
- wiring definitivo hacia el builder

## Dependencias

- `../integration/README.md`
- `./status.md`
- `../engine/status.md`
