// Caché mínima del productor de imágenes (#100, T6; S3, S8–S9). Exclusiva de build/image-assets.mjs.
//
// Layout (todo propio, bajo el directorio explícito `--cache`):
//   index.json      { version: 1, entries: { <imageName>: { textureLocation, source, processor, sha256, bytes } } }
//   blobs/<sha256>  bytes ya procesados, direccionados por su huella
//   Niveles de identidad (T9, L37): cada blob NUEVO guarda `pixels: { sha256, width, height }` = píxeles decodificados del ORIGEN (RGBA), calculados
//   antes del procesador; el hash de salida (sha256 del blob) sólo es integridad. Un índice v1 sin `pixels` se respeta tal cual (no se migra).
//   Entradas de respaldo wiki: textureLocation `wiki:File:<archivo>`, source = API de la wiki y, además, origin: 'wiki' e
//   identityAtCapture ('id-exacto' | 'no-confirmada'): cómo se identificó el blob al guardarlo; no cambia aunque cambie la evidencia
//   posterior (ésta, `currentEvidence`, y el fallo DE de la ejecución sólo van en el reporte). Campos opcionales: el índice sigue siendo
//   v1; un `identity` anterior se respeta sin migrar.
//   .lock/          candado exclusivo (mkdir atómico) mientras dura la ejecución
//
// Reglas:
//   · Sólo se reutiliza un blob si la huella SHA-256 recalculada coincide, decodifica por completo, y
//     la clave (textureLocation + fuente + procesador) coincide. Cualquier otra cosa es fallo de caché: se
//     informa y se vuelve a la fuente.
//   · Un blob nuevo se valida y se escribe ANTES de tocar el índice; el índice se reemplaza de forma
//     atómica (temp + rename). Nunca se borra ni limpia nada: la copia previa sigue siendo
//     recuperable hasta que una nueva copia válida la reemplace en el índice.
//   · `previous()` entrega la última copia válida aunque su clave no coincida (respaldo ante falla de
//     red). No afirma que esté anticuada: sólo que difiere de la clave pedida o que no se pudo renovar.
//   · Concurrencia: un único productor por caché. Si el candado existe, se aborta sin tocar nada; un
//     candado huérfano tras un cierre brusco debe revisarse y retirarse a mano.
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, realpath, lstat } from 'node:fs/promises';
import { join, resolve, dirname, basename, relative, isAbsolute, sep } from 'node:path';

/** ÚNICA validación de `pixels` (píxeles de origen): sha256 de 64 hex en minúscula y ancho/alto enteros positivos. Cualquier otra cosa no se
 *  trata como pixels (ni se compara): lo usan metaOf/store/peek aquí y el productor para `change` y la revalidación. */
export const validPixels = (p) => !!p && typeof p === 'object' && typeof p.sha256 === 'string' && /^[0-9a-f]{64}$/.test(p.sha256)
  && Number.isInteger(p.width) && p.width > 0 && Number.isInteger(p.height) && p.height > 0;

const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

// Ruta física: realpath del ancestro existente más profundo + el resto. Rechaza symlinks rotos.
async function physical(p) {
  let abs = resolve(p);
  const tail = [];
  for (;;) {
    try { return join(await realpath(abs), ...tail.reverse()); } catch (err) {
      if (err.code !== 'ENOENT') throw err;
      if (await lstat(abs).catch(() => null)) throw new Error(`${p} es un enlace simbólico roto`);
      const parent = dirname(abs);
      if (parent === abs) throw err;
      tail.push(basename(abs));
      abs = parent;
    }
  }
}

/** Lanza si `a` y `b` son el mismo directorio físico o uno contiene al otro (también vía symlinks). No escribe nada. */
export async function assertDisjointDirs(a, b, labelA = '--cache', labelB = '--out') {
  const [pa, pb] = [await physical(a), await physical(b)];
  const inside = (x, y) => { const r = relative(x, y); return r === '' || (r !== '..' && !r.startsWith(`..${sep}`) && !isAbsolute(r)); };
  if (inside(pa, pb) || inside(pb, pa)) throw new Error(`${labelA} y ${labelB} no pueden ser el mismo directorio ni estar anidados (se comparan rutas físicas, con symlinks resueltos)`);
}

/** Identidad de la fuente: origen + ruta de la URL base, sin barra final. Sin credenciales, query ni fragmento
 *  (se rechazan para no registrar secretos). Lo que se guarda y se compara es esta cadena. */
export function sourceId(baseUrl) {
  let u;
  try { u = new URL(baseUrl); } catch { throw new Error('La URL base no es válida'); }
  if (u.username || u.password || u.search || u.hash) throw new Error('Con --cache la URL base no puede llevar credenciales, query ni fragmento (no se registran secretos)');
  return `${u.origin}${u.pathname.replace(/\/+$/, '')}`;
}

/** Decodificación completa (no sólo cabecera). Lanza si el contenido no es una imagen válida. */
export async function assertDecodable(buf) {
  const { default: sharp } = await import('sharp');
  await sharp(buf).raw().toBuffer();
}

