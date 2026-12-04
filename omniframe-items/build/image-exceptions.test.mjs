// Pruebas offline de las excepciones locales explícitas (#100, T11; S4, S13, S17; contrato L42) por la CLI pública de build/image-assets.mjs.
// Portan las validaciones y pruebas de `--exceptions` del commit fd40fce (T4a) y las adaptan al orden y al registro nuevos. Servidores HTTP
// locales en 127.0.0.1 (DE y wiki); fixtures sintéticos; sin red externa. Usan sharp: corren en Docker. Uso: node --test build/image-exceptions.test.mjs
//
// CONTRATO que fijan estas pruebas (aún no implementado en esta rama):
//   --exceptions <json>  {"exceptions":[{imageName, file, sha256, provenance}]} (o un array).
//   · Validación previa a red y escritura (archivo legible, SHA-256, imagen decodificable, formato vs extensión, declaración válida y sin
//     duplicados, nombre conocido): cualquier fallo → exit 1, stdout vacío, stderr con el motivo, nada escrito, cero peticiones.
//     SonarAugment.jpg se excluye siempre (nunca se lee ni se copia; skipped + exceptionsExcluded).
//   · Orden: DE → caché DE → wiki (fresca o caché) → EXCEPCIÓN → copia previa. La excepción sólo se usa si ni DE ni wiki resolvieron el nombre
//     (collision o missing sin resolución wiki).
//   · «Wiki gana» (S17): excepción declarada + candidato wiki que resuelve → se entrega la wiki y la excepción va a
//     `exceptionsUnused[]` { imageName, reason: 'resuelto-por-wiki' }.
//   · «Ignorarla y reportarla» (S17): excepción para un nombre que resolvió DE → la corrida NO aborta; `exceptionsUnused[]` con
//     reason 'resuelto-por-de'.
//   · Registro entregado por excepción: en `written` con claves EXACTAS { imageName, origin: 'excepcion', identityAtCapture: 'declarada'
//     (nunca id-exacto), provenance, sha256 } (+ change { pixels: 'sin-previa'|'identicos'|'distintos'|… } sólo con --cache). El sha256 es sólo
//     integridad (hash de los bytes declarados, copiados sin re-codificar). Las excepciones NO se guardan en la caché.
//   · Excepción que gana a una copia previa (el candidato wiki falla): va en `written`, no en `fallback`; wikiCandidates.relation 'otro-archivo'.
//   · Destino existente en --out: se conserva (existing), sin written.
import { test as nodeTest } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdir, mkdtemp, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import sharp from 'sharp';

const test = (name, fn) => nodeTest(name, { timeout: 60_000 }, fn);
const closeServer = (server) => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); });
const CLI = join(fileURLToPath(new URL('.', import.meta.url)), 'image-assets.mjs');
const cli = (args) =>
  new Promise((resolve) => execFile(process.execPath, [CLI, ...args], { timeout: 30_000 }, (err, stdout, stderr) => resolve({ code: err ? err.code : 0, stdout, stderr })));
const sha = (b) => createHash('sha256').update(b).digest('hex');
const exists = (p) => readdir(p).then(() => true, () => false);
const tex = (name, h = '0') => `/Lotus/Icons/${name}!${h}`;

// PNG válido mínimo (RGB) hecho a mano: sin sharp, para fixtures sintéticos en memoria (portado de fd40fce).
const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};
const tinyPng = (w, h, rgb = [10, 20, 30]) => {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const row = Buffer.concat([Buffer.from([0]), Buffer.from(Array.from({ length: w }, () => rgb).flat())]);
  const data = deflateSync(Buffer.concat(Array.from({ length: h }, () => row)));
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', data), chunk('IEND', Buffer.alloc(0))]);
};
const raw = async (buf) => { const { data, info } = await sharp(buf).raw().toBuffer({ resolveWithObject: true }); return { data, w: info.width, h: info.height, ch: info.channels }; };
const solid = (rgb) => sharp({ create: { width: 8, height: 6, channels: 3, background: { r: rgb[0], g: rgb[1], b: rgb[2] } } }).png().toBuffer();
const firstPixel = async (buf) => { const { data } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return [data[0], data[1], data[2]]; };
const KEYS_EXC = ['identityAtCapture', 'imageName', 'origin', 'provenance', 'sha256'];

