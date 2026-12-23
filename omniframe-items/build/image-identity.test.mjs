// Pruebas offline del nivel "píxeles de origen" de la caché y de la vigencia (#100, T9; S13, S14; decisión L37).
// Por la CLI pública de build/image-assets.mjs (y por API sólo donde la CLI no llega: processorId inyectado y respaldo wiki),
// con servidor HTTP local en 127.0.0.1; sin red externa. Usan la cadena real sharp/imagemin: corren en Docker.
// Uso: node --test build/image-identity.test.mjs
//
// CONTRATO que fijan estas pruebas (aún no implementado):
//  1. Cada blob NUEVO guardado en la caché lleva `pixels: { sha256, width, height }` = píxeles decodificados del ORIGEN
//     (sharp raw, ensureAlpha → RGBA), calculados antes del procesador. No dependen del procesador.
//  2. Cada entrega (written / cached / fallback) añade `change` respecto a la entrada previa de caché del mismo imageName:
//       reference: 'sin-previa' | 'igual' | 'nueva' | 'sin-referencia'   (textureLocation DE o título wiki, igual o distinto;
//                  'sin-referencia' = no se pidió ninguna referencia con la cual comparar, p. ej. el ítem ya no está en el manifest)
//       pixels:    'sin-previa' | 'identicos' | 'distintos' | 'no-comprobado'
//     · sin entrada previa → ambos 'sin-previa'. · referencia distinta + ambas con pixels → 'identicos'/'distintos' por sha.
//     · previa sin pixels (índice v1) → 'no-comprobado'. · NUNCA 'distintos' por diferir sólo el hash de salida o el procesador.
//     · cached sin descarga: { reference: 'igual', pixels: 'no-comprobado' } (no se compararon píxeles de origen).
//     · fallback (la fuente falló y se entrega la copia previa): { reference: 'nueva', pixels: 'no-comprobado' } (se pidió otra referencia);
//       sin referencia pedida (requestedTextureLocation null): { reference: 'sin-referencia', pixels: 'no-comprobado' }.
//  3. S14: un acierto de caché sin descarga → cached con `freshness: 'no-comprobada'`. Con `--revalidate` se descarga igualmente, se
//     comparan los píxeles de origen con los guardados: `freshness: 'revalidada'` y `change.pixels` 'identicos' | 'distintos'.
//     'identicos' → se entrega el blob PREVIO (registro en `cached`); 'distintos' → se entrega un blob NUEVO y el registro va en `written`
//     (nunca en `cached`: `cached` sólo cuando el archivo entregado es el blob previo). Si la
//     descarga de revalidación falla: se entrega la copia de caché con `freshness: 'no-comprobada'` y `revalidationError`, sin afirmar vigencia.
//  4. Claves EXACTAS de los registros (lista blanca): ver KEYS; ningún campo del candidato wiki fluye al registro entregado.
import { test as nodeTest } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdtemp, readFile, writeFile, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { produceImageAssets } from './image-assets.mjs';

const test = (name, fn) => nodeTest(name, { timeout: 60_000 }, fn);
const closeServer = (server) => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); });
const CLI = join(fileURLToPath(new URL('.', import.meta.url)), 'image-assets.mjs');
const cli = (args) =>
  new Promise((resolve) => execFile(process.execPath, [CLI, ...args], { timeout: 30_000 }, (err, stdout, stderr) => resolve({ code: err ? err.code : 0, stdout, stderr })));

const solid = (rgb) => sharp({ create: { width: 8, height: 6, channels: 3, background: { r: rgb[0], g: rgb[1], b: rgb[2] } } }).png().toBuffer();
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
// Píxeles de origen: RGBA decodificado (independiente del contenedor/metadatos del archivo).
const pix = async (buf) => {
  const { data, info } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { sha256: sha(data), width: info.width, height: info.height };
};
const tex = (h) => `/Lotus/Interface/Icons/A.png!${h}`;

