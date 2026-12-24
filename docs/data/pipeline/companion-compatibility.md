---
Estado: "referencia"
Rol: "Documentar la semántica de compatName y la jerarquía de pertenencia para mods de companion"
Impacto_ID: "D-Pipeline-Companion"
Fidelidad_Fisica: "Project/public/data/"
Fecha_de_creacion: "2026-03-21"
Fecha_de_actualizacion: "2026-12-23"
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
`Sentinel` y los de su nombre. `use-items-filters.ts` (catálogo) sigue comparando por igualdad
plana, con tres agrupaciones hardcodeadas.

Los grupos existen declarados en `lib/i18n/category-icons.ts` (`robotic`, `beast`), pero sólo para
elegir el ícono — nadie los usa como relación de pertenencia.

