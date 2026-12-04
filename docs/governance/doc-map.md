---
Estado: "activo"
Rol: "Mapa de durabilidad del corpus docs/ + criterio de archivado + registro de la campaña de saneamiento"
Impacto_ID: "G-DocMap"
Fidelidad_Fisica: "docs/"
Fecha_de_creacion: "2026-06-06"
Fecha_de_actualizacion: "2026-07-24"
---

# Doc Map — durabilidad del corpus y saneamiento

Este doc fija **cómo se clasifica y se reduce** el corpus de `docs/`, y registra la campaña de
saneamiento. Nace de un problema real: el corpus mezclaba SSoT durable con artefacto histórico,
sin un criterio explícito de qué es reducible. Precedente del patrón: la consolidación de
`punch_through` (un concepto → un hogar; lo derivado se purga, procedencia en git).

---

## 1. Tiers de durabilidad

| Tier | Qué es | Acción por defecto |
|---|---|---|
| **SSoT-vivo** | Contrato/estado que el proyecto consume hoy: `schemas/*/schema.md`, `semantic/` (vocab), `data/status.md`, `data/decisions.md` (VIGENTE), `governance/open-questions.md`, `rules/`, contratos de `engine/` | No se archiva. Evoluciona. |
| **SSoT-referencia** | Vocabulario/captura consultable bajo demanda (`Estado: referencia`) | Se mantiene; lectura no obligatoria |
| **Histórico-archivable** | Sin base operativa **y sin citas activas** | → `docs-archive/` (ver §2) |
| **Índice/navegación** | `README.md`, `governance/current-state.md` | Refrescar contra la realidad; nunca archivar |

---

## 2. Criterio de archivado (regla dura)

**Un doc es archivable ⟺ ningún documento activo lo cita.**

Si un doc supuestamente histórico **necesita ser citado** por documentación activa, entonces **no es
histórico** — y esa cita es **drift de conceptos** a resolver, no una excusa para archivar con links.
La cita-entrante es la señal mecánica y objetiva de *base operativa*; es más fiable que el label o la
fecha del doc.

- **Verificación previa:** `grep -rln "<basename>" docs --include=*.md`. Solo 0 citas → archivable.
- **Destino:** `docs-archive/` (raíz del repo, **gitignored**, no trackeado). Archivar = sacar del
  repo trackeado + copia física ahí. Procedencia en git history.
- **No archivar a ciegas por directorio/fecha.** Verificar el *contenido*: en la campaña, 5 de 6
  candidatos "históricos" resultaron vivos al leerlos.

---

## 2.1. Disciplina de cierre de campaña (regla dura)

Una campaña **EN CURSO** puede escribir su propia sección narrativa acá (progreso, decisiones,
pendientes) — es el registro vivo mientras dura. Pero **al cerrarla, en la misma
sesión de cierre**, esa sección se comprime: reglas durables migran a su doc natural (schema, status,
rules, README del dominio), y lo que queda es un párrafo-resumen + punteros a los commits. Ninguna
sección de campaña queda en formato "log detallado por tanda" una vez marcada COMPLETA — eso es lo que
generó la necesidad de esta misma limpieza (§3–§5, §7 comprimidas; ver
`references/wiki/README.md` como ejemplo de destino para una regla rescatada).

**Why:** sin este paso, el doc vuelve a acumular indefinidamente y nadie lo revisa fuera de una sesión
dedicada a "sanear docs" (evidencia: 5 commits/14 docs tocados en una semana de trabajo real, 0 tocaron
`doc-map.md`). Comprimir en el momento del cierre es barato; comprimir después es una campaña aparte.

---

## 3. Registro de la campaña — reducción de caos (COMPLETA)

La clasificación de documentos y el criterio de archivado vigentes están en §§1–2 de este documento.
La historia de la campaña queda en Git.

---

## 4. Contraste docs↔código — dominio engine (COMPLETA)

El estado operativo del motor vive en [`engine/status.md`](../domains/engine/status.md); el blueprint
y sus límites de sincronización están en [`engine/design/README.md`](../domains/engine/design/README.md).

---

## 5. Saneamiento de `references/wiki/` (COMPLETA)

La regla vigente para mantener `references/wiki/` como referencia de la fuente está en
[`references/wiki/README.md`](../../references/wiki/README.md).

---

## 6. Campaña de documentación de UI (grueso COMPLETO — residuo diferido)

La UI nunca tuvo corpus de docs/auditoría como sí lo tuvieron `data/`/engine, y esa pausa **generó
el drift** (islas de datos, providers anclados, dead-code, tareas "parciales" completas). La campaña
la corrió por el mismo loop que recibió la data —**audita código↔docs por dominio** (a diferencia de
§3–5, mecánicas sobre el corpus existente)— y **produjo el corpus que faltaba**: el trío operativo
[`ui-ux/status.md`](../domains/ui-ux/status.md) + [`workflow.md`](../domains/ui-ux/workflow.md) (loop
Recon→Triage→Document, checkpoints C0/C1/traceability) + [`decisions.md`](../domains/ui-ux/decisions.md)
(serie **U-N** propia: `U-1` espina DOMINIO+2-ejes, `U-2` construir=fuera del mandato, `U-3` 3-ejes
`SLOT_DEFINITIONS`, `U-4` honestidad UI), más `OQ-ENGINE-11` (exaltadas) y `current-state` §2 (M1
reencuadrado, multi-config). Detalle por barrido en git (rama de la época).

**Horizonte vivo (por qué no cierra del todo):** residuo at-touch = re-apuntar `@SSoT` mispointers a
`status.md` al tocar cada archivo. Aparte y **gateado** por `U-2` (construir = fuera del mandato): los
refactors capturados en el worklist del construer `.working/consolidation-map.md` (local, gitignored)
—E1 dedup de filtros, E4 hooks a `@shared`, hook de hidratación compartido, cablear ability-popover,
des-fusionar `SLOT_DEFINITIONS`— y el prototipo de exaltadas (`OQ-ENGINE-11`).

---

## 7. Campaña de revisión de `docs/` (COMPLETA)

La documentación activa describe el estado vigente; las reglas de edición y enrutamiento están en
[`docs/AGENTS.md`](../AGENTS.md). El historial de la campaña queda en Git.
