// Productor de imágenes de ítems desde DE (#100, S1–S5).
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
// Respaldo wiki opcional (--wiki-data <json> [--wiki-api <url>], #100 T7): sólo si DE no tiene entrada
// del ítem o su descarga/procesado falla (DE primero; antes que la wiki, una copia DE previa válida de la caché). Candidatos explícitos {uniqueName,name,icon|image};
// la URL del archivo sale de imageinfo del API MediaWiki. Elección: uniqueName exacto
// (coincidencia de ID, no prueba de identidad semántica) o, si no, name exacto ÚNICO (identidad no
// confirmada). Dos o más candidatos, o una colisión de imageName sin resolver, no se
// eligen: se informan en `wikiUnresolved`.
// Registros separados (S12, L31): el REGISTRO ENTREGADO (written/cached/fallback) describe SÓLO el blob guardado
// ({wikiTitle, sha256, identityAtCapture 'id-exacto'|'no-confirmada'|'desconocida' —inmutable—, origin/usedOrigin}) y se construye desde la
// entrada de caché; NO lleva evidencia actual. `wikiCandidates[]` describe SÓLO el candidato de esta ejecución ({imageName, uniqueName,
// candidateTitle, evidence 'id-exacto'|'nombre-unico-no-confirmado'|'ambigua-o-contradictoria'|'sin-datos', outcome
// 'descargado'|'no-escrito'|'descarga-fallida'|'ambiguo'|'sin-candidato', relation 'mismo-archivo'|'otro-archivo'|'sin-candidato'|'sin-entrega'}); `relation` compara
// candidateTitle con el wikiTitle del blob entregado ('sin-entrega' si hay candidato y no se entregó nada). Una entrada de caché con clave
// `wiki:` y sin `origin` (v1 antiguo) se trata como wiki, con identityAtCapture 'desconocida' salvo `identity` heredado. Ante evidencia ambigua o fallo se conserva la copia previa verificada sin elevar su
// identidad. Un índice v1 anterior con `identity` se lee como evidencia al capturar, sin migrarlo. La salida del procesador se valida
// (decodificación) antes de escribir o guardar.
// La URL de imageinfo debe tener el mismo origen que el API (sin credenciales ni fragmento) y no se
// siguen redirecciones. La salida siempre es <out>/<imageName>. Sin estas opciones nada cambia.
//
// No afirma paridad con el corpus completo; los casos de colisión se resuelven en un corte posterior.
//
// Uso: node build/image-assets.mjs --manifest <json> --dataset <json> [--dataset <json>…] --out <dir>
//        [--base-url <url>] [--cache <dir>] [--wiki-data <json>] [--wiki-api <url>]       (ver --help)
import { readFile, mkdir, writeFile, access } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { openCache, assertDisjointDirs, sourceId, assertDecodable, validPixels } from './image-cache.mjs';