// Lista blanca de claves exactas de los registros entregados.
const KEYS = {
  'written-de': ['change', 'imageName', 'textureLocation'],
  'cached-de': ['change', 'freshness', 'imageName', 'sha256', 'textureLocation'],
  'written-de-revalidada': ['change', 'freshness', 'imageName', 'textureLocation'],
  'cached-de-revalidacion-fallida': ['change', 'freshness', 'imageName', 'revalidationError', 'sha256', 'textureLocation'],
  'fallback-de': ['change', 'error', 'imageName', 'processor', 'requestedTextureLocation', 'sha256', 'usedSource', 'usedTextureLocation'],
  'written-wiki': ['change', 'identityAtCapture', 'imageName', 'origin', 'sha256', 'textureLocation', 'wikiTitle'],
  'cached-wiki': ['change', 'freshness', 'identityAtCapture', 'imageName', 'origin', 'sha256', 'textureLocation', 'wikiTitle'],
};
const exactKeys = (rec, tipo) => assert.deepEqual(Object.keys(rec).sort(), KEYS[tipo], `claves exactas de ${tipo}`);

// Escenario CLI: /A → A.png; el servidor sirve `s.body` (cualquier sufijo) con `s.status`; `s.hits` cuenta peticiones.
async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), 'img-ident-'));
  const s = { dir, cache: join(dir, 'cache'), hits: 0, status: 200, body: await solid([200, 30, 30]) };
  const server = http.createServer((req, res) => { s.hits++; res.statusCode = s.status; res.end(s.status === 200 ? s.body : 'no'); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  s.port = server.address().port;
  t.after(async () => { await closeServer(server); await rm(dir, { recursive: true, force: true }); });
  await writeFile(join(dir, 'd.json'), JSON.stringify([{ unique_name: '/A', image_name: 'A.png' }]));
  s.manifest = (h) => writeFile(join(dir, 'm.json'), JSON.stringify([{ uniqueName: '/A', textureLocation: tex(h) }]));
  s.run = async (out, extra = []) => {
    const r = await cli(['--manifest', join(dir, 'm.json'), '--dataset', join(dir, 'd.json'), '--out', join(dir, out), '--base-url', `http://127.0.0.1:${s.port}`, '--cache', s.cache, ...extra]);
    return { ...r, rep: r.stdout ? JSON.parse(r.stdout) : null };
  };
  s.index = async () => JSON.parse(await readFile(join(s.cache, 'index.json'), 'utf8')).entries['A.png'];
  s.out = (o) => readFile(join(dir, o, 'A.png'));
  await s.manifest('00_v1');
  return s;
}

test('1. el blob nuevo guarda pixels {sha256,width,height} del ORIGEN decodificado (RGBA), no del archivo procesado', async (t) => {
  const s = await setup(t);
  const origin = s.body;
  await s.run('out1');
  const e = await s.index();
  assert.deepEqual(e.pixels, await pix(origin));
  assert.equal(e.pixels.width, 8);
  assert.equal(e.pixels.height, 6);
  assert.match(e.pixels.sha256, /^[0-9a-f]{64}$/);
});

test('1b. mismos píxeles de origen con otro contenedor/metadatos → mismo pixels.sha256 (no depende de los bytes del archivo)', async (t) => {
  const s = await setup(t);
  const recoded = await sharp(s.body).png({ compressionLevel: 0 }).withMetadata({ density: 300 }).toBuffer();
  assert.notDeepEqual(recoded, s.body); // precondición: bytes de origen distintos
  await s.run('out1');
  const a = (await s.index()).pixels;
  assert.match(a?.sha256 ?? '', /^[0-9a-f]{64}$/); // el blob guarda pixels (no vacuo)
  s.body = recoded;
  await s.manifest('00_v2');
  await s.run('out2');
  assert.deepEqual((await s.index()).pixels, a);
  assert.deepEqual(a, await pix(recoded)); // y son los del origen decodificado
});

test('2. sin entrada previa: written con change {sin-previa, sin-previa} y claves exactas', async (t) => {
  const s = await setup(t);
  const { code, rep } = await s.run('out1');
  assert.equal(code, 0);
  assert.equal(rep.written.length, 1);
  exactKeys(rep.written[0], 'written-de');
  assert.deepEqual(rep.written[0].change, { reference: 'sin-previa', pixels: 'sin-previa' });
});

test('4a. el sufijo DE cambia y los bytes son los mismos → reference nueva, pixels identicos', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  await s.manifest('00_v2');
  const { rep } = await s.run('out2');
  assert.equal(rep.written.length, 1);
  exactKeys(rep.written[0], 'written-de');
  assert.deepEqual(rep.written[0].change, { reference: 'nueva', pixels: 'identicos' });
  assert.deepEqual(await s.out('out2'), await s.out('out1'));
});

