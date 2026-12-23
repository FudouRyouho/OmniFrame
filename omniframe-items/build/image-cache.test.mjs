// Pruebas offline de la caché del productor (#100, T6; S3, S6, S8–S9) por la CLI pública de
// build/image-assets.mjs. Fixtures sintéticos y servidor HTTP en 127.0.0.1; sin red externa.
// Usan la cadena real sharp/imagemin (como las pruebas de cadena de image-assets.test.mjs): corren en Docker.
// Uso: node --test build/image-cache.test.mjs
import { test as nodeTest } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdir, mkdtemp, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { openCache } from './image-cache.mjs';

// Límite por prueba: una prueba colgada falla en vez de bloquear el job.
const test = (name, fn) => nodeTest(name, { timeout: 60_000 }, fn);
// Cierra un servidor HTTP aunque queden conexiones keep-alive; idempotente.
const closeServer = (server) => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); });

const CLI = join(fileURLToPath(new URL('.', import.meta.url)), 'image-assets.mjs');
const cli = (args) =>
  new Promise((resolve) => execFile(process.execPath, [CLI, ...args], { timeout: 30_000 }, (err, stdout, stderr) => resolve({ code: err ? err.code : 0, stdout, stderr })));
const solid = (rgb) => sharp({ create: { width: 8, height: 6, channels: 3, background: { r: rgb[0], g: rgb[1], b: rgb[2] } } }).png().toBuffer();
const tex = (hash) => `/Lotus/Interface/Icons/A.png!${hash}`;

// Escenario: un ítem /A → A.png. `serve` decide la respuesta; `hits` cuenta peticiones.
// Registra la limpieza en t.after: se ejecuta aunque falle una aserción.
async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), 'img-cache-'));
  const s = { dir, cache: join(dir, 'cache'), hits: 0, status: 200, body: await solid([200, 30, 30]) };
  s.servers = [];
  s.listen = async (handler) => {
    const server = http.createServer(handler);
    s.servers.push(server);
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    return { server, port: server.address().port }; // el puerto se lee antes de cerrar
  };
  t.after(async () => {
    await Promise.all(s.servers.map(closeServer));
    await rm(dir, { recursive: true, force: true });
  });
  const main = await s.listen((req, res) => { s.hits++; res.statusCode = s.status; res.end(s.status === 200 ? s.body : 'no'); });
  s.server = main.server;
  s.port = main.port;
  await writeFile(join(dir, 'd.json'), JSON.stringify([{ unique_name: '/A', image_name: 'A.png' }]));
  s.manifest = (hash) => writeFile(join(dir, 'm.json'), JSON.stringify([{ uniqueName: '/A', textureLocation: tex(hash) }]));
  s.run = (out, extra = ['--cache', s.cache]) =>
    cli(['--manifest', join(dir, 'm.json'), '--dataset', join(dir, 'd.json'), '--out', join(dir, out), '--base-url', `http://127.0.0.1:${s.port}`, ...extra]);
  await s.manifest('00_v1');
  return s;
}
const blobOf = async (cache) => {
  const idx = JSON.parse(await readFile(join(cache, 'index.json'), 'utf8'));
  return { idx, path: join(cache, 'blobs', idx.entries['A.png'].sha256) };
};

test('caché: la segunda ejecución con la misma clave reutiliza sin red y da los mismos bytes', async (t) => {
  const s = await setup(t);
  const r1 = await s.run('out1');
  assert.equal(r1.code, 0);
  assert.equal(r1.stderr, '');
  assert.equal(JSON.parse(r1.stdout).written.length, 1);
  assert.equal(s.hits, 1);
  const r2 = await s.run('out2');
  assert.equal(r2.code, 0);
  assert.equal(r2.stderr, '');
  const rep = JSON.parse(r2.stdout);
  assert.equal(s.hits, 1);
  assert.deepEqual(rep.cached.map((c) => c.imageName), ['A.png']);
  assert.match(rep.cached[0].sha256, /^[0-9a-f]{64}$/);
  assert.deepEqual(rep.written, []);
  assert.deepEqual(rep.failed, []);
  assert.deepEqual(await readFile(join(s.dir, 'out2', 'A.png')), await readFile(join(s.dir, 'out1', 'A.png')));
});