// Versiones fijadas en package.json/lock; una prueba las contrasta con package.json. Si cambia la cadena, cambia el id.
export const DEFAULT_PROCESSOR_ID = 'sharp@0.35.3+imagemin@7.0.1+imagemin-jpegtran@8.0.0(defaults)+imagemin-pngquant@10.0.0(quality=0.2-0.4)';
export const DEFAULT_BASE_URL = 'https://content.warframe.com/PublicExport';
export const DEFAULT_WIKI_API = 'https://wiki.warframe.com/api.php'; // wiki inglesa de Warframe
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
  const names = new Map(); // uniqueName -> name (sólo para elegir candidatos de la wiki)
  const ids = new Set(); // todos los uniqueName del dataset: un candidato con ID de otro ítem no se usa por nombre
  const nameOwners = new Map(); // name -> Set(uniqueName): un nombre compartido por varios ítems es ambiguo
  const groups = new Map(); // imageName -> { textures:Set, uniqueNames:Set }
  const missing = new Map();
  const skipped = new Map();
  const rejected = new Map();
  for (const ds of datasets) {
    for (const it of walk(ds)) {
      const name = it.imageName ?? it.image_name; // camelCase (warframe-items) o snake_case (JSON normalizado)
      const uniqueName = it.uniqueName ?? it.unique_name;
      if (typeof uniqueName === 'string') {
        ids.add(uniqueName);
        if (typeof it.name === 'string') nameOwners.set(it.name, (nameOwners.get(it.name) ?? new Set()).add(uniqueName));
      }
      if (name === undefined || name === null || name === '') continue;
      if (!safeName(name)) { rejected.set(String(name), { imageName: String(name), uniqueName, reason: 'basename-inseguro' }); continue; }
      if (EXCLUDED.has(name)) { skipped.set(name, { imageName: name, reason: 'excluida' }); continue; }
      if (OWN.has(name)) { skipped.set(name, { imageName: name, reason: 'no-DE' }); continue; }
      if (typeof it.name === 'string' && !names.has(uniqueName)) names.set(uniqueName, it.name);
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
  const wikiOnly = []; // grupos sin ninguna entrada DE: candidatos al respaldo wiki
  for (const [imageName, g] of groups) {
    // Si otro ítem con el mismo nombre no tiene entrada, no se sabe qué imagen le corresponde: ambiguo.
    if (g.textures.size === 0) { wikiOnly.push({ imageName, uniqueNames: [...g.unresolved] }); continue; } // ya reportados en `missing`
    if (g.textures.size === 1 && g.unresolved.size === 0) entries.push({ imageName, textureLocation: [...g.textures][0], uniqueNames: [...g.uniqueNames] });
    else collisions.push({ imageName, textureLocations: [...g.textures], uniqueNames: [...g.uniqueNames], unresolvedUniqueNames: [...g.unresolved] });
  }
  return { entries, collisions, missing: [...missing.values()], skipped: [...skipped.values()], rejected: [...rejected.values()], names, ids, nameOwners, wikiOnly };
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

/** Valida el array explícito de candidatos wiki. Lanza ante cualquier forma no válida. */
function validateCandidates(list) {
  if (!Array.isArray(list)) throw new Error('--wiki-data debe ser un array de candidatos {uniqueName, name, icon|image}');
  list.forEach((c, i) => {
    const file = c?.icon ?? c?.image;
    if (!c || typeof c !== 'object' || Array.isArray(c) || typeof c.uniqueName !== 'string' || typeof c.name !== 'string' || typeof file !== 'string' || file.trim() === '') {
      throw new Error(`--wiki-data[${i}] no es un candidato válido: se requiere uniqueName, name e icon o image (cadenas no vacías)`);
    }
  });
  list.forEach((c, i) => {
    if (/[|\n\r]/.test(String(c.icon ?? c.image))) throw new Error(`--wiki-data[${i}]: el nombre de archivo no puede contener "|" ni saltos de línea (convertiría la consulta en varios títulos)`);
  });
  return list.map((c) => ({ uniqueName: c.uniqueName, name: c.name, file: String(c.icon ?? c.image).replace(/^File:/i, '') }));
}

/** API de la wiki: http(s), sin credenciales ni fragmento. */
function checkedApi(apiUrl) {
  let u;
  try { u = new URL(apiUrl); } catch { throw new Error('La URL de --wiki-api no es válida'); }
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password || u.hash) throw new Error('La URL de --wiki-api debe ser http(s) sin credenciales ni fragmento');
  return u;
}

/** Evidencia actual (S12) de la selección: 'id-exacto' (igualdad de ID, no prueba de identidad semántica) | 'nombre-unico-no-confirmado' |
 *  'ambigua-o-contradictoria' | 'sin-datos'. Por nombre no se usa un candidato con ID de OTRO ítem del dataset ni un nombre compartido por
 *  varios ítems. Nunca elige entre varios. */
const CONFLICT = { evidence: 'ambigua-o-contradictoria' };
function pickCandidate(cands, uniqueName, name, ids, nameOwners) {
  const byId = cands.filter((c) => c.uniqueName === uniqueName);
  if (byId.length) return new Set(byId.map((c) => c.file)).size === 1 ? { cand: byId[0], match: 'uniqueName', capture: 'id-exacto', evidence: 'id-exacto' } : { reason: 'colision', ...CONFLICT };
  const byName = typeof name === 'string' ? cands.filter((c) => c.name === name) : [];
  if (byName.length === 0) return { reason: 'sin-candidato', evidence: 'sin-datos' };
  if (byName.every((c) => ids.has(c.uniqueName))) return { reason: 'id-de-otro-item', ...CONFLICT };
  if ((nameOwners.get(name)?.size ?? 0) > 1) return { reason: 'nombre-compartido', ...CONFLICT };
  if (byName.length > 1) return { reason: 'nombre-ambiguo', ...CONFLICT };
  return { cand: byName[0], match: 'name', capture: 'no-confirmada', evidence: 'nombre-unico-no-confirmado' };
}

/** Identidad con que se guardó una copia wiki: identityAtCapture; un índice v1 anterior con `identity` se lee como esa misma evidencia
 *  (sin migrar ni reescribir); sin información queda 'desconocida' (nunca 'id-exacto' por defecto). */
const capturedOf = (e) => [e?.identityAtCapture, e?.identity].find((v) => v === 'id-exacto' || v === 'no-confirmada') ?? 'desconocida';

/** Señal del fallo DE sin URL ni secretos. */
const deSignal = (err) => { const m = /^HTTP (\d{3})/.exec(String(err?.message ?? err)); return m ? `HTTP ${m[1]}` : 'fallo-de-descarga-o-procesado'; };

/** imageinfo → URL del archivo (mismo origen que el API) → bytes. Sin redirecciones. */
async function fetchWikiImage(api, title, fetchImpl) {
  const q = new URL(api);
  for (const [k, v] of Object.entries({ action: 'query', format: 'json', prop: 'imageinfo', iiprop: 'url|timestamp|sha1', titles: title })) q.searchParams.set(k, v);
  const res = await fetchImpl(q.href, { redirect: 'error' });
  if (!res.ok) throw new Error(`HTTP ${res.status} (imageinfo ${title})`);
  const info = Object.values((await res.json())?.query?.pages ?? {})[0]?.imageinfo?.[0];
  if (!info || typeof info.url !== 'string') throw new Error(`la wiki no devolvió imageinfo para ${title}`);
  let u;
  try { u = new URL(info.url, api); } catch { throw new Error(`URL de imagen no válida para ${title}`); }
  if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password || u.hash) throw new Error(`URL de imagen insegura para ${title}`);
  if (u.origin !== api.origin) throw new Error(`la URL de imagen de ${title} no pertenece al origen del API (${api.origin})`);
  const img = await fetchImpl(u.href, { redirect: 'error' });
  if (!img.ok) throw new Error(`HTTP ${img.status} ${u.href}`);
  return { url: u.href, buffer: Buffer.from(await img.arrayBuffer()) };
}

