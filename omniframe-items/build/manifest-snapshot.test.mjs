// Pruebas offline del snapshot del manifest DE (#100, T8; S15) — módulo build/manifest-snapshot.mjs, función exportada
// `writeManifestSnapshot` y CLI. Servidor HTTP local en 127.0.0.1 que sirve index_en.txt.lzma y Manifest/ExportManifest.json!<hash>;
// sin red externa. Uso: node --test build/manifest-snapshot.test.mjs
//
// CONTRATO que fijan estas pruebas (módulo aún inexistente):
//   writeManifestSnapshot({ manifest, manifestHash, sourceUrl, outFile }) → reporte
//     { status: 'updated' | 'unchanged', entries, added, removed, changed, manifestHash }
//   Archivo: línea 1 = {"manifestHash":"!00_…","source":"<url>","entries":N}; luego una línea por entrada
//     {"uniqueName":"…","textureLocation":"…"} ordenada por uniqueName (comparación por unidades de código; empate por textureLocation);
//     LF, newline final, nada no determinista (sin fecha). Se descartan los demás campos del manifest.
//   Mismo manifest en otro orden → archivo byte-idéntico. Si el contenido no cambia, no se reescribe (mtime e inode intactos) → 'unchanged'.
//   Si cambia: escritura atómica (sin temporales residuales) → 'updated' con added / removed / changed (textureLocation distinto, mismo uniqueName).
//   Entradas inválidas (sin uniqueName o textureLocation string; uniqueName duplicado con textureLocation distinto; manifest que no es array)
//   → rechaza con error y el archivo previo queda intacto (si no había, no se crea nada).
//   CLI: node build/manifest-snapshot.mjs --out <archivo> [--index-url <url>] [--base-url <url>]
//     Obtiene index_en.txt.lzma (--index-url), localiza la línea ExportManifest.json!…, descarga <base-url>/Manifest/ExportManifest.json!…
//     (forma { "Manifest": [...] }), escribe el snapshot e imprime el reporte JSON en stdout. Por defecto --out es
//     omniframe-items/sources/de-export-manifest.json. Errores → exit ≠ 0 y archivo previo intacto.
import { test as nodeTest } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdir, mkdtemp, readdir, readFile, stat, utimes, writeFile, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import lzma from 'lzma';

const test = (name, fn) => nodeTest(name, { timeout: 60_000 }, fn);
const closeServer = (server) => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); });
const CLI = join(fileURLToPath(new URL('.', import.meta.url)), 'manifest-snapshot.mjs');
const cli = (args) =>
  new Promise((resolve) => execFile(process.execPath, [CLI, ...args], { timeout: 30_000 }, (err, stdout, stderr) => resolve({ code: err ? err.code : 0, stdout, stderr })));
// Import dinámico: cada prueba falla por separado mientras el módulo no exista.
const mod = () => import('./manifest-snapshot.mjs');
const lz = (text) => new Promise((res, rej) => lzma.compress(text, 1, (r, e) => (e ? rej(e) : res(Buffer.from(r.map((b) => b & 0xff))))));

const E = (uniqueName, textureLocation, extra = {}) => ({ uniqueName, textureLocation, ...extra });
const HASH = '!00_y10Y6QId+-io-dCB3GMEmg';
const SRC = 'https://content.warframe.com/PublicExport/Manifest/ExportManifest.json!00_y10Y6QId+-io-dCB3GMEmg';
const BASE = [E('/Lotus/b', '/Lotus/Icons/B.png!00_b', { fileTime: 1 }), E('/Lotus/a', '/Lotus/Icons/A.png!00_a'), E('/Lotus/C', '/Lotus/Icons/C.png!00_c')];
const line = (o) => JSON.stringify(o);