test('caché: blob alterado no se reutiliza; se informa, se vuelve a la fuente y se repara', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  const { path } = await blobOf(s.cache);
  await writeFile(path, 'corrupto');
  const r = await s.run('out2');
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.equal(s.hits, 2);
  assert.deepEqual(rep.cacheInvalid.map((c) => [c.imageName, c.reason]), [['A.png', 'huella-no-coincide']]);
  assert.deepEqual(rep.written.map((w) => w.imageName), ['A.png']);
  assert.deepEqual(rep.cached, []);
  assert.notEqual(await readFile((await blobOf(s.cache)).path, 'utf8').catch(() => null), 'corrupto');
  assert.deepEqual(await readFile(join(s.dir, 'out2', 'A.png')), await readFile(join(s.dir, 'out1', 'A.png')));
});

test('caché: blob ausente se informa y se vuelve a la fuente', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  const { path } = await blobOf(s.cache);
  await rm(path);
  const r = await s.run('out2');
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.equal(s.hits, 2);
  assert.deepEqual(rep.cacheInvalid.map((c) => c.reason), ['blob-ausente']);
  assert.equal(rep.written.length, 1);
});

test('caché: huella coherente pero contenido no decodificable no se reutiliza', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  const { idx, path } = await blobOf(s.cache);
  const { createHash } = await import('node:crypto');
  const junk = Buffer.from('no soy una imagen');
  const h = createHash('sha256').update(junk).digest('hex');
  await writeFile(join(s.cache, 'blobs', h), junk);
  idx.entries['A.png'].sha256 = h;
  await writeFile(join(s.cache, 'index.json'), JSON.stringify(idx));
  const r = await s.run('out2');
  const rep = JSON.parse(r.stdout);
  assert.equal(s.hits, 2);
  assert.deepEqual(rep.cacheInvalid.map((c) => c.reason), ['no-decodifica']);
  assert.equal(rep.written.length, 1);
  assert.ok(path);
});

test('caché: otra clave de origen (textureLocation) obliga a volver a la fuente', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  await s.manifest('00_v2');
  const r = await s.run('out2');
  const rep = JSON.parse(r.stdout);
  assert.equal(s.hits, 2);
  assert.deepEqual(rep.written.map((w) => w.textureLocation), [tex('00_v2')]);
  assert.deepEqual(rep.cached, []);
  assert.equal((await blobOf(s.cache)).idx.entries['A.png'].textureLocation, tex('00_v2'));
});

test('caché: otra clave de procesador no se reutiliza', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  const { idx } = await blobOf(s.cache);
  idx.entries['A.png'].processor = 'otro-procesador';
  await writeFile(join(s.cache, 'index.json'), JSON.stringify(idx));
  const r = await s.run('out2');
  assert.equal(s.hits, 2);
  assert.equal(JSON.parse(r.stdout).written.length, 1);
});

test('caché: si falla la red se usa la última copia válida y se reporta como respaldo previo', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  const before = await readFile(join(s.cache, 'index.json'), 'utf8');
  await s.manifest('00_v2');
  s.status = 503;
  const r = await s.run('out2');
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.deepEqual(rep.failed, []);
  assert.equal(rep.fallback.length, 1);
  assert.equal(rep.fallback[0].imageName, 'A.png');
  assert.equal(rep.fallback[0].requestedTextureLocation, tex('00_v2'));
  assert.equal(rep.fallback[0].usedTextureLocation, tex('00_v1'));
  assert.match(rep.fallback[0].error, /503/);
  assert.match(r.stderr, /respaldo previo/);
  assert.doesNotMatch(r.stderr + r.stdout, /anticuad|obsolet|desactualiz/i); // sin afirmar antigüedad
  assert.deepEqual(await readFile(join(s.dir, 'out2', 'A.png')), await readFile(join(s.dir, 'out1', 'A.png')));
  assert.equal(await readFile(join(s.cache, 'index.json'), 'utf8'), before); // caché intacta
});

