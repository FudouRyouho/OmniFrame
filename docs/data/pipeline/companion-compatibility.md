---
Estado: "referencia"
Rol: "Documentar la semántica de compatName y la jerarquía de pertenencia para mods de companion"
Impacto_ID: "D-Pipeline-Companion"
Fidelidad_Fisica: "Project/public/data/"
Fecha_de_creacion: "2026-03-21"
Fecha_de_actualizacion: "2026-12-24"
---

# Companion Compatibility

## Punto central

`compatName` existe en la fuente y define a que companion o grupo aplica un mod.

## Niveles jerarquicos

- universal
- grupo (`ROBOTIC`, `BEAST`)
- tipo (`Sentinel`, `Kavat`, `Moa`, `Hound`)
- individuo especifico

## Implicacion

El filtrado no puede resolver esto con un simple `item.compatName === selected`.
Necesita una jerarquia de pertenencia.

## Estado

El dato está preservado (`compat_name` en `mods.json`). El arsenal resuelve la jerarquía en
`shared/compat/mod-compat.ts`: un Sentinel acepta los mods universales, los `ROBOTIC`, los de
`Sentinel` y los de su nombre.

El catálogo sólo distingue el grupo. `companionGroupsOf`, en el mismo archivo, dice si un mod es de
los robóticos, de las bestias o de ambos (los universales), y `use-items-filters.ts` lo usa para los
filtros Robotic y Beast. El grupo sale del texto de `compat_name`: lo que nombra una especie de bestia
es de las bestias y cualquier otro mod de compañero cuenta como robótico.
