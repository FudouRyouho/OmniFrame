// Snapshot determinista del manifest de PublicExport de DE (#100, T8; S15).
//
// Guarda dentro del repo qué ofrecía el manifest (uniqueName → textureLocation) para poder verificar, con el historial de git,
// CUÁNDO cambió realmente el manifest y QUÉ cambió. Si el manifest no cambia, el archivo no cambia (ni su mtime ni su inode):
// el contenido no incluye fechas ni nada no determinista.
//
// Formato (UTF-8, LF, newline final):
//   línea 1  {"manifestHash":"!00_…","source":"<url del manifest>","entries":N}
//   resto    {"uniqueName":"…","textureLocation":"…"}   una por línea, ordenadas por uniqueName (unidades de código UTF-16,
//            no por locale; empate por textureLocation). Se descartan los demás campos del manifest.
//
// Escritura: sólo si el contenido cambia; atómica (temporal en el mismo directorio + rename). Entradas inválidas (sin uniqueName o
// textureLocation string, uniqueName repetido con textureLocation distinto, manifest que no es un array) → error y nada se toca.
//
// Uso: node build/manifest-snapshot.mjs [--out <archivo>] [--index-url <url>] [--base-url <url>]   (ver --help)
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, basename } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const DEFAULT_BASE_URL = 'https://content.warframe.com/PublicExport';
export const DEFAULT_INDEX_URL = `${DEFAULT_BASE_URL}/index_en.txt.lzma`;
export const DEFAULT_OUT = join(dirname(fileURLToPath(import.meta.url)), '..', 'sources', 'de-export-manifest.json');

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0); // unidades de código UTF-16: estable y ajeno al locale

/** Valida y normaliza: devuelve [{uniqueName, textureLocation}] ordenado y sin repetidos idénticos. Lanza ante cualquier entrada inválida. */
function normalize(manifest) {
  if (!Array.isArray(manifest)) throw new Error('El manifest debe ser un array de entradas {uniqueName, textureLocation}');
  const byName = new Map();
  manifest.forEach((e, i) => {
    if (!e || typeof e !== 'object' || Array.isArray(e)) throw new Error(`La entrada ${i} del manifest no es un objeto`);
    if (typeof e.uniqueName !== 'string' || e.uniqueName === '') throw new Error(`La entrada ${i} del manifest no tiene uniqueName (string no vacío)`);
    if (typeof e.textureLocation !== 'string' || e.textureLocation === '') throw new Error(`La entrada ${i} del manifest (${e.uniqueName}) no tiene textureLocation (string no vacío)`);
    const prev = byName.get(e.uniqueName);
    if (prev !== undefined && prev !== e.textureLocation) throw new Error(`uniqueName duplicado con textureLocation distinto: ${e.uniqueName}`);
    byName.set(e.uniqueName, e.textureLocation);
  });
  return [...byName].map(([uniqueName, textureLocation]) => ({ uniqueName, textureLocation })).sort((a, b) => cmp(a.uniqueName, b.uniqueName) || cmp(a.textureLocation, b.textureLocation));
}

/** Entradas de un snapshot previo. Las líneas ilegibles no se ocultan: se cuentan en `unreadable` para que el
 *  reporte declare que los conteos del diff no cubren esas líneas. */
function parsePrevious(text) {
  const map = new Map();
  let unreadable = 0;
  for (const l of text.split('\n').slice(1)) {
    if (!l) continue;
    try {
      const o = JSON.parse(l);
      if (typeof o?.uniqueName === 'string' && typeof o.textureLocation === 'string') map.set(o.uniqueName, o.textureLocation);
      else unreadable++;
    } catch { unreadable++; }
  }
  return { map, unreadable };
}

