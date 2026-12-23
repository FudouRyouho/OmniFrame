// Pruebas offline del respaldo wiki del productor (#100, T7; S3, S6–S10) por la CLI pública de
// build/image-assets.mjs. Servidor HTTP local en 127.0.0.1 que simula PublicExport (DE) y la API
// MediaWiki `action=query&prop=imageinfo`; assets sintéticos; sin red externa.
// Usan la cadena real sharp/imagemin: corren en Docker. Uso: node --test build/image-wiki.test.mjs
//
// CONTRATO que fijan estas pruebas (nuevo; aún no implementado):
//   --wiki-data <json>  array explícito de candidatos { uniqueName, name, icon | image } (nombre de archivo de wiki).
//   --wiki-api <url>    endpoint MediaWiki api.php; sólo para pruebas, por defecto la wiki inglesa de Warframe.
//   La URL del archivo se obtiene con imageinfo (iiprop=url) de `File:<icon|image>`.
//   Orden: DE primero; la wiki sólo si no hay entrada DE del ítem o la descarga/procesado DE falla.
//   Selección: uniqueName exacto (no prueba identidad semántica absoluta) → si no, name exacto ÚNICO (identidad no confirmada, S10);
//   2+ candidatos por nombre, o un imageName compartido con colisión sin resolver → no se elige.
//   S12 (L31) — REGISTROS SEPARADOS, nunca una sola etiqueta `identity` ni `usedIdentity`:
//     · Registro entregado (written / cached / fallback, del blob que quedó en <out>): { imageName, wikiTitle, sha256, identityAtCapture,
//       origin|usedOrigin: 'wiki' }. Describe SOLO el blob guardado (identityAtCapture: 'id-exacto' | 'no-confirmada' | 'desconocida', histórica
//       e inmutable). NO contiene `currentEvidence` (ni `evidence` ni `candidateTitle`): la evidencia de un candidato nuevo no se atribuye al blob previo.
//     · `wikiCandidates[]` aparte (con --wiki-data): { imageName, uniqueName, candidateTitle, evidence, outcome, relation }
//         evidence: 'id-exacto' | 'nombre-unico-no-confirmado' | 'ambigua-o-contradictoria' | 'sin-datos'
//         outcome:  'descargado' (el blob entregado es el archivo del candidato, nuevo o de la caché) | 'descarga-fallida' | 'ambiguo' | 'sin-candidato'
//         relation: 'mismo-archivo' | 'otro-archivo' | 'sin-candidato' | 'sin-entrega', por comparación de candidateTitle con el wikiTitle del registro
//                   entregado; 'sin-candidato' si no hay candidato; 'sin-entrega' (L32) si hay candidato pero NO se entregó nada (no hay archivo con el que relacionar).
//   Además `wiki` = [{ imageName, uniqueName, match, identityAtCapture, wikiTitle, url }] (descargas nuevas) y `wikiUnresolved` = [{ imageName, uniqueName, reason, error? }].
//   Caché (--cache): una copia wiki verificada se conserva y reutiliza; si el candidato actual falla o es ambiguo, se entrega la previa.
//   Lo escrito por la wiki aparece también en `written` y siempre en <out>/<image_name>.
import { test as nodeTest } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdir, mkdtemp, readdir, readFile, writeFile, rm } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';

const test = (name, fn) => nodeTest(name, { timeout: 60_000 }, fn);
const closeServer = (server) => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); });

const CLI = join(fileURLToPath(new URL('.', import.meta.url)), 'image-assets.mjs');
const cli = (args) =>
  new Promise((resolve) => execFile(process.execPath, [CLI, ...args], { timeout: 30_000 }, (err, stdout, stderr) => resolve({ code: err ? err.code : 0, stdout, stderr })));
const solid = (rgb) => sharp({ create: { width: 8, height: 6, channels: 3, background: { r: rgb[0], g: rgb[1], b: rgb[2] } } }).png().toBuffer();
const tex = (hash) => `/Lotus/Interface/Icons/A.png!${hash}`;
const exists = (p) => readdir(p).then(() => true, () => false);
// wikiCandidates de /A como tuplas [evidence, candidateTitle, outcome, relation].
const evOf = (rep) => (rep.wikiCandidates ?? []).filter((c) => c.uniqueName === '/A').map((c) => [c.evidence, c.candidateTitle, c.outcome, c.relation]);

// Escenario: dataset con /A → A.png ("Alpha"). DE sirve `deBody` con `deStatus`; la wiki sirve
// `files` (nombre → buffer) vía imageinfo. Contadores: deHits, apiHits, imgHits, apiQueries.
async function setup(t) {
  const dir = await mkdtemp(join(tmpdir(), 'img-wiki-'));
  const s = { dir, cache: join(dir, 'cache'), deHits: 0, apiHits: 0, imgHits: 0, apiQueries: [], deStatus: 200, imgStatus: 200, files: {} };
  s.de = await solid([200, 30, 30]);
  s.wikiPng = await solid([30, 30, 200]);
  s.files['Alpha_Icon.png'] = s.wikiPng;
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/w/api.php') {
      s.apiHits++;
      if (s.apiRedirect) { res.statusCode = 302; res.setHeader('location', s.apiRedirect); res.end(); return; }
      s.apiQueries.push(Object.fromEntries(u.searchParams));
      const titles = (u.searchParams.get('titles') ?? '').split('|').filter(Boolean);
      const pages = {};
      titles.forEach((title, i) => {
        const file = title.replace(/^File:/, '').replace(/ /g, '_');
        pages[String(i + 1)] = file in s.files
          ? { title, imageinfo: [{ url: s.imgUrl ? s.imgUrl(file) : `http://127.0.0.1:${s.port}/img/${file}`, timestamp: '2024-01-01T00:00:00Z', sha1: 'x' }] }
          : { title, missing: '' };
      });
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ query: { pages } }));
    } else if (u.pathname.startsWith('/img/')) {
      s.imgHits++;
      if (s.imgRedirect) { res.statusCode = 302; res.setHeader('location', s.imgRedirect); res.end(); return; }
      const file = decodeURIComponent(u.pathname.slice(5));
      res.statusCode = s.imgStatus === 200 && file in s.files ? 200 : (s.imgStatus === 200 ? 404 : s.imgStatus);
      res.end(res.statusCode === 200 ? s.files[file] : 'no');
    } else {
      s.deHits++;
      res.statusCode = s.deStatus;
      res.end(s.deStatus === 200 ? s.de : 'no');
    }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  s.port = server.address().port; // se lee antes de cerrar
  t.after(async () => {
    await closeServer(server);
    await rm(dir, { recursive: true, force: true });
  });
  // Segundo servidor (otro origen): cuenta peticiones; no debe recibir ninguna.
  s.other = async () => {
    const o = { hits: 0 };
    const srv = http.createServer((req, res) => { o.hits++; res.end(s.wikiPng); });
    await new Promise((r) => srv.listen(0, '127.0.0.1', r));
    o.port = srv.address().port;
    t.after(() => closeServer(srv));
    return o;
  };
  s.item = (extra = {}) => ({ unique_name: '/A', name: 'Alpha', image_name: 'A.png', ...extra });
  s.dataset = (items = [s.item()]) => writeFile(join(dir, 'd.json'), JSON.stringify(items));
  s.manifest = (entries = [{ uniqueName: '/A', textureLocation: tex('00_v1') }]) => writeFile(join(dir, 'm.json'), JSON.stringify(entries));
  s.wikiData = (cands) => writeFile(join(dir, 'w.json'), JSON.stringify(cands));
  s.wiki = (extra = []) => ['--wiki-data', join(dir, 'w.json'), '--wiki-api', `http://127.0.0.1:${s.port}/w/api.php`, ...extra];
  s.run = (out, extra = []) =>
    cli(['--manifest', join(dir, 'm.json'), '--dataset', join(dir, 'd.json'), '--out', join(dir, out), '--base-url', `http://127.0.0.1:${s.port}/PublicExport`, ...extra]);
  await s.dataset();
  await s.manifest();
  await s.wikiData([{ uniqueName: '/A', name: 'Alpha', icon: 'Alpha_Icon.png' }]);
  return s;
}
const out = (s, o, f = 'A.png') => readFile(join(s.dir, o, f));

test('sin opciones wiki: DE sin entrada o con fallo se comporta como antes (reporte, exit, stderr, disco)', async (t) => {
  const s = await setup(t);
  // Sin entrada en el manifest: queda en `missing`, exit 0, sin clave `wiki`, sin red.
  await s.manifest([]);
  const r1 = await s.run('out1');
  const rep1 = JSON.parse(r1.stdout);
  assert.equal(r1.code, 0);
  assert.equal(r1.stderr, '');
  assert.deepEqual(Object.keys(rep1).sort(), ['collisions', 'existing', 'failed', 'missing', 'rejected', 'skipped', 'written']);
  assert.deepEqual(rep1.missing, [{ imageName: 'A.png', uniqueName: '/A', reason: 'sin-entrada-en-manifest' }]);
  assert.deepEqual(await readdir(join(s.dir, 'out1')), []);
  // Fallo DE: failed y exit 1.
  await s.manifest();
  s.deStatus = 503;
  const r2 = await s.run('out2');
  const rep2 = JSON.parse(r2.stdout);
  assert.equal(r2.code, 1);
  assert.deepEqual(rep2.failed.map((f) => f.imageName), ['A.png']);
  assert.match(rep2.failed[0].error, /503/);
  assert.deepEqual(await readdir(join(s.dir, 'out2')), []);
  assert.equal(s.apiHits, 0);
  assert.equal(s.imgHits, 0);
});

test('sin opciones wiki: una ejecución DE correcta no cambia de forma ni toca la wiki', async (t) => {
  const s = await setup(t);
  const r = await s.run('out1');
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.equal(r.stderr, '');
  assert.deepEqual(Object.keys(rep).sort(), ['collisions', 'existing', 'failed', 'missing', 'rejected', 'skipped', 'written']);
  assert.equal(rep.written.length, 1);
  assert.equal(s.apiHits + s.imgHits, 0);
  assert.deepEqual(await readdir(s.dir).then((l) => l.sort()), ['d.json', 'm.json', 'out1', 'w.json']);
});