test('caché: respuesta no decodificable con copia previa usa el respaldo y no toca el índice', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  const before = await readFile(join(s.cache, 'index.json'), 'utf8');
  await s.manifest('00_v2');
  s.body = Buffer.from('basura');
  const r = await s.run('out2');
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.equal(rep.fallback.length, 1);
  assert.equal(await readFile(join(s.cache, 'index.json'), 'utf8'), before);
});

test('caché: falla de red sin copia previa es failed, exit 1, sin archivo ni índice', async (t) => {
  const s = await setup(t);
  s.status = 500;
  const r = await s.run('out1');
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 1);
  assert.deepEqual(rep.failed.map((f) => f.imageName), ['A.png']);
  assert.deepEqual(rep.fallback, []);
  assert.deepEqual(await readdir(join(s.dir, 'out1')), []);
  assert.ok(!(await readdir(s.cache)).includes('index.json'));
});

test('caché: una salida existente en --out no se sobrescribe ni consulta la caché', async (t) => {
  const s = await setup(t);
  await mkdir(join(s.dir, 'out1'));
  await writeFile(join(s.dir, 'out1', 'A.png'), 'previo');
  const r = await s.run('out1');
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.equal(s.hits, 0);
  assert.deepEqual(rep.existing, [{ imageName: 'A.png' }]);
  assert.equal(await readFile(join(s.dir, 'out1', 'A.png'), 'utf8'), 'previo');
  assert.ok(!(await readdir(s.cache)).includes('index.json'));
});

test('caché: un candado existente aborta con exit 1 sin tocar salida ni índice', async (t) => {
  const s = await setup(t);
  await mkdir(join(s.cache, '.lock'), { recursive: true });
  const r = await s.run('out1');
  assert.equal(r.code, 1);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /en uso/);
  assert.equal(s.hits, 0);
  assert.deepEqual(await readdir(s.cache), ['.lock']);
});

test('caché: index.json ilegible aborta con exit 1 y se conserva tal cual', async (t) => {
  const s = await setup(t);
  await mkdir(s.cache);
  await writeFile(join(s.cache, 'index.json'), '{roto');
  const r = await s.run('out1');
  assert.equal(r.code, 1);
  assert.match(r.stderr, /index\.json/);
  assert.equal(s.hits, 0);
  assert.equal(await readFile(join(s.cache, 'index.json'), 'utf8'), '{roto');
  assert.ok(!(await readdir(s.cache)).includes('.lock')); // candado liberado
});

test('compatibilidad: sin --cache el reporte no cambia de forma y no se crea caché', async (t) => {
  const s = await setup(t);
  const r = await s.run('out1', []);
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.equal(r.stderr, '');
  assert.deepEqual(Object.keys(rep).sort(), ['collisions', 'existing', 'failed', 'missing', 'rejected', 'skipped', 'written']);
  assert.deepEqual(await readdir(s.dir).then((l) => l.sort()), ['d.json', 'm.json', 'out1']);
});

test('CLI: --help documenta --cache', async (t) => {
  const r = await cli(['--help']);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /--cache/);
});

// ---- Seguridad de rutas, formato del índice, identidad de fuente y de procesador ----
import { symlink } from 'node:fs/promises';
import { produceImageAssets, DEFAULT_PROCESSOR_ID } from './image-assets.mjs';

const exists = (p) => readdir(p).then(() => true, () => false);