/** Escribe el snapshot si el contenido cambia. Devuelve { status: 'updated'|'unchanged', entries, added, removed, changed, previousUnreadable, manifestHash }. */
export async function writeManifestSnapshot({ manifest, manifestHash, sourceUrl, outFile }) {
  if (!outFile) throw new Error('outFile es obligatorio');
  const entries = normalize(manifest); // valida antes de tocar el disco
  const header = JSON.stringify({ manifestHash, source: sourceUrl, entries: entries.length });
  const content = `${[header, ...entries.map((e) => JSON.stringify({ uniqueName: e.uniqueName, textureLocation: e.textureLocation }))].join('\n')}\n`;

  let previous = null;
  try { previous = await readFile(outFile, 'utf8'); } catch (err) { if (err.code !== 'ENOENT') throw err; }
  const { map: prevMap, unreadable: previousUnreadable } = previous === null ? { map: new Map(), unreadable: 0 } : parsePrevious(previous);
  let added = 0, removed = 0, changed = 0;
  const next = new Map(entries.map((e) => [e.uniqueName, e.textureLocation]));
  for (const [k, v] of next) { if (!prevMap.has(k)) added++; else if (prevMap.get(k) !== v) changed++; }
  for (const k of prevMap.keys()) if (!next.has(k)) removed++;

  const report = { entries: entries.length, added, removed, changed, previousUnreadable, manifestHash };
  if (previous === content) return { status: 'unchanged', ...report, added: 0, removed: 0, changed: 0 };

  await mkdir(dirname(outFile), { recursive: true });
  const tmp = join(dirname(outFile), `.${basename(outFile)}.${process.pid}.tmp`);
  try {
    await writeFile(tmp, content);
    await rename(tmp, outFile); // atómico en el mismo directorio
  } catch (err) {
    await rm(tmp, { force: true }).catch(() => {});
    throw err;
  }
  return { status: 'updated', ...report };
}

async function fetchOk(url, what) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`No se pudo descargar ${what}: HTTP ${res.status} ${url}`);
  return res;
}

/** index_en.txt.lzma → hash de ExportManifest.json (con el '!'). */
async function manifestHashFromIndex(indexUrl) {
  const { default: lzma } = await import('lzma');
  const raw = new Uint8Array(await (await fetchOk(indexUrl, 'el índice')).arrayBuffer());
  const text = String(lzma.decompress(raw));
  const m = /^ExportManifest\.json(![^\s]+)\s*$/m.exec(text);
  if (!m) throw new Error(`El índice ${indexUrl} no contiene ninguna línea ExportManifest.json!<hash>`);
  return m[1];
}

const HELP = `Uso: node build/manifest-snapshot.mjs [--out <archivo>] [--index-url <url>] [--base-url <url>]

Guarda un snapshot determinista del manifest de PublicExport de DE (uniqueName → textureLocation), para verificar con git cuándo
cambió el manifest y qué cambió. Si el manifest no cambia, el archivo no se reescribe.
  --out        archivo destino (por defecto omniframe-items/sources/de-export-manifest.json)
  --index-url  índice de PublicExport (por defecto ${DEFAULT_INDEX_URL})
  --base-url   origen de PublicExport; el manifest se descarga de <base-url>/Manifest/ExportManifest.json!<hash> (por defecto ${DEFAULT_BASE_URL})
Formato: línea 1 {"manifestHash","source","entries"}; después una entrada {"uniqueName","textureLocation"} por línea, ordenadas por
uniqueName (unidades de código, no locale), LF y newline final, sin fechas. Imprime en stdout un reporte JSON:
{ status: "updated"|"unchanged", entries, added, removed, changed, previousUnreadable, manifestHash }.
previousUnreadable cuenta líneas ilegibles del snapshot previo que el diff no pudo comparar. Un manifest que no
parsea como JSON (p. ej. caracteres de control sueltos) se rechaza: nunca se limpia para forzar el parseo. Entradas inválidas o descarga fallida → exit 1 y el
archivo previo queda intacto.`;

async function main(argv) {
  const opts = { out: DEFAULT_OUT, 'index-url': DEFAULT_INDEX_URL, 'base-url': DEFAULT_BASE_URL };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help' || a === '-h') { console.log(HELP); return 0; }
    const k = a.replace(/^--/, '');
    if (!['out', 'index-url', 'base-url'].includes(k) || argv[i + 1] === undefined) { console.error(`Argumento no válido: ${a}\n\n${HELP}`); return 2; }
    opts[k] = argv[++i];
  }
  const manifestHash = await manifestHashFromIndex(opts['index-url']);
  const sourceUrl = `${opts['base-url'].replace(/\/+$/, '')}/Manifest/ExportManifest.json${manifestHash}`;
  const body = await (await fetchOk(sourceUrl, 'el manifest')).text();
  let json;
  // Sin limpieza silenciosa: alterar el JSON de DE para que parsee cambiaría datos sin reportarlo.
  try { json = JSON.parse(body); } catch (err) { throw new Error(`El manifest no es JSON válido (posibles caracteres de control sueltos); no se modifica para forzar el parseo: ${err.message}`); }
  const manifest = Array.isArray(json) ? json : json?.Manifest;
  const report = await writeManifestSnapshot({ manifest, manifestHash, sourceUrl, outFile: opts.out });
  console.log(JSON.stringify(report, null, 2));
  return 0;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main(process.argv.slice(2)).then((c) => { process.exitCode = c; }, (e) => { console.error(String(e?.message ?? e)); process.exitCode = 1; });
}
