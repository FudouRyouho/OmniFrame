---
Estado: "activo"
Rol: "Definir el versionado, los milestones y el alcance de v1.0.0"
Impacto_ID: "G-VERSION"
Fidelidad_Fisica: "docs/"
Fecha_de_creacion: "2026-12-30"
Fecha_de_actualizacion: "2026-12-31"
---

# Versionado y milestones

## Versión

Una sola versión para todo el repo: `Project/` y `omniframe-items/` comparten número.

| Cambio | Sube |
|---|---|
| Se cierra un milestone (mientras sea `0.x`) | el segundo número |
| Un arreglo sobre una versión ya etiquetada | el tercero |

## Milestones

- Un milestone es una versión: una frase de objetivo y criterios de cierre verificables.
- Hay un solo milestone abierto a la vez.
- Se centra en una sola cosa. Una lista de arreglos sueltos no es un milestone.
- Una issue entra sólo si sirve a la frase. El resto queda sin milestone.
- **Un milestone puede crecer.** Lo que no se previó y sirve a su frase entra cuando aparece; lo que no
  sirve queda fuera.
- Si no se puede comprobar algo en el juego, como un warframe que no se tiene, se trabaja con la wiki y
  con lo que recuerde el usuario, y queda anotado como sin comprobar en su issue.

## Qué es v1.0.0

Completo a lo ancho: todo lo que existe en OmniFrame funciona, aunque sea de forma mínima.

**Nada se difiere porque el motor no lo tenga.** Primero se mide y se difiere por complejidad, con los
datos a la vista. `pnpm run measure:data` (desde `Project/`) da el estado por dominio.

| Entra | Criterio |
|---|---|
| Habilidades y pasivas | Primitivas. La que necesite una función propia se difiere |
| Archon Shards | Todos, con el criterio de las habilidades |
| Compañeros | El criterio de las habilidades |
| Escuelas de enfoque | Medir si los datos se pueden cosechar; el criterio de las habilidades y una UI mínima armada con capturas |
| Mods (Rivens incluidos), arcanos, armas e Incarnon | Funcionales |
| Enemigos | Mínimo; los necesarios se completan a mano con capturas del codex |
| Simulacrum | Mínimo |

Fuera de v1.0.0: Operador, Amps y sus subsistemas, vehículos, armas de archwing y todo lo de Conclave.

## v0.6.0 — Primitivas de habilidad

Es lo primero porque es el hueco más grande y porque shards, compañeros y escuelas reutilizan su
criterio.

Se cierra cuando:

1. Cada habilidad y cada pasiva está clasificada: **entra en una primitiva** o **necesita una función
   propia**, con el motivo.
2. El catálogo de primitivas está definido.
3. Las que entran muestran sus números y cambian con la build.
4. Las que no, están diferidas en una issue y la app las marca «No implementado».

## v0.7.0 — Archon Shards

Que todo shard cambie el cálculo o diga por qué no. Reutiliza las primitivas de v0.6.0 sobre el dominio
más chico de los que las esperan.

Se cierra cuando:

1. Cada uno de los 27 efectos está clasificado: **entra en una primitiva** o **necesita una función
   propia**, con el motivo.
2. Los que entran cambian el cálculo con su valor normal y Tauforged, respetando su tope.
3. Los que no, están diferidos en una issue abierta y la app los marca «No implementado».

## Cierre de un milestone

1. Comprobar los criterios de cierre.
2. Poner la misma `version` en los dos `package.json` y sumar la entrada en el `README.md` raíz, con
   los límites conocidos.
3. Etiquetar `vX.Y.Z` sobre `master`. El tag lo ordena el usuario.
