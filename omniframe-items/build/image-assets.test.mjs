// Pruebas offline de build/image-assets.mjs (#100, S1–S5). Fixtures sintéticos en memoria; sin red
// externa (fetch inyectado o servidor HTTP en 127.0.0.1). Uso: node --test build/image-assets.test.mjs
import { test as nodeTest } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdir, mkdtemp, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { planImageAssets, produceImageAssets } from './image-assets.mjs';

// Límite por prueba y cierre garantizado de servidores locales (aunque falle una aserción).
const test = (name, fn) => nodeTest(name, { timeout: 60_000 }, fn);
const closeServer = (server) => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); });

const solid = (w, h, [r, g, b], fmt = 'png') =>
  sharp({ create: { width: w, height: h, channels: 3, background: { r, g, b } } })[fmt]().toBuffer();
const raw = async (buf) => {
  const { data, info } = await sharp(buf).raw().toBuffer({ resolveWithObject: true });
  return { w: info.width, h: info.height, ch: info.channels, data };
};
const tex = (name, hash = '00_abc') => `/Lotus/Interface/Icons/${name}!${hash}`;
const mk = async () => mkdtemp(join(tmpdir(), 'img-assets-'));

// Procesador de prueba: re-codifica con sharp, sin los binarios nativos de imagemin (que pueden faltar
// en el host). La cadena real se prueba aparte, en los tests «cadena sharp/imagemin».
const sharpOnly = (buf, name) => sharp(buf).toFormat(name.endsWith('.jpg') ? 'jpeg' : 'png').toBuffer();

const manifest = [
  { uniqueName: '/A', textureLocation: tex('A.png'), fileTime: '1' },
  { uniqueName: '/B', textureLocation: tex('B.png'), fileTime: '2' },
  { uniqueName: '/C1', textureLocation: tex('Same.png', '00_c1'), fileTime: '3' },
  { uniqueName: '/C2', textureLocation: tex('Same.png', '00_c2'), fileTime: '4' },
  { uniqueName: '/S', textureLocation: tex('SonarAugment.jpg'), fileTime: '5' },
];
const datasets = [
  [
    { uniqueName: '/A', name: 'A', imageName: 'A.png' },
    { uniqueName: '/A', name: 'A dup', imageName: 'A.png' }, // mismo nombre y misma textura: no es colisión
    { uniqueName: '/B', name: 'B', imageName: 'B.png', components: [{ uniqueName: '/A', name: 'cmp', imageName: 'A.png' }] },
    { uniqueName: '/C1', name: 'C1', imageName: 'Same.png' },
    { uniqueName: '/C2', name: 'C2', imageName: 'Same.png' },
    { uniqueName: '/S', name: 'Sonar', imageName: 'SonarAugment.jpg' },
    { uniqueName: '/Nope', name: 'Falta', imageName: 'Falta.png' },
    { uniqueName: '/Blueprint', name: 'Blueprint', imageName: 'blueprint.png' },
    { uniqueName: '/Evil', name: 'Evil', imageName: '../evil.png' },
  ],
];

test('plan: entradas inequívocas, colisión, faltante, omitida y no segura se reportan sin selección', () => {
  const p = planImageAssets({ manifest, datasets });
  assert.deepEqual(p.entries.map((e) => e.imageName).sort(), ['A.png', 'B.png']);
  assert.equal(p.entries.find((e) => e.imageName === 'A.png').textureLocation, tex('A.png'));
  assert.equal(p.collisions.length, 1);
  assert.equal(p.collisions[0].imageName, 'Same.png');
  assert.deepEqual(p.collisions[0].textureLocations.sort(), [tex('Same.png', '00_c1'), tex('Same.png', '00_c2')]);
  assert.deepEqual(p.collisions[0].uniqueNames.sort(), ['/C1', '/C2']);
  assert.deepEqual(p.missing.map((m) => m.uniqueName), ['/Nope']);
  assert.deepEqual(p.skipped.map((s) => [s.imageName, s.reason]).sort(), [
    ['SonarAugment.jpg', 'excluida'],
    ['blueprint.png', 'no-DE'],
  ]);
  assert.deepEqual(p.rejected.map((r) => r.imageName), ['../evil.png']);
});

test('plan: uniqueName con dos texturas distintas en el manifest es ambiguo', () => {
  const m = [
    { uniqueName: '/X', textureLocation: tex('X.png', '1') },
    { uniqueName: '/X', textureLocation: tex('X.png', '2') },
  ];
  const p = planImageAssets({ manifest: m, datasets: [[{ uniqueName: '/X', imageName: 'X.png' }]] });
  assert.equal(p.entries.length, 0);
  assert.equal(p.collisions.length, 1);
});