for (const [nombre, cacheRel, outRel, prep] of [
  ['mismo directorio', 'x', 'x'],
  ['cache dentro de out', 'out/c', 'out'],
  ['out dentro de cache', 'c', 'c/out'],
  ['cache dentro de out vía ruta con ..', 'out/../out/c', 'out'],
  ['cache es symlink a out', 'lnk', 'out', async (d) => { await mkdir(join(d, 'out')); await symlink(join(d, 'out'), join(d, 'lnk')); }],
  ['cache anidada bajo symlink a out', 'lnk/sub', 'out', async (d) => { await mkdir(join(d, 'out')); await symlink(join(d, 'out'), join(d, 'lnk')); }],
  ['out anidado bajo symlink a cache', 'cc', 'lnk/sub', async (d) => { await mkdir(join(d, 'cc')); await symlink(join(d, 'cc'), join(d, 'lnk')); }],
]) {
  test(`caché: rechaza --cache/--out ${nombre} antes de escribir o usar red`, async (t) => {
    const s = await setup(t);
    await prep?.(s.dir);
    const antes = (await readdir(s.dir)).sort();
    const r = await s.run(outRel, ['--cache', join(s.dir, cacheRel)]);
    assert.equal(r.code, 1);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /no pueden ser el mismo directorio ni estar anidados/);
    assert.equal(s.hits, 0);
    assert.deepEqual((await readdir(s.dir)).sort(), antes); // no se creó nada
    for (const d of ['out', 'cc', 'x', 'c']) if (await exists(join(s.dir, d))) assert.deepEqual(await readdir(join(s.dir, d)).then((l) => l.filter((n) => n !== 'out' && n !== 'sub')), []);
    });
}

test('caché: directorios hermanos (prefijo común) sí se aceptan', async (t) => {
  const s = await setup(t);
  const r = await s.run('out', ['--cache', join(s.dir, 'out-cache')]);
  assert.equal(r.code, 0);
  assert.equal(s.hits, 1);
});

for (const [nombre, idx] of [
  ['entries es un array', { version: 1, entries: [] }],
  ['entries es null', { version: 1, entries: null }],
  ['entries es una cadena', { version: 1, entries: 'x' }],
  ['una entrada es null', { version: 1, entries: { 'A.png': null } }],
  ['una entrada es un array', { version: 1, entries: { 'A.png': [] } }],
  ['una entrada es una cadena', { version: 1, entries: { 'A.png': 'x' } }],
]) {
  test(`caché: index.json con ${nombre} aborta preservando bytes y sin red`, async (t) => {
    const s = await setup(t);
    await mkdir(s.cache);
    const bytes = JSON.stringify(idx);
    await writeFile(join(s.cache, 'index.json'), bytes);
    const r = await s.run('out1');
    assert.equal(r.code, 1);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /formato desconocido/);
    assert.equal(s.hits, 0);
    assert.equal(await readFile(join(s.cache, 'index.json'), 'utf8'), bytes);
    assert.deepEqual((await readdir(s.cache)).sort(), ['index.json']); // sin .lock ni blobs
    });
}

test('caché: nombres como "constructor" o "__proto__" no heredan entradas del prototipo', async (t) => {
  // A nivel de caché: `constructor` no tiene extensión y el procesador por defecto la usa como formato
  // (fallaría legítimamente), así que no se prueba por la CLI sino consultando el índice vacío.
  const dir = await mkdtemp(join(tmpdir(), 'img-cache-proto-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const cache = await openCache(join(dir, 'c'));
  try {
    for (const name of ['constructor', 'toString', 'hasOwnProperty', '__proto__']) {
      assert.deepEqual(await cache.reuse(name, '/L/x!1', 'p', 'http://h'), {}, name);
      assert.equal(await cache.previous(name), null, name);
    }
  } finally {
    await cache.release();
  }
});

test('caché: otra fuente (URL base) no reutiliza; el índice guarda sólo origen+ruta', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  const o = await s.listen((req, res) => { s.hits2 = (s.hits2 ?? 0) + 1; res.end(s.body); });
  const base2 = `http://127.0.0.1:${o.port}/Otra/`;
  const r = await s.run('out2', ['--cache', s.cache, '--base-url', base2]);
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.equal(s.hits, 1);
  assert.equal(s.hits2, 1);
  assert.deepEqual(rep.cached, []);
  assert.equal(rep.written.length, 1);
  assert.equal((await blobOf(s.cache)).idx.entries['A.png'].source, `http://127.0.0.1:${o.port}/Otra`);
});

test('caché: la misma fuente con o sin barra final sí reutiliza', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  const base = `http://127.0.0.1:${s.port}/`;
  const r = await s.run('out2', ['--cache', s.cache, '--base-url', base]);
  assert.equal(r.code, 0);
  assert.equal(s.hits, 1); // el primer run usó sin ruta: misma identidad
  assert.equal(JSON.parse(r.stdout).cached.length, 1);
});

