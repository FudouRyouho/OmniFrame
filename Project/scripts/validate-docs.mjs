#!/usr/bin/env node
/**
 * scripts/validate-docs.mjs
 * Validador del corpus `docs/` — convierte en ejecutable lo que hoy es honor-system.
 *
 * Cada check cita la autoridad que lo respalda. No hay política inventada acá:
 * si una regla no está escrita en un contrato, no es ERROR (a lo sumo INFO).
 *
 *   ERROR → violación de una regla escrita. Rompe el exit code.
 *   WARN  → señal derivada de una regla escrita (interpretación mecánica). No rompe.
 *   INFO  → patrón observado sin autoridad en ningún contrato. Solo se reporta.
 *
 * Zero-dep a propósito: corre con `node` pelado, sin instalar nada en el host.
 * Vive en Project/scripts/ por la convención de Project/AGENTS.md (read-only + reusable),
 * pero su objeto es el repo entero — por eso resuelve rutas desde la raíz, no desde Project/.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(__dirname, '../..');
const DOCS = path.join(REPO, 'docs');
const SRC = path.join(REPO, 'Project/src');
const REFS = path.join(REPO, 'references/wiki');

/** docs/AGENTS.md §Pre-flight 1 — campos obligatorios del frontmatter. */
const FIELDS = [
  'Estado',
  'Rol',
  'Impacto_ID',
  'Fidelidad_Fisica',
  'Fecha_de_creacion',
  'Fecha_de_actualizacion',
];

/** Retirados: reaparecer = drift, no nostalgia. `Version` salió el 2026-07-17 (git da el dato real). */
const RETIRED_FIELDS = ['Version'];

/** docs/AGENTS.md §Pre-flight 1 — el contrato meta-agente y los índices no entran al régimen. */
const EXEMPT = new Set(['AGENTS.md', 'README.md']);

/** doc-map.md §1 — tiers de durabilidad declarables. */
const STATUSES = new Set(['activo', 'referencia', 'histórico']);

/** docs/AGENTS.md §Convenio de tamaño — máximo de operativos por dominio funcional. */
const MAX_OPERATIONAL = 3;

/** Ruta relativa siempre con `/`: es la forma de las claves de los baselines, también en Windows. */
const relativePath = (from, to) => path.relative(from, to).split(path.sep).join('/');

const findings = [];
const add = (sev, check, file, msg) =>
  findings.push({ sev, check, file: relativePath(REPO, file), msg });

function walk(dir, ext) {
  const out = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(p, ext));
    else if (ext.some((x) => e.name.endsWith(x))) out.push(p);
  }
  return out;
}

/**
 * Parser deliberadamente ingenuo: reconoce el estilo real del corpus (`Clave: "valor"`),
 * no YAML completo. Un parser de verdad aceptaría cosas que el corpus no usa y ocultaría
 * inconsistencias de estilo que sí queremos ver.
 */
function frontmatter(text) {
  const lines = text.split('\n');
  if (lines[0].trim() !== '---') return null;
  const end = lines.indexOf('---', 1);
  if (end === -1) return null;
  const fields = {};
  for (const l of lines.slice(1, end)) {
    const m = l.match(/^([A-Za-z_]+):\s*(.*)$/);
    if (m) fields[m[1]] = { raw: m[2], value: m[2].trim().replace(/^"|"$/g, '') };
  }
  return fields;
}

// ─────────────────────────────────────────────────────────────────────────────
// Ratchet de changelog-en-doc-vivo (docs/AGENTS.md §Ruteo #3/#5)
// Un doc es snapshot del presente, no diario. El corpus arrastra ~480 fechas-log
// como deuda: el ratchet no exige purgarlas de un saque — prohíbe que SUBAN. La
// purga baja el techo; `--update-baseline` lo lockea.
// ─────────────────────────────────────────────────────────────────────────────
const BASELINE_PATH = path.join(DOCS, 'governance/docs-date-baseline.json');

/** Cuerpo del doc SIN frontmatter ni bloques de código cercados (ahí una fecha puede ser dato). */
function bodyOf(text) {
  const lines = text.split('\n');
  let start = 0;
  if (lines[0]?.trim() === '---') {
    const end = lines.indexOf('---', 1);
    if (end !== -1) start = end + 1;
  }
  return lines.slice(start).join('\n').replace(/```[\s\S]*?```/g, '');
}