/** Píxeles de ORIGEN: RGBA decodificado (independiente del contenedor, los metadatos y el procesador). null si no decodifica. */
async function pixelsOf(buffer) {
  try {
    const { default: sharp } = await import('sharp');
    const { data, info } = await sharp(buffer).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    return { sha256: createHash('sha256').update(data).digest('hex'), width: info.width, height: info.height };
  } catch { return null; }
}
const samePixels = (a, b) => a.sha256 === b.sha256 && a.width === b.width && a.height === b.height;
/** `change` respecto a la entrada previa de caché del mismo imageName. Nunca compara el hash de SALIDA ni el procesador. */
function changeOf(prevEntry, reference, pixels) {
  if (!prevEntry) return { reference: 'sin-previa', pixels: 'sin-previa' };
  return {
    reference: prevEntry.textureLocation === reference ? 'igual' : 'nueva',
    pixels: validPixels(prevEntry.pixels) && validPixels(pixels) ? (samePixels(prevEntry.pixels, pixels) ? 'identicos' : 'distintos') : 'no-comprobado',
  };
}

const EXCEPTIONS_NOTICE = 'El SHA-256 verifica la integridad del archivo contra el valor aportado por el ejecutor; no prueba autenticidad, derechos de uso ni coincidencia con el clon. El ejecutor debe establecer la evidencia de referencia. Además se exige imagen decodificable, dimensiones válidas y formato compatible con el nombre.';

/** Verifica todas las declaraciones antes de abrir la caché, crear salida o usar red. */
async function verifyExceptions(declared, datasets) {
  if (!Array.isArray(declared)) throw new Error('excepciones: se esperaba un array o {"exceptions":[…]}');
  const known = new Set(datasets.flatMap((ds) => [...walk(ds)].map((it) => it.imageName ?? it.image_name)));
  const seen = new Set();
  const verified = new Map();
  const excluded = [];
  for (const [i, d] of declared.entries()) {
    const at = `excepciones[${i}]`;
    if (!d || typeof d !== 'object' || Array.isArray(d)) throw new Error(`${at}: entrada no válida`);
    const { imageName, file, sha256, provenance } = d;
    if (!safeName(imageName)) throw new Error(`${at}: imageName no es un basename seguro`);
    if (typeof file !== 'string' || !file) throw new Error(`${at} (${imageName}): falta file`);
    if (typeof sha256 !== 'string' || !/^[0-9a-f]{64}$/i.test(sha256)) throw new Error(`${at} (${imageName}): sha256 debe ser SHA-256 hexadecimal de 64 caracteres`);
    if (typeof provenance !== 'string' || !provenance.trim()) throw new Error(`${at} (${imageName}): falta provenance`);
    if (seen.has(imageName)) throw new Error(`${at}: ${imageName} declarada más de una vez`);
    seen.add(imageName);
    if (EXCLUDED.has(imageName)) { excluded.push({ imageName, reason: 'excluida' }); continue; }
    if (!known.has(imageName)) throw new Error(`${at}: ${imageName} no está en los datasets`);
    let bytes;
    try { bytes = await readFile(file); } catch (err) { throw new Error(`${at} (${imageName}): no se pudo leer ${file}: ${err.message}`); }
    const hash = createHash('sha256').update(bytes).digest('hex');
    if (hash !== sha256.toLowerCase()) throw new Error(`${at} (${imageName}): SHA-256 no coincide`);
    const { default: sharp } = await import('sharp');
    let meta;
    try { await assertDecodable(bytes); meta = await sharp(bytes).metadata(); } catch (err) { throw new Error(`${at} (${imageName}): imagen decodificable requerida: ${err.message}`); }
    if (!meta.width || !meta.height) throw new Error(`${at} (${imageName}): dimensiones no válidas`);
    const ext = imageName.slice(imageName.lastIndexOf('.') + 1).toLowerCase();
    const format = ext === 'jpg' || ext === 'jpeg' ? 'jpeg' : ext === 'png' ? 'png' : null;
    if (!format || meta.format !== format) throw new Error(`${at} (${imageName}): formato ${meta.format} no es compatible con el nombre`);
    verified.set(imageName, { imageName, bytes, sha256: hash, provenance });
  }
  return { verified, excluded };
}

/** Escribe sin sobrescribir. true si escribió, false si el destino ya existía. */
async function writeNew(target, data) {
  try { await writeFile(target, data, { flag: 'wx' }); return true; } catch (err) { if (err.code === 'EEXIST') return false; throw err; }
}

/** Descarga y procesa las entradas inequívocas hacia `outDir`. Devuelve el reporte completo.
 *  `cacheDir` (opcional): caché del productor; añade `cached`, `fallback` y `cacheInvalid` al reporte.
 *  `concurrency`: entradas de DE en vuelo a la vez; con más de 1, el orden del reporte es el de llegada. */