test('4b. el sufijo cambia, los bytes de origen son distintos pero los píxeles idénticos (PNG re-codificado) → pixels identicos, nunca distintos', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  s.body = await sharp(s.body).png({ compressionLevel: 0 }).withMetadata({ density: 300 }).toBuffer();
  await s.manifest('00_v2');
  const { rep } = await s.run('out2');
  assert.deepEqual(rep.written[0].change, { reference: 'nueva', pixels: 'identicos' });
});

test('4c. el sufijo cambia y los píxeles son distintos → pixels distintos', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  s.body = await solid([10, 200, 10]);
  await s.manifest('00_v2');
  const { rep } = await s.run('out2');
  assert.deepEqual(rep.written[0].change, { reference: 'nueva', pixels: 'distintos' });
  assert.deepEqual((await s.index()).pixels, await pix(s.body));
});

test('3. acierto de caché sin descarga → cached con freshness no-comprobada y change {igual, no-comprobado}; sin red', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  const hits = s.hits;
  const { rep } = await s.run('out2');
  assert.equal(s.hits, hits);
  assert.equal(rep.cached.length, 1);
  exactKeys(rep.cached[0], 'cached-de');
  assert.equal(rep.cached[0].freshness, 'no-comprobada');
  assert.deepEqual(rep.cached[0].change, { reference: 'igual', pixels: 'no-comprobado' });
});

test('4d. mismo sufijo, contenido cambiado en el servidor: sin --revalidate no se afirma nada y la salida sigue siendo la vieja; con --revalidate pixels distintos', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  const hits = s.hits;
  s.body = await solid([10, 200, 10]); // el servidor cambió el contenido bajo el MISMO sufijo
  const r2 = await s.run('out2');
  assert.equal(s.hits, hits);
  assert.equal(r2.rep.cached[0].freshness, 'no-comprobada');
  assert.deepEqual(r2.rep.cached[0].change, { reference: 'igual', pixels: 'no-comprobado' });
  assert.deepEqual(await s.out('out2'), await s.out('out1')); // sigue la vieja
  const r3 = await s.run('out3', ['--revalidate']);
  assert.equal(r3.code, 0);
  assert.equal(s.hits, hits + 1, 'con --revalidate se descarga igualmente');
  // Se entrega un blob NUEVO (la descarga procesada): va en `written`, no en `cached`.
  assert.deepEqual(r3.rep.cached, []);
  assert.equal(r3.rep.written.length, 1);
  exactKeys(r3.rep.written[0], 'written-de-revalidada');
  assert.equal(r3.rep.written[0].freshness, 'revalidada');
  assert.deepEqual(r3.rep.written[0].change, { reference: 'igual', pixels: 'distintos' });
  assert.notDeepEqual(await s.out('out3'), await s.out('out1')); // el archivo entregado es el nuevo
  assert.deepEqual((await s.index()).pixels, await pix(s.body)); // y la caché lo guarda con sus pixels
});

test('fallback sin referencia pedida (el ítem ya no está en el manifest): change {sin-referencia, no-comprobado}', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  await writeFile(join(s.dir, 'm.json'), JSON.stringify([]));
  await writeFile(join(s.dir, 'w.json'), JSON.stringify([]));
  const r = await s.run('out2', ['--wiki-data', join(s.dir, 'w.json'), '--wiki-api', `http://127.0.0.1:${s.port}/w/api.php`]);
  assert.equal(r.code, 0);
  assert.equal(r.rep.fallback.length, 1);
  exactKeys(r.rep.fallback[0], 'fallback-de');
  assert.equal(r.rep.fallback[0].requestedTextureLocation, null);
  assert.deepEqual(r.rep.fallback[0].change, { reference: 'sin-referencia', pixels: 'no-comprobado' });
  assert.deepEqual(await s.out('out2'), await s.out('out1'));
});

