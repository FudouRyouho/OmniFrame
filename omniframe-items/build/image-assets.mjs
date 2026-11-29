// Productor piloto de imágenes de ítems desde DE (#100, S1–S5).
//
// Entrada explícita: manifest de PublicExport (DE) + dataset(s) ya generados. Salida explícita y
// aislada: sólo escribe `<outDir>/<imageName>` con los nombres basename actuales de los datasets
// (no reescribe `image_name`). Nunca sobrescribe ni limpia. No depende de Project.
//
// Sólo procesa entradas inequívocas. Lo demás se reporta, sin elegir ni perder en silencio:
//   · collisions — un mismo imageName con distintas textureLocation, un uniqueName con varias, o
//                  otro ítem con ese nombre sin entrada de manifest (unresolvedUniqueNames).
//   · missing    — imageName sin entrada en el manifest.
//   · skipped    — SonarAugment.jpg (excluida, #100 S5) e imágenes propias (blueprint/arcane/missing).
//   · rejected   — imageName que no es un basename seguro.
//   · existing   — el destino ya existe; se conserva.
//   · failed     — descarga o procesado fallidos; no se deja archivo parcial.
//
// Caché opcional (--cache <dir>, ver build/image-cache.mjs): reutiliza copias propias verificadas
// (huella + decodificación + misma textureLocation y procesador) sin red; ante una falla de la
// fuente usa la última copia válida y la reporta en `fallback` (respaldo previo), sin afirmar
// antigüedad. Sin --cache el comportamiento y el reporte no cambian.
//
// No afirma paridad con el corpus completo; los casos de colisión se resuelven en un corte posterior.
//
// Uso: node build/image-assets.mjs --manifest <json> --dataset <json> [--dataset <json>…] --out <dir>
//        [--base-url <url>]       (ver --help)
import { readFile, mkdir, writeFile, access } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { openCache, assertDisjointDirs, sourceId } from './image-cache.mjs';

// Versiones fijadas en package.json/lock; una prueba las contrasta con package.json. Si cambia la cadena, cambia el id.
export const DEFAULT_PROCESSOR_ID = 'sharp@0.35.3+imagemin@7.0.1+imagemin-jpegtran@8.0.0(defaults)+imagemin-pngquant@10.0.0(quality=0.2-0.4)';
export const DEFAULT_BASE_URL = 'https://content.warframe.com/PublicExport';
const EXCLUDED = new Set(['SonarAugment.jpg']); // procedencia/redistribución no verificadas (L4)
const OWN = new Set(['blueprint.png', 'arcane.png', 'missing.png']); // no vienen de DE

const normalize = (loc) => loc.replace(/\\/g, '/').replace('xport/', '');
const safeName = (n) => typeof n === 'string' && n !== '' && n !== '.' && n !== '..' && basename(n) === n && !n.includes('\\');

function* walk(items) {
  for (const it of items ?? []) {
    if (!it || typeof it !== 'object') continue;
    yield it;
    yield* walk(it.components);
    yield* walk(it.abilities);
  }
}

/** Planifica sin red ni disco. `datasets`: arrays de ítems; `manifest`: array de {uniqueName,textureLocation}. */
export function planImageAssets({ manifest, datasets }) {
  const byUnique = new Map();
  for (const m of manifest) {
    if (!byUnique.has(m.uniqueName)) byUnique.set(m.uniqueName, new Set());
    byUnique.get(m.uniqueName).add(normalize(m.textureLocation));
  }
  const groups = new Map(); // imageName -> { textures:Set, uniqueNames:Set }
  const missing = new Map();
  const skipped = new Map();
  const rejected = new Map();
  for (const ds of datasets) {
    for (const it of walk(ds)) {
      const name = it.imageName ?? it.image_name; // camelCase (warframe-items) o snake_case (JSON normalizado)
      const uniqueName = it.uniqueName ?? it.unique_name;
      if (name === undefined || name === null || name === '') continue;
      if (!safeName(name)) { rejected.set(String(name), { imageName: String(name), uniqueName, reason: 'basename-inseguro' }); continue; }
      if (EXCLUDED.has(name)) { skipped.set(name, { imageName: name, reason: 'excluida' }); continue; }
      if (OWN.has(name)) { skipped.set(name, { imageName: name, reason: 'no-DE' }); continue; }
      const textures = byUnique.get(uniqueName);
      const g = groups.get(name) ?? { textures: new Set(), uniqueNames: new Set(), unresolved: new Set() };
      groups.set(name, g);
      if (!textures) {
        missing.set(`${uniqueName}|${name}`, { imageName: name, uniqueName, reason: 'sin-entrada-en-manifest' });
        g.unresolved.add(uniqueName);
        continue;
      }
      for (const t of textures) g.textures.add(t);
      g.uniqueNames.add(uniqueName);
    }
  }
  const entries = [];
  const collisions = [];
  for (const [imageName, g] of groups) {
    // Si otro ítem con el mismo nombre no tiene entrada, no se sabe qué imagen le corresponde: ambiguo.
    if (g.textures.size === 0) continue; // sólo faltantes: ya reportados en `missing`
    if (g.textures.size === 1 && g.unresolved.size === 0) entries.push({ imageName, textureLocation: [...g.textures][0], uniqueNames: [...g.uniqueNames] });
    else collisions.push({ imageName, textureLocations: [...g.textures], uniqueNames: [...g.uniqueNames], unresolvedUniqueNames: [...g.unresolved] });
  }
  return { entries, collisions, missing: [...missing.values()], skipped: [...skipped.values()], rejected: [...rejected.values()] };
}