test('DE primero: si DE descarga bien, la wiki no se consulta aunque haya candidato', async (t) => {
  const s = await setup(t);
  const r = await s.run('out1', s.wiki());
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.equal(s.deHits, 1);
  assert.equal(s.apiHits + s.imgHits, 0);
  assert.deepEqual(rep.written.map((w) => w.imageName), ['A.png']);
  assert.deepEqual(rep.wiki, []);
  assert.deepEqual(rep.wikiUnresolved, []);
});

test('sin entrada DE: respaldo wiki por uniqueName exacto (identity id-exacto), preferido sobre el nombre', async (t) => {
  const s = await setup(t);
  await s.manifest([]);
  s.files['Other_Icon.png'] = await solid([10, 200, 10]);
  // Otro candidato con el mismo nombre pero distinto ID: el ID exacto manda.
  await s.wikiData([{ uniqueName: '/Otro', name: 'Alpha', icon: 'Other_Icon.png' }, { uniqueName: '/A', name: 'Alpha', icon: 'Alpha_Icon.png' }]);
  const r = await s.run('out1', s.wiki());
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.equal(s.deHits, 0);
  assert.deepEqual(rep.wiki.map((w) => [w.imageName, w.uniqueName, w.match, w.identityAtCapture, w.wikiTitle]), [['A.png', '/A', 'uniqueName', 'id-exacto', 'File:Alpha_Icon.png']]);
  assert.deepEqual(evOf(rep), [['id-exacto', 'File:Alpha_Icon.png', 'descargado', 'mismo-archivo']]);
  assert.ok(rep.wiki.every((w) => !('identity' in w)));
  assert.ok(rep.wiki.every((w) => !('identityConfirmed' in w)));
  assert.match(rep.wiki[0].url, /\/img\/Alpha_Icon\.png$/);
  assert.deepEqual(rep.written.map((w) => w.imageName), ['A.png']);
  assert.deepEqual(rep.missing, []);
  assert.deepEqual(rep.wikiUnresolved, []);
  // Se pidió imageinfo con URL y los píxeles son los de la wiki (azul), procesados por la cadena.
  assert.ok(s.apiQueries.every((q) => q.action === 'query' && /imageinfo/.test(q.prop) && /url/.test(q.iiprop)));
  const px = await sharp(await out(s, 'out1')).raw().toBuffer({ resolveWithObject: true });
  assert.ok(px.data[2] > px.data[0], 'el archivo escrito es el de la wiki');
});

test('campo image del candidato se acepta en lugar de icon', async (t) => {
  const s = await setup(t);
  await s.manifest([]);
  await s.wikiData([{ uniqueName: '/A', name: 'Alpha', image: 'Alpha_Icon.png' }]);
  const r = await s.run('out1', s.wiki());
  assert.equal(r.code, 0);
  assert.deepEqual(JSON.parse(r.stdout).wiki.map((w) => w.wikiTitle), ['File:Alpha_Icon.png']);
  assert.ok((await out(s, 'out1')).length > 0);
});

test('descarga DE fallida: usa la wiki por ID, failed vacío y exit 0', async (t) => {
  const s = await setup(t);
  s.deStatus = 503;
  const r = await s.run('out1', s.wiki());
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.equal(s.deHits, 1);
  assert.deepEqual(rep.failed, []);
  assert.deepEqual(rep.written.map((w) => w.imageName), ['A.png']);
  assert.deepEqual(rep.wiki.map((w) => [w.match, w.identityAtCapture]), [['uniqueName', 'id-exacto']]);
  assert.deepEqual(evOf(rep).map((e) => e[0]), ['id-exacto']);
  assert.ok((await out(s, 'out1')).length > 0);
});

test('nombre exacto único sin ID: se usa y se marca identidad NO confirmada (S10)', async (t) => {
  const s = await setup(t);
  await s.manifest([]);
  await s.wikiData([{ uniqueName: '/OtroId', name: 'Alpha', icon: 'Alpha_Icon.png' }, { uniqueName: '/B', name: 'Beta', icon: 'Beta_Icon.png' }]);
  const r = await s.run('out1', s.wiki());
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.deepEqual(rep.wiki.map((w) => [w.imageName, w.uniqueName, w.match, w.identityAtCapture]), [['A.png', '/A', 'name', 'no-confirmada']]);
  assert.deepEqual(evOf(rep).map((e) => e[0]), ['nombre-unico-no-confirmado']);
  assert.ok(rep.wiki.every((w) => !('identityConfirmed' in w)));
  assert.deepEqual(rep.written.map((w) => w.imageName), ['A.png']);
  assert.ok((await out(s, 'out1')).length > 0);
  assert.doesNotMatch(r.stdout + r.stderr, /anticuad|obsolet|desactualiz/i);
});

test('el nombre es exacto: mayúsculas o subcadenas no coinciden', async (t) => {
  const s = await setup(t);
  await s.manifest([]);
  await s.wikiData([{ uniqueName: '/X', name: 'alpha', icon: 'Alpha_Icon.png' }, { uniqueName: '/Y', name: 'Alpha Prime', icon: 'Alpha_Icon.png' }]);
  const r = await s.run('out1', s.wiki());
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.deepEqual(rep.wiki, []);
  assert.deepEqual(await readdir(join(s.dir, 'out1')), []);
  assert.equal(s.imgHits, 0);
});

test('dos candidatos con el mismo nombre y sin ID exacto: no se elige ninguno', async (t) => {
  const s = await setup(t);
  await s.manifest([]);
  s.files['Other_Icon.png'] = await solid([10, 200, 10]);
  await s.wikiData([{ uniqueName: '/X', name: 'Alpha', icon: 'Alpha_Icon.png' }, { uniqueName: '/Y', name: 'Alpha', icon: 'Other_Icon.png' }]);
  const r = await s.run('out1', s.wiki());
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.deepEqual(rep.wiki, []);
  assert.deepEqual(rep.written, []);
  assert.deepEqual(rep.wikiUnresolved.map((u) => [u.imageName, u.uniqueName, u.reason]), [['A.png', '/A', 'nombre-ambiguo']]);
  assert.deepEqual(await readdir(join(s.dir, 'out1')), []);
  assert.equal(s.imgHits, 0);
});

test('colisión sin resolver: un imageName compartido con otro ítem sin entrada DE no se rellena con la wiki', async (t) => {
  const s = await setup(t);
  await s.dataset([s.item(), s.item({ unique_name: '/B', name: 'Beta' })]); // /B sin entrada DE, mismo A.png
  await s.wikiData([{ uniqueName: '/A', name: 'Alpha', icon: 'Alpha_Icon.png' }, { uniqueName: '/B', name: 'Beta', icon: 'Alpha_Icon.png' }]);
  const r = await s.run('out1', s.wiki());
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.equal(rep.collisions.length, 1);
  assert.deepEqual(rep.written, []);
  assert.deepEqual(rep.wiki, []);
  assert.ok(rep.wikiUnresolved.some((u) => u.imageName === 'A.png' && u.reason === 'colision'));
  assert.deepEqual(await readdir(join(s.dir, 'out1')), []);
  assert.equal(s.deHits + s.apiHits + s.imgHits, 0);
});

test('SonarAugment.jpg sigue excluida: no se consulta la wiki ni se escribe', async (t) => {
  const s = await setup(t);
  await s.dataset([s.item({ unique_name: '/Sonar', name: 'Sonar', image_name: 'SonarAugment.jpg' })]);
  await s.manifest([]);
  s.files['Sonar.png'] = await solid([1, 2, 3]);
  await s.wikiData([{ uniqueName: '/Sonar', name: 'Sonar', icon: 'Sonar.png' }]);
  const r = await s.run('out1', s.wiki());
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.deepEqual(rep.skipped, [{ imageName: 'SonarAugment.jpg', reason: 'excluida' }]);
  assert.deepEqual(rep.written, []);
  assert.deepEqual(rep.wiki, []);
  assert.equal(s.apiHits + s.imgHits, 0);
  assert.deepEqual(await readdir(join(s.dir, 'out1')), []);
});

test('la salida conserva image_name del dataset aunque el archivo de la wiki se llame distinto; el dataset no cambia', async (t) => {
  const s = await setup(t);
  await s.manifest([]);
  s.files['Muy_Otro_Nombre.png'] = s.wikiPng;
  await s.wikiData([{ uniqueName: '/A', name: 'Alpha', icon: 'Muy Otro Nombre.png' }]);
  const antes = await readFile(join(s.dir, 'd.json'), 'utf8');
  const r = await s.run('out1', s.wiki());
  assert.equal(r.code, 0);
  assert.deepEqual(await readdir(join(s.dir, 'out1')), ['A.png']);
  assert.equal(await readFile(join(s.dir, 'd.json'), 'utf8'), antes);
});

test('un destino existente en --out no se sobrescribe ni consulta DE ni wiki', async (t) => {
  const s = await setup(t);
  await s.manifest([]);
  await mkdir(join(s.dir, 'out1'));
  await writeFile(join(s.dir, 'out1', 'A.png'), 'previo');
  const r = await s.run('out1', s.wiki());
  assert.equal(r.code, 0);
  assert.equal(await readFile(join(s.dir, 'out1', 'A.png'), 'utf8'), 'previo');
  assert.equal(s.apiHits + s.imgHits + s.deHits, 0);
});

test('falla DE y falla wiki sin caché: failed, wikiUnresolved explícito, exit 1 y sin archivo', async (t) => {
  const s = await setup(t);
  s.deStatus = 500;
  s.imgStatus = 500;
  const r = await s.run('out1', s.wiki());
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 1);
  assert.deepEqual(rep.failed.map((f) => f.imageName), ['A.png']);
  assert.deepEqual(rep.wiki, []);
  assert.deepEqual(rep.written, []);
  assert.deepEqual(rep.wikiUnresolved.map((u) => [u.imageName, u.uniqueName, u.reason]), [['A.png', '/A', 'descarga-fallida']]);
  assert.match(rep.wikiUnresolved[0].error, /500/);
  assert.deepEqual(await readdir(join(s.dir, 'out1')), []);
});