// Fixture (portado de fd40fce): Same.png colisiona, Falta.png no tiene entrada, A.png es inequívoca (DE), Sonar excluida.
async function excFixture(t, { declare, files = {}, preA = true }) {
  const dir = await mkdtemp(join(tmpdir(), 'img-exc-'));
  const out = join(dir, 'out');
  await mkdir(out);
  await writeFile(join(out, 'previo.txt'), 'previo');
  if (preA) await writeFile(join(out, 'A.png'), 'previo-a'); // la inequívoca ya existe: no hay descarga
  await writeFile(join(dir, 'm.json'), JSON.stringify([
    { uniqueName: '/A', textureLocation: tex('A.png') },
    { uniqueName: '/C1', textureLocation: tex('Same.png', '1') },
    { uniqueName: '/C2', textureLocation: tex('Same.png', '2') },
    { uniqueName: '/S', textureLocation: tex('SonarAugment.jpg') },
  ]));
  await writeFile(join(dir, 'd.json'), JSON.stringify([
    { unique_name: '/A', image_name: 'A.png' },
    { unique_name: '/C1', image_name: 'Same.png' },
    { unique_name: '/C2', image_name: 'Same.png' },
    { unique_name: '/N', image_name: 'Falta.png' },
    { unique_name: '/S', image_name: 'SonarAugment.jpg' },
  ]));
  for (const [n, b] of Object.entries(files)) await writeFile(join(dir, n), b);
  await writeFile(join(dir, 'e.json'), JSON.stringify(declare(dir)));
  let hits = 0;
  const server = http.createServer((req, res) => { hits++; res.statusCode = preA ? 500 : 200; res.end(preA ? undefined : tinyPng(2, 2)); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  t.after(async () => { await closeServer(server); await rm(dir, { recursive: true, force: true }); });
  const run = (extra = ['--exceptions', join(dir, 'e.json')]) =>
    cli(['--manifest', join(dir, 'm.json'), '--dataset', join(dir, 'd.json'), '--out', out, '--base-url', `http://127.0.0.1:${port}`, ...extra]);
  return { dir, out, run, hits: () => hits };
}

// ---------------------------------------- validación previa (portada de fd40fce) ----------------------------------------
test('CLI excepciones: copia bytes verificados para collision y missing; el registro entregado va en written con claves exactas y origen declarado', async (t) => {
  const same = tinyPng(2, 2);
  const falta = tinyPng(3, 3, [200, 1, 1]);
  const f = await excFixture(t, {
    files: { 'same.bin': same, 'falta.bin': falta },
    declare: (d) => ({ exceptions: [
      { imageName: 'Same.png', file: join(d, 'same.bin'), sha256: sha(same), provenance: 'clon local warframe-items@abc' },
      { imageName: 'Falta.png', file: join(d, 'falta.bin'), sha256: sha(falta).toUpperCase(), provenance: 'copia verificada por el ejecutor' },
    ] }),
  });
  const r = await f.run();
  assert.equal(r.code, 0);
  assert.equal(r.stderr, '');
  const rep = JSON.parse(r.stdout);
  const w = Object.fromEntries(rep.written.map((x) => [x.imageName, x]));
  assert.deepEqual(Object.keys(w).sort(), ['Falta.png', 'Same.png']);
  for (const [name, bytes, prov] of [['Same.png', same, 'clon local warframe-items@abc'], ['Falta.png', falta, 'copia verificada por el ejecutor']]) {
    assert.deepEqual(Object.keys(w[name]).sort(), KEYS_EXC, `claves exactas del registro de ${name}`);
    assert.equal(w[name].origin, 'excepcion');
    assert.equal(w[name].identityAtCapture, 'declarada'); // nunca id-exacto
    assert.equal(w[name].provenance, prov);
    assert.equal(w[name].sha256, sha(bytes)); // minúsculas, sólo integridad
    assert.deepEqual(await readFile(join(f.out, name)), bytes); // bytes verificados, sin re-codificar
    const a = await raw(bytes);
    const b = await raw(await readFile(join(f.out, name)));
    assert.deepEqual([b.w, b.h, b.ch], [a.w, a.h, a.ch]);
    assert.deepEqual(b.data, a.data);
  }
  assert.deepEqual((await readdir(f.out)).sort(), ['A.png', 'Falta.png', 'Same.png', 'previo.txt']);
  assert.ok(rep.skipped.some((s) => s.imageName === 'SonarAugment.jpg'));
  assert.deepEqual(rep.collisions.map((c) => c.imageName), ['Same.png']); // la colisión sigue reportada: sólo la declaración la resolvió
  assert.match(rep.exceptionsNotice, /integridad.*valor aportado por el ejecutor.*no.*autenticidad.*derechos/s);
  assert.deepEqual(rep.exceptionsUnused, []);
});

test('CLI excepciones: hash incorrecto falla visible y no escribe nada (ni lo inequívoco)', async (t) => {
  const same = tinyPng(2, 2);
  const f = await excFixture(t, {
    files: { 'same.bin': same },
    declare: (d) => ({ exceptions: [{ imageName: 'Same.png', file: join(d, 'same.bin'), sha256: sha(Buffer.from('otro')), provenance: 'p' }] }),
  });
  const r = await f.run();
  assert.equal(r.code, 1);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /Same\.png.*SHA-256/);
  assert.deepEqual(await readdir(f.out), ['A.png', 'previo.txt']);
  assert.equal(await readFile(join(f.out, 'previo.txt'), 'utf8'), 'previo');
  assert.equal(f.hits(), 0);
});

test('CLI excepciones: archivo ausente falla visible sin tocar la salida', async (t) => {
  const f = await excFixture(t, {
    declare: (d) => ({ exceptions: [{ imageName: 'Falta.png', file: join(d, 'no-existe.bin'), sha256: sha(Buffer.from('x')), provenance: 'p' }] }),
  });
  const r = await f.run();
  assert.equal(r.code, 1);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /Falta\.png.*no-existe\.bin/);
  assert.deepEqual(await readdir(f.out), ['A.png', 'previo.txt']);
  assert.equal(f.hits(), 0);
});