export async function produceImageAssets({ manifest, datasets, outDir, cacheDir, fetchImpl = globalThis.fetch, baseUrl = DEFAULT_BASE_URL, process: proc = defaultProcess, processorId, wikiCandidates, wikiApi = DEFAULT_WIKI_API, revalidate = false, exceptions, concurrency = 1 }) {
  if (!Number.isInteger(concurrency) || concurrency < 1) throw new Error('concurrency debe ser un entero positivo');
  if (!outDir) throw new Error('outDir es obligatorio (salida explícita y aislada)');
  if (revalidate && !cacheDir) throw new Error('--revalidate requiere --cache (revalida las copias guardadas)');
  let processor, source;
  if (cacheDir) {
    // Todo se valida antes de crear o escribir nada, y antes de cualquier red.
    if (proc === defaultProcess) processor = processorId ?? DEFAULT_PROCESSOR_ID;
    else if (!processorId) throw new Error('Con --cache y un procesador inyectado, processorId es obligatorio (identifica qué procesó cada copia)');
    else processor = processorId;
    source = sourceId(baseUrl);
    await assertDisjointDirs(cacheDir, outDir);
  }
  let wiki = null;
  if (wikiCandidates !== undefined) {
    const api = checkedApi(wikiApi);
    wiki = { cands: validateCandidates(wikiCandidates), api, source: cacheDir ? sourceId(api.href) : null };
  }
  const plan = planImageAssets({ manifest, datasets });
  const exc = exceptions === undefined ? null : await verifyExceptions(exceptions, datasets);
  const cache = cacheDir ? await openCache(cacheDir) : null; // falla antes de tocar nada si está en uso o ilegible
  try {
    await mkdir(outDir, { recursive: true });
    const report = { written: [], existing: [], failed: [], collisions: plan.collisions, missing: plan.missing, skipped: plan.skipped, rejected: plan.rejected };
    if (cache) Object.assign(report, { cached: [], fallback: [], cacheInvalid: [] });
    if (exc) {
      Object.assign(report, { exceptionsNotice: EXCEPTIONS_NOTICE, exceptionsExcluded: exc.excluded, exceptionsUnused: [] });
      for (const item of exc.excluded) if (!report.skipped.some((s) => s.imageName === item.imageName)) report.skipped.push(item);
    }
    const unused = (imageName, reason) => {
      if (exc?.verified.has(imageName)) { report.exceptionsUnused.push({ imageName, reason }); exc.verified.delete(imageName); }
    };
    const existing = (imageName) => { report.existing.push({ imageName }); unused(imageName, 'destino-existente'); };
    const useException = async (imageName, target) => {
      const x = exc?.verified.get(imageName);
      if (!x) return null;
      const pixels = cache ? await pixelsOf(x.bytes) : null;
      const previous = cache ? cache.peek(imageName) : undefined;
      if (await writeNew(target, x.bytes)) {
        exc.verified.delete(imageName);
        report.written.push({ imageName, origin: 'excepcion', identityAtCapture: 'declarada', provenance: x.provenance, sha256: x.sha256, ...(cache ? { change: changeOf(previous, `excepcion:${imageName}`, pixels) } : {}) });
        return { wikiTitle: null };
      }
      existing(imageName);
      return { existing: true };
    };
    if (wiki) {
      Object.assign(report, { wiki: [], wikiUnresolved: [], wikiCandidates: [] });
      for (const c of plan.collisions) for (const u of [...c.uniqueNames, ...c.unresolvedUniqueNames]) report.wikiUnresolved.push({ imageName: c.imageName, uniqueName: u, reason: 'colision' });
    }
    const cacheErr = (imageName, reason, err) => (report.cacheErrors ??= []).push({ imageName, reason, error: String(err?.message ?? err) });
    const deUrl = (textureLocation) => `${baseUrl.replace(/\/$/, '')}/${textureLocation.replace(/^\//, '')}`;
    // Acierto de caché (S14): sin --revalidate no se afirma vigencia ('no-comprobada'). Con --revalidate se descarga igualmente y se comparan
    // los píxeles de ORIGEN con los guardados: iguales → se reutiliza el blob previo ('revalidada', identicos); distintos → la descarga NUEVA es la
    // verdad actual: se procesa, se guarda con sus pixels y se entrega ('revalidada', distintos). Si la descarga falla → copia de caché,
    // 'no-comprobada' y `revalidationError`. Sin pixels guardados (índice v1) no hay con qué comparar → 'no-comprobado'.
    const settleHit = async ({ imageName, key, source: src, hit, storeMeta, fetchOrigin }) => {
      const base = { buffer: hit.buffer, sha256: hit.sha256, freshness: 'no-comprobada', change: { reference: 'igual', pixels: 'no-comprobado' }, recaptured: false };
      if (!revalidate) return base;
      try {
        const origin = await fetchOrigin();
        const pixels = await pixelsOf(origin);
        // Respuesta OK pero el origen no decodifica (p. ej. HTML de mantenimiento): no se revalida nada; se entrega el blob previo sin afirmar vigencia.
        if (!validPixels(pixels)) return { ...base, revalidationError: 'el origen descargado no decodifica como imagen: no se pudo revalidar' };
        if (!validPixels(hit.pixels)) return base; // sin pixels válidos guardados (índice v1 o corrupto) no hay con qué comparar
        if (samePixels(hit.pixels, pixels)) return { ...base, freshness: 'revalidada', change: { reference: 'igual', pixels: 'identicos' } };
        const out = await proc(origin, imageName);
        await assertDecodable(out);
        try { await cache.store(imageName, key, processor, src, out, { ...storeMeta, pixels }); } catch (err) { cacheErr(imageName, 'copia-no-guardada', err); }
        return { buffer: out, sha256: createHash('sha256').update(out).digest('hex'), freshness: 'revalidada', change: { reference: 'igual', pixels: 'distintos' }, recaptured: true };
      } catch (err) {
        return { ...base, revalidationError: String(err?.message ?? err) };
      }
    };
    // ---- Registros separados (S12, L31) -------------------------------------------------------------------------------------
    // 1) REGISTRO ENTREGADO (written / cached / fallback): se construye SÓLO desde el blob guardado (entrada de caché, o el blob recién
    //    capturado): wikiTitle, sha256, identityAtCapture, origin. Nunca recibe campos del candidato de esta ejecución.
    // 2) `wikiCandidates[]`: se construye SÓLO desde el candidato de esta ejecución (candidateTitle, evidence, outcome); `relation` se calcula
    //    comparando candidateTitle con el wikiTitle del blob entregado, sin copiar campos de un registro al otro.
    const wikiTitleOf = (entry) => (typeof entry?.textureLocation === 'string' && entry.textureLocation.startsWith('wiki:') ? entry.textureLocation.slice(5) : null);
    // Entrada wiki: `origin: 'wiki'` o, en índices v1 antiguos sin `origin`, una clave `wiki:…` (las copias DE nunca la usan).
    const isWikiEntry = (entry) => entry?.origin === 'wiki' || (typeof entry?.textureLocation === 'string' && entry.textureLocation.startsWith('wiki:'));
    // `delivered`: null si NO se entregó nada; si no, { wikiTitle } del blob entregado (null si es una copia DE). `relation` sólo compara títulos.
    const noteCandidates = (cands, delivered) => {
      for (const cand of cands) {
        report.wikiCandidates.push({
          ...cand,
          relation: cand.candidateTitle === null ? 'sin-candidato' : delivered === null ? 'sin-entrega' : cand.candidateTitle === delivered.wikiTitle ? 'mismo-archivo' : 'otro-archivo',
        });
      }
    };
    // Respaldo wiki para un imageName. Devuelve { ok, delivered, cands, deliveredTitle }; `ok` = dejó (o ya había) el archivo. Nunca elige entre candidatos ambiguos.
    const fromWiki = async (imageName, uniqueNames, target, deFailure) => {
      const uniqueName = uniqueNames[0];
      const cand = { imageName, uniqueName, candidateTitle: null, evidence: 'sin-datos', outcome: 'sin-candidato' };
      if (uniqueNames.length !== 1) {
        for (const u of uniqueNames) report.wikiUnresolved.push({ imageName, uniqueName: u, reason: 'colision' });
        return { ok: false, cands: uniqueNames.map((u) => ({ ...cand, uniqueName: u, evidence: CONFLICT.evidence, outcome: 'ambiguo' })) }; // un elemento por uniqueName
      }
      const pick = pickCandidate(wiki.cands, uniqueName, plan.names.get(uniqueName), plan.ids, plan.nameOwners);
      cand.evidence = pick.evidence;
      if (pick.reason) {
        report.wikiUnresolved.push({ imageName, uniqueName, reason: pick.reason });
        return { ok: false, cands: [{ ...cand, outcome: pick.evidence === 'sin-datos' ? 'sin-candidato' : 'ambiguo' }] };
      }
      const title = `File:${pick.cand.file}`;
      const key = `wiki:${title}`;
      cand.candidateTitle = title;
      const cacheError = (reason, err) => (report.cacheErrors ??= []).push({ imageName, reason, error: String(err?.message ?? err) });
      const deSignalField = deFailure ? { deFailure } : {}; // fallo DE de ESTA ejecución (no es evidencia del candidato)
      if (cache) {
        const r = await cache.reuse(imageName, key, processor, wiki.source);
        if (r.invalid) report.cacheInvalid.push({ imageName, reason: r.invalid });
        if (r.hit) {
          // Registro desde la entrada de caché (el blob), no desde el candidato.
          const deliveredTitle = wikiTitleOf(r.hit);
          // El estado de entrega sale de la escritura real: si el destino ya existía, esta ejecución no entregó nada.
          let revalUrl;
          const h = await settleHit({ imageName, key, source: wiki.source, hit: r.hit, storeMeta: { origin: 'wiki', identityAtCapture: pick.capture }, fetchOrigin: async () => { const w = await fetchWikiImage(wiki.api, title, fetchImpl); revalUrl = w.url; return w.buffer; } });
          const delivered = await writeNew(target, h.buffer);
          if (delivered && h.recaptured) {
            // La revalidación entregó un blob NUEVO (píxeles distintos): es una captura nueva → `written` (+ `wiki`), no `cached`.
            report.written.push({ imageName, textureLocation: r.hit.textureLocation, origin: 'wiki', wikiTitle: deliveredTitle, sha256: h.sha256, identityAtCapture: pick.capture, change: h.change, freshness: h.freshness, ...deSignalField });
            report.wiki.push({ imageName, uniqueName, match: pick.match, identityAtCapture: pick.capture, wikiTitle: deliveredTitle, url: revalUrl, ...deSignalField });
          } else if (delivered) report.cached.push({ imageName, textureLocation: r.hit.textureLocation, sha256: h.sha256, origin: 'wiki', wikiTitle: deliveredTitle, identityAtCapture: capturedOf(r.hit), change: h.change, freshness: h.freshness, ...(h.revalidationError ? { revalidationError: h.revalidationError } : {}), ...deSignalField });
          else existing(imageName);
          return { ok: true, delivered, cands: [{ ...cand, outcome: delivered ? 'descargado' : 'no-escrito' }], deliveredTitle: delivered ? deliveredTitle : null };
        }
      }
      try {
        const { url, buffer } = await fetchWikiImage(wiki.api, title, fetchImpl);
        const prevEntry = cache ? cache.peek(imageName) : undefined;
        const pixels = cache ? await pixelsOf(buffer) : null; // píxeles de ORIGEN, antes del procesador
        const out = await proc(buffer, imageName);
        await assertDecodable(out); // la salida del procesador se valida ANTES de escribir o guardar
        // Blob recién capturado: de aquí salen el registro y lo que se guarda (identidad AL CAPTURAR, inmutable).
        const captured = { wikiTitle: title, sha256: createHash('sha256').update(out).digest('hex'), identityAtCapture: pick.capture };
        if (cache) { try { await cache.store(imageName, key, processor, wiki.source, out, { origin: 'wiki', identityAtCapture: captured.identityAtCapture, pixels }); } catch (err) { cacheError('copia-no-guardada', err); } } // no es un fallo de descarga
        const delivered = await writeNew(target, out); // estado de entrega = escritura real
        if (delivered) {
          report.written.push({ imageName, textureLocation: key, origin: 'wiki', ...captured, ...(cache ? { change: changeOf(prevEntry, key, pixels) } : {}), ...deSignalField });
          report.wiki.push({ imageName, uniqueName, match: pick.match, identityAtCapture: captured.identityAtCapture, wikiTitle: captured.wikiTitle, url, ...deSignalField });
        } else existing(imageName);
        return { ok: true, delivered, cands: [{ ...cand, outcome: delivered ? 'descargado' : 'no-escrito' }], deliveredTitle: delivered ? captured.wikiTitle : null };
      } catch (err) {
        report.wikiUnresolved.push({ imageName, uniqueName, reason: 'descarga-fallida', error: String(err.message ?? err) });
        return { ok: false, cands: [{ ...cand, outcome: 'descarga-fallida' }] };
      }
    };
    // Copia previa válida de la caché como respaldo; el registro sale SÓLO de la entrada guardada. Devuelve { wikiTitle } del blob entregado (wikiTitle null si es una copia DE) o null si no se entregó nada.
    // `requested`: textureLocation pedida (null si el ítem ya no está en el manifest). Una copia DE no lleva campos wiki.
    const useFallback = async (prev, imageName, target, requested, error) => {
      const entry = prev.entry;
      const wikiCopy = isWikiEntry(entry);
      if (await writeNew(target, prev.buffer)) {
        report.fallback.push({
          imageName, requestedTextureLocation: requested, usedTextureLocation: entry.textureLocation, usedSource: entry.source, processor: entry.processor, sha256: entry.sha256,
          ...(wikiCopy ? { usedOrigin: 'wiki' } : entry.origin ? { usedOrigin: entry.origin } : {}),
          ...(wikiCopy ? { wikiTitle: wikiTitleOf(entry), identityAtCapture: capturedOf(entry) } : {}),
          change: { reference: requested == null ? 'sin-referencia' : requested === entry.textureLocation ? 'igual' : 'nueva', pixels: 'no-comprobado' }, // sin referencia pedida no hay con qué comparar; si no, se pidió otra y no se compararon píxeles
          error,
        });
        return { wikiTitle: wikiCopy ? wikiTitleOf(entry) : null };
      }
      existing(imageName);
      return null; // el destino ya existía: esta ejecución no entregó nada
    };
    const produceEntry = async (e) => {
      const target = join(outDir, e.imageName);
      if (await access(target).then(() => true, () => false)) { existing(e.imageName); return; } // sin red ni caché
      if (cache) {
        const r = await cache.reuse(e.imageName, e.textureLocation, processor, source);
        if (r.invalid) report.cacheInvalid.push({ imageName: e.imageName, reason: r.invalid });
        if (r.hit) {
          const h = await settleHit({ imageName: e.imageName, key: e.textureLocation, source, hit: r.hit, storeMeta: {}, fetchOrigin: async () => {
            const url = deUrl(e.textureLocation);
            const res = await fetchImpl(url);
            if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
            return Buffer.from(await res.arrayBuffer());
          } });
          if (await writeNew(target, h.buffer)) {
            // `cached` sólo cuando el archivo entregado es el blob previo; si la revalidación entregó un blob NUEVO, es `written`.
            if (h.recaptured) report.written.push({ imageName: e.imageName, textureLocation: e.textureLocation, change: h.change, freshness: h.freshness });
            else report.cached.push({ imageName: e.imageName, textureLocation: e.textureLocation, sha256: h.sha256, change: h.change, freshness: h.freshness, ...(h.revalidationError ? { revalidationError: h.revalidationError } : {}) });
            unused(e.imageName, 'resuelto-por-de');
          } else existing(e.imageName);
          return;
        }
      }
      try {
        const url = deUrl(e.textureLocation);
        const res = await fetchImpl(url);
        if (!res.ok) throw new Error(`HTTP ${res.status} ${url}`);
        const origin = Buffer.from(await res.arrayBuffer());
        const prevEntry = cache ? cache.peek(e.imageName) : undefined;
        const pixels = cache ? await pixelsOf(origin) : null; // píxeles de ORIGEN, antes del procesador
        const out = await proc(origin, e.imageName);
        await assertDecodable(out); // salida del procesador validada antes de escribir o guardar (también sin caché)
        if (cache) await cache.store(e.imageName, e.textureLocation, processor, source, out, { pixels }); // valida y escribe blob antes del índice
        if (await writeNew(target, out)) { report.written.push({ imageName: e.imageName, textureLocation: e.textureLocation, ...(cache ? { change: changeOf(prevEntry, e.textureLocation, pixels) } : {}) }); unused(e.imageName, 'resuelto-por-de'); }
        else existing(e.imageName);
      } catch (err) {
        const error = String(err.message ?? err);
        const prev = cache ? await cache.previous(e.imageName) : null;
        // Caché DE antes que wiki (S11): una copia DE previa válida se conserva y la wiki ni se consulta.
        // Si la copia previa es de la wiki o no hay copia válida, se intenta la wiki.
        let res = null;
        if (!(prev && !isWikiEntry(prev.entry)) && wiki) {
          res = await fromWiki(e.imageName, e.uniqueNames, target, deSignal(err));
          if (res.ok) { if (res.delivered) unused(e.imageName, 'resuelto-por-wiki'); noteCandidates(res.cands, res.delivered ? { wikiTitle: res.deliveredTitle } : null); return; }
        }
        if (prev && !isWikiEntry(prev.entry)) { const delivered = await useFallback(prev, e.imageName, target, e.textureLocation, error); if (delivered) unused(e.imageName, 'resuelto-por-de'); if (res) noteCandidates(res.cands, delivered); return; }
        const exception = await useException(e.imageName, target);
        if (exception) { if (res) noteCandidates(res.cands, exception.existing ? null : exception); return; }
        if (!prev) { if (res) noteCandidates(res.cands, null); report.failed.push({ imageName: e.imageName, textureLocation: e.textureLocation, error }); return; }
        const delivered = await useFallback(prev, e.imageName, target, e.textureLocation, error);
        if (res) noteCandidates(res.cands, delivered);
      }
    };
    // Cada trabajador toma la siguiente entrada libre; con `concurrency` 1 el orden es el del plan.
    const queue = plan.entries.values();
    await Promise.all(Array.from({ length: concurrency }, async () => { for (const e of queue) await produceEntry(e); }));
    if (wiki || exc) {
      for (const g of plan.wikiOnly) {
        const target = join(outDir, g.imageName);
        if (await access(target).then(() => true, () => false)) { existing(g.imageName); continue; } // sin red ni caché
        // Caché DE antes que wiki (S11) también sin entrada en el manifest: una copia DE previa válida se conserva, sin consultar la wiki.
        const prev = cache ? await cache.previous(g.imageName) : null;
        if (prev && !isWikiEntry(prev.entry)) { const delivered = await useFallback(prev, g.imageName, target, null, 'sin-entrada-en-manifest'); if (delivered) unused(g.imageName, 'resuelto-por-de'); continue; }
        const res = wiki ? await fromWiki(g.imageName, g.uniqueNames, target) : null;
        if (res?.ok) { if (res.delivered) unused(g.imageName, 'resuelto-por-wiki'); noteCandidates(res.cands, res.delivered ? { wikiTitle: res.deliveredTitle } : null); report.missing = report.missing.filter((m) => m.imageName !== g.imageName); continue; }
        const exception = await useException(g.imageName, target);
        if (exception) { if (res) noteCandidates(res.cands, exception.existing ? null : exception); continue; }
        // La wiki no aporta imagen nueva (falla, sin candidato, ambigua o contradictoria): se conserva la última copia wiki validada.
        // Su registro sale de la entrada guardada; la causa vive en `wikiCandidates`/`wikiUnresolved`, no en el registro entregado.
        const delivered = prev ? await useFallback(prev, g.imageName, target, null, 'sin-entrada-en-manifest') : null;
        if (res) noteCandidates(res.cands, delivered);
      }
    }
    if (exc) for (const c of plan.collisions) {
      const target = join(outDir, c.imageName);
      if (!exc.verified.has(c.imageName)) continue;
      if (await access(target).then(() => true, () => false)) { existing(c.imageName); continue; }
      const prev = cache ? await cache.previous(c.imageName) : null;
      if (prev && !isWikiEntry(prev.entry)) { const delivered = await useFallback(prev, c.imageName, target, null, 'colision'); if (delivered) unused(c.imageName, 'resuelto-por-de'); continue; }
      await useException(c.imageName, target);
    }
    return report;
  } finally {
    await cache?.release();
  }
}

