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
- Los milestones hasta v1.0.0 pueden estar abiertos a la vez, pero **sólo uno está en curso**.
- Cada uno nace con su frase y sus criterios gruesos. Al empezarlo se hace el análisis profundo y los
  criterios se pueden ajustar.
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

## Roadmap hasta v1.0.0

De v0.8.0 en adelante, cada versión cumple tres criterios comunes además de los propios:

1. Cada elemento de su dominio está clasificado.
2. Los que se pueden calcular cambian el cálculo.
3. Los demás están en una issue abierta y la app los marca «No implementado», sin deshabilitarlos.

| Versión | Frase | Criterios propios |
|---|---|---|
| v0.8.0 Mods | Todo mod cambia el cálculo o dice por qué no | La clasificación de la wiki está cosechada en `references/`; los mods se trabajan por grupos (clásicos, aumentos, galvanizados, mecánica propia), empezando por los clásicos de stats simples. Los preceptos van en v0.13.0 y el daño por facción en v0.12.0 |
| v0.9.0 Arcanos | Todo arcano cambia el cálculo o dice por qué no | Se agrupan por complejidad; los que son casi una habilidad van aparte |
| v0.10.0 Armas e Incarnon | Toda arma y todo perk pegan lo que dice el juego o dicen por qué no | Los rasgos únicos de cada arma están registrados, aunque todavía no se capturen |
| v0.11.0 Exaltadas | Las armas exaltadas existen en la build y reciben lo que les toca | Los shards y mods que las alcanzan se aplican |
| v0.12.0 Enemigos y Simulacrum | Se elige un enemigo y se ve cuánto tarda en morir | El reloj del combate está corregido; los mods de daño por facción se aplican según el enemigo elegido |
| v0.13.0 Compañeros | Los compañeros funcionan con el criterio de las habilidades | Los preceptos entran acá; Venari y Laika están al menos capturados; las invocaciones están clasificadas en `references/` |
| v0.14.0 Rivens | Se carga un Riven en la build y suma | La pantalla de entrada sale de capturas del juego |
| v0.15.0 Escuelas de enfoque | La escuela elegida cambia el cálculo o dice por qué no | Primero se mide si los datos se pueden cosechar |

### Recuperación de salud, energía y escudos

Está **por medir** al cerrar v0.12.0. Entra en v1.0.0 sólo si se conecta a la mecánica que ya existe como
una primitiva de recuperación, sin forzarla. Si pide un caso especial, queda fuera.

### Habilidades diferidas

No tienen versión propia:

- La que entra en una primitiva va a la versión que trae lo que le falta.
- La que espera un dato o una captura queda sin milestone y entra cuando aparece.
- La que necesita una función propia queda fuera de v1.0.0, marcada «No implementado».

## Cierre de un milestone

1. Comprobar los criterios de cierre.
2. Poner la misma `version` en los dos `package.json` y sumar la entrada en el `README.md` raíz, con
   los límites conocidos.
3. Etiquetar `vX.Y.Z` sobre `master`. El tag lo ordena el usuario.