async function tmp(t) {
  const dir = await mkdtemp(join(tmpdir(), 'manifest-snap-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}
const write = async (dir, manifest, over = {}) => {
  const { writeManifestSnapshot } = await mod();
  return writeManifestSnapshot({ manifest, manifestHash: HASH, sourceUrl: SRC, outFile: join(dir, 'sources', 'de-export-manifest.json'), ...over });
};
const FILE = (dir) => join(dir, 'sources', 'de-export-manifest.json');

test('formato: cabecera + una entrada por línea ordenada por código de unidad (mayúsculas antes que minúsculas), LF y newline final', async (t) => {
  const dir = await tmp(t);
  const rep = await write(dir, BASE);
  const expected = [
    line({ manifestHash: HASH, source: SRC, entries: 3 }),
    line({ uniqueName: '/Lotus/C', textureLocation: '/Lotus/Icons/C.png!00_c' }), // 'C' (0x43) < 'a' (0x61): no es orden de locale
    line({ uniqueName: '/Lotus/a', textureLocation: '/Lotus/Icons/A.png!00_a' }),
    line({ uniqueName: '/Lotus/b', textureLocation: '/Lotus/Icons/B.png!00_b' }), // sin fileTime ni otros campos
  ].join('\n') + '\n';
  assert.equal(await readFile(FILE(dir), 'utf8'), expected);
  assert.ok(!expected.includes('\r'));
  assert.equal(rep.status, 'updated');
  assert.equal(rep.entries, 3);
  assert.equal(rep.manifestHash, HASH);
  assert.deepEqual([rep.added, rep.removed, rep.changed], [3, 0, 0]); // primera escritura
});

test('el orden es por unidades de código, no por locale: "Z" < "_" < "a" y "é" al final', async (t) => {
  const dir = await tmp(t);
  await write(dir, [E('é', 'e'), E('a', 'a'), E('_', 'u'), E('Z', 'z'), E('B', 'b')]);
  const names = (await readFile(FILE(dir), 'utf8')).trim().split('\n').slice(1).map((l) => JSON.parse(l).uniqueName);
  assert.deepEqual(names, ['B', 'Z', '_', 'a', 'é']);
});

test('determinismo: el mismo manifest en otro orden da un archivo byte-idéntico y sin nada no determinista (fechas)', async (t) => {
  const dir = await tmp(t);
  await write(dir, BASE);
  const a = await readFile(FILE(dir));
  const dir2 = await tmp(t);
  await write(dir2, [...BASE].reverse());
  const b = await readFile(FILE(dir2));
  assert.deepEqual(a, b);
  assert.doesNotMatch(a.toString('utf8'), /\d{4}-\d{2}-\d{2}|T\d{2}:\d{2}/); // sin fecha
});

test('si el contenido no cambia no se reescribe: mtime e inode intactos y status unchanged', async (t) => {
  const dir = await tmp(t);
  await write(dir, BASE);
  const old = new Date('2020-01-01T00:00:00Z');
  await utimes(FILE(dir), old, old);
  const before = await stat(FILE(dir));
  const rep = await write(dir, [BASE[2], BASE[0], BASE[1]]); // mismo contenido, otro orden
  const after = await stat(FILE(dir));
  assert.equal(rep.status, 'unchanged');
  assert.deepEqual([rep.added, rep.removed, rep.changed], [0, 0, 0]);
  assert.equal(rep.entries, 3);
  assert.equal(after.mtimeMs, before.mtimeMs);
  assert.equal(after.ino, before.ino);
  assert.equal(after.mtimeMs, old.getTime());
});

test('si cambia: updated con added/removed/changed, escritura atómica (sin temporales) y cabecera coherente', async (t) => {
  const dir = await tmp(t);
  await write(dir, BASE);
  const next = [
    E('/Lotus/a', '/Lotus/Icons/A.png!00_a2'), // changed (otro textureLocation)
    E('/Lotus/C', '/Lotus/Icons/C.png!00_c'), // igual
    // /Lotus/b removed
    E('/Lotus/d', '/Lotus/Icons/D.png!00_d'), // added
    E('/Lotus/e', '/Lotus/Icons/E.png!00_e'), // added
  ];
  const rep = await write(dir, next, { manifestHash: '!00_otro', sourceUrl: 'https://x.invalid/Manifest/ExportManifest.json!00_otro' });
  assert.equal(rep.status, 'updated');
  assert.deepEqual([rep.added, rep.removed, rep.changed, rep.entries], [2, 1, 1, 4]);
  const lines = (await readFile(FILE(dir), 'utf8')).trimEnd().split('\n');
  assert.deepEqual(JSON.parse(lines[0]), { manifestHash: '!00_otro', source: 'https://x.invalid/Manifest/ExportManifest.json!00_otro', entries: 4 });
  assert.equal(lines.length, 5);
  assert.deepEqual(await readdir(join(dir, 'sources')), ['de-export-manifest.json']); // sin temporales residuales
});

test('mismas entradas con otro hash/origen: el contenido cambia (cabecera) → updated con 0/0/0 y se reescribe', async (t) => {
  const dir = await tmp(t);
  await write(dir, BASE);
  const rep = await write(dir, BASE, { manifestHash: '!00_nuevo' });
  assert.equal(rep.status, 'updated');
  assert.deepEqual([rep.added, rep.removed, rep.changed], [0, 0, 0]);
  assert.equal(JSON.parse((await readFile(FILE(dir), 'utf8')).split('\n')[0]).manifestHash, '!00_nuevo');
});

test('crea el directorio destino si no existe y no deja nada más', async (t) => {
  const dir = await tmp(t);
  const out = join(dir, 'a', 'b', 'snap.json');
  const rep = await write(dir, BASE, { outFile: out });
  assert.equal(rep.status, 'updated');
  assert.deepEqual(await readdir(join(dir, 'a', 'b')), ['snap.json']);
});

for (const [nombre, manifest, re] of [
  ['entrada sin uniqueName', [E('/ok', '/t'), { textureLocation: '/t2' }], /uniqueName/],
  ['uniqueName que no es string', [{ uniqueName: 5, textureLocation: '/t' }], /uniqueName/],
  ['entrada sin textureLocation', [E('/ok', '/t'), { uniqueName: '/x' }], /textureLocation/],
  ['textureLocation que no es string', [{ uniqueName: '/x', textureLocation: null }], /textureLocation/],
  ['uniqueName duplicado con textureLocation distinto', [E('/dup', '/t1'), E('/dup', '/t2')], /duplicad/i],
  ['manifest que no es un array', { Manifest: [] }, /array/i],
  ['entrada que no es un objeto', [E('/ok', '/t'), 'texto'], /entrada/i],
]) {
  test(`entrada inválida (${nombre}): rechaza y el archivo previo queda intacto`, async (t) => {
    const dir = await tmp(t);
    await write(dir, BASE);
    const before = await readFile(FILE(dir));
    const ino = (await stat(FILE(dir))).ino;
    await assert.rejects(write(dir, manifest), re);
    assert.deepEqual(await readFile(FILE(dir)), before);
    assert.equal((await stat(FILE(dir))).ino, ino);
    assert.deepEqual(await readdir(join(dir, 'sources')), ['de-export-manifest.json']);
  });
}

test('entrada inválida sin archivo previo: rechaza y no se crea nada', async (t) => {
  const dir = await tmp(t);
  await assert.rejects(write(dir, [{ textureLocation: '/t' }]), /uniqueName/);
  assert.deepEqual(await readdir(dir), []);
});

test('un uniqueName repetido con el MISMO textureLocation no es un error', async (t) => {
  const dir = await tmp(t);
  const rep = await write(dir, [E('/dup', '/t'), E('/dup', '/t'), E('/z', '/z')]);
  assert.equal(rep.status, 'updated');
  const lines = (await readFile(FILE(dir), 'utf8')).trimEnd().split('\n');
  assert.equal(JSON.parse(lines[0]).entries, lines.length - 1); // la cabecera cuenta exactamente las líneas de entrada
});

// ------------------------------- CLI -------------------------------
async function server(t) {
  const s = { requests: [], manifest: BASE, hash: '00_y10Y6QId+-io-dCB3GMEmg', manifestStatus: 200, indexLines: null };
  s.http = http.createServer(async (req, res) => {
    s.requests.push(req.url);
    if (req.url === '/PublicExport/index_en.txt.lzma') {
      const lines = s.indexLines ?? ['ExportCustoms_en.json!00_aaa', `ExportManifest.json!${s.hash}`, 'ExportWarframes_en.json!00_bbb'];
      res.end(await lz(lines.join('\r\n')));
    } else if (req.url === `/PublicExport/Manifest/ExportManifest.json!${s.hash}`) {
      res.statusCode = s.manifestStatus;
      res.end(s.manifestStatus === 200 ? (s.rawManifest ?? JSON.stringify({ Manifest: s.manifest })) : 'no');
    } else { res.statusCode = 404; res.end('no'); }
  });
  await new Promise((r) => s.http.listen(0, '127.0.0.1', r));
  s.port = server_port(s.http);
  t.after(() => closeServer(s.http));
  s.args = (out) => ['--out', out, '--index-url', `http://127.0.0.1:${s.port}/PublicExport/index_en.txt.lzma`, '--base-url', `http://127.0.0.1:${s.port}/PublicExport`];
  return s;
}
const server_port = (srv) => srv.address().port; // se lee con el servidor abierto

test('CLI: descarga index_en.txt.lzma, localiza ExportManifest.json!…, descarga el manifest y escribe el snapshot ordenado', async (t) => {
  const dir = await tmp(t);
  const s = await server(t);
  const out = join(dir, 'sources', 'snap.json');
  const r = await cli(s.args(out));
  assert.equal(r.code, 0);
  assert.equal(r.stderr, '');
  const rep = JSON.parse(r.stdout);
  assert.equal(rep.status, 'updated');
  assert.deepEqual([rep.entries, rep.added, rep.removed, rep.changed], [3, 3, 0, 0]);
  assert.equal(rep.manifestHash, `!${s.hash}`);
  assert.deepEqual(s.requests, ['/PublicExport/index_en.txt.lzma', `/PublicExport/Manifest/ExportManifest.json!${s.hash}`]);
  const lines = (await readFile(out, 'utf8')).split('\n');
  assert.deepEqual(JSON.parse(lines[0]), { manifestHash: `!${s.hash}`, source: `http://127.0.0.1:${s.port}/PublicExport/Manifest/ExportManifest.json!${s.hash}`, entries: 3 });
  assert.deepEqual(lines.slice(1, 4).map((l) => JSON.parse(l).uniqueName), ['/Lotus/C', '/Lotus/a', '/Lotus/b']);
  assert.equal(lines[4], '');
});

test('CLI: segunda ejecución con el mismo manifest (otro orden) → unchanged y el archivo no se toca', async (t) => {
  const dir = await tmp(t);
  const s = await server(t);
  const out = join(dir, 'snap.json');
  await cli(s.args(out));
  const old = new Date('2020-01-01T00:00:00Z');
  await utimes(out, old, old);
  const before = await stat(out);
  s.manifest = [...BASE].reverse();
  const r = await cli(s.args(out));
  assert.equal(r.code, 0);
  assert.equal(JSON.parse(r.stdout).status, 'unchanged');
  const after = await stat(out);
  assert.equal(after.mtimeMs, old.getTime());
  assert.equal(after.ino, before.ino);
});

test('CLI: manifest distinto → updated con conteos y nuevo hash en la cabecera', async (t) => {
  const dir = await tmp(t);
  const s = await server(t);
  const out = join(dir, 'snap.json');
  await cli(s.args(out));
  s.hash = '00_nuevoHash';
  s.manifest = [E('/Lotus/a', '/Lotus/Icons/A.png!00_a9'), E('/Lotus/C', '/Lotus/Icons/C.png!00_c'), E('/Lotus/n', '/Lotus/Icons/N.png!00_n')];
  const r = await cli(s.args(out));
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.equal(rep.status, 'updated');
  assert.deepEqual([rep.added, rep.removed, rep.changed, rep.entries], [1, 1, 1, 3]);
  assert.equal(JSON.parse((await readFile(out, 'utf8')).split('\n')[0]).manifestHash, '!00_nuevoHash');
});

test('CLI: el manifest no se puede descargar (404) → exit ≠ 0, mensaje en stderr y el archivo previo intacto', async (t) => {
  const dir = await tmp(t);
  const s = await server(t);
  const out = join(dir, 'snap.json');
  await cli(s.args(out));
  const before = await readFile(out);
  s.manifestStatus = 404;
  const r = await cli(s.args(out));
  assert.notEqual(r.code, 0);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /404|manifest/i);
  assert.deepEqual(await readFile(out), before);
});

test('CLI: el índice no tiene línea ExportManifest.json! → exit ≠ 0 y no se pide el manifest ni se escribe nada', async (t) => {
  const dir = await tmp(t);
  const s = await server(t);
  s.indexLines = ['ExportCustoms_en.json!00_aaa', 'ExportWarframes_en.json!00_bbb'];
  const out = join(dir, 'snap.json');
  const r = await cli(s.args(out));
  assert.notEqual(r.code, 0);
  assert.match(r.stderr, /ExportManifest/);
  assert.deepEqual(s.requests, ['/PublicExport/index_en.txt.lzma']);
  assert.deepEqual(await readdir(dir), []);
});

test('CLI: manifest con entradas inválidas → exit ≠ 0 y el archivo previo intacto', async (t) => {
  const dir = await tmp(t);
  const s = await server(t);
  const out = join(dir, 'snap.json');
  await cli(s.args(out));
  const before = await readFile(out);
  s.manifest = [E('/dup', '/t1'), E('/dup', '/t2')];
  const r = await cli(s.args(out));
  assert.notEqual(r.code, 0);
  assert.match(r.stderr, /duplicad/i);
  assert.deepEqual(await readFile(out), before);
});

test('CLI: --help documenta las opciones y la ruta por defecto', async () => {
  const r = await cli(['--help']);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /--out/);
  assert.match(r.stdout, /--index-url/);
  assert.match(r.stdout, /--base-url/);
  assert.match(r.stdout, /sources\/de-export-manifest\.json/);
});

test('CLI: argumento desconocido o sin valor → exit 2 sin red ni escritura', async (t) => {
  const dir = await tmp(t);
  const s = await server(t);
  const r1 = await cli(['--nope', 'x']);
  assert.equal(r1.code, 2);
  const r2 = await cli(['--out']);
  assert.equal(r2.code, 2);
  assert.deepEqual(s.requests, []);
  assert.deepEqual(await readdir(dir), []);
});

// El juez no altera datos en silencio: un JSON de DE con caracteres de control sueltos no se "limpia" y reintenta,
// se rechaza con un error explícito y el snapshot previo queda intacto.
test('CLI: manifest con caracteres de control sueltos → error explícito, sin limpiar ni reescribir', async (t) => {
  const dir = await tmp(t);
  const s = await server(t);
  const out = join(dir, 'snap.json');
  await cli(s.args(out));
  const before = await readFile(out);
  const st = await stat(out);
  s.rawManifest = `{"Manifest":[{"uniqueName":"/Lotus/a","textureLocation":"/Lotus/A\u0001.png!00_x"}]}`;
  const r = await cli(s.args(out));
  assert.notEqual(r.code, 0);
  assert.match(r.stderr, /caracteres de control|JSON/i);
  assert.equal(r.stdout, '');
  assert.deepEqual(await readFile(out), before);
  assert.equal((await stat(out)).ino, st.ino);
});

// Un snapshot previo con líneas ilegibles no puede producir conteos que parezcan completos.
test('snapshot previo con línea ilegible → se reporta previousUnreadable y los conteos no la ocultan', async (t) => {
  const dir = await tmp(t);
  const { writeManifestSnapshot } = await mod();
  const outFile = FILE(dir);
  await writeManifestSnapshot({ manifest: BASE, manifestHash: '!00_h1', sourceUrl: 'https://example.invalid/m', outFile });
  const text = await readFile(outFile, 'utf8');
  const lines = text.split('\n');
  lines[2] = '{roto';
  await writeFile(outFile, lines.join('\n'));
  const rep = await writeManifestSnapshot({ manifest: BASE, manifestHash: '!00_h1', sourceUrl: 'https://example.invalid/m', outFile });
  assert.equal(rep.previousUnreadable, 1);
  assert.equal(rep.status, 'updated');
  assert.equal(await readFile(outFile, 'utf8'), text);
});

test('snapshot previo legible → previousUnreadable es 0', async (t) => {
  const dir = await tmp(t);
  const { writeManifestSnapshot } = await mod();
  const outFile = FILE(dir);
  await writeManifestSnapshot({ manifest: BASE, manifestHash: '!00_h1', sourceUrl: 'https://example.invalid/m', outFile });
  const rep = await writeManifestSnapshot({ manifest: BASE, manifestHash: '!00_h1', sourceUrl: 'https://example.invalid/m', outFile });
  assert.equal(rep.previousUnreadable, 0);
  assert.equal(rep.status, 'unchanged');
});