const HELP = `Uso: node build/image-assets.mjs --manifest <json> --dataset <json> [--dataset <json>…] --out <dir> [--base-url <url>] [--cache <dir>]
  [--revalidate] [--wiki-data <json>] [--wiki-api <url>] [--exceptions <json>]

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
              Niveles de identidad (T9): cada entrega añade "change" respecto a la entrada previa del mismo imageName:
              reference = sin-previa | igual | nueva (textureLocation o título wiki) | sin-referencia (no se pidió ninguna con la cual comparar) y pixels = sin-previa | identicos | distintos | no-comprobado,
              comparando los PÍXELES DE ORIGEN (RGBA decodificado, calculado antes del procesador y guardado en la caché); el hash de salida es sólo
              integridad: un cambio de hash, de sufijo DE o de procesador NO es un cambio de imagen. Un índice v1 sin pixels da no-comprobado.
              Un acierto de caché no consulta la fuente: "cached" lleva freshness = no-comprobada (no se afirma vigencia).
  --revalidate  (requiere --cache) descarga igualmente los aciertos de caché y compara los píxeles de origen: freshness = revalidada y
              change.pixels = identicos (se entrega el blob previo: "cached") o distintos (se entrega y guarda la descarga nueva: "written", nunca
              "cached"). Si la descarga falla se
              entrega la copia de caché con freshness = no-comprobada y revalidationError (sin afirmar vigencia).
  --wiki-data respaldo wiki opcional: array JSON explícito de candidatos {uniqueName, name, icon|image} (nombre de archivo de la
              wiki). Sólo se usa si DE no tiene entrada del ítem o su descarga falla (DE primero; con --cache, una copia DE previa válida va antes que la wiki). Los nombres de archivo no pueden contener "|". Si la wiki sustituye a una descarga DE fallida, el reporte lleva "deFailure" (sin URL) sólo con el fallo de ESTA ejecución; el de ejecuciones anteriores no se repite. Sin entrada en el manifest, una copia DE previa válida también va antes que la wiki (se informa en "fallback" con requestedTextureLocation null). Sin entrada DE, si la wiki no aporta imagen nueva (falla, sin candidato, ambigua o contradictoria) se conserva la última copia wiki validada en "fallback" (registro con usedOrigin, wikiTitle, sha256 e identityAtCapture del blob guardado; sin afirmar antigüedad). Si la caché no puede guardar algo, se informa en "cacheErrors" y no se trata como descarga fallida. Se elige el uniqueName exacto
              (coincidencia de ID, no prueba de identidad) o, si no, el name exacto ÚNICO (identidad no confirmada;
              no se usa si el ID del candidato es de otro ítem del dataset ni si varios ítems comparten el nombre); con 2+ candidatos o una colisión no se elige ninguno (reporte "wikiUnresolved"). El reporte añade
              "wiki", "wikiUnresolved" y "wikiCandidates". Registros separados: el registro entregado (written/cached/fallback) describe sólo el blob
              guardado (wikiTitle, sha256, identityAtCapture = id-exacto | no-confirmada | desconocida, inmutable); "wikiCandidates" describe sólo el
              candidato de esta ejecución (candidateTitle, evidence = id-exacto | nombre-unico-no-confirmado | ambigua-o-contradictoria | sin-datos,
              outcome = descargado | no-escrito (el destino ya existía) | descarga-fallida | ambiguo | sin-candidato, relation = mismo-archivo | otro-archivo | sin-candidato | sin-entrega,
              por comparación de títulos; sin-entrega = hay candidato y no se entregó nada). Con --cache se guarda origin e identityAtCapture y la copia se reutiliza sin red. La salida del procesador se
              valida (decodificación) antes de escribir o guardar. Sonar sigue excluida.
              La fecha de carga en la wiki no se interpreta como antigüedad.
  --exceptions JSON del ejecutor: array o {"exceptions":[{"imageName","file","sha256","provenance"}]}.
              Validación previa a red y escritura: SHA-256, imagen decodificable y formato. El hash sólo prueba integridad,
              no autenticidad ni derechos; la procedencia es declarada. Orden: DE, caché DE, wiki, excepción declarada, copia previa.
              Las no usadas se reportan en exceptionsUnused (resuelto-por-wiki, resuelto-por-de o destino-existente sin atribuir origen); Sonar siempre excluida.
  --wiki-api  endpoint api.php de MediaWiki (sólo para pruebas; por defecto la wiki inglesa de Warframe, ${DEFAULT_WIKI_API}).
              La URL del archivo debe tener el mismo origen que el API, sin credenciales ni fragmento; no se siguen redirecciones.
              Sin --wiki-data no tiene efecto.
Sale con código 1 si alguna descarga/procesado falló sin copia de respaldo; un respaldo previo no es error. Colisiones, faltantes, omitidas
(SonarAugment.jpg) y existentes se informan en el reporte JSON (stdout) y no son error.`;