test('CLI excepciones: una excepción mala impide copiar también las buenas', async (t) => {
  const same = tinyPng(2, 2);
  const f = await excFixture(t, {
    files: { 'same.bin': same },
    declare: (d) => ({ exceptions: [
      { imageName: 'Same.png', file: join(d, 'same.bin'), sha256: sha(same), provenance: 'p' },
      { imageName: 'Falta.png', file: join(d, 'nada.bin'), sha256: sha(same), provenance: 'p' },
    ] }),
  });
  const r = await f.run();
  assert.equal(r.code, 1);
  assert.equal(r.stdout, '');
  assert.deepEqual(await readdir(f.out), ['A.png', 'previo.txt']);
});

test('CLI excepciones: un nombre desconocido (no está en los datasets) sigue abortando antes de red y escritura', async (t) => {
  const b = tinyPng(2, 2);
  const f = await excFixture(t, {
    files: { 'x.bin': b },
    declare: (d) => ({ exceptions: [{ imageName: 'Desconocida.png', file: join(d, 'x.bin'), sha256: sha(b), provenance: 'p' }] }),
  });
  const r = await f.run();
  assert.equal(r.code, 1);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /Desconocida\.png/);
  assert.deepEqual(await readdir(f.out), ['A.png', 'previo.txt']);
  assert.equal(f.hits(), 0);
});

test('S17 «Ignorarla y reportarla»: una excepción para un nombre que resolvió DE NO aborta; exceptionsUnused resuelto-por-de y las demás se aplican', async (t) => {
  const b = tinyPng(2, 2);
  const same = tinyPng(4, 4, [9, 9, 9]);
  const f = await excFixture(t, {
    preA: false,
    files: { 'a.bin': b, 'same.bin': same },
    declare: (d) => ({ exceptions: [
      { imageName: 'A.png', file: join(d, 'a.bin'), sha256: sha(b), provenance: 'sobre lo inequívoco' },
      { imageName: 'Same.png', file: join(d, 'same.bin'), sha256: sha(same), provenance: 'colisión' },
    ] }),
  });
  const r = await f.run();
  assert.equal(r.code, 0);
  assert.equal(r.stderr, '');
  const rep = JSON.parse(r.stdout);
  assert.deepEqual(rep.exceptionsUnused, [{ imageName: 'A.png', reason: 'resuelto-por-de' }]);
  assert.deepEqual(rep.written.map((x) => x.imageName).sort(), ['A.png', 'Same.png']);
  assert.notEqual(rep.written.find((x) => x.imageName === 'A.png').origin, 'excepcion');
  assert.equal(f.hits(), 1); // DE resolvió realmente, no sólo había un destino existente
  assert.deepEqual((await readdir(f.out)).sort(), ['A.png', 'Same.png', 'previo.txt']);
});

test('CLI excepciones: declaración inválida (sin procedencia, hash mal formado, duplicada, JSON roto) falla sin escribir', async (t) => {
  const b = tinyPng(2, 2);
  const bad = [
    (d) => ({ exceptions: [{ imageName: 'Same.png', file: join(d, 'x.bin'), sha256: sha(b) }] }),
    (d) => ({ exceptions: [{ imageName: 'Same.png', file: join(d, 'x.bin'), sha256: 'abc', provenance: 'p' }] }),
    (d) => ({ exceptions: [1, 2].map(() => ({ imageName: 'Same.png', file: join(d, 'x.bin'), sha256: sha(b), provenance: 'p' })) }),
    () => ({ nada: true }),
  ];
  for (const declare of bad) {
    const f = await excFixture(t, { files: { 'x.bin': b }, declare });
    const r = await f.run();
    assert.equal(r.code, 1);
    assert.equal(r.stdout, '');
    assert.notEqual(r.stderr, '');
    assert.deepEqual(await readdir(f.out), ['A.png', 'previo.txt']);
  }
  const f = await excFixture(t, { declare: () => ({}) });
  await writeFile(join(f.dir, 'e.json'), '{roto');
  const r = await f.run();
  assert.equal(r.code, 1);
  assert.equal(r.stdout, '');
  assert.deepEqual(await readdir(f.out), ['A.png', 'previo.txt']);
});