// Cadena probada en L4 (misma que warframe-items): sharp → imagemin (jpegtran / pngquant).
// Dependencias cargadas en perezoso: planificar no las necesita.
async function defaultProcess(buffer, imageName) {
  const { default: sharp } = await import('sharp');
  const { default: imagemin } = await import('imagemin');
  const { default: jpegtran } = await import('imagemin-jpegtran');
  const { default: pngquant } = await import('imagemin-pngquant');
  const ext = imageName.slice(imageName.lastIndexOf('.') + 1).toLowerCase();
  const fmt = ext === 'jpg' ? 'jpeg' : ext;
  const converted = await sharp(buffer).toFormat(fmt).toBuffer();
  return imagemin.buffer(converted, { plugins: [jpegtran(), pngquant({ quality: [0.2, 0.4] })] });
}

/** Escribe sin sobrescribir. true si escribió, false si el destino ya existía. */
async function writeNew(target, data) {
  try { await writeFile(target, data, { flag: 'wx' }); return true; } catch (err) { if (err.code === 'EEXIST') return false; throw err; }
}

/** Descarga y procesa las entradas inequívocas hacia `outDir`. Devuelve el reporte completo.
 *  `cacheDir` (opcional): caché del productor; añade `cached`, `fallback` y `cacheInvalid` al reporte. */
export async function produceImageAssets({ manifest, datasets, outDir, cacheDir, fetchImpl = globalThis.fetch, baseUrl = DEFAULT_BASE_URL, process: proc = defaultProcess, processorId }) {
  if (!outDir) throw new Error('outDir es obligatorio (salida explícita y aislada)');
  let processor, source;
  if (cacheDir) {
    // Todo se valida antes de crear o escribir nada, y antes de cualquier red.
    if (proc === defaultProcess) processor = processorId ?? DEFAULT_PROCESSOR_ID;
    else if (!processorId) throw new Error('Con --cache y un procesador inyectado, processorId es obligatorio (identifica qué procesó cada copia)');
    else processor = processorId;
    source = sourceId(baseUrl);
    await assertDisjointDirs(cacheDir, outDir);
  }
  const plan = planImageAssets({ manifest, datasets });
  const cache = cacheDir ? await openCache(cacheDir) : null; // falla antes de tocar nada si está en uso o ilegible
  try {
    await mkdir(outDir, { recursive: true });
    const report = { written: [], existing: [], failed: [], collisions: plan.collisions, missing: plan.missing, skipped: plan.skipped, rejected: plan.rejected };
    if (cache) Object.assign(report, { cached: [], fallback: [], cacheInvalid: [] });
    for (const e of plan.entries) {
      const target = join(outDir, e.imageName);
      if (await access(target).then(() => true, () => false)) { report.existing.push({ imageName: e.imageName }); continue; } // sin red ni caché
      if (cache) {
        const r = await cache.reuse(e.imageName, e.textureLocation, processor, source);
        if (r.invalid) report.cacheInvalid.push({ imageName: e.imageName, reason: r.invalid });
        if (r.hit) {
          if (await writeNew(target, r.hit.buffer)) report.cached.push({ imageName: e.imageName, textureLocation: e.textureLocation, sha256: r.hit.sha256 });
          else report.existing.push({ imageName: e.imageName });
          continue;
        }
      }
      try {
        const url = `${baseUrl.replace(/\/$/, '')}/${e.textureLocation.replace(/^\//, '')}`;
        const res = await fetchImpl(url);
        if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
        const out = await proc(Buffer.from(await res.arrayBuffer()), e.imageName);
        if (cache) await cache.store(e.imageName, e.textureLocation, processor, source, out); // valida y escribe blob antes del índice
        if (await writeNew(target, out)) report.written.push({ imageName: e.imageName, textureLocation: e.textureLocation });
        else report.existing.push({ imageName: e.imageName });
      } catch (err) {
        const error = String(err.message ?? err);
        const prev = cache ? await cache.previous(e.imageName) : null;
        if (!prev) { report.failed.push({ imageName: e.imageName, textureLocation: e.textureLocation, error }); continue; }
        if (await writeNew(target, prev.buffer)) {
          report.fallback.push({ imageName: e.imageName, requestedTextureLocation: e.textureLocation, usedTextureLocation: prev.entry.textureLocation, usedSource: prev.entry.source, processor: prev.entry.processor, sha256: prev.entry.sha256, error });
        } else report.existing.push({ imageName: e.imageName });
      }
    }
    return report;
  } finally {
    await cache?.release();
  }
}