test('--revalidate con el contenido sin cambios → freshness revalidada y pixels identicos (aunque se descargue)', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  const hits = s.hits;
  const r = await s.run('out2', ['--revalidate']);
  assert.equal(s.hits, hits + 1);
  assert.equal(r.rep.cached[0].freshness, 'revalidada');
  assert.deepEqual(r.rep.cached[0].change, { reference: 'igual', pixels: 'identicos' });
  assert.deepEqual(await s.out('out2'), await s.out('out1'));
});

test('--revalidate con los mismos píxeles pero otro contenedor (bytes de origen distintos) → identicos, no distintos', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  s.body = await sharp(s.body).png({ compressionLevel: 0 }).withMetadata({ density: 300 }).toBuffer();
  const r = await s.run('out2', ['--revalidate']);
  assert.equal(r.rep.cached[0].freshness, 'revalidada');
  assert.equal(r.rep.cached[0].change.pixels, 'identicos');
});

test('4g. --revalidate con la descarga fallida → se entrega la copia de caché, freshness no-comprobada y revalidationError con la causa; exit 0', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  s.status = 503;
  const r = await s.run('out2', ['--revalidate']);
  assert.equal(r.code, 0);
  assert.deepEqual(r.rep.failed, []);
  assert.equal(r.rep.cached.length, 1);
  exactKeys(r.rep.cached[0], 'cached-de-revalidacion-fallida');
  assert.equal(r.rep.cached[0].freshness, 'no-comprobada');
  assert.match(r.rep.cached[0].revalidationError, /503/);
  assert.notEqual(r.rep.cached[0].freshness, 'revalidada');
  assert.deepEqual(await s.out('out2'), await s.out('out1'));
});

test('fallback: la fuente falla con otra referencia → se entrega la copia previa con change {nueva, no-comprobado} y claves exactas', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  await s.manifest('00_v2');
  s.status = 503;
  const r = await s.run('out2');
  assert.equal(r.rep.fallback.length, 1);
  exactKeys(r.rep.fallback[0], 'fallback-de');
  assert.deepEqual(r.rep.fallback[0].change, { reference: 'nueva', pixels: 'no-comprobado' });
});

test('4e. cambio de processorId con el mismo origen (API): reference igual, pixels identicos, nunca distintos aunque cambie el hash de salida', async (t) => {
  const s = await setup(t);
  const origin = s.body;
  const manifest = [{ uniqueName: '/A', textureLocation: tex('00_v1') }];
  const datasets = [[{ uniqueName: '/A', imageName: 'A.png' }]];
  const base = { manifest, datasets, cacheDir: s.cache, baseUrl: 'http://offline.invalid/P', fetchImpl: async () => new Response(origin) };
  const p1 = (b) => sharp(b).png().toBuffer();
  const p2 = (b) => sharp(b).png({ compressionLevel: 1 }).toBuffer();
  const r1 = await produceImageAssets({ ...base, outDir: join(s.dir, 'o1'), process: p1, processorId: 'p1' });
  assert.deepEqual(r1.written[0].change, { reference: 'sin-previa', pixels: 'sin-previa' });
  const px1 = (await s.index()).pixels;
  const r2 = await produceImageAssets({ ...base, outDir: join(s.dir, 'o2'), process: p2, processorId: 'p2' });
  assert.equal(r2.written.length, 1); // otra clave de procesador: se vuelve a la fuente
  assert.deepEqual(r2.written[0].change, { reference: 'igual', pixels: 'identicos' });
  assert.notDeepEqual(await readFile(join(s.dir, 'o2', 'A.png')), await readFile(join(s.dir, 'o1', 'A.png'))); // el hash de SALIDA cambió
  assert.deepEqual((await s.index()).pixels, px1); // los píxeles de origen no dependen del procesador
});