test('CLI excepciones: SonarAugment.jpg siempre excluida aunque se declare con archivo y hash válidos', async (t) => {
  const b = Buffer.from('sonar');
  const f = await excFixture(t, {
    files: { 's.bin': b },
    declare: (d) => ({ exceptions: [{ imageName: 'SonarAugment.jpg', file: join(d, 's.bin'), sha256: sha(b), provenance: 'p' }] }),
  });
  const r = await f.run();
  assert.equal(r.code, 0);
  const rep = JSON.parse(r.stdout);
  assert.ok(rep.skipped.some((s) => s.imageName === 'SonarAugment.jpg' && s.reason === 'excluida'));
  assert.deepEqual(rep.written, []);
  assert.deepEqual(await readdir(f.out), ['A.png', 'previo.txt']);
});

test('CLI excepciones: Sonar declarada se reporta como excluida aunque no esté en los datasets, sin leer el archivo', async (t) => {
  const f = await excFixture(t, {
    declare: (d) => ({ exceptions: [{ imageName: 'SonarAugment.jpg', file: join(d, 'no-se-lee.bin'), sha256: 'f'.repeat(64), provenance: 'p' }] }),
  });
  await writeFile(join(f.dir, 'd.json'), JSON.stringify([{ unique_name: '/A', image_name: 'A.png' }]));
  const r = await f.run();
  assert.equal(r.code, 0);
  assert.equal(r.stderr, '');
  const rep = JSON.parse(r.stdout);
  assert.deepEqual(rep.exceptionsExcluded, [{ imageName: 'SonarAugment.jpg', reason: 'excluida' }]);
  assert.ok(rep.skipped.some((s) => s.imageName === 'SonarAugment.jpg' && s.reason === 'excluida'));
  assert.equal(rep.skipped.filter((s) => s.imageName === 'SonarAugment.jpg').length, 1);
  assert.deepEqual(rep.written, []);
  assert.deepEqual(await readdir(f.out), ['A.png', 'previo.txt']);
});

test('CLI excepciones: destino existente se conserva (no sobrescribe) y se informa en existing, sin registro written', async (t) => {
  const same = tinyPng(2, 2);
  const f = await excFixture(t, {
    files: { 'same.bin': same },
    declare: (d) => ({ exceptions: [{ imageName: 'Same.png', file: join(d, 'same.bin'), sha256: sha(same), provenance: 'p' }] }),
  });
  await writeFile(join(f.out, 'Same.png'), 'previo-same');
  const r = await f.run();
  assert.equal(r.code, 0);
  const rep = JSON.parse(r.stdout);
  assert.ok(rep.existing.some((e) => e.imageName === 'Same.png'));
  assert.deepEqual(rep.written, []);
  assert.equal(await readFile(join(f.out, 'Same.png'), 'utf8'), 'previo-same');
});

test('CLI excepciones: sin la opción la colisión sigue sin resolverse y el reporte no cambia de forma', async (t) => {
  const f = await excFixture(t, { declare: () => ({}) });
  const r = await f.run([]);
  assert.equal(r.code, 0);
  const rep = JSON.parse(r.stdout);
  for (const k of ['exceptionsUnused', 'exceptionsNotice', 'exceptionsExcluded']) assert.equal(k in rep, false, k);
  assert.deepEqual(rep.collisions.map((c) => c.imageName), ['Same.png']);
  assert.deepEqual(rep.missing.map((m) => m.uniqueName), ['/N']);
  assert.deepEqual(rep.written, []);
  assert.deepEqual(rep.existing, [{ imageName: 'A.png' }]);
  assert.equal(f.hits(), 0);
  assert.deepEqual(await readdir(f.out), ['A.png', 'previo.txt']);
});

test('CLI excepciones: --exceptions sin valor da exit 2 y uso en stderr', async () => {
  const r = await cli(['--manifest', 'a', '--dataset', 'b', '--out', 'c', '--exceptions']);
  assert.equal(r.code, 2);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /Argumento no válido: --exceptions/);
});