test('sin entrada DE y wiki fallida sin caché: se reporta explícitamente y no se fabrica asset', async (t) => {
  const s = await setup(t);
  await s.manifest([]);
  s.imgStatus = 500;
  const r = await s.run('out1', s.wiki());
  const rep = JSON.parse(r.stdout);
  assert.deepEqual(rep.wiki, []);
  assert.deepEqual(rep.written, []);
  assert.deepEqual(rep.wikiUnresolved.map((u) => [u.imageName, u.uniqueName, u.reason]), [['A.png', '/A', 'descarga-fallida']]);
  assert.match(rep.wikiUnresolved[0].error, /500/);
  assert.deepEqual(await readdir(join(s.dir, 'out1')), []);
});

for (const [nombre, cands, identity, actual] of [
  ['ID exacto', [{ uniqueName: '/A', name: 'Alpha', icon: 'Alpha_Icon.png' }], 'id-exacto', 'id-exacto'],
  ['nombre único', [{ uniqueName: '/Otro', name: 'Alpha', icon: 'Alpha_Icon.png' }], 'no-confirmada', 'nombre-unico-no-confirmado'],
]) {
  test(`caché: respaldo wiki por ${nombre} informa origen e identidad y los repite al reutilizar sin red`, async (t) => {
    const s = await setup(t);
    await s.manifest([]);
    await s.wikiData(cands);
    const r1 = await s.run('out1', ['--cache', s.cache, ...s.wiki()]);
    assert.equal(r1.code, 0);
    const rep1 = JSON.parse(r1.stdout);
    assert.deepEqual(rep1.wiki.map((w) => w.identityAtCapture), [identity]);
    assert.deepEqual(evOf(rep1).map((e) => e[0]), [actual]);
    assert.deepEqual(rep1.written.map((w) => [w.imageName, w.origin, w.identityAtCapture]), [['A.png', 'wiki', identity]]);
    assert.doesNotMatch(r1.stdout + r1.stderr, /anticuad|obsolet|desactualiz/i); // la fecha de carga no se presenta como antigüedad
    const hits = [s.apiHits, s.imgHits, s.deHits];
    const r2 = await s.run('out2', ['--cache', s.cache, ...s.wiki()]);
    const rep2 = JSON.parse(r2.stdout);
    assert.equal(r2.code, 0);
    assert.deepEqual([s.apiHits, s.imgHits, s.deHits], hits); // reutiliza sin red
    assert.deepEqual(rep2.cached.map((c) => [c.imageName, c.origin, c.identityAtCapture, c.wikiTitle]), [['A.png', 'wiki', identity, 'File:Alpha_Icon.png']]);
    assert.deepEqual(evOf(rep2).map((e) => e[0]), [actual]);
    assert.ok(rep2.cached.every((c) => !('identity' in c)));
    assert.deepEqual(rep2.written, []);
    assert.deepEqual(await out(s, 'out2'), await out(s, 'out1'));
    assert.doesNotMatch(r2.stdout + r2.stderr, /anticuad|obsolet|desactualiz/i);
  });
}

test('S11 caché DE antes que wiki: falla DE con copia DE previa válida y wiki que respondría bien → usa la copia DE, sin petición wiki, también en una ejecución repetida', async (t) => {
  const s = await setup(t);
  await s.run('out1', ['--cache', s.cache]);
  await s.manifest([{ uniqueName: '/A', textureLocation: tex('00_v2') }]);
  s.deStatus = 503;
  s.imgStatus = 500;
  const r = await s.run('out2', ['--cache', s.cache, ...s.wiki()]);
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.equal(s.apiHits + s.imgHits, 0, 'no se consulta la wiki si hay copia DE previa válida');
  assert.deepEqual(rep.failed, []);
  assert.deepEqual(rep.wiki, []);
  assert.equal(rep.fallback.length, 1);
  assert.equal(rep.fallback[0].usedTextureLocation, tex('00_v1'));
  assert.match(r.stderr, /respaldo previo/);
  assert.deepEqual(await out(s, 'out2'), await out(s, 'out1'));
  // Repetir: la copia DE sigue siendo la usada (la primera ejecución no la reemplazó por nada de la wiki).
  const r3 = await s.run('out3', ['--cache', s.cache, ...s.wiki()]);
  const rep3 = JSON.parse(r3.stdout);
  assert.equal(r3.code, 0);
  assert.equal(s.apiHits + s.imgHits, 0);
  assert.deepEqual(rep3.wiki, []);
  assert.equal(rep3.fallback[0].usedTextureLocation, tex('00_v1'));
  assert.deepEqual(await out(s, 'out3'), await out(s, 'out1'));
});

test('--wiki-data inválido (no es un array) aborta sin red ni salida', async (t) => {
  const s = await setup(t);
  await writeFile(join(s.dir, 'w.json'), JSON.stringify({ uniqueName: '/A' }));
  const r = await s.run('out1', s.wiki());
  assert.equal(r.code, 1);
  assert.equal(r.stdout, '');
  assert.notEqual(r.stderr, '');
  assert.equal(s.deHits + s.apiHits + s.imgHits, 0);
  assert.equal(await exists(join(s.dir, 'out1')), false);
});

test('--wiki-data sin valor es un error de uso (exit 2) y no escribe nada', async (t) => {
  const s = await setup(t);
  const r = await s.run('out1', ['--wiki-data']);
  assert.equal(r.code, 2);
  assert.equal(s.deHits, 0);
  assert.equal(await exists(join(s.dir, 'out1')), false);
});

test('CLI: --help documenta --wiki-data y --wiki-api (wiki inglesa por defecto)', async () => {
  const r = await cli(['--help']);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /--wiki-data/);
  assert.match(r.stdout, /--wiki-api/);
  assert.match(r.stdout, /ingles|inglés|English/i);
});

// ---- Identidad: el candidato por nombre no puede pertenecer a otro ítem ni el nombre ser ambiguo ----
test('candidato por nombre cuyo ID es de OTRO ítem del dataset no se asigna', async (t) => {
  const s = await setup(t);
  // /B (Beta) sí tiene DE; el candidato "Alpha" lleva el ID /B: pertenece a otro ítem.
  await s.dataset([s.item(), s.item({ unique_name: '/B', name: 'Beta', image_name: 'B.png' })]);
  await s.manifest([{ uniqueName: '/B', textureLocation: tex('b') }]);
  await s.wikiData([{ uniqueName: '/B', name: 'Alpha', icon: 'Alpha_Icon.png' }]);
  const r = await s.run('out1', s.wiki());
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.deepEqual(rep.wiki, []);
  assert.deepEqual(rep.wikiUnresolved.map((u) => [u.imageName, u.uniqueName, u.reason]), [['A.png', '/A', 'id-de-otro-item']]);
  assert.deepEqual(await readdir(join(s.dir, 'out1')), ['B.png']); // sólo la DE de /B
  assert.equal(s.imgHits, 0);
});

test('nombre del dataset compartido por varios ítems: el candidato por nombre no se asigna a ninguno', async (t) => {
  const s = await setup(t);
  await s.dataset([s.item(), s.item({ unique_name: '/A2', image_name: 'A2.png' })]); // ambos "Alpha", sin DE
  await s.manifest([]);
  await s.wikiData([{ uniqueName: '/Otro', name: 'Alpha', icon: 'Alpha_Icon.png' }]);
  const r = await s.run('out1', s.wiki());
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.deepEqual(rep.wiki, []);
  assert.deepEqual(rep.written, []);
  assert.deepEqual(rep.wikiUnresolved.map((u) => [u.imageName, u.uniqueName, u.reason]).sort(), [['A.png', '/A', 'nombre-compartido'], ['A2.png', '/A2', 'nombre-compartido']]);
  assert.deepEqual(await readdir(join(s.dir, 'out1')), []);
  assert.equal(s.imgHits, 0);
});

test('nombre compartido: el ítem con ID exacto sí se resuelve; el otro homónimo no recibe esa imagen', async (t) => {
  const s = await setup(t);
  await s.dataset([s.item(), s.item({ unique_name: '/A2', image_name: 'A2.png' })]);
  await s.manifest([]);
  const r = await s.run('out1', s.wiki()); // candidato por defecto: /A Alpha
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.deepEqual(rep.wiki.map((w) => [w.imageName, w.identityAtCapture]), [['A.png', 'id-exacto']]);
  assert.deepEqual(rep.wikiUnresolved.map((u) => [u.imageName, u.reason]), [['A2.png', 'id-de-otro-item']]);
  assert.deepEqual(await readdir(join(s.dir, 'out1')), ['A.png']);
});

// ---- S12: la identidad al guardar es histórica e inmutable; la evidencia actual se reporta aparte ----
// (reemplazan a las pruebas antiguas que exigían mutar la identidad guardada al cambiar la evidencia)
const copyOf = (rep) => [...(rep.fallback ?? []), ...(rep.cached ?? [])].filter((x) => x.imageName === 'A.png');
const noLegacy = (x) => assert.ok(!['identity', 'usedIdentity', 'currentEvidence', 'evidence', 'candidateTitle'].some((k) => k in x), 'el registro entregado no lleva identidad única ni evidencia actual');
for (const [nombre, antes, despues, historica, actual] of [
  ['id-exacto → solo nombre único', { uniqueName: '/A', name: 'Alpha', icon: 'Alpha_Icon.png' }, { uniqueName: '/Otro', name: 'Alpha', icon: 'Alpha_Icon.png' }, 'id-exacto', 'nombre-unico-no-confirmado'],
  ['nombre incierto → id-exacto', { uniqueName: '/Otro', name: 'Alpha', icon: 'Alpha_Icon.png' }, { uniqueName: '/A', name: 'Alpha', icon: 'Alpha_Icon.png' }, 'no-confirmada', 'id-exacto'],
]) {
  test(`S12 cambio de evidencia ${nombre} (mismo archivo): se preserva la identidad histórica y la evidencia actual va aparte, también en la ejecución siguiente`, async (t) => {
    const s = await setup(t);
    await s.manifest([]);
    await s.wikiData([antes]);
    const r1 = await s.run('out1', ['--cache', s.cache, ...s.wiki()]);
    assert.deepEqual(JSON.parse(r1.stdout).wiki.map((w) => w.identityAtCapture), [historica]);
    await s.wikiData([despues]);
    for (const o of ['out2', 'out3']) {
      const r = await s.run(o, ['--cache', s.cache, ...s.wiki()]);
      const rep = JSON.parse(r.stdout);
      const mine = copyOf(rep);
      assert.equal(r.code, 0);
      assert.equal(mine.length, 1);
      assert.equal(mine[0].identityAtCapture, historica); // inmutable
      assert.deepEqual(evOf(rep).map((e) => e[0]), [actual]); // la evidencia actual va en otro registro
      noLegacy(mine[0]);
      assert.deepEqual(await out(s, o), await out(s, 'out1'));
    }
  });
}