export async function openCache(dir) {
  await mkdir(dir, { recursive: true });
  try {
    await mkdir(join(dir, '.lock'));
  } catch (err) {
    if (err.code === 'EEXIST') throw new Error(`La caché ${dir} está en uso (existe .lock). Si ningún otro proceso la usa, revisa y retira .lock a mano.`);
    throw err;
  }
  const release = async () => { const { rmdir } = await import('node:fs/promises'); await rmdir(join(dir, '.lock')).catch(() => {}); };
  try {
    let index = { version: 1, entries: {} };
    let raw;
    try { raw = await readFile(join(dir, 'index.json'), 'utf8'); } catch (err) { if (err.code !== 'ENOENT') throw err; }
    if (raw !== undefined) {
      let parsed;
      try { parsed = JSON.parse(raw); } catch { throw new Error(`index.json de la caché ${dir} no es JSON válido; no se descarta ni se reescribe.`); }
      if (parsed?.version !== 1) throw new Error(`index.json de la caché ${dir} tiene un formato desconocido; no se descarta ni se reescribe.`);
      const plain = (o) => typeof o === 'object' && o !== null && !Array.isArray(o);
      if (!plain(parsed.entries) || !Object.values(parsed.entries).every(plain)) throw new Error(`index.json de la caché ${dir} tiene un formato desconocido (entries debe ser un objeto de objetos); no se descarta ni se reescribe.`);
      index = parsed;
    }
    // Metadata opcional de procedencia (respaldo wiki, #100 T7/S12): origin e identityAtCapture (cómo se identificó el blob AL GUARDARLO).
    // Un índice v1 anterior con el campo `identity` se conserva tal cual (se lee como esa evidencia al capturar; no se migra ni se reescribe).
    const metaOf = (e) => ({ ...(typeof e.origin === 'string' ? { origin: e.origin } : {}), ...(typeof e.identityAtCapture === 'string' ? { identityAtCapture: e.identityAtCapture } : {}), ...(typeof e.identity === 'string' ? { identity: e.identity } : {}), ...(validPixels(e.pixels) ? { pixels: e.pixels } : {}) });
    const get = (name) => (Object.hasOwn(index.entries, name) ? index.entries[name] : undefined);
    const blobPath = (h) => join(dir, 'blobs', h);
    // Devuelve { buffer } válido o { invalid: motivo } o null si no hay entrada.
    const verified = async (entry) => {
      if (!entry || typeof entry.sha256 !== 'string' || !/^[0-9a-f]{64}$/.test(entry.sha256)) return entry ? { invalid: 'entrada-malformada' } : null;
      let buffer;
      try { buffer = await readFile(blobPath(entry.sha256)); } catch { return { invalid: 'blob-ausente' }; }
      if (sha256(buffer) !== entry.sha256) return { invalid: 'huella-no-coincide' };
      try { await assertDecodable(buffer); } catch { return { invalid: 'no-decodifica' }; }
      return { buffer };
    };
    let pending = Promise.resolve(); // las escrituras van de a una: comparten el índice y los temporales
    return {
      /** Copia reutilizable sólo si clave y huella coinciden. `{ hit }` | `{ invalid }` | `{}` (sin entrada o clave distinta). */
      async reuse(imageName, textureLocation, processor, source) {
        const entry = get(imageName);
        if (!entry || entry.textureLocation !== textureLocation || entry.processor !== processor || entry.source !== source) return {};
        const v = await verified(entry);
        if (v?.buffer) return { hit: { buffer: v.buffer, sha256: entry.sha256, textureLocation: entry.textureLocation, ...metaOf(entry) } };
        return { invalid: v?.invalid };
      },
      /** Entrada previa del índice (copia superficial; sin verificar el blob; `pixels` sólo si son válidos) o undefined. Sirve para comparar referencia y píxeles antes de guardar. */
      peek(imageName) {
        const e = get(imageName);
        if (!e) return undefined;
        const copy = { ...e };
        if (!validPixels(copy.pixels)) delete copy.pixels; // pixels malformados/corruptos no existen para la comparación (igual que en reuse)
        return copy;
      },
      /** Última copia válida, con cualquier clave. null si no hay o no verifica. */
      async previous(imageName) {
        const entry = get(imageName);
        const v = await verified(entry);
        return v?.buffer ? { buffer: v.buffer, entry } : null;
      },
      /** Valida, escribe el blob y sólo entonces reemplaza el índice. */
      store(...args) {
        const result = pending.then(() => this.storeNow(...args));
        pending = result.catch(() => {});
        return result;
      },
      async storeNow(imageName, textureLocation, processor, source, buffer, meta = {}) {
        await assertDecodable(buffer);
        const h = sha256(buffer);
        await mkdir(join(dir, 'blobs'), { recursive: true });
        const tmpBlob = join(dir, 'blobs', `.${h}.tmp`);
        await writeFile(tmpBlob, buffer);
        await rename(tmpBlob, blobPath(h));
        const next = { version: 1, entries: { ...index.entries, [imageName]: { textureLocation, source, processor, sha256: h, bytes: buffer.length, ...(typeof meta.origin === 'string' ? { origin: meta.origin } : {}), ...(typeof meta.identityAtCapture === 'string' ? { identityAtCapture: meta.identityAtCapture } : {}), ...(validPixels(meta.pixels) ? { pixels: { sha256: meta.pixels.sha256, width: meta.pixels.width, height: meta.pixels.height } } : {}) } } };
        const tmpIndex = join(dir, '.index.json.tmp');
        await writeFile(tmpIndex, JSON.stringify(next, null, 2) + '\n');
        await rename(tmpIndex, join(dir, 'index.json'));
        index = next;
        return h;
      },
      release,
    };
  } catch (err) {
    await release();
    throw err;
  }
}