test('CLI excepciones: --help documenta --exceptions, que SHA-256 no prueba autenticidad ni derechos, el orden y exceptionsUnused', async () => {
  const r = await cli(['--help']);
  assert.match(r.stdout, /--exceptions/);
  for (const re of [/SHA-256/, /integridad/, /autenticidad/, /derechos/, /decodificable/, /exceptionsUnused/, /resuelto-por-wiki/, /resuelto-por-de/, /declarada/]) assert.match(r.stdout, re);
});

// Un hash correcto sólo prueba integridad contra el valor del ejecutor: el contenido debe además ser una imagen válida (portado de fd40fce).
const rejectCases = [
  ['bytes que no son imagen', 'Same.png', () => Buffer.from('esto no es una imagen'), /Same\.png.*imagen decodificable/],
  ['PNG truncado', 'Same.png', () => tinyPng(4, 4).subarray(0, 40), /Same\.png.*imagen decodificable/],
  ['PNG con dimensión cero', 'Same.png', () => tinyPng(0, 3), /Same\.png.*imagen decodificable|Same\.png.*dimensiones/],
  ['formato incompatible con el basename (PNG como .jpg)', 'Falta.jpg', () => tinyPng(2, 2), /Falta\.jpg.*formato png.*no es compatible/],
];
for (const [titulo, name, make, re] of rejectCases) {
  test(`CLI excepciones: ${titulo} con hash correcto se rechaza antes de escribir o usar red`, async (t) => {
    const b = make();
    const f = await excFixture(t, {
      files: { 'x.bin': b },
      declare: (d) => ({ exceptions: [{ imageName: name, file: join(d, 'x.bin'), sha256: sha(b), provenance: 'p' }] }),
    });
    if (name === 'Falta.jpg') await writeFile(join(f.dir, 'd.json'), JSON.stringify([{ unique_name: '/N', image_name: 'Falta.jpg' }]));
    const r = await f.run();
    assert.equal(r.code, 1);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, re);
    assert.deepEqual(await readdir(f.out), ['A.png', 'previo.txt']);
    assert.equal(await readFile(join(f.out, 'previo.txt'), 'utf8'), 'previo');
    assert.equal(await readFile(join(f.out, 'A.png'), 'utf8'), 'previo-a');
    assert.equal(f.hits(), 0);
  });
}

test('CLI excepciones: una imagen inválida entre varias válidas impide copiar las válidas', async (t) => {
  const good = tinyPng(2, 2);
  const bad = Buffer.from('no imagen');
  const f = await excFixture(t, {
    files: { 'g.bin': good, 'b.bin': bad },
    declare: (d) => ({ exceptions: [
      { imageName: 'Same.png', file: join(d, 'g.bin'), sha256: sha(good), provenance: 'p' },
      { imageName: 'Falta.png', file: join(d, 'b.bin'), sha256: sha(bad), provenance: 'p' },
    ] }),
  });
  const r = await f.run();
  assert.equal(r.code, 1);
  assert.equal(r.stdout, '');
  assert.deepEqual(await readdir(f.out), ['A.png', 'previo.txt']);
});

// Entrada inválida (no es de excepciones): conserva el error original de la CLI, con o sin --exceptions (portado de fd40fce).
test('CLI excepciones: manifest inválido con --exceptions no se atribuye a las excepciones ni afirma "no se escribió"', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'img-exc-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, 'm.json'), JSON.stringify({ Manifest: null }));
  await writeFile(join(dir, 'd.json'), '[]');
  await writeFile(join(dir, 'e.json'), JSON.stringify({ exceptions: [] }));
  const r = await cli(['--manifest', join(dir, 'm.json'), '--dataset', join(dir, 'd.json'), '--out', join(dir, 'out'), '--exceptions', join(dir, 'e.json')]);
  assert.equal(r.code, 1);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /^TypeError: manifest is not iterable/);
  assert.doesNotMatch(r.stderr, /Excepciones rechazadas|no se escribió/);
});

test('CLI excepciones: error de salida (mkdir) con --exceptions válidas no se atribuye a las excepciones', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'img-exc-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await writeFile(join(dir, 'm.json'), '[]');
  await writeFile(join(dir, 'd.json'), '[]');
  await writeFile(join(dir, 'e.json'), JSON.stringify({ exceptions: [] }));
  await writeFile(join(dir, 'archivo'), 'x'); // outDir bajo un archivo: mkdir falla
  const r = await cli(['--manifest', join(dir, 'm.json'), '--dataset', join(dir, 'd.json'), '--out', join(dir, 'archivo', 'out'), '--exceptions', join(dir, 'e.json')]);
  assert.equal(r.code, 1);
  assert.equal(r.stdout, '');
  assert.doesNotMatch(r.stderr, /Excepciones rechazadas|no se escribió/);
  assert.match(r.stderr, /ENOTDIR|EEXIST/);
});

