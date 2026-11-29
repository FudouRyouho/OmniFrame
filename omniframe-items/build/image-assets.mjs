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
// No afirma paridad con el corpus completo; los casos de colisión se resuelven en un corte posterior.
//
// Uso: node build/image-assets.mjs --manifest <json> --dataset <json> [--dataset <json>…] --out <dir>
//        [--base-url <url>]       (ver --help)
import { readFile, mkdir, writeFile, access } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';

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

/** Descarga y procesa las entradas inequívocas hacia `outDir`. Devuelve el reporte completo. */
export async function produceImageAssets({ manifest, datasets, outDir, fetchImpl = globalThis.fetch, baseUrl = DEFAULT_BASE_URL, process: proc = defaultProcess }) {
  if (!outDir) throw new Error('outDir es obligatorio (salida explícita y aislada)');
  const plan = planImageAssets({ manifest, datasets });
  await mkdir(outDir, { recursive: true });
  const report = { written: [], existing: [], failed: [], collisions: plan.collisions, missing: plan.missing, skipped: plan.skipped, rejected: plan.rejected };
  for (const e of plan.entries) {
    const target = join(outDir, e.imageName);
    if (await access(target).then(() => true, () => false)) { report.existing.push({ imageName: e.imageName }); continue; } // sin red
    try {
      const url = `${baseUrl.replace(/\/$/, '')}/${e.textureLocation.replace(/^\//, '')}`;
      const res = await fetchImpl(url);
      if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
      const out = await proc(Buffer.from(await res.arrayBuffer()), e.imageName);
      try {
        await writeFile(target, out, { flag: 'wx' }); // jamás sobrescribe
      } catch (err) {
        if (err.code === 'EEXIST') { report.existing.push({ imageName: e.imageName }); continue; }
        throw err;
      }
      report.written.push({ imageName: e.imageName, textureLocation: e.textureLocation });
    } catch (err) {
      report.failed.push({ imageName: e.imageName, textureLocation: e.textureLocation, error: String(err.message ?? err) });
    }
  }
  return report;
}

const HELP = `Uso: node build/image-assets.mjs --manifest <json> --dataset <json> [--dataset <json>…] --out <dir> [--base-url <url>]

Piloto #100: descarga de DE las imágenes de los ítems de los datasets ya generados y las procesa
(sharp + imagemin) hacia <dir>/<imageName>. Sin valores por defecto para entradas ni salida.
  --manifest  manifest de PublicExport (array o {"Manifest":[…]})
  --dataset   dataset JSON ya generado (repetible); lee imageName/image_name de ítems, components y abilities
  --out       directorio de salida aislado; no se limpia ni se sobrescribe nada existente
  --base-url  origen de PublicExport (por defecto ${DEFAULT_BASE_URL})
Sale con código 1 si alguna descarga/procesado falló. Colisiones, faltantes, omitidas
(SonarAugment.jpg) y existentes se informan en el reporte JSON (stdout) y no son error.`;

async function main(argv) {
  const opts = { dataset: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') { console.log(HELP); return 0; }
    const k = a.replace(/^--/, '');
    if (!['manifest', 'dataset', 'out', 'base-url'].includes(k) || argv[i + 1] === undefined) { console.error(`Argumento no válido: ${a}\n\n${HELP}`); return 2; }
    const v = argv[++i];
    if (k === 'dataset') opts.dataset.push(v); else opts[k] = v;
  }
  if (!opts.manifest || !opts.dataset.length || !opts.out) { console.error(`Faltan --manifest, --dataset y/o --out.\n\n${HELP}`); return 2; }
  const m = JSON.parse(await readFile(opts.manifest, 'utf8'));
  const datasets = await Promise.all(opts.dataset.map(async (f) => JSON.parse(await readFile(f, 'utf8'))));
  const report = await produceImageAssets({ manifest: Array.isArray(m) ? m : m.Manifest, datasets, outDir: opts.out, baseUrl: opts['base-url'] });
  console.log(JSON.stringify(report, null, 2));
  return report.failed.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { console.error(e); process.exitCode = 1; });
}