test('4f. índice v1 sin pixels → no-comprobado, el índice NO se migra al reutilizar y sí al guardar un blob nuevo', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  const f = join(s.cache, 'index.json');
  const idx = JSON.parse(await readFile(f, 'utf8'));
  delete idx.entries['A.png'].pixels; // índice v1 antiguo
  const v1 = JSON.stringify(idx);
  await writeFile(f, v1);
  const r2 = await s.run('out2');
  assert.deepEqual(r2.rep.cached[0].change, { reference: 'igual', pixels: 'no-comprobado' });
  assert.equal(r2.rep.cached[0].freshness, 'no-comprobada');
  assert.equal(await readFile(f, 'utf8'), v1); // sin migración silenciosa
  // Sufijo nuevo: se guarda un blob nuevo → la entrada nueva sí lleva pixels; la comparación con la previa sin pixels es no-comprobado.
  await s.manifest('00_v2');
  const r3 = await s.run('out3');
  assert.deepEqual(r3.rep.written[0].change, { reference: 'nueva', pixels: 'no-comprobado' });
  assert.deepEqual((await s.index()).pixels, await pix(s.body));
});

test('--revalidate con índice v1 sin pixels: no se puede comparar → pixels no-comprobado (nunca identicos/distintos por inferencia)', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  const f = join(s.cache, 'index.json');
  const idx = JSON.parse(await readFile(f, 'utf8'));
  delete idx.entries['A.png'].pixels;
  await writeFile(f, JSON.stringify(idx));
  s.body = await solid([10, 200, 10]);
  const r = await s.run('out2', ['--revalidate']);
  assert.equal(r.code, 0);
  assert.equal(r.rep.cached[0].change.pixels, 'no-comprobado');
});

test('CLI: --help documenta --revalidate', async () => {
  const r = await cli(['--help']);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /--revalidate/);
});

test('sin --cache el reporte no cambia de forma: sin change ni freshness', async (t) => {
  const s = await setup(t);
  const r = await cli(['--manifest', join(s.dir, 'm.json'), '--dataset', join(s.dir, 'd.json'), '--out', join(s.dir, 'o'), '--base-url', `http://127.0.0.1:${s.port}`]);
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.deepEqual(Object.keys(rep.written[0]).sort(), ['imageName', 'textureLocation']);
});

// ---- Respaldo wiki (API): referencia por título; ningún campo del candidato fluye al registro; claves exactas ----
const fetchWiki = (img) => async (url) => {
  const u = String(url);
  if (u.includes('/w/api.php')) {
    const title = new URL(u).searchParams.get('titles');
    return new Response(JSON.stringify({ query: { pages: { 1: { title, imageinfo: [{ url: `http://wiki.invalid/img/${title.replace(/^File:/, '')}` }] } } } }));
  }
  return new Response(img);
};

test('wiki: written/cached con change y claves exactas; la referencia es el título y un título nuevo con los mismos píxeles es identicos', async (t) => {
  const s = await setup(t);
  const img = s.body;
  const base = {
    manifest: [], datasets: [[{ uniqueName: '/A', name: 'Alpha', imageName: 'A.png' }]], cacheDir: s.cache, baseUrl: 'http://de.invalid/P',
    fetchImpl: fetchWiki(img), process: (b) => sharp(b).png().toBuffer(), processorId: 'p', wikiApi: 'http://wiki.invalid/w/api.php',
  };
  const cand = (icon) => [{ uniqueName: '/A', name: 'Alpha', icon }];
  const r1 = await produceImageAssets({ ...base, wikiCandidates: cand('Alpha_Icon.png'), outDir: join(s.dir, 'w1') });
  exactKeys(r1.written[0], 'written-wiki');
  assert.deepEqual(r1.written[0].change, { reference: 'sin-previa', pixels: 'sin-previa' });
  assert.deepEqual((await s.index()).pixels, await pix(img));
  const r2 = await produceImageAssets({ ...base, wikiCandidates: cand('Alpha_Icon.png'), outDir: join(s.dir, 'w2') });
  exactKeys(r2.cached[0], 'cached-wiki');
  assert.equal(r2.cached[0].freshness, 'no-comprobada');
  assert.deepEqual(r2.cached[0].change, { reference: 'igual', pixels: 'no-comprobado' });
  const r3 = await produceImageAssets({ ...base, wikiCandidates: cand('Beta_Icon.png'), outDir: join(s.dir, 'w3') }); // otro título, mismos píxeles
  exactKeys(r3.written[0], 'written-wiki');
  assert.deepEqual(r3.written[0].change, { reference: 'nueva', pixels: 'identicos' });
  for (const rec of [r1.written[0], r2.cached[0], r3.written[0]]) {
    for (const k of ['candidateTitle', 'evidence', 'currentEvidence', 'relation', 'outcome']) assert.ok(!(k in rec), `el registro no lleva ${k}`);
  }
});