// Se guarda por ID exacto y la evidencia actual deja de ser concluyente: copia verificada + dos señales separadas.
async function guardadaPorId(t, extra = {}) {
  const s = await setup(t);
  if (extra.dataset) await s.dataset(extra.dataset);
  await s.manifest(extra.manifest ?? []);
  const r1 = await s.run('out1', ['--cache', s.cache, ...s.wiki()]); // candidato por defecto: /A por ID exacto
  assert.deepEqual(JSON.parse(r1.stdout).wiki.map((w) => w.identityAtCapture), ['id-exacto']);
  s.de1 = s.deHits;
  s.hits1 = [s.apiHits, s.imgHits];
  return s;
}
const conflicto = async (s, reason) => {
  const r = await s.run('out2', ['--cache', s.cache, ...s.wiki()]);
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  const mine = copyOf(rep);
  assert.equal(mine.length, 1);
  assert.equal(mine[0].identityAtCapture, 'id-exacto'); // cómo se identificó al guardarla
  assert.deepEqual(evOf(rep).map((e) => e[0]), ['ambigua-o-contradictoria']); // la evidencia actual (otro registro) no afirma certeza
  assert.equal(mine[0].usedOrigin ?? mine[0].origin, 'wiki');
  noLegacy(mine[0]);
  assert.deepEqual(rep.wikiUnresolved.filter((u) => u.imageName === 'A.png').map((u) => u.reason), [reason]);
  assert.deepEqual(rep.wiki, []);
  assert.deepEqual(rep.failed, []);
  assert.deepEqual(rep.written.filter((w) => w.imageName === 'A.png'), []);
  assert.equal(s.deHits, s.de1, 'no hubo intento DE: no se inventa fallo DE');
  assert.ok(!JSON.stringify(rep).includes('deFailure'));
  assert.doesNotMatch(r.stdout + r.stderr, /anticuad|obsolet|desactualiz/i);
  assert.deepEqual(await out(s, 'out2'), await out(s, 'out1')); // la copia previa verificada, no una imagen nueva
  return rep;
};

test('S12 guardada por ID exacto y ahora evidencia ambigua (dos candidatos por nombre): se conserva la copia; histórica id-exacto separada de evidencia actual incierta; no se elige nueva', async (t) => {
  const s = await guardadaPorId(t);
  s.files['Other_Icon.png'] = await solid([10, 200, 10]);
  await s.wikiData([{ uniqueName: '/X', name: 'Alpha', icon: 'Alpha_Icon.png' }, { uniqueName: '/Y', name: 'Alpha', icon: 'Other_Icon.png' }]);
  await conflicto(s, 'nombre-ambiguo');
  assert.deepEqual([s.apiHits, s.imgHits], s.hits1); // no se pidió ninguna imagen nueva por orden ni por nada
});

test('S12 guardada por ID exacto y ahora el único candidato por nombre lleva el ID de OTRO ítem: copia conservada, evidencia actual contradictoria', async (t) => {
  const s = await guardadaPorId(t, {
    dataset: [{ unique_name: '/A', name: 'Alpha', image_name: 'A.png' }, { unique_name: '/B', name: 'Beta', image_name: 'B.png' }],
    manifest: [{ uniqueName: '/B', textureLocation: tex('b') }],
  });
  await s.wikiData([{ uniqueName: '/B', name: 'Alpha', icon: 'Alpha_Icon.png' }]);
  await conflicto(s, 'id-de-otro-item');
  assert.deepEqual([s.apiHits, s.imgHits], s.hits1);
});

test('S12 guardada por ID exacto y ahora no hay candidato: se conserva la copia con evidencia actual "sin-datos" (ausencia de datos ≠ conflicto)', async (t) => {
  const s = await guardadaPorId(t);
  await s.wikiData([]);
  const r = await s.run('out2', ['--cache', s.cache, ...s.wiki()]);
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  const mine = copyOf(rep);
  assert.equal(mine.length, 1);
  assert.equal(mine[0].identityAtCapture, 'id-exacto');
  assert.deepEqual(evOf(rep).map((e) => e[0]), ['sin-datos']); // ausencia de datos ≠ conflicto
  noLegacy(mine[0]);
  assert.deepEqual(rep.wikiUnresolved.map((u) => u.reason), ['sin-candidato']); // no es un conflicto
  assert.equal(s.deHits, s.de1);
  assert.ok(!JSON.stringify(rep).includes('deFailure'));
  assert.deepEqual([s.apiHits, s.imgHits], s.hits1);
  assert.deepEqual(await out(s, 'out2'), await out(s, 'out1'));
});

test('S12 evidencia ambigua con copia previa y archivo ya existente en --out: no se sobrescribe ni se pide nada', async (t) => {
  const s = await guardadaPorId(t);
  s.files['Other_Icon.png'] = await solid([10, 200, 10]);
  await s.wikiData([{ uniqueName: '/X', name: 'Alpha', icon: 'Alpha_Icon.png' }, { uniqueName: '/Y', name: 'Alpha', icon: 'Other_Icon.png' }]);
  await mkdir(join(s.dir, 'out2'));
  await writeFile(join(s.dir, 'out2', 'A.png'), 'previo');
  const r = await s.run('out2', ['--cache', s.cache, ...s.wiki()]);
  assert.equal(r.code, 0);
  assert.equal(await readFile(join(s.dir, 'out2', 'A.png'), 'utf8'), 'previo');
  assert.deepEqual([s.apiHits, s.imgHits, s.deHits], [...s.hits1, s.de1]);
});

// ---- URL insegura del API: ningún fetch a ella; la salida se conserva ----
for (const [nombre, prep] of [
  ['otro origen', async (s) => { const o = await s.other(); s.imgUrl = (f) => `http://127.0.0.1:${o.port}/img/${f}`; return o; }],
  ['con credenciales', async (s) => { s.imgUrl = (f) => `http://usuario:SECRETO@127.0.0.1:${s.port}/img/${f}`; }],
  ['con fragmento', async (s) => { s.imgUrl = (f) => `http://127.0.0.1:${s.port}/img/${f}#x`; }],
  ['protocolo no http(s)', async (s) => { s.imgUrl = (f) => `file:///etc/${f}`; }],
  ['redirección de la imagen a otro origen', async (s) => { const o = await s.other(); s.imgRedirect = `http://127.0.0.1:${o.port}/robada.png`; return o; }],
  ['redirección del propio API a otro origen', async (s) => { const o = await s.other(); s.apiRedirect = `http://127.0.0.1:${o.port}/w/api.php`; return o; }],
]) {
  test(`API devuelve URL ${nombre}: no se descarga, se reporta descarga-fallida y no se crea asset ni índice`, async (t) => {
    const s = await setup(t);
    await s.manifest([]);
    const o = await prep(s);
    const r = await s.run('out1', ['--cache', s.cache, ...s.wiki()]);
    const rep = JSON.parse(r.stdout);
    assert.equal(r.code, 0);
    assert.deepEqual(rep.wiki, []);
    assert.deepEqual(rep.written, []);
    assert.deepEqual(rep.wikiUnresolved.map((u) => [u.imageName, u.reason]), [['A.png', 'descarga-fallida']]);
    assert.notEqual(rep.wikiUnresolved[0].error, '');
    assert.doesNotMatch(r.stdout + r.stderr, /SECRETO/);
    if (o) assert.equal(o.hits, 0, 'no se pidió nada al otro origen');
    if (nombre !== 'redirección de la imagen a otro origen') assert.equal(s.imgHits, 0);
    assert.deepEqual(await readdir(join(s.dir, 'out1')), []);
    assert.deepEqual(rep.cached, []);
    // Una ejecución siguiente (sin el fallo) no encuentra copia que reutilizar: nada se guardó de la URL insegura.
    s.imgUrl = null;
    s.imgRedirect = null;
    s.apiRedirect = null;
    const r2 = await s.run('out2', ['--cache', s.cache, ...s.wiki()]);
    assert.deepEqual(JSON.parse(r2.stdout).cached, []);
  });
}

test('URL insegura del API con copia DE previa: se conserva la salida DE y no se pide nada a la wiki', async (t) => {
  const s = await setup(t);
  await s.run('out1', ['--cache', s.cache]);
  const o = await s.other();
  s.imgUrl = (f) => `http://127.0.0.1:${o.port}/img/${f}`;
  await s.manifest([{ uniqueName: '/A', textureLocation: tex('00_v2') }]);
  s.deStatus = 503;
  const r = await s.run('out2', ['--cache', s.cache, ...s.wiki()]);
  assert.equal(r.code, 0);
  assert.equal(o.hits, 0);
  assert.equal(JSON.parse(r.stdout).fallback.length, 1);
  assert.deepEqual(await out(s, 'out2'), await out(s, 'out1'));
});

