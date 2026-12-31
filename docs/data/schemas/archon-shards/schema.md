---
Estado: "activo"
Rol: "Contrato del archivo archon-shards.json — catálogo de tipos de shard y sus bonus options"
Impacto_ID: "data-archon-schema"
Fidelidad_Fisica: "Project/public/data/archon-shards.json"
Fecha_de_creacion: "2026-05-20"
Fecha_de_actualizacion: "2026-12-31"
---

# Archon Shards — Schema

> Catálogo propio de OmniFrame. No es un override de DE: los datos de DE para shards
> son de baja fidelidad (nombre sucio, descripción genérica). Este archivo es la fuente primaria.

---

## Estructura raíz

Indexado por `uniqueName` de DE. Cada entrada describe un tipo de shard y sus bonus options.

```ts
interface ArchonShardEntry {
  name: string;           // Nombre limpio del tipo de shard (display)
  image_name: string;     // Nombre del asset propio. Tauforged → "Tauforged{image_name}"
  stats: ArchonShardStat[];
}
```

## Stat (`ArchonShardStat`)

```ts
interface ArchonShardStat {
  id: string;             // Handle de selección. [DEUDA: naming convention pendiente]
  label: string;          // Texto con placeholder |val1|
  value: [number, number]; // [normal, tauforged]
  upgrade_type: string | null; // Token D-6. null si el efecto no tiene mapping aún
  condition?: string | null;   // Taxonomía D-18 — ver tabla. Ausente = pasivo · null = hueco · token canónico
  doubled_when?: string;       // Con esta condición el shard suma su valor una vez más
  max_stacks?: number | [number, number]; // `value` es por stack; un tope, o [normal, tauforged]
  per_shard?: { value: [number, number]; shards: string[] }; // suma por cada shard equipado de esos tipos
  notes?: string[];            // contrato (SSoT): docs/data/rules/overrides.md §Contrato de notes[]
}
```

## Convenciones

### `|val1|` en label

Resuelve a `value[is_tau ? 1 : 0]`. El renderer decide el índice según si el shard es tauforged.

No confundir con el patrón de mods donde `|val1|/|val2|` indexa entradas de `values[]`.
Aquí cada stat es un único efecto: `|val1|` es su valor y `|val2|`, si hay `per_shard`, el extra por shard de la
misma variante (`per_shard.value`). `|max|` es el tope del efecto por stacks: `value` por `max_stacks`.

### `value: [normal, tauforged]`

Dos entradas fijas. No hay "ranks" intermedios. El tauforged no sigue una regla universal
de multiplicación — se declara explícitamente por caso.

### `image_name` y tauforged

El path de asset tauforged se deriva en runtime: `"Tauforged" + image_name`.
Convención verificada en el catálogo existente (ej: `CrimsonArchonShard.png` → `TauforgedCrimsonArchonShard.png`).

### `upgrade_type`

Token D-6 del vocabulario `Upgrade` en `shared/types/modifier.ts`.
Si el efecto no tiene mapping en `UPGRADE_MAP` todavía → `null` con `console.warn` en hydration.

### `condition` (taxonomía D-18)

Archon adopta el mismo modus operandi que `incarnon-evolutions.override.json`: campo monosemántico
de tres estados, alineado con [D-18](../../decisions.md). Migrado (antes todo era `null`).

| `condition` | Significado | Detección |
|---|---|---|
| *(ausente)* | Efecto pasivo, sin condición. Caso mayoritario. | label no condicional |
| `null` | Condición real sin token canónico todavía (hueco de mapeo). | label condicional + sin token |
| `"<token>"` | Condicional, mapeada. Token de `docs/semantic/conditions.md`. | label con trigger + token |

Cobertura: **8** token · **1** null (Violet Equilibrium) · **18** ausente (27 stats).
Tokens condition usados: `on_hitting_enemies_affected_by_{radiation,electricity,corrosive}`,
`on_heat_status_kill`, `on_blast_kill`, `on_spawn`, `on_toxin_status_damage`.

### `doubled_when`

Para un efecto que vale siempre y se duplica con una condición: el shard suma `value` sin condición y
otra vez cuando se cumple `doubled_when`. No se expresa con `condition`, que apagaría también la parte
fija. El token sale del mismo vocabulario.

Único caso: `violet-melee-critical-damage-on-energy` (`with_energy_max_over_500`; la wiki pide más de
500, así que con 500 exactos no alcanza). Los umbrales `with_<stat>_over|below_N` se contestan desde
las stats de la build.

### `max_stacks`

Para un efecto que se acumula: `value` es **por stack** y el total llega a `value × max_stacks` por
shard. Cada shard suma por separado. En modo estático se lee con el tope lleno; con condiciones
declaradas cuenta los stacks declarados (`stack_decay:shard:<id>`, compartido entre shards del mismo
efecto). A diferencia de mods y arcanos, el dato no es el total al máximo.

Si el tope cambia entre variantes se declara como `[normal, tauforged]`. Con un token `FLAT` los stacks
suman un valor plano después de todos los bonos; con los demás, al porcentaje de los mods.

Casos, según la wiki: `topaz-secondary-crit-on-heat-kill` (50 stacks: 50 %, o 75 % tauforged) y
`topaz-health-on-blast-kill` (salud 1 / 2 por muerte, hasta 300 / 450: 300 / 225 stacks).

### `per_shard`

`value` crece una vez por cada shard equipado cuyo tipo esté en `shards`, **incluido el que lo porta**.
Cuánto aporta cada uno lo fija el tier del shard **que da el efecto** (`[normal, tauforged]`), no el del
contado.

Único caso: `violet-primary-electricity-damage`, que cuenta Crimson, Azure y Violet (+10 / +15). Medido en
el juego: con 3 normales, 1 Tauforged y un Azure de cualquier variante, el total es 360 %.

Su electricidad se combina después de los mods, junto a los elementos innatos del arma y en orden HCET.

### `notes` (ejemplos archon)

Contrato (SSoT): [`overrides.md` §notes[]](../../rules/overrides.md). Ejemplos archon: Violet = Equilibrium
(conversión de recursos); Emerald = daño de status de Toxin ≠ DoT.

---

## Deudas conocidas

| Deuda | Descripción |
|---|---|
| `id` naming convention | Kebab-case descriptivo por ahora (`"crimson-ability-strength"`). Pendiente formalizar como vocab semántico. |
| Electricidad de Violet con ranuras vacías | Con 3 o 4 shards el juego da lo mismo que contando 5. El parche 35.5 lo lista como bug arreglado (`references/wiki/archon-shards/archon-shard.wikitext`); el motor cuenta sólo los equipados. Abierto en #260. |
| Violet Equilibrium (`condition: null`) | Los efectos condicionales de shards ya están mapeados a tokens canónicos (`docs/semantic/conditions.md`, D-18). Único hueco restante: Violet Equilibrium (conversión de recursos, naturaleza propia pendiente de diseño). |
| Valores sin medir en el juego | Los 27 efectos coinciden en normal y Tauforged con la tabla de la wiki (`references/wiki/archon-shards/archon-shard.wikitext`). No son 1,5x en todos los casos: la salud por muerte con Blast es 1 / 2. |