test('produce: descarga, procesa y conserva dimensiones y píxeles; reporta lo demás', async () => {
  const out = await mk();
  const src = { 'A.png': await solid(8, 5, [200, 30, 30]), 'B.png': await solid(4, 6, [10, 120, 240]) };
  const urls = [];
  const fetchImpl = async (url) => {
    urls.push(url);
    const name = decodeURIComponent(url.split('/').pop().split('!')[0]);
    return new Response(src[name], { status: 200 });
  };
  const rep = await produceImageAssets({ manifest, datasets, outDir: out, fetchImpl, baseUrl: 'http://offline.invalid/PublicExport', process: sharpOnly });
  assert.deepEqual((await readdir(out)).sort(), ['A.png', 'B.png']); // nada de Sonar ni colisión
  assert.equal(urls.length, 2);
  assert.ok(urls.every((u) => u.startsWith('http://offline.invalid/PublicExport/Lotus/')));
  for (const n of ['A.png', 'B.png']) {
    const a = await raw(src[n]);
    const b = await raw(await readFile(join(out, n)));
    assert.equal(b.w, a.w);
    assert.equal(b.h, a.h);
    assert.deepEqual(b.data, a.data);
  }
  assert.deepEqual(rep.written.map((w) => w.imageName).sort(), ['A.png', 'B.png']);
  assert.equal(rep.collisions.length, 1);
  assert.equal(rep.missing.length, 1);
  assert.ok(rep.skipped.some((s) => s.imageName === 'SonarAugment.jpg'));
  assert.deepEqual(rep.failed, []);
  await rm(out, { recursive: true });
});

test('produce: no sobrescribe archivos existentes ni toca otros', async () => {
  const out = await mk();
  await writeFile(join(out, 'A.png'), 'previo');
  await writeFile(join(out, 'otro.txt'), 'x');
  let calls = 0;
  const fetchImpl = async () => {
    calls++;
    return new Response(await solid(2, 2, [1, 2, 3]), { status: 200 });
  };
  const rep = await produceImageAssets({ manifest, datasets, outDir: out, fetchImpl, baseUrl: 'http://offline.invalid', process: sharpOnly });
  assert.equal(await readFile(join(out, 'A.png'), 'utf8'), 'previo');
  assert.equal(await readFile(join(out, 'otro.txt'), 'utf8'), 'x');
  assert.deepEqual(rep.existing.map((e) => e.imageName), ['A.png']);
  assert.deepEqual(rep.written.map((w) => w.imageName), ['B.png']);
  assert.equal(calls, 1);
  await rm(out, { recursive: true });
});

test('produce: error de descarga se reporta y no escribe archivo parcial', async () => {
  const out = await mk();
  const fetchImpl = async () => new Response('no', { status: 404 });
  const rep = await produceImageAssets({ manifest, datasets, outDir: out, fetchImpl, baseUrl: 'http://offline.invalid', process: sharpOnly });
  assert.deepEqual(await readdir(out), []);
  assert.deepEqual(rep.failed.map((f) => f.imageName).sort(), ['A.png', 'B.png']);
  assert.match(rep.failed[0].error, /404/);
  await rm(out, { recursive: true });
});

test('produce: exige outDir explícito', async () => {
  await assert.rejects(produceImageAssets({ manifest, datasets }), /outDir/);
});


test('plan: datasets normalizados en snake_case (unique_name/image_name), también anidados', () => {
  const m = [{ uniqueName: '/A', textureLocation: tex('a.png') }, { uniqueName: '/K', textureLocation: tex('k.png') }];
  const p = planImageAssets({
    manifest: m,
    datasets: [[{ unique_name: '/A', image_name: 'a.png', components: [{ unique_name: '/K', image_name: 'k.png' }] }]],
  });
  assert.deepEqual(p.entries.map((e) => e.imageName).sort(), ['a.png', 'k.png']);
  assert.deepEqual(p.missing, []);
});

test('plan: camelCase se preserva y snake_case no altera Sonar ni faltantes', () => {
  const p = planImageAssets({
    manifest: [],
    datasets: [[{ unique_name: '/S', image_name: 'SonarAugment.jpg' }, { unique_name: '/N', image_name: 'n.png' }]],
  });
  assert.deepEqual(p.skipped.map((s) => s.imageName), ['SonarAugment.jpg']);
  assert.deepEqual(p.missing.map((x) => x.uniqueName), ['/N']);
});

test('plan: mismo nombre con otro ítem sin entrada de manifest es ambiguo y no se produce', () => {
  const m = [{ uniqueName: '/A', textureLocation: tex('a.png') }];
  const p = planImageAssets({
    manifest: m,
    datasets: [[{ uniqueName: '/A', imageName: 'a.png' }, { uniqueName: '/Z', imageName: 'a.png' }]],
  });
  assert.deepEqual(p.entries, []);
  assert.equal(p.collisions.length, 1);
  assert.equal(p.collisions[0].imageName, 'a.png');
  assert.deepEqual(p.collisions[0].textureLocations, [tex('a.png')]);
  assert.deepEqual(p.collisions[0].unresolvedUniqueNames, ['/Z']);
  assert.deepEqual(p.missing.map((x) => x.uniqueName), ['/Z']);
});