test('--wiki-api con credenciales o fragmento se rechaza sin red ni salida y sin registrar el secreto', async (t) => {
  for (const api of ['http://usuario:SECRETO@127.0.0.1:1/w/api.php', 'http://127.0.0.1:1/w/api.php#SECRETO']) {
    const s = await setup(t);
    const r = await s.run('out1', ['--wiki-data', join(s.dir, 'w.json'), '--wiki-api', api]);
    assert.equal(r.code, 1);
    assert.equal(r.stdout, '');
    assert.doesNotMatch(r.stderr, /SECRETO/);
    assert.equal(s.deHits, 0);
    assert.equal(await exists(join(s.dir, 'out1')), false);
  }
});

test('--wiki-data con "|" en el archivo se rechaza (convertiría la consulta en varios títulos): sin red ni salida', async (t) => {
  const s = await setup(t);
  await s.manifest([]);
  s.files['B.png'] = s.wikiPng;
  await s.wikiData([{ uniqueName: '/A', name: 'Alpha', icon: 'Alpha_Icon.png|B.png' }]);
  const r = await s.run('out1', s.wiki());
  assert.equal(r.code, 1);
  assert.equal(r.stdout, '');
  assert.match(r.stderr, /\|/);
  assert.equal(s.apiHits + s.imgHits + s.deHits, 0);
  assert.equal(await exists(join(s.dir, 'out1')), false);
});

test('respaldo wiki tras fallo DE informa el fallo DE actual (sin URL) y lo repite al reutilizar con el mismo fallo', async (t) => {
  const s = await setup(t);
  s.deStatus = 503;
  const r1 = await s.run('out1', ['--cache', s.cache, ...s.wiki()]);
  const rep1 = JSON.parse(r1.stdout);
  assert.equal(r1.code, 0);
  assert.equal(rep1.wiki[0].deFailure, 'HTTP 503');
  assert.doesNotMatch(r1.stdout + r1.stderr.replace(/Aviso:.*\n/g, ''), /\/PublicExport/); // el fallo DE se informa sin URL
  const hits = [s.apiHits, s.imgHits];
  const r2 = await s.run('out2', ['--cache', s.cache, ...s.wiki()]); // mismo fallo DE (503) en esta ejecución
  const mine = [...JSON.parse(r2.stdout).cached].filter((x) => x.imageName === 'A.png');
  assert.equal(r2.code, 0);
  assert.deepEqual([s.apiHits, s.imgHits], hits);
  assert.equal(mine.length, 1);
  assert.equal(mine[0].deFailure, 'HTTP 503');
});

// ---- Revisión independiente: D1 (S11 con ítem ausente del manifest) y D2 (fallo DE actual vs histórico) ----
// Sólo comportamiento observable por la CLI (exit, stdout, stderr, archivos de salida, peticiones); no se inspecciona la
// persistencia interna de la caché para decidir resultados.

test('D1 S11: el ítem ya no está en el manifest y hay copia DE válida en caché → se usa la copia DE; sin petición a la wiki', async (t) => {
  const s = await setup(t);
  await s.run('out1', ['--cache', s.cache]); // copia DE (roja) en caché
  const de = s.deHits;
  await s.manifest([]);
  const r = await s.run('out2', ['--cache', s.cache, ...s.wiki()]);
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.equal(s.apiHits + s.imgHits, 0, 'la wiki no se consulta');
  assert.equal(s.deHits, de, 'sin entrada DE tampoco se pide a DE');
  assert.deepEqual(rep.wiki, []);
  assert.deepEqual(await out(s, 'out2'), await out(s, 'out1')); // bytes de la copia DE, no los de la wiki
  // Repetir la ejecución da el mismo resultado observable (la copia DE sigue siendo la elegida).
  const r3 = await s.run('out3', ['--cache', s.cache, ...s.wiki()]);
  assert.equal(r3.code, 0);
  assert.equal(s.apiHits + s.imgHits, 0);
  assert.deepEqual(await out(s, 'out3'), await out(s, 'out1'));
});

test('D2: copia wiki reutilizada tras un fallo DE distinto (503 antes, 500 ahora): el reporte señala el 500 como fallo actual', async (t) => {
  const s = await setup(t);
  s.deStatus = 503;
  const r1 = await s.run('out1', ['--cache', s.cache, ...s.wiki()]);
  assert.equal(JSON.parse(r1.stdout).wiki[0].deFailure, 'HTTP 503');
  const hits = [s.apiHits, s.imgHits];
  s.deStatus = 500;
  const r2 = await s.run('out2', ['--cache', s.cache, ...s.wiki()]);
  const rep = JSON.parse(r2.stdout);
  assert.equal(r2.code, 0);
  assert.deepEqual([s.apiHits, s.imgHits], hits); // copia wiki reutilizada sin red
  const mine = [...rep.cached, ...rep.wiki].filter((x) => x.imageName === 'A.png');
  assert.equal(mine.length, 1);
  assert.equal(mine[0].deFailure, 'HTTP 500'); // `deFailure` es siempre el fallo de ESTA ejecución; un histórico, si se informa, va con otro nombre
  assert.deepEqual(await out(s, 'out2'), await out(s, 'out1'));
});

test('D2: copia wiki de un fallo DE anterior y ahora el ítem no está en el manifest: el reporte no inventa un fallo DE actual', async (t) => {
  const s = await setup(t);
  s.deStatus = 503;
  const r1 = await s.run('out1', ['--cache', s.cache, ...s.wiki()]);
  assert.equal(JSON.parse(r1.stdout).wiki[0].deFailure, 'HTTP 503');
  await s.manifest([]);
  const r = await s.run('out2', ['--cache', s.cache, ...s.wiki()]);
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  const mine = [...rep.cached, ...rep.wiki].filter((x) => x.imageName === 'A.png');
  assert.equal(mine.length, 1);
  assert.ok(!('deFailure' in mine[0]), 'no hay fallo DE en esta ejecución');
  assert.deepEqual(rep.failed, []);
  assert.deepEqual(await out(s, 'out2'), await out(s, 'out1'));
});

// ---- Sin entrada DE y ya hay copia wiki previa: si la wiki falla o ya no hay candidato, se entrega la copia previa marcada ----
async function conCopiaWikiPrevia(t) {
  const s = await setup(t);
  await s.manifest([]);
  await s.wikiData([{ uniqueName: '/Otro', name: 'Alpha', icon: 'Alpha_Icon.png' }]); // por nombre único → no-confirmada
  const r1 = await s.run('out1', ['--cache', s.cache, ...s.wiki()]);
  assert.equal(r1.code, 0);
  assert.deepEqual(JSON.parse(r1.stdout).wiki.map((w) => w.identityAtCapture), ['no-confirmada']);
  s.de1 = s.deHits;
  return s;
}
const verificaCopiaPrevia = async (s, r, out2, evidenciaActual) => {
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.equal(s.deHits, s.de1, 'no hubo intento DE');
  assert.deepEqual(rep.failed, []);
  assert.deepEqual(rep.written, []);
  assert.deepEqual(await out(s, out2), await out(s, 'out1')); // la copia previa verificada
  const mine = [...rep.fallback, ...(rep.cached ?? [])].filter((x) => x.imageName === 'A.png');
  assert.equal(mine.length, 1);
  assert.equal(mine[0].usedOrigin ?? mine[0].origin, 'wiki'); // procedencia wiki
  assert.equal(mine[0].identityAtCapture, 'no-confirmada'); // histórica, sin exagerar
  assert.deepEqual(evOf(rep).map((e) => e[0]), [evidenciaActual]);
  noLegacy(mine[0]);
  assert.ok(!JSON.stringify(rep).includes('deFailure'), 'no se inventa un fallo DE');
  assert.doesNotMatch(r.stdout + r.stderr, /anticuad|obsolet|desactualiz/i);
  return rep;
};

test('sin entrada DE y copia wiki previa: la descarga wiki falla (el archivo cambió) → se entrega la copia previa con origen e identidad', async (t) => {
  const s = await conCopiaWikiPrevia(t);
  s.files['Alpha_Icon2.png'] = await solid([10, 200, 10]);
  await s.wikiData([{ uniqueName: '/Otro', name: 'Alpha', icon: 'Alpha_Icon2.png' }]); // otro archivo: no hay reutilización directa
  s.imgStatus = 500;
  const r = await s.run('out2', ['--cache', s.cache, ...s.wiki()]);
  const rep = await verificaCopiaPrevia(s, r, 'out2', 'nombre-unico-no-confirmado');
  assert.deepEqual(rep.wikiUnresolved.map((u) => [u.imageName, u.reason]), [['A.png', 'descarga-fallida']]);
});

test('sin entrada DE y copia wiki previa: ya no hay candidato actual → se entrega la copia previa con origen e identidad', async (t) => {
  const s = await conCopiaWikiPrevia(t);
  await s.wikiData([]);
  const hits = [s.apiHits, s.imgHits];
  const r = await s.run('out2', ['--cache', s.cache, ...s.wiki()]);
  const rep = await verificaCopiaPrevia(s, r, 'out2', 'sin-datos');
  assert.deepEqual([s.apiHits, s.imgHits], hits); // no hay nada que pedir a la wiki
  assert.deepEqual(rep.wiki, []);
  assert.deepEqual(rep.wikiUnresolved.map((u) => [u.imageName, u.reason]), [['A.png', 'sin-candidato']]);
});

test('sin entrada DE y copia wiki previa con la wiki caída: un archivo ya existente en --out no se sobrescribe', async (t) => {
  const s = await conCopiaWikiPrevia(t);
  await s.wikiData([]);
  await mkdir(join(s.dir, 'out2'));
  await writeFile(join(s.dir, 'out2', 'A.png'), 'previo');
  const hits = [s.apiHits, s.imgHits, s.deHits];
  const r = await s.run('out2', ['--cache', s.cache, ...s.wiki()]);
  assert.equal(r.code, 0);
  assert.equal(await readFile(join(s.dir, 'out2', 'A.png'), 'utf8'), 'previo');
  assert.deepEqual([s.apiHits, s.imgHits, s.deHits], hits);
});