/** Formas AGUDAS nombradas por #5: paréntesis-acumulativo y sello-de-fase-con-fecha/verbo. */
const ACUTE_CHANGELOG = [
  /\((?:Actualizaci[oó]n|Update|Correcci[oó]n|Nota)[^)]*\d{4}-\d{2}/gi, // (Actualización … fecha)
  /\(\s*\d{4}-\d{2}-\d{2}[^)]*:/g,                                       // (fecha: …)
  /Fase\s*\d+[a-z]?\s*\(\s*\d{4}-/gi,                                    // Fase 1b (2026-…
  /\(\s*Fase\s*\d+[a-z]?,?\s*\d{4}-/gi,                                  // (Fase 1b, 2026-…
  /Fase\s*\d+[a-z]?\s+(?:ejecut[oó]|cerr[oó]|valid[oó]|hizo|realiz[oó]|reemplaz[oó])/gi, // Fase 1b ejecutó/cerró…
];

const countDates = (bodyText) => (bodyText.match(/\d{4}-\d{2}-\d{2}/g) || []).length;
const countAcute = (bodyText) => ACUTE_CHANGELOG.reduce((n, re) => n + (bodyText.match(re) || []).length, 0);

function loadBaseline() {
  try { return JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf-8')).archivos || {}; }
  catch { return {}; }
}

// ─────────────────────────────────────────────────────────────────────────────
// Pasada 1 — frontmatter, fidelidad física y links (docs/AGENTS.md §Pre-flight)
// ─────────────────────────────────────────────────────────────────────────────
const docs = walk(DOCS, ['.md']);
const meta = new Map();

for (const f of docs) {
  const text = fs.readFileSync(f, 'utf-8');
  const base = path.basename(f);

  if (!EXEMPT.has(base)) {
    const fm = frontmatter(text);
    if (!fm) {
      add('ERROR', 'frontmatter', f, 'sin frontmatter YAML (docs/AGENTS.md §Pre-flight 1)');
    } else {
      meta.set(f, fm);
      for (const c of FIELDS) {
        if (!(c in fm)) add('ERROR', 'frontmatter', f, `falta campo obligatorio \`${c}\``);
      }
      for (const c of RETIRED_FIELDS) {
        if (c in fm) add('ERROR', 'campo-retirado', f, `campo \`${c}\` retirado del contrato (docs/AGENTS.md §Pre-flight 1)`);
      }

      const status = fm.Estado?.value;
      if (status && !STATUSES.has(status)) {
        add('WARN', 'estado', f, `Estado "${status}" fuera del vocabulario de doc-map §1`);
      }

      // docs/AGENTS.md §Pre-flight 2 — la ruta declarada debe existir.
      const physicalPath = fm.Fidelidad_Fisica?.value;
      if (physicalPath && !fs.existsSync(path.join(REPO, physicalPath))) {
        add('ERROR', 'fidelidad', f, `Fidelidad_Fisica apunta a ruta inexistente: ${physicalPath}`);
      }

      // El campo fecha es una fecha. Cualquier otra cosa adentro es un log encubierto.
      const updated = fm.Fecha_de_actualizacion?.value;
      if (updated && !/^\d{4}-\d{2}-\d{2}$/.test(updated)) {
        add('WARN', 'fecha-log', f, `Fecha_de_actualizacion no es una fecha limpia: "${updated}"`);
      }
    }
  }

  // docs/AGENTS.md §Pre-flight 3 — links internos relativos y resolubles.
  for (const m of text.matchAll(/\]\(([^)\s]+\.md)(?:#[^)]*)?\)/g)) {
    const href = m[1];
    if (href.startsWith('/')) {
      add('ERROR', 'link-absoluto', f, `link absoluto: ${href} (docs/AGENTS.md §Pre-flight 3)`);
      continue;
    }
    if (/^https?:/.test(href)) continue;
    if (!fs.existsSync(path.resolve(path.dirname(f), href))) {
      add('ERROR', 'link-roto', f, `link relativo no resuelve: ${href}`);
    }
  }

  // docs/AGENTS.md §Ruteo regla 4 — la procedencia vive en git, no en un doc vivo.
  const status = meta.get(f)?.Estado?.value;
  if (status === 'activo' || status === 'referencia') {
    const hashes = [...text.matchAll(/`([0-9a-f]{7,40})`/g)].map((m) => m[1]);
    if (hashes.length) {
      add('ERROR', 'hash-en-doc-vivo', f, `${hashes.length} hash(es) de commit citados: ${[...new Set(hashes)].join(', ')} (docs/AGENTS.md §Ruteo regla 4)`);
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Pasada 2 — @SSoT código→doc (jsdoc-standard.md §Reglas de @SSoT)
// ─────────────────────────────────────────────────────────────────────────────
if (fs.existsSync(SRC)) {
  for (const f of walk(SRC, ['.ts', '.tsx'])) {
    const text = fs.readFileSync(f, 'utf-8');
    for (const m of text.matchAll(/@SSoT\s+(.+)/g)) {
      for (const docPath of m[1].matchAll(/[\w./-]+\.md/g)) {
        const p = docPath[0];
        if (!fs.existsSync(path.join(REPO, p))) {
          add('ERROR', 'ssot-roto', f, `@SSoT apunta a doc inexistente: ${p} (jsdoc-standard.md §Reglas de @SSoT)`);
        }
      }
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Pasada 2b — citas a una OQ cerrada (docs/AGENTS.md §Frontera OQ↔DC)
//
// La regla ya existía en prosa —*"al mover, re-apuntar las citas entrantes de `OQ-X` a `DC-OQ-X`"*—
// y no tenía quién la ejecutara, así que se cumplía a mano y se dejaba de cumplir en silencio. El
// modo de falla no es cosmético: una cita a `OQ-X` presenta la pregunta como **viva**, y quien la
// busca en `open-questions.md` no la encuentra — o peor, hereda un pendiente que ya se decidió.
//
// SEIS EXENCIONES, todas medidas contra el corpus antes de escribir esto (37 candidatos crudos → 12
// reales). Cada una nombra un caso donde citar `OQ-X` es CORRECTO:
//   1. `closed-decisions.md` — el registro de cierres cita su propio origen por diseño ("Ref: OQ-X").
//   2. `Estado: histórico` — dice el nombre de su época, y eso es lo que un registro debe hacer.
//   3. la oración ya declara el cierre ("cerrada", "resuelta", "migró", "lápida", "renumerada").
//   4. metadata y plantillas (`Impacto_ID:`, `@status`, `Ref:`).
//   5. marca de resuelto en la línea (`✅`, `[x]`).
//   6. dentro de un bloque de código — es un ejemplo, no una cita.
//
// WARN y no ERROR: no rompe nada funcional, y el juicio de si re-apuntar o reescribir la oración es
// de quien lee. Un gate que bloquea por esto empujaría a silenciarlo.
// ─────────────────────────────────────────────────────────────────────────────
// ⚠️ El ID admite `[A-Z]*\d+` y no sólo `\d+`: el corpus acuñó IDs de la forma letra+dígito
// (`OQ-ENGINE-O4`, de `damage-flow-model §8`). Con el patrón viejo esa familia entera era
// **invisible** — ni entraba a `CLOSED_OQS` ni disparaba `cita-oq-cerrada`, así que una OQ así podía
// cerrar y dejar el corpus entero pidiendo cerrarla sin que nada sonara. Medido: pasó con O4.
const CLOSED_OQS = new Set(
  [...(fs.existsSync(path.join(DOCS, 'governance/closed-decisions.md'))
    ? fs.readFileSync(path.join(DOCS, 'governance/closed-decisions.md'), 'utf-8')
    : '').matchAll(/DC-(OQ-[A-Z]+-[A-Z]*\d+)/g)].map((m) => m[1]),
);
const OPEN_OQS = new Set(
  [...(fs.existsSync(path.join(DOCS, 'governance/open-questions.md'))
    ? fs.readFileSync(path.join(DOCS, 'governance/open-questions.md'), 'utf-8')
    : '').matchAll(/^\| `(OQ-[A-Z]+-[A-Z]*\d+)`/gm)].map((m) => m[1]),
);

const OQ_SAYS_CLOSED = /cerrad|resuelt|respondida|migró|lápida|renumerad|purgad/i;
const OQ_METADATA = /^\s*\*?\s*(Impacto_ID|@status|\*\*Ref:\*\*|Ref:)/;
const OQ_DONE_MARK = /✅|\[x\]/;

if (CLOSED_OQS.size > 0) {
  const files = [
    ...docs.map((f) => ({ f, md: true })),
    ...(fs.existsSync(SRC) ? walk(SRC, ['.ts', '.tsx']).map((f) => ({ f, md: false })) : []),
  ];
  for (const { f, md } of files) {
    if (path.basename(f) === 'closed-decisions.md') continue;                       // exención 1
    const text = fs.readFileSync(f, 'utf-8');
    if (meta.get(f)?.Estado?.value === 'histórico') continue;                       // exención 2
    const lines = text.split('\n');
    let fence = false;
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (md && line.trimStart().startsWith('```')) { fence = !fence; continue; }
      if (fence) continue;                                                         // exención 6
      if (OQ_SAYS_CLOSED.test(line)) continue;                                    // exención 3
      if (OQ_METADATA.test(line)) continue;                                       // exención 4
      if (OQ_DONE_MARK.test(line)) continue;                                    // exención 5
      for (const m of line.matchAll(/(?<!DC-)\b(OQ-[A-Z]+-[A-Z]*\d+)\b/g)) {
        const oq = m[1];
        if (!CLOSED_OQS.has(oq) || OPEN_OQS.has(oq)) continue;
        add('WARN', 'cita-oq-cerrada', f, `linea ${i + 1}: cita \`${oq}\`, que cerro como \`DC-${oq}\` — re-apuntar o reescribir (docs/AGENTS.md §Frontera open-questions↔closed-decisions)`);
      }
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Pasada 3 — in-degree (doc-map.md §2: archivable ⟺ ningún doc activo lo cita)
// ─────────────────────────────────────────────────────────────────────────────
const corpus = docs.map((f) => ({ f, text: fs.readFileSync(f, 'utf-8') }));
for (const f of docs) {
  const base = path.basename(f);
  if (EXEMPT.has(base)) continue;
  const citations = corpus.filter((c) => c.f !== f && c.text.includes(base)).length;
  if (citations === 0) {
    const status = meta.get(f)?.Estado?.value ?? '?';
    add('WARN', 'huerfano', f, `0 citas entrantes en docs/ — archivable segun doc-map §2 (Estado: ${status})`);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Pasada 4 — convenio de tamaño (docs/AGENTS.md §Convenio de tamaño)
// ─────────────────────────────────────────────────────────────────────────────
const domains = path.join(DOCS, 'domains');
if (fs.existsSync(domains)) {
  for (const d of fs.readdirSync(domains, { withFileTypes: true }).filter((e) => e.isDirectory())) {
    const dir = path.join(domains, d.name);
    const active = walk(dir, ['.md'])
      .filter((f) => !EXEMPT.has(path.basename(f)))
      .filter((f) => meta.get(f)?.Estado?.value === 'activo');
    if (active.length > MAX_OPERATIONAL) {
      add('WARN', 'tamano-dominio', dir,
        `${active.length} operativos (max ${MAX_OPERATIONAL}): ${active.map((f) => relativePath(dir, f)).join(', ')}`);
    }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Pasada 6 — corpus `references/wiki/` (references/wiki/README.md · references/AGENTS.md)
//
// El layout, los raw, las marcas y las fechas los audita `references-layout.mjs`
// (dominio propio, sale a la red con --fuente). Acá van las reglas del corpus que
// ese auditor NO cubre y que sí son del mismo régimen que docs/: links, vocablo y
// encabezado. Sin solapamiento deliberado — dos herramientas, dos objetos.
// ─────────────────────────────────────────────────────────────────────────────

/** README §Encabezado obligatorio. Acepta la variante en negrita (`> **Fuente:**`) que usa el corpus. */
const REF_FIELDS = ['Estado', 'Rol', 'Fuente de verdad de', 'No usar para', 'Última actualización', 'Fuente', 'Raw'];

/**
 * README §Regla — sin vocablo del proyecto. Sólo lo INEQUÍVOCAMENTE nuestro es ERROR:
 * un `OQ-*` o un `D-N` no existen fuera de este repo. `WEAPON_*`/`AVATAR_*` los nombra
 * la misma regla, pero el corpus los usa como **dato de la wiki** — los módulos Lua de
 * `sources/` los traen literales en `UpgradeTypes`. Ese solapamiento es real y no lo
 * resuelve un regex: va como INFO, que es la casilla para "patrón sin autoridad clara".
 */
const OWN_VOCABULARY = /\b(OQ-[A-Z]+-[A-Z]*\d+|D-\d+|engine v\d+)\b|Project\/src\//g;
const AMBIGUOUS_VOCABULARY = /\b(?:WEAPON|AVATAR)_[A-Z][A-Z_]+\b/g;

/** README §Estructura — `sources/` está declarado FUERA de estas reglas ("excepción declarada"). */
const isSource = (rel) => rel.split('/').includes('sources');

/** Sin bloques cercados: ahí un link o un token es *ejemplo de la forma*, no un uso. */
const withoutFences = (text) => text.replace(/```[\s\S]*?```/g, '');

const REF_BASELINE_PATH = path.join(DOCS, 'governance/references-header-baseline.json');
const loadRefBaseline = () => {
  try { return JSON.parse(fs.readFileSync(REF_BASELINE_PATH, 'utf-8')).archivos || {}; }
  catch { return {}; }
};

/** Campos faltantes del encabezado, o `null` si el doc está exento. */
function missingRefFields(f, text) {
  const rel = relativePath(REFS, f);
  if (path.basename(f) === 'README.md' || isSource(rel)) return null;
  const head = text.split('\n').slice(0, 16).join('\n');
  return REF_FIELDS.filter((c) => !new RegExp(`^>\\s*\\*{0,2}${c}`, 'm').test(head));
}

const refs = fs.existsSync(REFS) ? walk(REFS, ['.md']) : [];
const refsCorpus = refs.map((f) => ({ f, text: fs.readFileSync(f, 'utf-8') }));

if (!process.argv.includes('--update-baseline')) {
  const refBaseline = loadRefBaseline();
  let refImprovements = 0;

  for (const { f, text } of refsCorpus) {
    const rel = relativePath(REPO, f);

    // Links relativos resolubles — misma regla que docs/AGENTS.md §Pre-flight 3,
    // extendida a references/. Un link colgado es un hecho, no una política.
    //
    // Los bloques cercados se descuentan: el README **enseña la forma de la marca**
    // con links de ejemplo que no apuntan a nada. Tratarlos como rotos hace que
    // "arreglarlos" corrompa la documentación de la propia regla — ya pasó una vez.
    for (const m of withoutFences(text).matchAll(/\]\(([^)\s#]+\.md)(?:#[^)]*)?\)/g)) {
      const href = m[1];
      if (/^https?:/.test(href)) continue;
      if (href.startsWith('/')) {
        add('ERROR', 'ref-link-absoluto', f, `link absoluto: ${href}`);
      } else if (!fs.existsSync(path.resolve(path.dirname(f), href))) {
        add('ERROR', 'ref-link-roto', f, `link relativo no resuelve: ${href}`);
      }
    }

    // Imágenes: la ruta tiene que resolver. 48 docs de `incarnon/` linkean a
    // `Project/public/assets/` — contenido legítimo (el ícono ES el dato de la página),
    // pero si esos assets se mueven, se rompen en silencio. El nombre puede traer
    // paréntesis (`Foo(xWhite).png`), así que se corta en la extensión, no en el `)`.
    for (const m of withoutFences(text).matchAll(/!\[[^\]]*\]\((.+?\.(?:png|jpe?g|svg|gif|webp))\)/gi)) {
      const src = m[1];
      if (/^https?:/.test(src)) continue;
      if (!fs.existsSync(path.resolve(path.dirname(f), src))) {
        add('ERROR', 'ref-imagen-rota', f, `imagen no resuelve: ${src}`);
      }
    }

    // Vocablo del proyecto dentro de la wiki local.
    //
    // El README raíz de `wiki/` está exento porque **es el contrato**: enuncia la regla, y
    // para enunciarla tiene que nombrar lo que prohíbe (igual que `docs/AGENTS.md` no se
    // audita contra sus propias reglas). Los demás README **no** — un índice sigue siendo
    // un doc de la wiki, y eximirlos escondió una fuga en `mechanics/README.md`.
    const isContract = relativePath(REFS, f) === 'README.md';
    const ownTerms = [...new Set((text.match(OWN_VOCABULARY) || []))];
    if (ownTerms.length && !isContract) {
      add('ERROR', 'ref-vocablo', f, `vocablo del proyecto en wiki/: ${ownTerms.join(', ')} (references/wiki/README.md §Regla — sin vocablo del proyecto)`);
    }
    const ambiguousTerms = [...new Set((text.match(AMBIGUOUS_VOCABULARY) || []))];
    if (ambiguousTerms.length && !isSource(relativePath(REFS, f))) {
      add('INFO', 'ref-vocablo-ambiguo', f, `${ambiguousTerms.length} token(s) \`WEAPON_*\`/\`AVATAR_*\`: ${ambiguousTerms.slice(0, 3).join(', ')}${ambiguousTerms.length > 3 ? '…' : ''} — la regla los prohíbe, pero también son nombres internos del juego que la wiki publica. Decidir si la regla se precisa o el uso se acepta.`);
    }

    // Estado dentro del vocabulario de tiers.
    const status = text.match(/^>\s*\*{0,2}Estado:?\*{0,2}\s*(.+)$/m)?.[1]?.trim().replace(/\*/g, '');
    if (status && !STATUSES.has(status)) {
      add('WARN', 'ref-estado', f, `Estado "${status}" fuera del vocabulario de doc-map §1`);
    }

    // Encabezado obligatorio — ratchet. 66 documentos legacy lo tienen incompleto:
    // exigirlo de golpe sería inventar una campaña, no validar. Prohibimos que SUBA.
    const missing = missingRefFields(f, text);
    if (missing) {
      const base = refBaseline[rel] ?? 0;
      if (missing.length > base) {
        add('ERROR', 'ref-encabezado', f, `${missing.length} campo(s) faltantes (baseline ${base}): ${missing.join(', ')} (references/wiki/README.md §Encabezado obligatorio)`);
      } else if (missing.length < base) refImprovements++;
    }
  }

  if (refImprovements) {
    add('INFO', 'ref-ratchet-mejora', REF_BASELINE_PATH, `${refImprovements} archivo(s) por debajo de su baseline — corré \`npm run validate:docs -- --update-baseline\` para lockear el progreso`);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Modo --update-baseline — recuenta y lockea el baseline del ratchet. Se corre
// DELIBERADAMENTE tras una purga (bajar el techo) o una adición justificada.
// ─────────────────────────────────────────────────────────────────────────────
if (process.argv.includes('--update-baseline')) {
  const files = {};
  for (const { f, text } of corpus) {
    if (EXEMPT.has(path.basename(f))) continue;
    const c = bodyOf(text);
    const dates = countDates(c);
    const acute = countAcute(c);
    if (dates || acute) files[relativePath(REPO, f)] = { fecha: dates, agudo: acute };
  }
  const ordered = Object.fromEntries(Object.entries(files).sort(([a], [b]) => a.localeCompare(b)));
  const output = {
    _nota: 'Baseline del ratchet de changelog-en-doc-vivo (docs/AGENTS.md §Ruteo #3/#5). El conteo por archivo NO puede subir; bajar es progreso. Regenerar SOLO tras purga o adición justificada (tripwire/auditoría). No editar a mano para subir un techo.',
    generado: new Date().toISOString().slice(0, 10),
    archivos: ordered,
  };
  fs.writeFileSync(BASELINE_PATH, JSON.stringify(output, null, 2) + '\n');
  const total = Object.values(files).reduce((a, c) => ({ fecha: a.fecha + c.fecha, agudo: a.agudo + c.agudo }), { fecha: 0, agudo: 0 });
  console.log(`\n✅ Baseline regenerado → ${relativePath(REPO, BASELINE_PATH)}`);
  console.log(`   ${Object.keys(files).length} archivos · ${total.fecha} fechas-log · ${total.agudo} formas agudas\n`);

  // Ratchet de encabezado de references/ — mismo régimen, archivo aparte.
  const refFiles = {};
  for (const { f, text } of refsCorpus) {
    const missing = missingRefFields(f, text);
    if (missing?.length) refFiles[relativePath(REPO, f)] = missing.length;
  }
  fs.writeFileSync(REF_BASELINE_PATH, JSON.stringify({
    _nota: 'Baseline del ratchet de encabezado de references/wiki/ (references/wiki/README.md §Encabezado obligatorio). El conteo de campos faltantes por archivo NO puede subir; bajar es progreso. `sources/` y los README están exentos por el propio contrato.',
    generado: new Date().toISOString().slice(0, 10),
    archivos: Object.fromEntries(Object.entries(refFiles).sort(([a], [b]) => a.localeCompare(b))),
  }, null, 2) + '\n');
  const refTotal = Object.values(refFiles).reduce((a, c) => a + c, 0);
  console.log(`✅ Baseline de references/ → ${relativePath(REPO, REF_BASELINE_PATH)}`);
  console.log(`   ${Object.keys(refFiles).length} archivos · ${refTotal} campos de encabezado faltantes\n`);
  process.exit(0);
}

// ─────────────────────────────────────────────────────────────────────────────
// Pasada 5 — ratchet de changelog (docs/AGENTS.md §Ruteo #3/#5)
// ─────────────────────────────────────────────────────────────────────────────
{
  const baseline = loadBaseline();
  let improvements = 0;
  for (const { f, text } of corpus) {
    if (EXEMPT.has(path.basename(f))) continue;
    const c = bodyOf(text);
    const dates = countDates(c);
    const acute = countAcute(c);
    const base = baseline[relativePath(REPO, f)] || { fecha: 0, agudo: 0 };
    if (acute > base.agudo) {
      add('ERROR', 'changelog-agudo', f, `${acute} forma(s) de changelog agudo (baseline ${base.agudo}): sello de fase-con-fecha o paréntesis acumulativo — reescribir a presente (docs/AGENTS.md §Ruteo #5)`);
    }
    if (dates > base.fecha) {
      add('ERROR', 'fecha-cuerpo-ratchet', f, `${dates} fechas-log en el cuerpo, +${dates - base.fecha} sobre el baseline (${base.fecha}) — reescribir a presente; si es tripwire/auditoría legítima, \`--update-baseline\` (docs/AGENTS.md §Ruteo #3/#5)`);
    }
    if (dates < base.fecha || acute < base.agudo) improvements++;
  }
  if (improvements) {
    add('INFO', 'ratchet-mejora', BASELINE_PATH, `${improvements} archivo(s) por debajo de su baseline — corré \`npm run validate:docs -- --update-baseline\` para lockear el progreso`);
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Modo --iteraciones — reemplaza al viejo campo `Version`: cuántas veces se tocó
// cada doc, contado de git. No driftea porque no se mantiene: es el hecho.
// ─────────────────────────────────────────────────────────────────────────────
if (process.argv.includes('--iteraciones')) {
  const rows = docs.map((f) => {
    const rel = relativePath(REPO, f);
    let n = 0;
    try {
      const out = execFileSync('git', ['log', '--oneline', '--follow', '--', rel], {
        cwd: REPO, encoding: 'utf-8',
      }).trim();
      n = out ? out.split('\n').length : 0;
    } catch {
      n = 0; // sin trackear en git todavía
    }
    return { rel, n, updated: meta.get(f)?.Fecha_de_actualizacion?.value ?? '—' };
  });

  rows.sort((a, b) => b.n - a.n);
  console.log('\n📈 Iteraciones por doc (commits que lo tocaron, vía git)\n');
  for (const { rel, n, updated } of rows) {
    console.log(`  ${String(n).padStart(3)}  ${updated.padEnd(12)}  ${rel}`);
  }
  console.log('');
  process.exit(0);
}

// ─────────────────────────────────────────────────────────────────────────────
// Reporte
// ─────────────────────────────────────────────────────────────────────────────
const ICONS = { ERROR: '❌', WARN: '⚠️ ', INFO: 'ℹ️ ' };
const ordered = ['ERROR', 'WARN', 'INFO'];
const n = (s) => findings.filter((h) => h.sev === s).length;

console.log(`\n🔍 Validación — ${docs.length} docs/ · ${refs.length} references/wiki/\n`);

for (const sev of ordered) {
  const group = findings.filter((h) => h.sev === sev);
  if (!group.length) continue;
  console.log(`${ICONS[sev]} ${sev} (${group.length})`);
  const byCheck = {};
  for (const h of group) (byCheck[h.check] ??= []).push(h);
  for (const [check, hs] of Object.entries(byCheck)) {
    console.log(`\n  [${check}] ${hs.length}`);
    for (const h of hs) console.log(`    · ${h.file}\n      ${h.msg}`);
  }
  console.log('');
}

console.log('─'.repeat(70));
console.log(`❌ ${n('ERROR')} errores · ⚠️  ${n('WARN')} warnings · ℹ️  ${n('INFO')} informativos`);
if (n('INFO')) {
  console.log('\nℹ️  Los INFO no tienen autoridad en ningún contrato todavía: se reportan');
  console.log('   para decidir si la regla se escribe o el patrón se acepta.');
}
console.log('');

process.exit(n('ERROR') > 0 ? 1 : 0);