test('CLI excepciones: la verificación falla antes de la red aun con una inequívoca pendiente y el servidor responde 200', async (t) => {
  const same = tinyPng(2, 2);
  const f = await excFixture(t, {
    preA: false,
    files: { 'same.bin': same },
    declare: (d) => ({ exceptions: [{ imageName: 'Same.png', file: join(d, 'same.bin'), sha256: sha(Buffer.from('otro')), provenance: 'p' }] }),
  });
  const r = await f.run();
  assert.equal(r.code, 1);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /Same\.png.*SHA-256/);
  assert.equal(f.hits(), 0);
  assert.deepEqual(await readdir(f.out), ['previo.txt']); // A.png no se descargó
});

// ---------------------------------------- contrato nuevo (L42): wiki, caché, orden ----------------------------------------
// Mundo mínimo: un ítem /N → Falta.png sin entrada DE; wiki con Alpha_Icon.png (azul); se puede hacer fallar la descarga.
async function wikiWorld(t) {
  const dir = await mkdtemp(join(tmpdir(), 'img-exc-w-'));
  const w = { dir, cache: join(dir, 'cache'), files: new Map([['Alpha_Icon.png', await solid([30, 30, 200])]]), fail: new Set(), imgHits: 0 };
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/w/api.php') {
      const title = u.searchParams.get('titles') ?? '';
      const file = title.replace(/^File:/, '');
      res.end(JSON.stringify({ query: { pages: { 1: w.files.has(file) ? { title, imageinfo: [{ url: `http://127.0.0.1:${w.port}/img/${file}` }] } : { title, missing: '' } } } }));
    } else if (u.pathname.startsWith('/img/')) {
      w.imgHits++;
      const file = decodeURIComponent(u.pathname.slice(5));
      res.statusCode = w.fail.has(file) ? 500 : w.files.has(file) ? 200 : 404;
      res.end(res.statusCode === 200 ? w.files.get(file) : 'no');
    } else { res.statusCode = 404; res.end('no'); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  w.port = server.address().port;
  t.after(async () => { await closeServer(server); await rm(dir, { recursive: true, force: true }); });
  await writeFile(join(dir, 'm.json'), '[]');
  await writeFile(join(dir, 'd.json'), JSON.stringify([{ unique_name: '/N', name: 'Falta', image_name: 'Falta.png' }]));
  await writeFile(join(dir, 'w.json'), JSON.stringify([{ uniqueName: '/N', name: 'Falta', icon: 'Alpha_Icon.png' }]));
  // Declara excepciones: [{imageName, bytes, provenance}] → e.json + archivos.
  w.declare = async (list) => {
    const arr = [];
    for (const [i, x] of list.entries()) { const f = join(dir, `exc${i}.bin`); await writeFile(f, x.bytes); arr.push({ imageName: x.imageName, file: f, sha256: sha(x.bytes), provenance: x.provenance }); }
    await writeFile(join(dir, 'e.json'), JSON.stringify({ exceptions: arr }));
  };
  w.run = async (out, { wiki = true, exceptions = true, cache = false, wikiData } = {}) => {
    const args = ['--manifest', join(dir, 'm.json'), '--dataset', join(dir, 'd.json'), '--out', join(dir, out), '--base-url', `http://127.0.0.1:${w.port}/de`];
    if (wiki) args.push('--wiki-data', wikiData ?? join(dir, 'w.json'), '--wiki-api', `http://127.0.0.1:${w.port}/w/api.php`);
    if (exceptions) args.push('--exceptions', join(dir, 'e.json'));
    if (cache) args.push('--cache', w.cache);
    const r = await cli(args);
    return { ...r, rep: r.stdout ? JSON.parse(r.stdout) : null, outDir: join(dir, out) };
  };
  return w;
}
const EXC_GREEN = () => solid([10, 200, 10]);

test('S17 «Wiki gana»: excepción declarada y candidato wiki que resuelve → se entrega la wiki y la excepción va a exceptionsUnused resuelto-por-wiki', async (t) => {
  const w = await wikiWorld(t);
  const exc = await EXC_GREEN();
  await w.declare([{ imageName: 'Falta.png', bytes: exc, provenance: 'declarada por el ejecutor' }]);
  const r = await w.run('o1');
  assert.equal(r.code, 0);
  assert.deepEqual(r.rep.exceptionsUnused, [{ imageName: 'Falta.png', reason: 'resuelto-por-wiki' }]);
  assert.equal(r.rep.written.length, 1);
  assert.equal(r.rep.written[0].origin, 'wiki'); // no es una excepción
  assert.notEqual(r.rep.written[0].identityAtCapture, 'declarada');
  const px = await firstPixel(await readFile(join(r.outDir, 'Falta.png')));
  assert.ok(px[2] > px[1], 'el archivo entregado es el de la wiki (azul), no la excepción (verde)');
});