test('sin entrada DE y copia wiki previa: evidencia actual ambigua → no se elige imagen nueva, se conserva la previa y se reporta el conflicto', async (t) => {
  const s = await conCopiaWikiPrevia(t);
  s.files['Other_Icon.png'] = await solid([10, 200, 10]);
  await s.wikiData([{ uniqueName: '/X', name: 'Alpha', icon: 'Alpha_Icon.png' }, { uniqueName: '/Y', name: 'Alpha', icon: 'Other_Icon.png' }]);
  const hits = [s.apiHits, s.imgHits];
  const r = await s.run('out2', ['--cache', s.cache, ...s.wiki()]);
  const rep = await verificaCopiaPrevia(s, r, 'out2', 'ambigua-o-contradictoria');
  assert.deepEqual([s.apiHits, s.imgHits], hits); // no se pidió ninguna imagen nueva
  assert.deepEqual(rep.wiki, []);
  assert.deepEqual(rep.wikiUnresolved.map((u) => [u.imageName, u.reason]), [['A.png', 'nombre-ambiguo']]);
});

// ============ S12 (L31): matriz copia previa × candidato actual × descarga ============
// Sin entrada DE (manifest vacío). A = Alpha_Icon.png (azul), B = Beta_Icon.png (verde).
// Copia previa A: guardada por ID exacto (identityAtCapture 'id-exacto'). Copia previa B: guardada por nombre único (identityAtCapture 'no-confirmada').
import { createHash } from 'node:crypto';
const TITLE = { A: 'File:Alpha_Icon.png', B: 'File:Beta_Icon.png' };
const CAPTURE = { A: 'id-exacto', B: 'no-confirmada' };
const PREVIA = {
  A: [{ uniqueName: '/A', name: 'Alpha', icon: 'Alpha_Icon.png' }],
  B: [{ uniqueName: '/Otro', name: 'Alpha', icon: 'Beta_Icon.png' }],
};
const ACTUAL = {
  A: [{ uniqueName: '/A', name: 'Alpha', icon: 'Alpha_Icon.png' }],
  B: [{ uniqueName: '/A', name: 'Alpha', icon: 'Beta_Icon.png' }],
  ambiguo: [{ uniqueName: '/X', name: 'Alpha', icon: 'Alpha_Icon.png' }, { uniqueName: '/Y', name: 'Alpha', icon: 'Beta_Icon.png' }],
  ninguno: [],
};
const sha = (buf) => createHash('sha256').update(buf).digest('hex');
// O4: lista blanca de claves EXACTAS de los registros entregados (no sólo lista negra).
const KEYS = {
  'written-wiki': ['change', 'identityAtCapture', 'imageName', 'origin', 'sha256', 'textureLocation', 'wikiTitle'],
  'cached-wiki': ['change', 'freshness', 'identityAtCapture', 'imageName', 'origin', 'sha256', 'textureLocation', 'wikiTitle'],
  'fallback-wiki': ['change', 'error', 'identityAtCapture', 'imageName', 'processor', 'requestedTextureLocation', 'sha256', 'usedOrigin', 'usedSource', 'usedTextureLocation', 'wikiTitle'],
  'written-de': ['change', 'imageName', 'textureLocation'],
  'cached-de': ['change', 'freshness', 'imageName', 'sha256', 'textureLocation'],
  'fallback-de': ['change', 'error', 'imageName', 'processor', 'requestedTextureLocation', 'sha256', 'usedSource', 'usedTextureLocation'],
};
const exactKeys = (rec, tipo, extra = []) => assert.deepEqual(Object.keys(rec).sort(), [...KEYS[tipo], ...extra].sort(), `claves exactas de ${tipo}`);
const dominante = async (buf) => { const { data } = await sharp(buf).raw().toBuffer({ resolveWithObject: true }); return data[2] > data[1] ? 'A' : 'B'; };

for (const previa of ['ninguna', 'A', 'B']) {
  for (const actual of ['A', 'B', 'ambiguo', 'ninguno']) {
    for (const descarga of ['ok', 'falla']) for (const ruta of ['sin-entrada-DE', 'DE-fallida']) {
      test(`matriz S12 [${ruta}]: copia previa ${previa} × candidato ${actual} × descarga ${descarga}`, async (t) => {
        const deFalla = ruta === 'DE-fallida';
        const s = await setup(t);
        s.files['Beta_Icon.png'] = await solid([10, 200, 10]);
        await s.manifest([]);
        if (previa !== 'ninguna') {
          await s.wikiData(PREVIA[previa]);
          const r0 = await s.run('out0', ['--cache', s.cache, ...s.wiki()]);
          assert.equal(r0.code, 0);
          assert.equal(await dominante(await out(s, 'out0')), previa);
        }
        const hits = [s.imgHits, s.deHits];
        if (descarga === 'falla') s.imgStatus = 500;
        if (deFalla) { await s.manifest([{ uniqueName: '/A', textureLocation: tex('00_v1') }]); s.deStatus = 503; } // hay entrada DE y su descarga falla
        await s.wikiData(ACTUAL[actual]);
        const r = await s.run('out1', ['--cache', s.cache, ...s.wiki()]);
        const rep = JSON.parse(r.stdout);
        assert.ok(Array.isArray(rep.wikiCandidates), 'wikiCandidates[] ausente en el reporte');
        if (deFalla) assert.equal(s.deHits, hits[1] + 1, 'un intento DE (falla con 503)');
        else { assert.equal(s.deHits, hits[1], 'sin entrada DE no hay intento DE: no se inventa fallo DE'); assert.ok(!JSON.stringify(rep).includes('deFailure')); }

        // Qué se espera entregar.
        const candidato = actual === 'A' || actual === 'B';
        let entregado = null; // 'A' | 'B' | null
        let fresco = false;
        if (candidato && previa === actual) entregado = actual;
        else if (candidato && descarga === 'ok') { entregado = actual; fresco = true; }
        else if (previa !== 'ninguna') entregado = previa;
        // Con DE fallida y nada entregado, el ítem queda en `failed` (exit 1); en cualquier otro caso exit 0 y failed vacío.
        const sinNada = entregado === null && deFalla;
        assert.equal(r.code, sinNada ? 1 : 0);
        assert.deepEqual(rep.failed.map((f) => f.imageName), sinNada ? ['A.png'] : []);

        // (1) Registro entregado: describe sólo el blob guardado y NO lleva evidencia actual.
        const recs = [['written', rep.written], ['cached', rep.cached], ['fallback', rep.fallback]].flatMap(([k, l]) => l.filter((x) => x.imageName === 'A.png').map((x) => [k, x]));
        if (entregado === null) {
          assert.deepEqual(recs, []);
          assert.deepEqual(await readdir(join(s.dir, 'out1')), []);
        } else {
          assert.equal(recs.length, 1);
          const [kind, rec] = recs[0];
          assert.equal(kind === 'written', fresco, `tipo de registro (${kind})`);
          assert.equal(rec.wikiTitle, TITLE[entregado]);
          assert.equal(rec.identityAtCapture, fresco ? 'id-exacto' : CAPTURE[entregado]); // inmutable: la copia previa conserva la suya
          assert.equal(rec.usedOrigin ?? rec.origin, 'wiki');
          assert.match(rec.sha256, /^[0-9a-f]{64}$/);
          const bytes = await out(s, 'out1');
          assert.equal(rec.sha256, sha(bytes)); // el registro describe el blob que quedó en la salida
          assert.equal(await dominante(bytes), entregado);
          noLegacy(rec);
          exactKeys(rec, `${kind}-wiki`, deFalla && kind !== 'fallback' ? ['deFailure'] : []); // O4: ni un campo más ni uno menos
          // (3) La evidencia del candidato (B) jamás aparece en el registro de la copia previa (A), ni al revés.
          if (candidato && actual !== entregado) assert.ok(!JSON.stringify(rec).includes(TITLE[actual]), 'el título del candidato no aparece en el registro entregado');
          assert.ok(!JSON.stringify(rec).includes('"id-exacto"') || rec.identityAtCapture === 'id-exacto', 'sin evidencia ajena en el registro');
        }

        // (2) wikiCandidates[] aparte, con la evidencia y la relación por comparación de títulos.
        const cands = rep.wikiCandidates.filter((c) => c.uniqueName === '/A');
        assert.equal(cands.length, 1);
        const c = cands[0];
        assert.equal(c.imageName, 'A.png');
        const outcomeEsperado = actual === 'ambiguo' ? 'ambiguo' : actual === 'ninguno' ? 'sin-candidato' : (previa === actual || descarga === 'ok' ? 'descargado' : 'descarga-fallida');
        assert.equal(c.outcome, outcomeEsperado);
        assert.equal(c.evidence, { A: 'id-exacto', B: 'id-exacto', ambiguo: 'ambigua-o-contradictoria', ninguno: 'sin-datos' }[actual]);
        assert.equal(c.candidateTitle, candidato ? TITLE[actual] : null);
        assert.ok(['mismo-archivo', 'otro-archivo', 'sin-candidato', 'sin-entrega'].includes(c.relation));
        if (!candidato) assert.equal(c.relation, 'sin-candidato');
        else if (entregado === null) assert.equal(c.relation, 'sin-entrega'); // L32: nada entregado → no hay archivo con el que relacionar
        else assert.equal(c.relation, TITLE[actual] === TITLE[entregado] ? 'mismo-archivo' : 'otro-archivo');
        // (3) B falla y se entrega A (o al revés): otro-archivo, y la evidencia del candidato sólo está en wikiCandidates.
        if (candidato && descarga === 'falla' && previa !== 'ninguna' && previa !== actual) {
          assert.equal(c.relation, 'otro-archivo');
          assert.equal(recs[0][0], 'fallback');
        }
        // Sin descarga cuando el candidato no existe o es ambiguo.
        if (!candidato) assert.equal(s.imgHits, hits[0]);
        // Ejecución repetida con la misma evidencia: mismo resultado observable.
        const r2 = await s.run('out2', ['--cache', s.cache, ...s.wiki()]);
        assert.equal(r2.code, sinNada ? 1 : 0);
        if (entregado !== null && !fresco) assert.deepEqual(await out(s, 'out2'), await out(s, 'out1'));
      });
    }
  }
}

