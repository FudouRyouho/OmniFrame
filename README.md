# OmniFrame

**Advanced Warframe Builder & Combat Simulator.**

Código bajo [AGPL-3.0](LICENSE); proyecto de fans no oficial, ver [NOTICE](NOTICE). Para aportar, ver
[CONTRIBUTING](CONTRIBUTING.md).

---

### v0.7.0 — Archon Shards

- **Shards**: 19 de los 27 efectos cambian el cálculo, en su valor normal y Tauforged y con sus topes.
- **Nuevos**: la electricidad de Violet en la primaria y la salud por muerte con Blast de Topaz.
- **Sin efecto todavía**: los otros 8 se pueden equipar y figuran como «No implementado».
- **Correcciones**: un warframe sin escudos o sin energía ya no los recibe, y los efectos de Emerald llegan a las habilidades.
- **Límites conocidos**:
  - En el juego sólo se midieron la electricidad de Violet y los textos de algunos efectos.
  - Ningún shard llega a las armas exaltadas.
  - Con ranuras vacías, el juego suma de más la electricidad de Violet; OmniFrame cuenta los shards equipados (#260).

---

### v0.6.0 — Primitivas de habilidad

- **Habilidades**: se activan desde el Arsenal y sus números cambian con la build, respetando sus topes.
- **Pasivas**: el texto muestra sus números.
- **Advanced**: lista las instancias de daño de cada arma y de dónde sale cada número.
- **Melee**: suma slide, slam, ataque pesado y los golpes de cada clase sin stance.
- **Datos**: mods, perks Incarnon, shards y fichas de habilidades corregidos.
- **Límites conocidos**:
  - Nada está medido en el juego: los valores salen de las pantallas capturadas y de la wiki.
  - Al activarse sólo cambian el cálculo Warcry, Nourish, Penance, Roar, Speed, Toxic Lash y Xata's Whisper.
  - Las pasivas no entran en el cálculo.
  - El daño propio de las habilidades no figura entre las instancias.
  - Los efectos que necesitan una función propia figuran como «No implementado».
  - Algunos renglones todavía no escalan y esperan capturas (#251).

---

### v0.5.0 — La UI del juego

- **Pantallas**: Arsenal, Upgrade, Swap, Archon Shards, Incarnon y Equipment tienen el reparto del juego.
- **Temas**: los del juego reemplazan a los inventados y se eligen por su emblema.
- **Detalles**: warframes, armas y compañeros se ven como en el juego y se comparan con sus otras versiones.
- **Equipment**: muestra todos los ítems; antes las listas se cortaban en 400.

---

### v0.4.0 — Réplica visual de mods

- **Mods**: la carta copia la del juego, contraída y expandida, con el marco de su rareza o clase.
- **Upgrade**: los slots, los arcanos y los mods disponibles se ubican como en el juego.

---

### v0.3.0 — Builder usable

- **Arsenal**: al equipar ítems y mods se ven las stats que calcula el motor.
- **Mods**: cada ítem ofrece los de su tipo, sin versiones repetidas.
- **Honestidad**: lo que el motor todavía no calcula aparece deshabilitado, con el aviso "No implementado".

---

### v0.2.0 — Pipeline propio

- **Pipeline**: `omniframe-items` cosecha y genera todos los datos; la app sólo los consume.
- **Tipos**: la forma de los datos se declara una sola vez, donde se producen.
- **Datos**: sin cambios respecto de la v0.1.0.

---

### v0.1.0 — Datos reproducibles

- **Datos**: al día con la Update 45, con Brysko, Narin y sus armas.
- **Pipeline**: un checkout limpio instala, cosecha, genera los datos y descarga las imágenes sin depender de otro repositorio.
- **Verificación**: un solo comando corre todos los controles en un contenedor limpio.
- **Faltantes**: la generación no se frena; los lista y cada uno tiene su issue.

---

### v0.0.4 — Engine Core + Data Pipeline

- **Engine**: Motor de simulación funcional en capas (hidratación, resolución, combate). `ModRepository` e `IncarnonRepository` operativos con perks Incarnon Genesis.
- **Data**: Pipeline de overrides completo — armas, arcanes, mods exilus, incarnon, archon shards.
- **Semantic**: Vocabulario canónico de conditions (~104 tokens, 4 capas L1–L4) y upgrade tokens (taxonomía D-6).
- **Tests**: Gold standard contra valores reales del juego — 33 tests passing (Aklex Prime, Cedo Prime).

---

### v0.0.3 — Reorganización Estructural

- **Engine**: Capas explícitas: `hydration/`, `resolution/`, `combat/`, `enemies/`, `bridge/`.
- **Docs**: Renombrado `Docs/` → `docs/`. Arquitectura de gobernanza, contratos y sistema de decisiones.
- **Git**: `.gitignore` reescrito. Eliminadas herramientas de Copilot, ignorados artefactos generados.

---

### v0.0.2 — Estandarización y Refactor de Filtros

- **Estructura Documental**: Transición a dominios horizontales para soportar la lógica de simulación.
- **OmniToolbar**: Refactorización de toolbars y filtros genéricos en `shared/`.
- **Gobernanza**: Implementación de workflows SemVer y estandarización de contratos.
- **Engine Core**: Re-apertura de los temas B1-B4 (Engine, Loadout y Resolver) para el cálculo de stats.

---

_OmniFrame busca la máxima precisión técnica, moviéndose del simple "building" hacia la simulación profunda._