test('excepción usada cuando la wiki no tiene candidato (sin-candidato): written con origen excepcion y wikiCandidates relation sin-candidato', async (t) => {
  const w = await wikiWorld(t);
  await writeFile(join(w.dir, 'sin.json'), '[]');
  const exc = await EXC_GREEN();
  await w.declare([{ imageName: 'Falta.png', bytes: exc, provenance: 'p' }]);
  const r = await w.run('o1', { wikiData: join(w.dir, 'sin.json') });
  assert.equal(r.code, 0);
  assert.deepEqual(r.rep.exceptionsUnused, []);
  assert.deepEqual(r.rep.written.map((x) => [x.imageName, x.origin, x.identityAtCapture]), [['Falta.png', 'excepcion', 'declarada']]);
  assert.deepEqual(r.rep.wikiCandidates.map((c) => [c.imageName, c.outcome, c.relation, c.candidateTitle]), [['Falta.png', 'sin-candidato', 'sin-candidato', null]]);
  assert.deepEqual(await readFile(join(r.outDir, 'Falta.png')), exc);
});

test('excepción usada cuando el candidato wiki existe pero su descarga FALLA (sin copia previa): written excepcion y relation otro-archivo', async (t) => {
  const w = await wikiWorld(t);
  w.fail.add('Alpha_Icon.png');
  const exc = await EXC_GREEN();
  await w.declare([{ imageName: 'Falta.png', bytes: exc, provenance: 'p' }]);
  const r = await w.run('o1');
  assert.equal(r.code, 0);
  assert.deepEqual(r.rep.written.map((x) => [x.imageName, x.origin]), [['Falta.png', 'excepcion']]);
  assert.deepEqual(r.rep.wikiCandidates.map((c) => [c.outcome, c.relation]), [['descarga-fallida', 'otro-archivo']]); // el candidato no es el archivo entregado
  assert.deepEqual(r.rep.exceptionsUnused, []);
});

test('excepción sin --wiki-data para un missing: written con claves exactas (sin change sin --cache) y sin tocar nada más', async (t) => {
  const w = await wikiWorld(t);
  const exc = await EXC_GREEN();
  await w.declare([{ imageName: 'Falta.png', bytes: exc, provenance: 'procedencia X' }]);
  const r = await w.run('o1', { wiki: false });
  assert.equal(r.code, 0);
  assert.equal(r.rep.written.length, 1);
  assert.deepEqual(Object.keys(r.rep.written[0]).sort(), KEYS_EXC);
  assert.equal(r.rep.written[0].provenance, 'procedencia X');
  assert.ok(!('wikiCandidates' in r.rep));
});

test('con --cache el registro de la excepción añade change (claves exactas) y la excepción NO se guarda en la caché (no se crea índice)', async (t) => {
  const w = await wikiWorld(t);
  const exc = await EXC_GREEN();
  await w.declare([{ imageName: 'Falta.png', bytes: exc, provenance: 'p' }]);
  const r = await w.run('o1', { wiki: false, cache: true });
  assert.equal(r.code, 0);
  assert.deepEqual(Object.keys(r.rep.written[0]).sort(), [...KEYS_EXC, 'change'].sort());
  assert.equal(r.rep.written[0].change.pixels, 'sin-previa');
  assert.equal(r.rep.written[0].identityAtCapture, 'declarada');
  const entries = await readdir(w.cache).catch(() => []);
  assert.ok(!entries.includes('index.json'), 'la excepción no crea entrada de caché');
  assert.ok(!entries.includes('blobs'), 'ni blobs');
});