// ============ Compatibilidad de índice de caché v1 antiguo ============
// Se fabrican entradas antiguas a partir de una copia hecha por la CLI. El índice no se migra ni se reescribe al reutilizar.
async function indiceAntiguo(t, mutar) {
  const s = await setup(t);
  await s.run('out0', ['--cache', s.cache]); // copia DE (roja) con entrada sin `origin`
  const f = join(s.cache, 'index.json');
  const idx = JSON.parse(await readFile(f, 'utf8'));
  mutar(idx.entries['A.png'], s);
  const bytes = JSON.stringify(idx);
  await writeFile(f, bytes);
  s.indice = bytes;
  s.leerIndice = () => readFile(f, 'utf8');
  return s;
}
const wikiKey = (e, s) => { e.textureLocation = 'wiki:File:Alpha_Icon.png'; e.source = `http://127.0.0.1:${s.port}/w/api.php`; };

test('índice v1 antiguo: entrada wiki con `identity` heredado y sin identityAtCapture → se lee como evidencia al capturar, sin migrar el índice', async (t) => {
  const s = await indiceAntiguo(t, (e, s) => { wikiKey(e, s); e.origin = 'wiki'; e.identity = 'no-confirmada'; });
  await s.manifest([]);
  const r = await s.run('out1', ['--cache', s.cache, ...s.wiki()]);
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.equal(s.apiHits + s.imgHits, 0);
  assert.equal(rep.cached.length, 1);
  assert.equal(rep.cached[0].identityAtCapture, 'no-confirmada'); // el dato heredado se preserva (aunque el candidato actual sea por ID)
  assert.equal(rep.cached[0].wikiTitle, 'File:Alpha_Icon.png');
  noLegacy(rep.cached[0]);
  assert.deepEqual(evOf(rep).map((e) => e[0]), ['id-exacto']);
  assert.equal(await s.leerIndice(), s.indice); // sin migración silenciosa
});

test('índice v1 antiguo: entrada wiki sin ninguna identidad → identityAtCapture "desconocida", nunca id-exacto', async (t) => {
  const s = await indiceAntiguo(t, (e, s) => { wikiKey(e, s); e.origin = 'wiki'; });
  await s.manifest([]);
  const r = await s.run('out1', ['--cache', s.cache, ...s.wiki()]);
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.equal(rep.cached[0].identityAtCapture, 'desconocida');
  assert.deepEqual(evOf(rep).map((e) => e[0]), ['id-exacto']);
  assert.equal(await s.leerIndice(), s.indice);
});

test('índice v1 antiguo: entrada sin `origin` es una copia DE: va antes que la wiki y no recibe campos wiki', async (t) => {
  const s = await indiceAntiguo(t, () => {});
  await s.manifest([{ uniqueName: '/A', textureLocation: tex('00_v2') }]);
  s.deStatus = 503;
  const r = await s.run('out1', ['--cache', s.cache, ...s.wiki()]);
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.equal(s.apiHits + s.imgHits, 0);
  assert.equal(rep.fallback.length, 1);
  for (const k of ['wikiTitle', 'identityAtCapture', 'currentEvidence', 'usedOrigin']) assert.ok(!(k in rep.fallback[0]), k);
  assert.deepEqual(await out(s, 'out1'), await out(s, 'out0'));
  assert.equal(await s.leerIndice(), s.indice);
});

// ============ Procesador inyectado con salida no decodificable (API: la CLI no permite inyectar) ============
import { produceImageAssets } from './image-assets.mjs';