test('caché: la fuente de la copia usada como respaldo se reporta', async (t) => {
  const s = await setup(t);
  await s.run('out1');
  s.status = 503;
  await s.manifest('00_v2');
  const rep = JSON.parse((await s.run('out2')).stdout);
  assert.equal(rep.fallback[0].usedSource, `http://127.0.0.1:${s.port}`);
});

test('caché: URL base con credenciales, query o fragmento se rechaza sin registrar el secreto', async (t) => {
  for (const sufijo of ['?token=SECRETO', '#SECRETO']) {
    const s = await setup(t);
    const r = await s.run('out1', ['--cache', s.cache, '--base-url', `http://127.0.0.1:${s.port}/P${sufijo}`]);
    assert.equal(r.code, 1);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /credenciales, query ni fragmento/);
    assert.doesNotMatch(r.stderr, /SECRETO/);
    assert.equal(s.hits, 0);
    assert.deepEqual(await readdir(s.dir).then((l) => l.sort()), ['d.json', 'm.json']);
    }
  const s = await setup(t);
  const r = await s.run('out1', ['--cache', s.cache, '--base-url', 'http://usuario:SECRETO@127.0.0.1:1/P']);
  assert.equal(r.code, 1);
  assert.doesNotMatch(r.stderr, /SECRETO/);
});

test('caché: el procesador por defecto se identifica con las versiones fijadas en package.json', async (t) => {
  const pkg = JSON.parse(await readFile(join(fileURLToPath(new URL('..', import.meta.url)), 'package.json'), 'utf8'));
  for (const d of ['sharp', 'imagemin', 'imagemin-jpegtran', 'imagemin-pngquant']) {
    assert.ok(pkg.dependencies[d], d);
    assert.ok(DEFAULT_PROCESSOR_ID.includes(`${d}@${pkg.dependencies[d]}`), `${d}@${pkg.dependencies[d]} en ${DEFAULT_PROCESSOR_ID}`);
  }
  assert.match(DEFAULT_PROCESSOR_ID, /quality=0\.2-0\.4/);
  const s = await setup(t);
  await s.run('out1');
  assert.equal((await blobOf(s.cache)).idx.entries['A.png'].processor, DEFAULT_PROCESSOR_ID);
});

test('caché (API): un procesador inyectado exige processorId y dos ids distintos no comparten copias', async (t) => {
  const s = await setup(t);
  const manifest = [{ uniqueName: '/A', textureLocation: tex('00_v1') }];
  const datasets = [[{ uniqueName: '/A', imageName: 'A.png' }]];
  let fetches = 0;
  const fetchImpl = async () => { fetches++; return new Response(s.body); };
  const p1 = (b) => sharp(b).png().toBuffer();
  const p2 = (b) => sharp(b).png({ compressionLevel: 1 }).toBuffer();
  const base = { manifest, datasets, cacheDir: s.cache, fetchImpl, baseUrl: 'http://offline.invalid/P' };
  await assert.rejects(produceImageAssets({ ...base, outDir: join(s.dir, 'o0'), process: p1 }), /processorId es obligatorio/);
  assert.equal(await exists(join(s.dir, 'o0')), false);
  assert.equal(fetches, 0);
  await produceImageAssets({ ...base, outDir: join(s.dir, 'o1'), process: p1, processorId: 'p1' });
  const r2 = await produceImageAssets({ ...base, outDir: join(s.dir, 'o2'), process: p2, processorId: 'p2' });
  assert.equal(fetches, 2);
  assert.deepEqual(r2.cached, []);
  const r3 = await produceImageAssets({ ...base, outDir: join(s.dir, 'o3'), process: p2, processorId: 'p2' });
  assert.equal(fetches, 2);
  assert.equal(r3.cached.length, 1);
});