// ============ Revisión independiente: pixels corruptos en el índice (B1) y origen no decodificable en la revalidación (O3) ============
// B1: la comparación sólo se afirma con pixels válidos (sha256 de 64 hex en minúscula + enteros); una entrada previa con pixels
//     malformados/corruptos nunca produce 'identicos' ni 'distintos': 'no-comprobado'.
async function corromperPixels(s, pixels) {
  const f = join(s.cache, 'index.json');
  const idx = JSON.parse(await readFile(f, 'utf8'));
  idx.entries['A.png'].pixels = typeof pixels === 'function' ? pixels(idx.entries['A.png'].pixels) : pixels;
  await writeFile(f, JSON.stringify(idx));
}
for (const [nombre, mutar] of [
  ['sha256 que no es hex de 64', () => ({ sha256: 'x', width: 1, height: 1 })],
  ['sha256 correcto pero en MAYÚSCULAS', (p) => ({ ...p, sha256: p.sha256.toUpperCase() })],
  ['sha256 truncado', (p) => ({ ...p, sha256: p.sha256.slice(0, 63) })],
  ['dimensiones que no son enteros', (p) => ({ ...p, width: '8', height: 6.5 })],
]) {
  test(`B1: pixels previos corruptos (${nombre}) y sufijo nuevo → change.pixels no-comprobado, nunca distintos ni identicos`, async (t) => {
    const s = await setup(t);
    await s.run('out1');
    await corromperPixels(s, mutar);
    await s.manifest('00_v2'); // mismo origen, sufijo nuevo → captura nueva
    const { code, rep } = await s.run('out2');
    assert.equal(code, 0);
    assert.equal(rep.written.length, 1);
    assert.deepEqual(rep.written[0].change, { reference: 'nueva', pixels: 'no-comprobado' });
    assert.deepEqual((await s.index()).pixels, await pix(s.body)); // el blob nuevo sí guarda pixels válidos
  });

  test(`B1: pixels previos corruptos (${nombre}) con --revalidate → no-comprobada y change.pixels no-comprobado, sin afirmar identicos/distintos`, async (t) => {
    const s = await setup(t);
    await s.run('out1');
    await corromperPixels(s, mutar);
    s.body = await solid([10, 200, 10]); // el origen cambió: con pixels válidos sería 'distintos'
    const { code, rep } = await s.run('out2', ['--revalidate']);
    assert.equal(code, 0);
    assert.equal(rep.cached.length, 1);
    assert.deepEqual(rep.written, []);
    assert.equal(rep.cached[0].freshness, 'no-comprobada');
    assert.equal(rep.cached[0].change.pixels, 'no-comprobado');
    assert.deepEqual(await s.out('out2'), await s.out('out1')); // se entrega el blob previo
  });
}

test('O3: --revalidate con la descarga 200 pero cuerpo que no es imagen (HTML) → no-comprobada, blob previo y revalidationError que nombra que el origen no decodifica', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  s.body = Buffer.from('<html><body>Mantenimiento</body></html>'); // 200, pero no es una imagen
  const r = await s.run('out2', ['--revalidate']);
  assert.equal(r.code, 0);
  assert.deepEqual(r.rep.failed, []);
  assert.deepEqual(r.rep.written, []);
  assert.equal(r.rep.cached.length, 1);
  exactKeys(r.rep.cached[0], 'cached-de-revalidacion-fallida');
  assert.equal(r.rep.cached[0].freshness, 'no-comprobada');
  assert.match(r.rep.cached[0].revalidationError, /decodific/i);
  assert.deepEqual(await s.out('out2'), await s.out('out1'));
});

test('O3: el cuerpo no imagen tampoco se acepta como revalidación con el mismo sufijo en una ejecución repetida (no se afirma vigencia)', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  s.body = Buffer.from('no soy una imagen');
  const r = await s.run('out2', ['--revalidate']);
  assert.notEqual(r.rep.cached[0].freshness, 'revalidada');
  assert.notEqual(r.rep.cached[0].change.pixels, 'identicos');
  assert.notEqual(r.rep.cached[0].change.pixels, 'distintos');
});