async function apiDir(t) {
  const dir = await mkdtemp(join(tmpdir(), 'img-wiki-api-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}
const png = () => solid([30, 30, 200]);
const fetchWiki = (img) => async (url) => {
  const u = String(url);
  if (u.includes('/w/api.php')) return new Response(JSON.stringify({ query: { pages: { 1: { title: 'File:Alpha_Icon.png', imageinfo: [{ url: 'http://wiki.invalid/img/Alpha_Icon.png' }] } } } }));
  return new Response(img);
};

test('procesador inyectado con salida no decodificable (ruta DE, sin caché): no se escribe archivo y se reporta failed', async (t) => {
  const dir = await apiDir(t);
  const rep = await produceImageAssets({
    manifest: [{ uniqueName: '/A', textureLocation: tex('x') }], datasets: [[{ uniqueName: '/A', name: 'Alpha', imageName: 'A.png' }]],
    outDir: join(dir, 'out'), baseUrl: 'http://de.invalid/P', fetchImpl: async () => new Response(await png()),
    process: async () => Buffer.from('no soy una imagen'),
  });
  assert.deepEqual(await readdir(join(dir, 'out')), []);
  assert.deepEqual(rep.written, []);
  assert.deepEqual(rep.failed.map((f) => f.imageName), ['A.png']);
});

test('procesador inyectado con salida no decodificable (respaldo wiki, sin caché): no se escribe archivo y la causa va a wikiUnresolved', async (t) => {
  const dir = await apiDir(t);
  const rep = await produceImageAssets({
    manifest: [], datasets: [[{ uniqueName: '/A', name: 'Alpha', imageName: 'A.png' }]],
    outDir: join(dir, 'out'), baseUrl: 'http://de.invalid/P', fetchImpl: fetchWiki(await png()),
    wikiCandidates: [{ uniqueName: '/A', name: 'Alpha', icon: 'Alpha_Icon.png' }], wikiApi: 'http://wiki.invalid/w/api.php',
    process: async () => Buffer.from('no soy una imagen'),
  });
  assert.deepEqual(await readdir(join(dir, 'out')), []);
  assert.deepEqual(rep.written, []);
  assert.deepEqual(rep.wiki, []);
  assert.deepEqual(rep.wikiUnresolved.map((u) => [u.imageName, u.reason]), [['A.png', 'descarga-fallida']]);
});

test('procesador inyectado con salida no decodificable y caché con copia previa válida: se conserva la copia previa', async (t) => {
  const dir = await apiDir(t);
  const base = { manifest: [{ uniqueName: '/A', textureLocation: tex('v1') }], datasets: [[{ uniqueName: '/A', name: 'Alpha', imageName: 'A.png' }]], baseUrl: 'http://de.invalid/P', cacheDir: join(dir, 'cache'), processorId: 'p' };
  const bueno = await png();
  await produceImageAssets({ ...base, outDir: join(dir, 'o1'), fetchImpl: async () => new Response(bueno), process: async (b) => b });
  const rep = await produceImageAssets({ ...base, manifest: [{ uniqueName: '/A', textureLocation: tex('v2') }], outDir: join(dir, 'o2'), fetchImpl: async () => new Response(bueno), process: async () => Buffer.from('basura') });
  assert.deepEqual(rep.failed, []);
  assert.equal(rep.fallback.length, 1);
  assert.deepEqual(await readFile(join(dir, 'o2', 'A.png')), await readFile(join(dir, 'o1', 'A.png')));
});

// ============ cache.store falla: se reporta en cacheErrors, no como descarga fallida ============
test('error de escritura de la caché al guardar la copia wiki: cacheErrors explícito, la salida se entrega y no es descarga fallida', async (t) => {
  const s = await setup(t);
  await s.manifest([]);
  // `blobs` como archivo fuerza el fallo de escritura de la caché sin tocar permisos (también como root).
  await mkdir(s.cache);
  await writeFile(join(s.cache, 'blobs'), 'no soy un directorio');
  const r = await s.run('out1', ['--cache', s.cache, ...s.wiki()]);
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.deepEqual(rep.cacheErrors.map((e) => [e.imageName, e.reason]), [['A.png', 'copia-no-guardada']]);
  assert.notEqual(rep.cacheErrors[0].error, '');
  assert.deepEqual(rep.failed, []);
  assert.deepEqual(rep.wikiUnresolved, []);
  assert.deepEqual(rep.written.map((w) => w.imageName), ['A.png']);
  assert.ok((await out(s, 'out1')).length > 0);
});

// ============ CLI ============
test('CLI: --help documenta los registros separados (identityAtCapture, wikiCandidates) y no usa currentEvidence en el registro entregado', async () => {
  const r = await cli(['--help']);
  assert.equal(r.code, 0);
  assert.match(r.stdout, /identityAtCapture/);
  assert.match(r.stdout, /wikiCandidates/);
  assert.match(r.stdout, /mismo-archivo/);
});

test('sin --wiki-data el reporte no tiene wikiCandidates ni campos wiki', async (t) => {
  const s = await setup(t);
  const r = await s.run('out1', ['--cache', s.cache]);
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.ok(!('wikiCandidates' in rep) && !('wiki' in rep) && !('wikiUnresolved' in rep));
});

test('con --wiki-data y DE correcto: wikiCandidates existe y está vacío (nada que respaldar)', async (t) => {
  const s = await setup(t);
  const r = await s.run('out1', s.wiki());
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.deepEqual(rep.wikiCandidates, []);
});

// ============ L32: cierre de huecos del verificador ============
test('probe 1 (ruta DE fallida): entrada DE con 503, copia previa wiki A y candidato B con descarga 500 → fallback con sólo wikiTitle/identityAtCapture de A; relation otro-archivo', async (t) => {
  const s = await setup(t);
  s.files['Beta_Icon.png'] = await solid([10, 200, 10]);
  await s.manifest([]);
  await s.wikiData(PREVIA.A);
  await s.run('out0', ['--cache', s.cache, ...s.wiki()]); // copia previa A (id-exacto)
  await s.manifest([{ uniqueName: '/A', textureLocation: tex('00_v1') }]);
  s.deStatus = 503;
  s.imgStatus = 500;
  await s.wikiData(ACTUAL.B);
  const r = await s.run('out1', ['--cache', s.cache, ...s.wiki()]);
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.deepEqual(rep.failed, []);
  assert.equal(rep.fallback.length, 1);
  const f = rep.fallback[0];
  assert.equal(f.wikiTitle, TITLE.A);
  assert.equal(f.identityAtCapture, 'id-exacto');
  assert.equal(f.usedOrigin, 'wiki');
  noLegacy(f);
  assert.ok(!JSON.stringify(f).includes(TITLE.B), 'nada del candidato B en el registro de A');
  assert.deepEqual(evOf(rep), [['id-exacto', TITLE.B, 'descarga-fallida', 'otro-archivo']]);
  assert.equal(await dominante(await out(s, 'out1')), 'A');
});

test('probe 2 (L32): sin copia previa y descarga wiki fallida → relation "sin-entrega" (nada entregado), sin archivo', async (t) => {
  const s = await setup(t);
  await s.manifest([]);
  s.imgStatus = 500;
  const r = await s.run('out1', ['--cache', s.cache, ...s.wiki()]);
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.deepEqual(evOf(rep), [['id-exacto', TITLE.A, 'descarga-fallida', 'sin-entrega']]);
  assert.deepEqual(await readdir(join(s.dir, 'out1')), []);
});

test('probe 3: entrada de índice `wiki:File:…` sin `origin` se trata como wiki (wikiTitle derivado, identityAtCapture "desconocida", nunca id-exacto) y el índice no cambia', async (t) => {
  const s = await indiceAntiguo(t, (e, s) => { wikiKey(e, s); }); // sin origin ni identity
  await s.manifest([]);
  const hits = [s.apiHits, s.imgHits];
  const r = await s.run('out1', ['--cache', s.cache, ...s.wiki()]);
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.deepEqual([s.apiHits, s.imgHits], hits); // reutilizada sin red
  assert.equal(rep.cached.length, 1);
  const c = rep.cached[0];
  assert.equal(c.origin, 'wiki');
  assert.equal(c.wikiTitle, 'File:Alpha_Icon.png');
  assert.equal(c.identityAtCapture, 'desconocida');
  assert.notEqual(c.identityAtCapture, 'id-exacto');
  noLegacy(c);
  assert.deepEqual(evOf(rep), [['id-exacto', 'File:Alpha_Icon.png', 'descargado', 'mismo-archivo']]);
  assert.equal(await s.leerIndice(), s.indice); // sin migración: el índice no cambia
});

test('probe 3b: entrada `wiki:File:…` sin origin tampoco se toma por copia DE: ante falla del candidato se entrega como wiki, sin id-exacto', async (t) => {
  const s = await indiceAntiguo(t, (e, s) => { wikiKey(e, s); });
  await s.manifest([]);
  await s.wikiData([]); // sin candidato actual: se conserva la copia previa
  const r = await s.run('out1', ['--cache', s.cache, ...s.wiki()]);
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  assert.equal(s.apiHits + s.imgHits, 0);
  assert.equal(rep.fallback.length, 1);
  assert.equal(rep.fallback[0].usedOrigin, 'wiki');
  assert.equal(rep.fallback[0].wikiTitle, 'File:Alpha_Icon.png');
  assert.equal(rep.fallback[0].identityAtCapture, 'desconocida');
  assert.equal(await s.leerIndice(), s.indice);
});

test('probe 4: colisión de 2 uniqueName sin entrada DE para un mismo imageName → un elemento de wikiCandidates por uniqueName, outcome ambiguo, relation sin-candidato', async (t) => {
  const s = await setup(t);
  await s.dataset([s.item(), s.item({ unique_name: '/B', name: 'Beta' })]); // ambos A.png, ninguno con entrada DE
  await s.manifest([]);
  await s.wikiData([{ uniqueName: '/A', name: 'Alpha', icon: 'Alpha_Icon.png' }, { uniqueName: '/B', name: 'Beta', icon: 'Alpha_Icon.png' }]);
  const r = await s.run('out1', ['--cache', s.cache, ...s.wiki()]);
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  const c = rep.wikiCandidates.filter((x) => x.imageName === 'A.png');
  assert.deepEqual(c.map((x) => x.uniqueName).sort(), ['/A', '/B']);
  for (const x of c) {
    assert.equal(x.outcome, 'ambiguo');
    assert.equal(x.relation, 'sin-candidato');
    assert.equal(x.candidateTitle, null);
    assert.equal(x.evidence, 'ambigua-o-contradictoria');
  }
  assert.deepEqual(rep.written, []);
  assert.deepEqual(await readdir(join(s.dir, 'out1')), []);
  assert.equal(s.imgHits, 0);
});

// ============ O4: claves exactas de los registros de origen DE ============
test('O4: registros de origen DE (written, cached, fallback) con claves exactas', async (t) => {
  const s = await setup(t);
  const r1 = JSON.parse((await s.run('out1', ['--cache', s.cache])).stdout);
  assert.equal(r1.written.length, 1);
  exactKeys(r1.written[0], 'written-de');
  const r2 = JSON.parse((await s.run('out2', ['--cache', s.cache])).stdout);
  assert.equal(r2.cached.length, 1);
  exactKeys(r2.cached[0], 'cached-de');
  await s.manifest([{ uniqueName: '/A', textureLocation: tex('00_v2') }]);
  s.deStatus = 503;
  const r3 = JSON.parse((await s.run('out3', ['--cache', s.cache])).stdout);
  assert.equal(r3.fallback.length, 1);
  exactKeys(r3.fallback[0], 'fallback-de');
  // Con opciones wiki y copia DE previa el registro DE tampoco gana campos wiki.
  const r4 = JSON.parse((await s.run('out4', ['--cache', s.cache, ...s.wiki()])).stdout);
  assert.equal(r4.fallback.length, 1);
  exactKeys(r4.fallback[0], 'fallback-de');
});

// ============ O1: el destino aparece entre la comprobación y la escritura ============
async function carrera(t, { rutaHit }) {
  const dir = await apiDir(t);
  const bueno = await png();
  const common = { datasets: [[{ uniqueName: '/A', name: 'Alpha', imageName: 'A.png' }]], baseUrl: 'http://de.invalid/P', cacheDir: join(dir, 'cache'), processorId: 'p', process: async (b) => b, wikiCandidates: [{ uniqueName: '/A', name: 'Alpha', icon: 'Alpha_Icon.png' }], wikiApi: 'http://wiki.invalid/w/api.php' };
  const crear = async (o) => { await mkdir(join(dir, o), { recursive: true }); await writeFile(join(dir, o, 'A.png'), 'previo'); };
  if (rutaHit) {
    // copia wiki previa en caché; después DE falla y el destino aparece durante el intento DE → la reutilización de caché no escribe.
    await produceImageAssets({ ...common, manifest: [], outDir: join(dir, 'o1'), fetchImpl: fetchWiki(bueno) });
    const fetchImpl = async (url, ...r) => {
      if (String(url).includes('de.invalid')) { await crear('o2'); return new Response('no', { status: 503 }); }
      return fetchWiki(bueno)(url, ...r);
    };
    return { dir, rep: await produceImageAssets({ ...common, manifest: [{ uniqueName: '/A', textureLocation: tex('x') }], outDir: join(dir, 'o2'), fetchImpl }) };
  }
  // descarga fresca: el destino aparece mientras se descarga la imagen de la wiki.
  const fetchImpl = async (url, ...r) => {
    if (!String(url).includes('/w/api.php')) await crear('o2');
    return fetchWiki(bueno)(url, ...r);
  };
  return { dir, rep: await produceImageAssets({ ...common, manifest: [], outDir: join(dir, 'o2'), fetchImpl }) };
}
for (const rutaHit of [false, true]) {
  test(`O1 (${rutaHit ? 'reutilización de caché' : 'descarga fresca'}): si el destino aparece antes de escribir, no se afirma descargado ni mismo-archivo y se conserva el archivo previo`, async (t) => {
    const { dir, rep } = await carrera(t, { rutaHit });
    assert.equal(await readFile(join(dir, 'o2', 'A.png'), 'utf8'), 'previo');
    assert.deepEqual(rep.written.filter((w) => w.imageName === 'A.png'), []);
    assert.deepEqual((rep.cached ?? []).filter((w) => w.imageName === 'A.png'), []);
    assert.deepEqual(rep.wiki, []);
    assert.ok(rep.existing.some((e) => e.imageName === 'A.png'));
    const c = rep.wikiCandidates.filter((x) => x.uniqueName === '/A');
    assert.equal(c.length, 1);
    assert.notEqual(c[0].outcome, 'descargado');
    assert.equal(c[0].outcome, 'no-escrito');
    assert.equal(c[0].relation, 'sin-entrega');
  });
}

// ============ O3: dos uniqueName sobre el mismo imageName con copia previa wiki y wiki sin resolver ============
test('O3: dos uniqueName en el mismo imageName con copia previa wiki → ambos sin-candidato; el fallback lleva sólo wikiTitle/identityAtCapture de la copia', async (t) => {
  const s = await setup(t);
  await s.manifest([]);
  await s.run('out0', ['--cache', s.cache, ...s.wiki()]); // copia previa wiki de A.png (id-exacto), con un solo ítem
  await s.dataset([s.item(), s.item({ unique_name: '/B', name: 'Beta' })]); // ahora /A y /B comparten A.png, sin entrada DE
  s.imgStatus = 500;
  const r = await s.run('out1', ['--cache', s.cache, ...s.wiki()]);
  const rep = JSON.parse(r.stdout);
  assert.equal(r.code, 0);
  const c = rep.wikiCandidates.filter((x) => x.imageName === 'A.png');
  assert.deepEqual(c.map((x) => x.uniqueName).sort(), ['/A', '/B']);
  for (const x of c) { assert.equal(x.relation, 'sin-candidato'); assert.equal(x.outcome, 'ambiguo'); assert.equal(x.candidateTitle, null); }
  assert.equal(rep.fallback.length, 1);
  exactKeys(rep.fallback[0], 'fallback-wiki');
  assert.equal(rep.fallback[0].wikiTitle, TITLE.A);
  assert.equal(rep.fallback[0].identityAtCapture, 'id-exacto');
  assert.deepEqual(await out(s, 'out1'), await out(s, 'out0'));
});