test('produce: nombre ambiguo por faltante no se descarga', async () => {
  const out = await mk();
  let calls = 0;
  const fetchImpl = async () => { calls++; return new Response('x'); };
  const m = [{ uniqueName: '/A', textureLocation: tex('a.png') }];
  const rep = await produceImageAssets({
    manifest: m,
    datasets: [[{ uniqueName: '/A', imageName: 'a.png' }, { uniqueName: '/Z', imageName: 'a.png' }]],
    outDir: out, fetchImpl, baseUrl: 'http://offline.invalid', process: sharpOnly,
  });
  assert.equal(calls, 0);
  assert.deepEqual(await readdir(out), []);
  assert.equal(rep.collisions.length, 1);
  await rm(out, { recursive: true });
});

const CLI = join(fileURLToPath(new URL('.', import.meta.url)), 'image-assets.mjs');
const cli = (args) =>
  new Promise((resolve) => execFile(process.execPath, [CLI, ...args], { timeout: 30_000 }, (err, stdout, stderr) => resolve({ code: err ? err.code : 0, stdout, stderr })));

test('CLI: snake_case, no sobrescribe, omite Sonar, reporta; sin descargas innecesarias', async (t) => {
  const dir = await mk();
  t.after(() => rm(dir, { recursive: true, force: true }));
  const out = join(dir, 'out');
  await mkdir(out);
  await writeFile(join(out, 'a.png'), 'previo');
  await writeFile(join(dir, 'm.json'), JSON.stringify({ Manifest: [
    { uniqueName: '/A', textureLocation: tex('a.png') },
    { uniqueName: '/S', textureLocation: tex('SonarAugment.jpg') },
  ] }));
  await writeFile(join(dir, 'd.json'), JSON.stringify([
    { unique_name: '/A', image_name: 'a.png' },
    { unique_name: '/S', image_name: 'SonarAugment.jpg' },
    { unique_name: '/N', image_name: 'n.png' },
  ]));
  let hits = 0;
  const server = http.createServer((req, res) => { hits++; res.statusCode = 500; res.end(); });
  t.after(() => closeServer(server));
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const r = await cli(['--manifest', join(dir, 'm.json'), '--dataset', join(dir, 'd.json'), '--out', out, '--base-url', `http://127.0.0.1:${server.address().port}`]);
  assert.equal(r.code, 0);
  assert.equal(r.stderr, '');
  const rep = JSON.parse(r.stdout);
  assert.deepEqual(rep.existing, [{ imageName: 'a.png' }]);
  assert.deepEqual(rep.written, []);
  assert.deepEqual(rep.skipped, [{ imageName: 'SonarAugment.jpg', reason: 'excluida' }]);
  assert.deepEqual(rep.missing.map((x) => x.uniqueName), ['/N']);
  assert.equal(hits, 0);
  assert.deepEqual((await readdir(out)).sort(), ['a.png']);
  assert.equal(await readFile(join(out, 'a.png'), 'utf8'), 'previo');
  await rm(dir, { recursive: true });
});

test('CLI: argumentos faltantes dan exit 2, stderr con uso y stdout vacío', async () => {
  const r = await cli(['--out', '/nonexistent-out']);
  assert.equal(r.code, 2);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /Faltan --manifest, --dataset y\/o --out/);
});

test('CLI: --help exit 0', async () => {
  const r = await cli(['--help']);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /^Uso: node build\/image-assets\.mjs/);
  assert.equal(r.stderr, '');
});

// Cadena real sharp/imagemin: sin skip. Si faltan los binarios nativos (jpegtran/pngquant) el fallo
// es visible a propósito; se ejecuta en Docker, donde sí están.
for (const [fmt, name] of [['jpeg', 'J.jpg'], ['png', 'P.png']]) {
  test(`CLI: cadena sharp/imagemin real contra HTTP local (${fmt})`, async (t) => {
    const dir = await mk();
    t.after(() => rm(dir, { recursive: true, force: true }));
    const out = join(dir, 'out');
    const img = await solid(16, 12, [90, 90, 90], fmt);
    await writeFile(join(dir, 'm.json'), JSON.stringify([{ uniqueName: '/J', textureLocation: tex(name) }]));
    await writeFile(join(dir, 'd.json'), JSON.stringify([{ unique_name: '/J', image_name: name }]));
    const server = http.createServer((req, res) => res.end(img));
    t.after(() => closeServer(server));
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    const r = await cli(['--manifest', join(dir, 'm.json'), '--dataset', join(dir, 'd.json'), '--out', out, '--base-url', `http://127.0.0.1:${server.address().port}/PublicExport`]);
    assert.equal(r.stderr, '');
    const rep = JSON.parse(r.stdout);
    assert.deepEqual(rep.failed, []);
    assert.equal(r.code, 0);
    assert.deepEqual(rep.written.map((w) => w.imageName), [name]);
    const a = await raw(img);
    const b = await raw(await readFile(join(out, name)));
    assert.equal(b.w, 16);
    assert.equal(b.h, 12);
    assert.deepEqual(b.data, a.data); // píxeles decodificados idénticos (S3)
    await rm(dir, { recursive: true });
  });
}