test('la excepción gana a la copia previa (wiki falla) y se compara contra ella: change.pixels distintos / identicos; el índice de la caché no cambia', async (t) => {
  const w = await wikiWorld(t);
  const r1 = await w.run('o1', { exceptions: false, cache: true }); // v1: la wiki entrega la copia previa (azul) y la guarda en caché
  assert.equal(r1.rep.written[0].origin, 'wiki');
  const index = await readFile(join(w.cache, 'index.json'), 'utf8');
  // Otro título fuerza una consulta wiki: el título anterior sería un acierto de caché sin red.
  w.files.set('Beta_Icon.png', await solid([200, 30, 30]));
  w.fail.add('Beta_Icon.png');
  await writeFile(join(w.dir, 'w.json'), JSON.stringify([{ uniqueName: '/N', name: 'Falta', icon: 'Beta_Icon.png' }]));
  // Excepción con píxeles DISTINTOS de la copia previa.
  await w.declare([{ imageName: 'Falta.png', bytes: await EXC_GREEN(), provenance: 'verde' }]);
  const r2 = await w.run('o2', { cache: true });
  assert.equal(r2.code, 0);
  assert.deepEqual(r2.rep.fallback, [], 'la excepción va antes que la copia previa');
  assert.deepEqual(r2.rep.written.map((x) => [x.imageName, x.origin, x.identityAtCapture]), [['Falta.png', 'excepcion', 'declarada']]);
  assert.equal(r2.rep.written[0].change.pixels, 'distintos');
  assert.deepEqual(r2.rep.wikiCandidates.map((c) => [c.outcome, c.relation]), [['descarga-fallida', 'otro-archivo']]);
  assert.equal(await readFile(join(w.cache, 'index.json'), 'utf8'), index, 'las excepciones no tocan la caché');
  // Excepción con los MISMOS píxeles que la copia previa en otro contenedor (bytes distintos) → identicos, nunca distintos.
  const mismos = await sharp(await solid([30, 30, 200])).png({ compressionLevel: 0 }).withMetadata({ density: 300 }).toBuffer();
  await w.declare([{ imageName: 'Falta.png', bytes: mismos, provenance: 'azul' }]);
  const r3 = await w.run('o3', { cache: true });
  assert.equal(r3.rep.written[0].change.pixels, 'identicos');
  assert.equal(await readFile(join(w.cache, 'index.json'), 'utf8'), index);
  // Sin la excepción la copia previa sigue ahí (la excepción no la reemplazó).
  const r4 = await w.run('o4', { exceptions: false, cache: true });
  assert.equal(r4.rep.fallback.length, 1);
  assert.equal(r4.rep.fallback[0].wikiTitle, 'File:Alpha_Icon.png');
});

// Un destino existente no identifica su fuente: no atribuirlo a DE ni a la wiki (S17).
test('destino existente con entrada DE y excepción: se conserva y se reporta destino-existente, sin atribuir origen', async (t) => {
  const b = tinyPng(2, 2);
  const f = await excFixture(t, {
    files: { 'x.bin': b },
    declare: (d) => [{ imageName: 'A.png', file: join(d, 'x.bin'), sha256: sha(b), provenance: 'declarada' }],
  });
  const before = await readFile(join(f.out, 'A.png'));
  const r = await f.run();
  assert.equal(r.code, 0);
  assert.equal(r.stderr, '');
  const rep = JSON.parse(r.stdout);
  assert.equal(r.stdout, JSON.stringify(rep, null, 2) + '\n');
  assert.deepEqual(rep.exceptionsUnused, [{ imageName: 'A.png', reason: 'destino-existente' }]);
  assert.deepEqual(rep.existing.filter((x) => x.imageName === 'A.png'), [{ imageName: 'A.png' }]);
  assert.ok(!rep.written.some((x) => x.imageName === 'A.png'));
  assert.equal(f.hits(), 0);
  assert.deepEqual(await readFile(join(f.out, 'A.png')), before);
});

test('destino existente en wikiOnly y excepción: se conserva y se reporta destino-existente, sin atribuir origen', async (t) => {
  const w = await wikiWorld(t);
  const exc = await EXC_GREEN();
  await w.declare([{ imageName: 'Falta.png', bytes: exc, provenance: 'declarada' }]);
  await mkdir(join(w.dir, 'o-existing'));
  const before = Buffer.from('contenido anterior de origen desconocido');
  await writeFile(join(w.dir, 'o-existing', 'Falta.png'), before);
  const r = await w.run('o-existing');
  assert.equal(r.code, 0);
  assert.equal(r.stderr, '');
  assert.equal(r.stdout, JSON.stringify(r.rep, null, 2) + '\n');
  assert.deepEqual(r.rep.exceptionsUnused, [{ imageName: 'Falta.png', reason: 'destino-existente' }]);
  assert.deepEqual(r.rep.existing.filter((x) => x.imageName === 'Falta.png'), [{ imageName: 'Falta.png' }]);
  assert.ok(!r.rep.written.some((x) => x.imageName === 'Falta.png'));
  assert.deepEqual(r.rep.wikiCandidates, []);
  assert.equal(w.imgHits, 0);
  assert.deepEqual(await readFile(join(r.outDir, 'Falta.png')), before);
});