const HELP = `Uso: node build/image-assets.mjs --manifest <json> --dataset <json> [--dataset <json>…] --out <dir> [--base-url <url>] [--cache <dir>]

Piloto #100: descarga de DE las imágenes de los ítems de los datasets ya generados y las procesa
(sharp + imagemin) hacia <dir>/<imageName>. Sin valores por defecto para entradas ni salida.
  --manifest  manifest de PublicExport (array o {"Manifest":[…]})
  --dataset   dataset JSON ya generado (repetible); lee imageName/image_name de ítems, components y abilities
  --out       directorio de salida aislado; no se limpia ni se sobrescribe nada existente
  --base-url  origen de PublicExport (por defecto ${DEFAULT_BASE_URL})
  --cache     caché opcional del productor (directorio propio, distinto de --out). Reutiliza sin red las
              copias cuya huella SHA-256, decodificación, textureLocation, fuente (URL base sin credenciales ni query)
              y versión del procesador se verifican; --cache y --out no pueden ser iguales ni anidarse; si
              la fuente falla usa la última copia válida y la reporta en "fallback" (respaldo previo, sin
              afirmar antigüedad). Un único productor a la vez (.lock). Nunca limpia ni borra.
Sale con código 1 si alguna descarga/procesado falló sin copia de respaldo; un respaldo previo no es error. Colisiones, faltantes, omitidas
(SonarAugment.jpg) y existentes se informan en el reporte JSON (stdout) y no son error.`;

async function main(argv) {
  const opts = { dataset: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') { console.log(HELP); return 0; }
    const k = a.replace(/^--/, '');
    if (!['manifest', 'dataset', 'out', 'base-url', 'cache'].includes(k) || argv[i + 1] === undefined) { console.error(`Argumento no válido: ${a}\n\n${HELP}`); return 2; }
    const v = argv[++i];
    if (k === 'dataset') opts.dataset.push(v); else opts[k] = v;
  }
  if (!opts.manifest || !opts.dataset.length || !opts.out) { console.error(`Faltan --manifest, --dataset y/o --out.\n\n${HELP}`); return 2; }
  const m = JSON.parse(await readFile(opts.manifest, 'utf8'));
  const datasets = await Promise.all(opts.dataset.map(async (f) => JSON.parse(await readFile(f, 'utf8'))));
  const report = await produceImageAssets({ manifest: Array.isArray(m) ? m : m.Manifest, datasets, outDir: opts.out, cacheDir: opts.cache, baseUrl: opts['base-url'] });
  console.log(JSON.stringify(report, null, 2));
  for (const f of report.fallback ?? []) console.error(`Aviso: ${f.imageName}: se usa respaldo previo de la caché (${f.usedTextureLocation}); la fuente falló: ${f.error}`);
  return report.failed.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { console.error(e); process.exitCode = 1; });
}