async function main(argv) {
  const opts = { dataset: [] };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') { console.log(HELP); return 0; }
    if (a === '--revalidate') { opts.revalidate = true; continue; }
    const k = a.replace(/^--/, '');
    if (!['manifest', 'dataset', 'out', 'base-url', 'cache', 'wiki-data', 'wiki-api', 'exceptions'].includes(k) || argv[i + 1] === undefined) { console.error(`Argumento no válido: ${a}\n\n${HELP}`); return 2; }
    const v = argv[++i];
    if (k === 'dataset') opts.dataset.push(v); else opts[k] = v;
  }
  if (opts.revalidate && !opts.cache) { console.error(`--revalidate requiere --cache.\n\n${HELP}`); return 2; }
  if (!opts.manifest || !opts.dataset.length || !opts.out) { console.error(`Faltan --manifest, --dataset y/o --out.\n\n${HELP}`); return 2; }
  const m = JSON.parse(await readFile(opts.manifest, 'utf8'));
  const datasets = await Promise.all(opts.dataset.map(async (f) => JSON.parse(await readFile(f, 'utf8'))));
  const wikiCandidates = opts['wiki-data'] === undefined ? undefined : JSON.parse(await readFile(opts['wiki-data'], 'utf8')); // antes de cualquier red o escritura
  let exceptions;
  if (opts.exceptions !== undefined) {
    try {
      const declared = JSON.parse(await readFile(opts.exceptions, 'utf8'));
      exceptions = Array.isArray(declared) ? declared : declared?.exceptions;
      if (!Array.isArray(exceptions)) throw new Error('se esperaba un array o {"exceptions":[…]}');
    } catch (err) { console.error(`Excepciones no válidas: ${err.message}`); return 1; }
  }
  const report = await produceImageAssets({ manifest: Array.isArray(m) ? m : m.Manifest, datasets, outDir: opts.out, cacheDir: opts.cache, baseUrl: opts['base-url'], wikiCandidates, wikiApi: opts['wiki-api'], revalidate: !!opts.revalidate, exceptions });
  console.log(JSON.stringify(report, null, 2));
  for (const f of report.fallback ?? []) console.error(`Aviso: ${f.imageName}: se usa respaldo previo de la caché (${f.usedTextureLocation}); la fuente falló: ${f.error}`);
  return report.failed.length ? 1 : 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { console.error(e); process.exitCode = 1; });
}
