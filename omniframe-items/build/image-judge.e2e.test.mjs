// E2E del "juez" de imágenes (#100, T10; S13, S16): «que el juez no mienta». Un MUNDO SIMULADO versionado (servidor local DE con
// index_en.txt.lzma + Manifest + texturas por sufijo, y servidor local de wiki con api.php imageinfo + archivos) cuyo estado evoluciona entre
// corridas v1→v2→v3 con la MISMA --cache, ejecutando la CLI pública (image-assets.mjs y manifest-snapshot.mjs). Sin red externa.
//
// El TEST es el oráculo: cada transición declara la VERDAD (qué cambió realmente: referencia, bytes, píxeles, nada; si se descargó el
// origen; qué blob quedó en --out) y el comparador genérico `judge()` verifica CADA afirmación del reporte contra esa verdad:
//   · change.reference / change.pixels / freshness / revalidationError / relation / outcome / evidence / identityAtCapture / deFailure,
//   · el registro vive donde debe (written | cached | fallback | existing), con claves EXACTAS,
//   · 'no-comprobado' / 'no-comprobada' SÓLO cuando realmente no se observó (y 'identicos'/'distintos'/'revalidada' sólo cuando sí),
//   · el archivo entregado en --out es el blob que el registro dice (color de origen, sha256 de salida, bytes previos),
//   · ningún registro sobre una imagen que la verdad no declara (el juez no afirma cosas que el test no hizo ocurrir).
// Uso: node --test build/image-judge.e2e.test.mjs   (usa la cadena real sharp/imagemin: corre en Docker)
import { test as nodeTest } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdir, mkdtemp, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { execFile, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import lzma from 'lzma';
import { produceImageAssets } from './image-assets.mjs';

const test = (name, fn) => nodeTest(name, { timeout: 120_000 }, fn);
const closeServer = (server) => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()); });
const HERE = fileURLToPath(new URL('.', import.meta.url));
const CLI = join(HERE, 'image-assets.mjs');
const SNAP = join(HERE, 'manifest-snapshot.mjs');
const cliOf = (script) => (args) =>
  new Promise((resolve) => execFile(process.execPath, [script, ...args], { timeout: 30_000 }, (err, stdout, stderr) => resolve({ code: err ? err.code : 0, stdout, stderr })));
const cli = cliOf(CLI);
const snapCli = cliOf(SNAP);
const lz = (text) => new Promise((res, rej) => lzma.compress(text, 1, (r, e) => (e ? rej(e) : res(Buffer.from(r.map((b) => b & 0xff))))));

// ---------------------------------------- imágenes de control ----------------------------------------
const RED = [200, 30, 30];
const BLUE = [30, 30, 200];
const GREEN = [10, 200, 10];
const YELLOW = [220, 200, 20];
const png = (rgb) => sharp({ create: { width: 12, height: 8, channels: 3, background: { r: rgb[0], g: rgb[1], b: rgb[2] } } }).png().toBuffer();
// Mismo RGBA con otro contenedor/metadatos: bytes distintos, píxeles idénticos.
const recode = (buf) => sharp(buf).png({ compressionLevel: 0 }).withMetadata({ density: 300 }).toBuffer();
const sha = (b) => createHash('sha256').update(b).digest('hex');
const firstPixel = async (buf) => { const { data } = await sharp(buf).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); return [data[0], data[1], data[2]]; };
const P = (name, sfx) => `/Lotus/Icons/${name}!${sfx}`;

// ---------------------------------------- el mundo simulado ----------------------------------------
async function world(t) {
  const dir = await mkdtemp(join(tmpdir(), 'img-judge-'));
  const w = {
    dir, cache: join(dir, 'cache'), items: [], refs: new Map(), tex: new Map(), failTex: new Map(), wikiFiles: new Map(), wikiFail: new Set(), wikiHooks: [], wikiStatus: 200,
    hash: '00_world_v1', hits: [], wikiApiHits: 0, wikiImgHits: 0, textureCalls: 0, cutAt: null, stallAt: null, onStall: null, hooks: [],
  };
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/w/api.php') {
      w.wikiApiHits++;
      const title = u.searchParams.get('titles') ?? '';
      const file = title.replace(/^File:/, '').replace(/ /g, '_');
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify({ query: { pages: { 1: w.wikiFiles.has(file) ? { title, imageinfo: [{ url: `http://127.0.0.1:${w.port}/img/${file}`, timestamp: '2024-01-01T00:00:00Z' }] } : { title, missing: '' } } } }));
    } else if (u.pathname.startsWith('/img/')) {
      w.wikiImgHits++;
      const file = decodeURIComponent(u.pathname.slice(5));
      for (const h of w.wikiHooks) await h(file);
      res.statusCode = w.wikiFail.has(file) ? 500 : w.wikiStatus !== 200 ? w.wikiStatus : w.wikiFiles.has(file) ? 200 : 404;
      res.end(res.statusCode === 200 ? w.wikiFiles.get(file) : 'no');
    } else if (u.pathname === '/PublicExport/index_en.txt.lzma') {
      res.end(await lz(['ExportCustoms_en.json!00_aaa', `ExportManifest.json!${w.hash}`].join('\r\n')));
    } else if (u.pathname === `/PublicExport/Manifest/ExportManifest.json!${w.hash}`) {
      res.end(JSON.stringify({ Manifest: w.manifestEntries() }));
    } else if (u.pathname.startsWith('/PublicExport/')) {
      const path = u.pathname.slice('/PublicExport'.length);
      w.hits.push(path);
      w.textureCalls++;
      for (const h of w.hooks) await h(path);
      if (w.stallAt === w.textureCalls) { w.onStall?.(); return; } // la conexión queda colgada (el cliente será matado)
      if (w.cutAt === w.textureCalls) { req.socket.destroy(); return; } // el servidor corta a mitad de la corrida
      res.statusCode = w.failTex.get(path) ?? (w.tex.has(path) ? 200 : 404);
      res.end(res.statusCode === 200 ? w.tex.get(path) : 'no');
    } else { res.statusCode = 404; res.end('no'); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  w.port = server.address().port;
  t.after(async () => { await closeServer(server); await rm(dir, { recursive: true, force: true }); });
  w.de = `http://127.0.0.1:${w.port}/PublicExport`;
  w.wikiApi = `http://127.0.0.1:${w.port}/w/api.php`;
  w.item = (uniqueName, imageName, name = 'Alpha') => { w.items.push({ unique_name: uniqueName, name, image_name: imageName }); };
  w.point = (uniqueName, path, buffer) => { w.refs.set(uniqueName, path); if (buffer) w.tex.set(path, buffer); }; // la referencia del manifest y/o el contenido servido
  w.manifestEntries = () => w.items.filter((i) => w.refs.has(i.unique_name)).map((i) => ({ uniqueName: i.unique_name, textureLocation: w.refs.get(i.unique_name) }));
  // Prepara archivos y argumentos de una corrida de la CLI.
  w.prepare = async (label, { revalidate = false, wiki = null, exceptions = null, cache = w.cache, out = label } = {}) => {
    w.hits = []; w.textureCalls = 0; w.wikiApiHits = 0; w.wikiImgHits = 0;
    await writeFile(join(dir, 'd.json'), JSON.stringify(w.items));
    await writeFile(join(dir, 'm.json'), JSON.stringify({ Manifest: w.manifestEntries() }));
    const args = ['--manifest', join(dir, 'm.json'), '--dataset', join(dir, 'd.json'), '--out', join(dir, out), '--base-url', w.de, '--cache', cache];
    if (wiki) { await writeFile(join(dir, 'w.json'), JSON.stringify(wiki)); args.push('--wiki-data', join(dir, 'w.json'), '--wiki-api', w.wikiApi); }
    if (exceptions) { await writeFile(join(dir, 'exceptions.json'), JSON.stringify(exceptions)); args.push('--exceptions', join(dir, 'exceptions.json')); }
    if (revalidate) args.push('--revalidate');
    return { args, outDir: join(dir, out) };
  };
  w.run = async (label, opts = {}) => {
    const { args, outDir } = await w.prepare(label, opts);
    const r = await cli(args);
    return { label, outDir, code: r.code, stdout: r.stdout, stderr: r.stderr, rep: r.stdout ? JSON.parse(r.stdout) : null, hits: [...w.hits], wikiApiHits: w.wikiApiHits, wikiImgHits: w.wikiImgHits };
  };
  // Corrida por API (processorId inyectado, ganchos de carrera/fallo); misma cache y mismo servidor.
  w.api = async (label, { revalidate = false, processorId, process: proc, fetchImpl, wikiCandidates, cache = w.cache, out = label } = {}) => {
    w.hits = []; w.textureCalls = 0;
    const outDir = join(dir, out);
    const rep = await produceImageAssets({
      manifest: w.manifestEntries(), datasets: [w.items], outDir, cacheDir: cache, baseUrl: w.de, revalidate, processorId, process: proc, fetchImpl,
      ...(wikiCandidates ? { wikiCandidates, wikiApi: w.wikiApi } : {}),
    });
    return { label, outDir, code: rep.failed.length ? 1 : 0, rep, hits: [...w.hits] };
  };
  w.outBytes = (run, name) => readFile(join(run.outDir, name)).catch(() => null);
  w.index = async () => JSON.parse(await readFile(join(w.cache, 'index.json'), 'utf8'));
  w.mutateIndex = async (fn) => { const idx = await w.index(); fn(idx.entries); await writeFile(join(w.cache, 'index.json'), JSON.stringify(idx)); };
  return w;
}

// ---------------------------------------- el comparador genérico (juez del juez) ----------------------------------------
// Verdad por imagen (todas opcionales salvo kind):
//   kind: 'written' | 'cached' | 'fallback' | 'existing' | 'none'   dónde debe vivir el registro
//   source: 'de' | 'wiki'                                          origen del blob entregado
//   prev: ¿había entrada previa en la caché para ese imageName?
//   refChanged: ¿la referencia pedida (sufijo DE / título wiki) difiere de la de la entrada previa?   requested:false → no se pidió ninguna
//   fetched: ¿esta corrida descargó y decodificó el origen?   prevPixels:false → la entrada previa no tiene pixels válidos
//   pixChanged: ¿los píxeles de origen realmente cambiaron (previa vs servido ahora)?   (sólo con fetched && prevPixels)
//   revalidate / viaRevalidate / revalidationError / deFailure: declaraciones de esta corrida
//   delivers: 'previous' | 'new'   y color: color de origen esperado del blob en --out;  prevOut: bytes del --out de la entrega previa
//   usedReference (fallback), wikiTitle / capture (wiki), cand { evidence, outcome, relation, candidateTitle } (wikiCandidates)
// Vocabulario del juez y valores OBSERVADOS Y VERIFICADOS contra la verdad (se registran sólo cuando judge() termina sin fallar).
const VOCAB = {
  relation: ['mismo-archivo', 'otro-archivo', 'sin-candidato', 'sin-entrega'],
  outcome: ['descargado', 'no-escrito', 'descarga-fallida', 'ambiguo', 'sin-candidato'],
  reference: ['nueva', 'igual', 'sin-previa', 'sin-referencia'],
  pixels: ['identicos', 'distintos', 'no-comprobado', 'sin-previa'],
  freshness: ['no-comprobada', 'revalidada'],
  identityAtCapture: ['id-exacto', 'no-confirmada', 'desconocida', 'declarada'],
  origin: ['de', 'wiki', 'excepcion'],
  evidence: ['id-exacto', 'nombre-unico-no-confirmado', 'ambigua-o-contradictoria', 'sin-datos'],
};
const SEEN = Object.fromEntries(Object.keys(VOCAB).map((k) => [k, new Set()]));
const BAD_WORDS = /anticuad|obsolet|desactualiz|stale|outdated/i;
const keysFor = (kind, T) => {
  const wiki = T.source === 'wiki';
  const k = {
    written: T.source === 'excepcion' ? ['change', 'identityAtCapture', 'imageName', 'origin', 'provenance', 'sha256'] : wiki ? ['change', 'identityAtCapture', 'imageName', 'origin', 'sha256', 'textureLocation', 'wikiTitle'] : ['change', 'imageName', 'textureLocation'],
    cached: wiki ? ['change', 'freshness', 'identityAtCapture', 'imageName', 'origin', 'sha256', 'textureLocation', 'wikiTitle'] : ['change', 'freshness', 'imageName', 'sha256', 'textureLocation'],
    fallback: wiki
      ? ['change', 'error', 'identityAtCapture', 'imageName', 'processor', 'requestedTextureLocation', 'sha256', 'usedOrigin', 'usedSource', 'usedTextureLocation', 'wikiTitle']
      : ['change', 'error', 'imageName', 'processor', 'requestedTextureLocation', 'sha256', 'usedSource', 'usedTextureLocation'],
    existing: ['imageName'],
  }[kind].slice();
  if (kind === 'written' && T.viaRevalidate) k.push('freshness');
  if (kind === 'cached' && T.revalidationError) k.push('revalidationError');
  if (wiki && T.deFailure && kind !== 'fallback' && kind !== 'existing') k.push('deFailure');
  return k.sort();
};

async function judge(w, run, truth, { tol = 3 } = {}) {
  const rep = run.rep;
  const where = (n) => `[${run.label}] ${n}`;
  assert.ok(rep, `[${run.label}] sin reporte (stderr: ${run.stderr ?? ''})`);
  assert.doesNotMatch(JSON.stringify(rep) + (run.stderr ?? ''), BAD_WORDS, `[${run.label}] el juez no afirma antigüedad`);
  const pend = []; // [vocabulario, valor] verificados: se confirman al final, sólo si todo lo demás pasó
  const recs = {};
  for (const kind of ['written', 'cached', 'fallback', 'existing']) for (const r of rep[kind] ?? []) (recs[r.imageName] ??= []).push({ kind, rec: r });
  // 17: ningún registro sobre algo que la verdad no declara.
  for (const name of Object.keys(recs)) assert.ok(name in truth, where(`el juez afirma algo de ${name} sin verdad declarada: ${JSON.stringify(recs[name])}`));
  for (const [name, T] of Object.entries(truth)) {
    const mine = recs[name] ?? [];
    // wikiCandidates[]: SIEMPRE se deriva la relation esperada de la verdad (título del candidato declarado vs título del archivo realmente
    // entregado) y se compara con la del reporte; evidence/outcome/candidateTitle también se comparan con lo declarado.
    if (T.cand) {
      const delivered = ['written', 'cached', 'fallback'].includes(T.kind);
      const deliveredTitle = delivered ? (T.source === 'wiki' ? T.wikiTitle : null) : undefined; // null: se entregó una copia DE (sin título wiki)
      const relation = T.cand.candidateTitle === null ? 'sin-candidato' : !delivered ? 'sin-entrega' : T.cand.candidateTitle === deliveredTitle ? 'mismo-archivo' : 'otro-archivo';
      if (T.cand.relation !== undefined) assert.equal(T.cand.relation, relation, where(`${name}: la relation declarada en la verdad es incoherente con los títulos`));
      const c = (rep.wikiCandidates ?? []).filter((x) => x.imageName === name);
      assert.equal(c.length, 1, where(`${name}: un elemento de wikiCandidates`));
      assert.deepEqual({ evidence: c[0].evidence, outcome: c[0].outcome, relation: c[0].relation, candidateTitle: c[0].candidateTitle }, { evidence: T.cand.evidence, outcome: T.cand.outcome, relation, candidateTitle: T.cand.candidateTitle }, where(`${name}: wikiCandidates (relation derivada de los títulos: candidato ${T.cand.candidateTitle} vs entregado ${deliveredTitle})`));
      pend.push(['relation', c[0].relation], ['outcome', c[0].outcome], ['evidence', c[0].evidence]);
    }
    if (T.kind === 'none') {
      assert.deepEqual(mine, [], where(`${name}: no debe haber registro`));
      if (!T.fileExists) assert.equal(await w.outBytes(run, name), null, where(`${name}: no debe haber archivo`));
      continue;
    }
    assert.equal(mine.length, 1, where(`${name}: exactamente un registro (hay ${mine.length}: ${JSON.stringify(mine)})`));
    const { kind, rec } = mine[0];
    assert.equal(kind, T.kind, where(`${name}: el registro vive en ${kind}, la verdad dice ${T.kind}`));
    assert.deepEqual(Object.keys(rec).sort(), keysFor(kind, T), where(`${name}: claves exactas de ${kind}`));
    if (kind === 'existing') continue;
    const bytes = await w.outBytes(run, name);
    assert.ok(bytes, where(`${name}: el archivo entregado existe`));
    // Qué blob quedó realmente en --out.
    if (T.color) {
      const px = await firstPixel(bytes);
      for (let i = 0; i < 3; i++) assert.ok(Math.abs(px[i] - T.color[i]) <= tol, where(`${name}: el archivo entregado tiene el color ${px} y la verdad dice ${T.color}`));
    }
    if (T.delivers === 'previous' && T.prevOut) assert.deepEqual(bytes, T.prevOut, where(`${name}: se entrega el blob previo byte a byte`));
    if ('sha256' in rec) assert.equal(rec.sha256, sha(bytes), where(`${name}: el sha256 del registro es el del archivo entregado`));
    const origin = T.source ?? 'de';
    if (origin === 'excepcion') {
      assert.equal(rec.origin, 'excepcion');
      assert.equal(rec.identityAtCapture, 'declarada');
      assert.equal(rec.provenance, T.provenance);
      pend.push(['identityAtCapture', rec.identityAtCapture]);
    } else if (origin === 'wiki') assert.equal(rec.origin ?? rec.usedOrigin, 'wiki');
    else assert.ok(!('origin' in rec) && !('usedOrigin' in rec), where(`${name}: DE no debe inventar otro origen`));
    pend.push(['origin', origin]);
    // change: sólo se afirma lo que se observó.
    const ch = rec.change;
    if (!T.prev) assert.deepEqual(ch, { reference: 'sin-previa', pixels: 'sin-previa' }, where(`${name}: sin entrada previa`));
    else {
      const ref = T.requested === false ? 'sin-referencia' : T.refChanged ? 'nueva' : 'igual';
      const comparable = !!T.fetched && T.prevPixels !== false;
      const px = comparable ? (T.pixChanged ? 'distintos' : 'identicos') : 'no-comprobado';
      assert.deepEqual(ch, { reference: ref, pixels: px }, where(`${name}: change`));
    }
    pend.push(['reference', ch.reference], ['pixels', ch.pixels]);
    // vigencia
    if (kind === 'cached') {
      const want = T.revalidate && T.fetched && T.prevPixels !== false && !T.revalidationError ? 'revalidada' : 'no-comprobada';
      assert.equal(rec.freshness, want, where(`${name}: freshness`));
      pend.push(['freshness', rec.freshness]);
      if (T.revalidationError) assert.ok(typeof rec.revalidationError === 'string' && rec.revalidationError !== '', where(`${name}: revalidationError`));
    }
    if (kind === 'written') assert.equal('freshness' in rec, !!T.viaRevalidate, where(`${name}: freshness sólo si fue revalidación`));
    if (T.viaRevalidate) { assert.equal(rec.freshness, 'revalidada'); pend.push(['freshness', rec.freshness]); }
    if (kind === 'fallback') {
      assert.equal(rec.usedTextureLocation, T.usedReference, where(`${name}: el fallback dice qué referencia entregó`));
      assert.equal(rec.requestedTextureLocation, T.requested === false ? null : T.requestedReference ?? rec.requestedTextureLocation);
    }
    if (T.source === 'wiki') {
      assert.equal(rec.wikiTitle, T.wikiTitle, where(`${name}: wikiTitle del blob`));
      assert.equal(rec.identityAtCapture, T.capture, where(`${name}: identityAtCapture histórica`));
      pend.push(['identityAtCapture', rec.identityAtCapture]);
    }
  }
  // Ningún elemento de wikiCandidates sin verdad declarada.
  for (const c of rep.wikiCandidates ?? []) assert.ok(truth[c.imageName]?.cand, where(`wikiCandidates afirma algo de ${c.imageName} sin verdad declarada`));
  for (const [k, v] of pend) SEEN[k].add(v);
}
const NEW = (color, extra = {}) => ({ prev: false, kind: 'written', delivers: 'new', color, fetched: true, ...extra });
const CHG = (color, over) => ({ prev: true, kind: 'written', delivers: 'new', color, fetched: true, ...over });
const CACHED = (color, prevRun, over = {}) => ({ prev: true, kind: 'cached', delivers: 'previous', color, refChanged: false, fetched: false, ...over });

async function single(t, { color = RED, name = 'A.png', sfx = '00_v1' } = {}) {
  const w = await world(t);
  w.item('/A', name);
  w.point('/A', P(name, sfx), await png(color));
  return w;
}

// ======================================== LOS 17 CASOS ========================================
test('caso 1: el sufijo DE cambia con los MISMOS bytes → nueva / identicos (y la salida es la misma)', async (t) => {
  const w = await single(t);
  const r1 = await w.run('v1');
  await judge(w, r1, { 'A.png': NEW(RED) });
  w.point('/A', P('A.png', '00_v2'), w.tex.get(P('A.png', '00_v1')));
  const r2 = await w.run('v2');
  await judge(w, r2, { 'A.png': CHG(RED, { refChanged: true, pixChanged: false }) });
  assert.deepEqual(await w.outBytes(r2, 'A.png'), await w.outBytes(r1, 'A.png'));
});

test('caso 2: el sufijo cambia con bytes DISTINTOS pero píxeles IGUALES (re-codificado) → nunca distintos', async (t) => {
  const w = await single(t);
  const r1 = await w.run('v1');
  await judge(w, r1, { 'A.png': NEW(RED) });
  const re = await recode(w.tex.get(P('A.png', '00_v1')));
  assert.notDeepEqual(re, w.tex.get(P('A.png', '00_v1'))); // precondición: bytes de origen distintos
  w.point('/A', P('A.png', '00_v2'), re);
  const r2 = await w.run('v2');
  await judge(w, r2, { 'A.png': CHG(RED, { refChanged: true, pixChanged: false }) });
});

test('caso 3: el sufijo cambia con píxeles DISTINTOS → nueva / distintos y se entrega la imagen nueva', async (t) => {
  const w = await single(t);
  const r1 = await w.run('v1');
  await judge(w, r1, { 'A.png': NEW(RED) });
  w.point('/A', P('A.png', '00_v2'), await png(BLUE));
  const r2 = await w.run('v2');
  await judge(w, r2, { 'A.png': CHG(BLUE, { refChanged: true, pixChanged: true }) });
});

test('caso 4: MISMO sufijo con contenido cambiado en el servidor → sin --revalidate no-comprobada y salida vieja; con --revalidate distintos y written', async (t) => {
  const w = await single(t);
  const r1 = await w.run('v1');
  await judge(w, r1, { 'A.png': NEW(RED) });
  w.tex.set(P('A.png', '00_v1'), await png(GREEN)); // DE cambió el contenido bajo el MISMO sufijo
  const r2 = await w.run('v2');
  assert.deepEqual(r2.hits, [], 'sin --revalidate no se consulta la fuente');
  await judge(w, r2, { 'A.png': CACHED(RED, r1, { prevOut: await w.outBytes(r1, 'A.png') }) });
  assert.deepEqual(await w.outBytes(r2, 'A.png'), await w.outBytes(r1, 'A.png')); // la salida sigue siendo la vieja
  const r3 = await w.run('v3', { revalidate: true });
  assert.equal(r3.hits.length, 1);
  await judge(w, r3, { 'A.png': CHG(GREEN, { refChanged: false, pixChanged: true, revalidate: true, viaRevalidate: true }) });
  // Después de revalidar, la caché guarda la imagen nueva: lo siguiente se entrega desde ella (GREEN) sin afirmar vigencia.
  const r4 = await w.run('v4');
  await judge(w, r4, { 'A.png': CACHED(GREEN, r3, { prevOut: await w.outBytes(r3, 'A.png') }) });
  // Y revalidar otra vez con el origen sin cambios → revalidada / identicos, y se entrega el blob previo (cached).
  const r5 = await w.run('v5', { revalidate: true });
  await judge(w, r5, { 'A.png': CACHED(GREEN, r4, { fetched: true, pixChanged: false, revalidate: true, prevOut: await w.outBytes(r4, 'A.png') }) });
});

test('caso 5: el sufijo vuelve a uno anterior (rollback) → nueva respecto a la ENTRADA PREVIA (no a la historia), con píxeles comparados', async (t) => {
  const w = await single(t, { sfx: 's1' });
  const r1 = await w.run('v1');
  await judge(w, r1, { 'A.png': NEW(RED) });
  w.point('/A', P('A.png', 's2'), await png(BLUE));
  const r2 = await w.run('v2');
  await judge(w, r2, { 'A.png': CHG(BLUE, { refChanged: true, pixChanged: true }) });
  w.point('/A', P('A.png', 's1')); // vuelve a s1 (su contenido sigue servido: ROJO)
  const r3 = await w.run('v3');
  await judge(w, r3, { 'A.png': CHG(RED, { refChanged: true, pixChanged: true }) });
});

test('caso 6: cambio de procesador con el mismo origen (API con processorId) → igual / identicos, nunca distintos aunque cambie el hash de salida', async (t) => {
  const w = await single(t);
  const p1 = (b) => sharp(b).png().toBuffer();
  const p2 = (b) => sharp(b).png({ compressionLevel: 1 }).toBuffer();
  const r1 = await w.api('v1', { processorId: 'p1', process: p1 });
  await judge(w, r1, { 'A.png': NEW(RED) });
  const r2 = await w.api('v2', { processorId: 'p2', process: p2 });
  await judge(w, r2, { 'A.png': CHG(RED, { refChanged: false, pixChanged: false }) });
  assert.notDeepEqual(await w.outBytes(r2, 'A.png'), await w.outBytes(r1, 'A.png')); // el hash de SALIDA sí cambió
});

test('caso 7a: caché borrada (directorio nuevo) → todo sin-previa; nada se presenta como cached', async (t) => {
  const w = await single(t);
  const r1 = await w.run('v1');
  await judge(w, r1, { 'A.png': NEW(RED) });
  const r2 = await w.run('v2', { cache: join(w.dir, 'cache-nueva') });
  await judge(w, r2, { 'A.png': NEW(RED) });
});

test('caso 7b: blob corrupto → se informa cacheInvalid, se vuelve a la fuente y se entrega written (nunca cached)', async (t) => {
  const w = await single(t);
  const r1 = await w.run('v1');
  await judge(w, r1, { 'A.png': NEW(RED) });
  for (const f of await readdir(join(w.cache, 'blobs'))) await writeFile(join(w.cache, 'blobs', f), 'corrupto');
  const r2 = await w.run('v2');
  assert.deepEqual(r2.rep.cacheInvalid.map((c) => [c.imageName, c.reason]), [['A.png', 'huella-no-coincide']]);
  await judge(w, r2, { 'A.png': CHG(RED, { refChanged: false, pixChanged: false }) });
});

for (const [nombre, mutar] of [
  ['índice v1 sin pixels', (e) => { delete e['A.png'].pixels; }],
  ['pixels corruptos (sha256 inválido)', (e) => { e['A.png'].pixels = { sha256: 'x', width: 1, height: 1 }; }],
  ['pixels con sha256 en MAYÚSCULAS', (e) => { e['A.png'].pixels = { ...e['A.png'].pixels, sha256: e['A.png'].pixels.sha256.toUpperCase() }; }],
]) {
  test(`caso 7c: ${nombre} → no-comprobado (nunca identicos/distintos por inferencia), también con --revalidate y al cambiar el sufijo`, async (t) => {
    const w = await single(t);
    const r1 = await w.run('v1');
    await judge(w, r1, { 'A.png': NEW(RED) });
    await w.mutateIndex(mutar);
    const r2 = await w.run('v2');
    await judge(w, r2, { 'A.png': CACHED(RED, r1, { prevPixels: false, prevOut: await w.outBytes(r1, 'A.png') }) });
    const r3 = await w.run('v3', { revalidate: true });
    await judge(w, r3, { 'A.png': CACHED(RED, r2, { prevPixels: false, fetched: true, revalidate: true, prevOut: await w.outBytes(r1, 'A.png') }) });
    w.point('/A', P('A.png', '00_v2'), await png(BLUE)); // cambia el sufijo y los píxeles, pero la previa no es comparable
    const r4 = await w.run('v4');
    await judge(w, r4, { 'A.png': CHG(BLUE, { refChanged: true, pixChanged: true, prevPixels: false }) });
    // Con el blob nuevo la entrada ya tiene pixels válidos: la siguiente transición vuelve a ser comparable.
    w.point('/A', P('A.png', '00_v3'), await png(YELLOW));
    const r5 = await w.run('v5');
    await judge(w, r5, { 'A.png': CHG(YELLOW, { refChanged: true, pixChanged: true }) });
  });
}

test('caso 8: corrida con el servidor cortado a mitad → ninguna afirmación a medias; la siguiente corrida es coherente (sin previa fantasma)', async (t) => {
  const w = await world(t);
  for (const [u, n, c] of [['/A', 'A.png', RED], ['/B', 'B.png', BLUE], ['/C', 'C.png', GREEN]]) { w.item(u, n); w.point(u, P(n, 'v1'), await png(c)); }
  w.cutAt = 2; // el servidor corta la 2.ª petición de textura
  const r1 = await w.run('v1');
  assert.equal(r1.code, 1);
  assert.deepEqual(r1.rep.failed.map((f) => f.imageName), ['B.png']);
  await judge(w, r1, { 'A.png': NEW(RED), 'B.png': { kind: 'none' }, 'C.png': NEW(GREEN) });
  assert.ok(!(await readdir(r1.outDir)).includes('B.png'));
  w.cutAt = null;
  const r2 = await w.run('v2');
  assert.equal(r2.code, 0);
  assert.deepEqual(r2.hits, [P('B.png', 'v1')], 'sólo se pide lo que faltaba');
  await judge(w, r2, {
    'A.png': CACHED(RED, r1, { prevOut: await w.outBytes(r1, 'A.png') }),
    'B.png': NEW(BLUE), // sin entrada previa: el corte no dejó nada afirmado
    'C.png': CACHED(GREEN, r1, { prevOut: await w.outBytes(r1, 'C.png') }),
  });
});

test('caso 8b: proceso MATADO a mitad (cliente cuelga en la 2.ª imagen) → candado huérfano informado, nada a medias; tras retirarlo la corrida es coherente', async (t) => {
  const w = await world(t);
  for (const [u, n, c] of [['/A', 'A.png', RED], ['/B', 'B.png', BLUE], ['/C', 'C.png', GREEN]]) { w.item(u, n); w.point(u, P(n, 'v1'), await png(c)); }
  w.stallAt = 2;
  const { args, outDir } = await w.prepare('v1');
  const killed = await new Promise((resolve) => {
    const child = spawn(process.execPath, [CLI, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '', stderr = '';
    child.stdout.on('data', (d) => { stdout += d; });
    child.stderr.on('data', (d) => { stderr += d; });
    const timer = setTimeout(() => child.kill('SIGKILL'), 30_000);
    w.onStall = () => child.kill('SIGKILL');
    child.on('exit', (code, signal) => { clearTimeout(timer); resolve({ code, signal, stdout, stderr }); });
  });
  assert.equal(killed.signal, 'SIGKILL');
  assert.equal(killed.stdout, ''); // el reporte no se emitió: no hay afirmaciones a medias
  assert.deepEqual((await readdir(outDir)).sort(), ['A.png']); // sólo lo terminado antes del corte
  w.stallAt = null; w.onStall = null;
  // La siguiente corrida NO finge normalidad: el candado huérfano se informa.
  const r2 = await w.run('v2');
  assert.equal(r2.code, 1);
  assert.equal(r2.stdout, '');
  assert.match(r2.stderr, /en uso/);
  // Tras retirar el candado a mano (como documenta la CLI), la corrida es coherente: A está en caché, B y C no tienen previa.
  await rm(join(w.cache, '.lock'), { recursive: true, force: true });
  const r3 = await w.run('v3');
  assert.equal(r3.code, 0);
  await judge(w, r3, {
    'A.png': CACHED(RED, null, { prevOut: await readFile(join(outDir, 'A.png')) }),
    'B.png': NEW(BLUE),
    'C.png': NEW(GREEN),
  });
});

test('caso 9: dos ítems comparten la misma textura y sólo uno cambia → el otro queda cached/no-comprobado, sólo se pide lo cambiado', async (t) => {
  const w = await world(t);
  const shared = await png(RED);
  w.item('/A', 'A.png'); w.item('/B', 'B.png');
  w.point('/A', P('Shared.png', 's1'), shared); w.point('/B', P('Shared.png', 's1'));
  const r1 = await w.run('v1');
  await judge(w, r1, { 'A.png': NEW(RED), 'B.png': NEW(RED) });
  w.point('/B', P('Shared.png', 's2'), await png(BLUE)); // sólo B cambia de textura
  const r2 = await w.run('v2');
  assert.deepEqual(r2.hits, [P('Shared.png', 's2')]);
  await judge(w, r2, {
    'A.png': CACHED(RED, r1, { prevOut: await w.outBytes(r1, 'A.png') }),
    'B.png': CHG(BLUE, { refChanged: true, pixChanged: true }),
  });
});

test('caso 10: el ítem cambia de image_name → el nombre nuevo no tiene previa y el viejo no recibe ninguna afirmación', async (t) => {
  const w = await single(t);
  const r1 = await w.run('v1');
  await judge(w, r1, { 'A.png': NEW(RED) });
  w.items[0].image_name = 'A2.png';
  const r2 = await w.run('v2');
  await judge(w, r2, { 'A2.png': NEW(RED) }); // 'A.png' no está en la verdad: cualquier registro suyo haría fallar al juez
  assert.deepEqual(await readdir(r2.outDir), ['A2.png']);
});

test('caso 11: el ítem desaparece del manifest → missing sin afirmaciones; con wiki activa la copia previa va como fallback sin-referencia; el snapshot registra la baja', async (t) => {
  const w = await world(t);
  w.item('/A', 'A.png'); w.item('/B', 'B.png');
  w.point('/A', P('A.png', 'v1'), await png(RED)); w.point('/B', P('B.png', 'v1'), await png(BLUE));
  const snapOut = join(w.dir, 'snap', 'de-export-manifest.json');
  const snapArgs = ['--out', snapOut, '--index-url', `${w.de}/index_en.txt.lzma`, '--base-url', w.de];
  const r1 = await w.run('v1');
  await judge(w, r1, { 'A.png': NEW(RED), 'B.png': NEW(BLUE) });
  const s1 = await snapCli(snapArgs);
  assert.equal(JSON.parse(s1.stdout).entries, 2);
  w.refs.delete('/A'); w.hash = '00_world_v2'; // /A sale del manifest
  const r2 = await w.run('v2');
  assert.deepEqual(r2.rep.missing.map((m) => m.uniqueName), ['/A']);
  await judge(w, r2, { 'A.png': { kind: 'none' }, 'B.png': CACHED(BLUE, r1, { prevOut: await w.outBytes(r1, 'B.png') }) });
  const s2 = JSON.parse((await snapCli(snapArgs)).stdout);
  assert.deepEqual([s2.status, s2.removed, s2.added, s2.changed, s2.entries], ['updated', 1, 0, 0, 1]);
  const r3 = await w.run('v3', { wiki: [] });
  await judge(w, r3, {
    'A.png': { prev: true, kind: 'fallback', delivers: 'previous', color: RED, requested: false, refChanged: true, fetched: false, usedReference: P('A.png', 'v1') },
    'B.png': CACHED(BLUE, r1, { prevOut: await w.outBytes(r1, 'B.png') }),
  });
});

test('caso 12: colisión nueva en v2 (dos ítems, mismo image_name, texturas distintas) → ninguno se produce ni se afirma; v3 vuelve a ser coherente con la caché intacta', async (t) => {
  const w = await world(t);
  w.item('/A', 'A.png'); w.item('/B', 'B.png');
  w.point('/A', P('A.png', 'a1'), await png(RED)); w.point('/B', P('B.png', 'b1'), await png(BLUE));
  const r1 = await w.run('v1');
  await judge(w, r1, { 'A.png': NEW(RED), 'B.png': NEW(BLUE) });
  w.items[1].image_name = 'A.png'; // /B ahora quiere el mismo nombre con otra textura
  const r2 = await w.run('v2');
  assert.equal(r2.rep.collisions.length, 1);
  await judge(w, r2, { 'A.png': { kind: 'none' } });
  assert.deepEqual(await readdir(r2.outDir), []);
  w.items[1].image_name = 'B.png';
  const r3 = await w.run('v3');
  await judge(w, r3, {
    'A.png': CACHED(RED, r1, { prevOut: await w.outBytes(r1, 'A.png') }),
    'B.png': CACHED(BLUE, r1, { prevOut: await w.outBytes(r1, 'B.png') }),
  });
});

const WT = 'File:Alpha_Icon.png';
const wikiItem = async (t, color = RED) => {
  const w = await world(t); // el ítem NO tiene entrada DE: la imagen sale de la wiki
  w.item('/A', 'A.png', 'Alpha');
  w.wikiFiles.set('Alpha_Icon.png', await png(color));
  return w;
};
const ID_CAND = [{ uniqueName: '/A', name: 'Alpha', icon: 'Alpha_Icon.png' }];
const CAND = (title = WT, evidence = 'id-exacto', outcome = 'descargado') => ({ evidence, outcome, candidateTitle: title });
const WIKI_T = (color, over = {}) => ({ source: 'wiki', wikiTitle: WT, capture: 'id-exacto', color, ...over });

test('caso 13: wiki, archivo reemplazado bajo el MISMO título → sin --revalidate no-comprobada y salida vieja; con --revalidate written (distintos), claves exactas y wiki[] con url', async (t) => {
  const w = await wikiItem(t);
  const r1 = await w.run('v1', { wiki: ID_CAND });
  await judge(w, r1, { 'A.png': { ...NEW(RED), ...WIKI_T(RED), cand: { evidence: 'id-exacto', outcome: 'descargado', relation: 'mismo-archivo', candidateTitle: WT } } });
  w.wikiFiles.set('Alpha_Icon.png', await png(BLUE)); // la wiki reemplazó el archivo bajo el mismo título
  const r2 = await w.run('v2', { wiki: ID_CAND });
  assert.equal(r2.wikiImgHits, 0, 'sin --revalidate no se descarga');
  await judge(w, r2, { 'A.png': { ...CACHED(RED, r1, { prevOut: await w.outBytes(r1, 'A.png') }), ...WIKI_T(RED), cand: { evidence: 'id-exacto', outcome: 'descargado', relation: 'mismo-archivo', candidateTitle: WT } } });
  const r3 = await w.run('v3', { wiki: ID_CAND, revalidate: true });
  await judge(w, r3, { 'A.png': { ...CHG(BLUE, { refChanged: false, pixChanged: true, revalidate: true, viaRevalidate: true }), ...WIKI_T(BLUE), cand: { evidence: 'id-exacto', outcome: 'descargado', relation: 'mismo-archivo', candidateTitle: WT } } });
  assert.equal(r3.rep.wiki.length, 1); // la descarga nueva también consta en wiki[] con su url
  assert.match(r3.rep.wiki[0].url, /\/img\/Alpha_Icon\.png$/);
  assert.equal(r3.rep.wiki[0].wikiTitle, WT);
});

test('caso 14: el candidato pasa de ID exacto a ambiguo → se conserva la copia (identityAtCapture histórica id-exacto) y la evidencia actual va aparte como ambigua; no se pide ninguna imagen', async (t) => {
  const w = await wikiItem(t);
  const r1 = await w.run('v1', { wiki: ID_CAND });
  await judge(w, r1, { 'A.png': { ...NEW(RED), ...WIKI_T(RED), cand: CAND() } });
  w.wikiFiles.set('Otra_Icon.png', await png(GREEN));
  const AMB = [{ uniqueName: '/X', name: 'Alpha', icon: 'Alpha_Icon.png' }, { uniqueName: '/Y', name: 'Alpha', icon: 'Otra_Icon.png' }];
  const r2 = await w.run('v2', { wiki: AMB });
  assert.equal(r2.wikiImgHits, 0);
  await judge(w, r2, {
    'A.png': {
      prev: true, kind: 'fallback', delivers: 'previous', color: RED, requested: false, refChanged: true, fetched: false, usedReference: `wiki:${WT}`, ...WIKI_T(RED),
      cand: { evidence: 'ambigua-o-contradictoria', outcome: 'ambiguo', relation: 'sin-candidato', candidateTitle: null },
    },
  });
});

const BETA_T = 'File:Beta_Icon.png';
const B_CAND = [{ uniqueName: '/A', name: 'Alpha', icon: 'Beta_Icon.png' }];

test('caso 14b: v1 wiki entrega A; v2 el candidato pasa a B y la descarga de B FALLA → fallback de A con relation otro-archivo (la verdad: son archivos distintos); v3 B ok → mismo-archivo', async (t) => {
  const w = await wikiItem(t);
  const r1 = await w.run('v1', { wiki: ID_CAND });
  await judge(w, r1, { 'A.png': { ...NEW(RED), ...WIKI_T(RED), cand: CAND() } });
  w.wikiFiles.set('Beta_Icon.png', await png(GREEN));
  w.wikiFail.add('Beta_Icon.png'); // la descarga de B falla
  const r2 = await w.run('v2', { wiki: B_CAND });
  assert.equal(r2.code, 0);
  await judge(w, r2, {
    'A.png': {
      prev: true, kind: 'fallback', delivers: 'previous', color: RED, requested: false, refChanged: true, fetched: false, usedReference: `wiki:${WT}`, ...WIKI_T(RED),
      prevOut: await w.outBytes(r1, 'A.png'), cand: CAND(BETA_T, 'id-exacto', 'descarga-fallida'),
    },
  });
  assert.equal(r2.rep.wikiCandidates[0].relation, 'otro-archivo'); // el candidato (B) NO es el archivo entregado (A)
  assert.equal(r2.rep.fallback[0].wikiTitle, WT); // y el registro entregado sigue describiendo A, nunca B
  w.wikiFail.clear();
  const r3 = await w.run('v3', { wiki: B_CAND });
  await judge(w, r3, { 'A.png': { ...CHG(GREEN, { refChanged: true, pixChanged: true }), ...WIKI_T(GREEN), wikiTitle: BETA_T, cand: CAND(BETA_T) } });
  assert.equal(r3.rep.wikiCandidates[0].relation, 'mismo-archivo'); // aquí sí: el candidato es el archivo entregado
});

test('caso 14c: v1 wiki entrega A; v2 DE falla (503) y el candidato B también falla → fallback de la copia wiki A con relation otro-archivo', async (t) => {
  const w = await wikiItem(t);
  const r1 = await w.run('v1', { wiki: ID_CAND });
  await judge(w, r1, { 'A.png': { ...NEW(RED), ...WIKI_T(RED), cand: CAND() } });
  w.point('/A', P('A.png', 'v1'), await png(BLUE)); // ahora el ítem tiene entrada DE...
  w.failTex.set(P('A.png', 'v1'), 503); // ...pero DE falla
  w.wikiFiles.set('Beta_Icon.png', await png(GREEN));
  w.wikiFail.add('Beta_Icon.png'); // y B también
  const r2 = await w.run('v2', { wiki: B_CAND });
  assert.equal(r2.code, 0);
  assert.deepEqual(r2.rep.failed, []);
  await judge(w, r2, {
    'A.png': {
      prev: true, kind: 'fallback', delivers: 'previous', color: RED, refChanged: true, requestedReference: P('A.png', 'v1'), fetched: false, usedReference: `wiki:${WT}`, ...WIKI_T(RED),
      prevOut: await w.outBytes(r1, 'A.png'), cand: CAND(BETA_T, 'id-exacto', 'descarga-fallida'),
    },
  });
  assert.equal(r2.rep.wikiCandidates[0].relation, 'otro-archivo');
});

test('caso 15: DE falla en v2 tras v1 OK → el fallback dice que es la copia de v1 (referencia usada), con el error real y sin afirmar vigencia; v3 no se contamina', async (t) => {
  const w = await single(t, { sfx: 'v1' });
  const r1 = await w.run('v1');
  await judge(w, r1, { 'A.png': NEW(RED) });
  w.point('/A', P('A.png', 'v2'), await png(BLUE));
  w.failTex.set(P('A.png', 'v2'), 503);
  const r2 = await w.run('v2');
  assert.equal(r2.code, 0);
  assert.match(r2.rep.fallback[0].error, /503/);
  assert.match(r2.stderr, /respaldo previo/);
  await judge(w, r2, { 'A.png': { prev: true, kind: 'fallback', delivers: 'previous', color: RED, refChanged: true, fetched: false, usedReference: P('A.png', 'v1'), prevOut: await w.outBytes(r1, 'A.png') } });
  // Con --revalidate y la fuente caída el acierto de caché se entrega sin afirmar vigencia y con la causa.
  w.point('/A', P('A.png', 'v1'));
  w.failTex.set(P('A.png', 'v1'), 503);
  const r3 = await w.run('v3', { revalidate: true });
  await judge(w, r3, { 'A.png': CACHED(RED, r1, { revalidate: true, revalidationError: true, prevOut: await w.outBytes(r1, 'A.png') }) });
  assert.match(r3.rep.cached[0].revalidationError, /503/);
  // La fuente se recupera con un sufijo nuevo: la caché seguía siendo la de v1 (el fallo no la tocó).
  w.failTex.clear();
  w.point('/A', P('A.png', 'v4'), await png(YELLOW));
  const r4 = await w.run('v4');
  await judge(w, r4, { 'A.png': CHG(YELLOW, { refChanged: true, pixChanged: true }) });
});

test('caso 16: determinismo — corridas idénticas dan reportes idénticos; el reporte no contiene campos temporales', async (t) => {
  const mk = async () => {
    const w = await world(t);
    w.item('/A', 'A.png'); w.item('/B', 'B.png');
    w.point('/A', P('A.png', 'v1'), await png(RED)); w.point('/B', P('B.png', 'v1'), await png(BLUE));
    return w;
  };
  // (1) mundos idénticos con cachés vacías → stdout idéntico (salvo las rutas de cada mundo, que se normalizan) y salidas byte-idénticas.
  const w1 = await mk();
  const w2 = await mk();
  const a = await w1.run('v1');
  const b = await w2.run('v1');
  const norm = (run, w) => run.stdout.split(w.port.toString()).join('PORT');
  assert.equal(norm(a, w1), norm(b, w2));
  assert.deepEqual(await w1.outBytes(a, 'A.png'), await w2.outBytes(b, 'A.png'));
  assert.deepEqual(await w1.outBytes(a, 'B.png'), await w2.outBytes(b, 'B.png'));
  // (2) régimen estable: dos corridas consecutivas sobre la misma caché dan el mismo reporte.
  const c = await w1.run('v2');
  const d = await w1.run('v3');
  assert.equal(c.stdout, d.stdout);
  // (3) campos temporales: no hay ninguno (ni fechas ISO, ni timestamps, ni duraciones) en ningún reporte.
  for (const run of [a, b, c, d]) assert.doesNotMatch(run.stdout, /\d{4}-\d{2}-\d{2}|timestamp|duration|elapsed|mtime|\bms\b/i);
});

test('caso 17: auditoría genérica — corrida mixta con TODAS las situaciones; el juez declara exactamente lo que ocurrió y nada más', async (t) => {
  const w = await world(t);
  const items = [['/A', 'A.png', RED], ['/B', 'B.png', RED], ['/C', 'C.png', RED], ['/D', 'D.png', RED], ['/F', 'F.png', RED]];
  for (const [u, n, c] of items) { w.item(u, n); w.point(u, P(n, 'v1'), await png(c)); }
  const r1 = await w.run('v1');
  await judge(w, r1, Object.fromEntries(items.map(([, n, c]) => [n, NEW(c)])));
  // v2: A sin cambios; B sufijo nuevo mismos bytes; C sufijo nuevo píxeles distintos; D sufijo nuevo con la fuente caída; E ítem nuevo; F sale del manifest.
  w.point('/B', P('B.png', 'v2'), w.tex.get(P('B.png', 'v1')));
  w.point('/C', P('C.png', 'v2'), await png(BLUE));
  w.point('/D', P('D.png', 'v2'), await png(GREEN)); w.failTex.set(P('D.png', 'v2'), 500);
  w.item('/E', 'E.png'); w.point('/E', P('E.png', 'v1'), await png(YELLOW));
  w.refs.delete('/F');
  const r2 = await w.run('v2');
  assert.equal(r2.code, 0);
  await judge(w, r2, {
    'A.png': CACHED(RED, r1, { prevOut: await w.outBytes(r1, 'A.png') }),
    'B.png': CHG(RED, { refChanged: true, pixChanged: false }),
    'C.png': CHG(BLUE, { refChanged: true, pixChanged: true }),
    'D.png': { prev: true, kind: 'fallback', delivers: 'previous', color: RED, refChanged: true, fetched: false, usedReference: P('D.png', 'v1'), prevOut: await w.outBytes(r1, 'D.png') },
    'E.png': NEW(YELLOW),
    'F.png': { kind: 'none' },
  });
});

test('caso 17b (meta): el comparador NO es vacuo — rechaza una afirmación falsa (identicos cuando los píxeles cambiaron) y un registro sin verdad declarada', async (t) => {
  const w = await single(t);
  const r1 = await w.run('v1');
  await judge(w, r1, { 'A.png': NEW(RED) });
  w.point('/A', P('A.png', 'v2'), await png(BLUE));
  const r2 = await w.run('v2');
  const verdad = { 'A.png': CHG(BLUE, { refChanged: true, pixChanged: true }) };
  await judge(w, r2, verdad); // el reporte real cumple
  const mentira = structuredClone(r2); mentira.rep.written[0].change.pixels = 'identicos';
  await assert.rejects(judge(w, mentira, verdad), /change/);
  const frescura = structuredClone(r2); frescura.rep.written[0].freshness = 'revalidada';
  await assert.rejects(judge(w, frescura, verdad), /claves exactas|freshness/);
  await assert.rejects(judge(w, r2, {}), /sin verdad declarada/); // un registro que la verdad no declara
  const otraVerdad = { 'A.png': CHG(BLUE, { refChanged: true, pixChanged: false }) }; // la verdad dice "idénticos": el reporte real ('distintos') debe ser rechazado
  await assert.rejects(judge(w, r2, otraVerdad), /change/);
});

// ======================================== VOCABULARIO: escenarios que producen los valores que ningún otro caso cubría ========================================
test('caso 18: candidato wiki que FALLA sin copia previa → nada entregado: relation sin-entrega + outcome descarga-fallida; luego la wiki se recupera', async (t) => {
  const w = await wikiItem(t);
  w.wikiFail.add('Alpha_Icon.png');
  const r1 = await w.run('v1', { wiki: ID_CAND });
  assert.equal(r1.code, 0);
  assert.deepEqual(r1.rep.written, []);
  await judge(w, r1, { 'A.png': { kind: 'none', cand: CAND(WT, 'id-exacto', 'descarga-fallida') } });
  assert.equal(r1.rep.wikiCandidates[0].relation, 'sin-entrega');
  w.wikiFail.clear();
  const r2 = await w.run('v2', { wiki: ID_CAND });
  await judge(w, r2, { 'A.png': { ...NEW(RED), ...WIKI_T(RED), cand: CAND() } }); // nada quedó a medias: la recuperación es una captura sin previa
});

test('caso 19: sin candidato wiki y sin copia previa → outcome sin-candidato, evidencia sin-datos, relation sin-candidato; nada entregado', async (t) => {
  const w = await wikiItem(t);
  const r1 = await w.run('v1', { wiki: [] });
  await judge(w, r1, { 'A.png': { kind: 'none', cand: { evidence: 'sin-datos', outcome: 'sin-candidato', candidateTitle: null } } });
});

test('caso 20: candidato sólo por nombre único → identityAtCapture no-confirmada y evidencia nombre-unico-no-confirmado (nunca id-exacto)', async (t) => {
  const w = await wikiItem(t);
  const r1 = await w.run('v1', { wiki: [{ uniqueName: '/Otro', name: 'Alpha', icon: 'Alpha_Icon.png' }] });
  await judge(w, r1, { 'A.png': { ...NEW(RED), ...WIKI_T(RED, { capture: 'no-confirmada' }), cand: CAND(WT, 'nombre-unico-no-confirmado') } });
});

test('caso 21: copia wiki en un índice sin identidad guardada → identityAtCapture desconocida (nunca id-exacto por defecto), aunque la evidencia actual sea id-exacto', async (t) => {
  const w = await wikiItem(t);
  const r1 = await w.run('v1', { wiki: ID_CAND });
  await judge(w, r1, { 'A.png': { ...NEW(RED), ...WIKI_T(RED), cand: CAND() } });
  await w.mutateIndex((e) => { delete e['A.png'].identityAtCapture; delete e['A.png'].identity; });
  const r2 = await w.run('v2', { wiki: ID_CAND });
  await judge(w, r2, { 'A.png': { ...CACHED(RED, r1, { prevOut: await w.outBytes(r1, 'A.png') }), ...WIKI_T(RED, { capture: 'desconocida' }), cand: CAND() } });
});

test('caso 22: carrera de destino con la wiki (el archivo aparece durante la descarga) → outcome no-escrito, relation sin-entrega, el archivo previo intacto y ningún registro de entrega', async (t) => {
  const w = await wikiItem(t);
  await mkdir(join(w.dir, 'v1'), { recursive: true });
  w.wikiHooks.push(async () => { await writeFile(join(w.dir, 'v1', 'A.png'), 'previo'); });
  const r1 = await w.run('v1', { wiki: ID_CAND });
  assert.equal(r1.code, 0);
  assert.equal(await readFile(join(w.dir, 'v1', 'A.png'), 'utf8'), 'previo');
  await judge(w, r1, { 'A.png': { kind: 'existing', cand: CAND(WT, 'id-exacto', 'no-escrito') } });
  assert.equal(r1.rep.wikiCandidates[0].relation, 'sin-entrega');
});

// ======================================== PROBES DEL REVISOR DE T9 ========================================
test('probe T9-1: revalidación wiki con píxeles distintos → written con claves exactas (incluye freshness) y wiki[] con url (cubierto también en el caso 13)', async (t) => {
  const w = await wikiItem(t);
  const r1 = await w.run('v1', { wiki: ID_CAND });
  await judge(w, r1, { 'A.png': { ...NEW(RED), ...WIKI_T(RED), cand: CAND() } });
  w.wikiFiles.set('Alpha_Icon.png', await png(YELLOW));
  const r2 = await w.run('v2', { wiki: ID_CAND, revalidate: true });
  assert.deepEqual(r2.rep.cached, []);
  assert.deepEqual(Object.keys(r2.rep.written[0]).sort(), ['change', 'freshness', 'identityAtCapture', 'imageName', 'origin', 'sha256', 'textureLocation', 'wikiTitle']);
  assert.deepEqual(r2.rep.written[0].change, { reference: 'igual', pixels: 'distintos' });
  assert.equal(r2.rep.wiki.length, 1);
  assert.ok(typeof r2.rep.wiki[0].url === 'string' && r2.rep.wiki[0].url.length > 0);
});

test('probe T9-2 (O2): el procesador falla SÓLO en la revalidación → se entrega la copia previa, no-comprobada, revalidationError, sin afirmar distintos', async (t) => {
  const w = await single(t);
  const good = (b) => sharp(b).png().toBuffer();
  const r1 = await w.api('v1', { processorId: 'p', process: good });
  await judge(w, r1, { 'A.png': NEW(RED) });
  w.tex.set(P('A.png', '00_v1'), await png(GREEN)); // el origen cambió bajo el mismo sufijo
  const bad = async () => { throw new Error('procesador roto'); };
  const r2 = await w.api('v2', { processorId: 'p', process: bad, revalidate: true });
  assert.equal(r2.code, 0);
  assert.deepEqual(r2.rep.failed, []);
  // No se pudo completar la revalidación: nada se afirma como observado (ni revalidada ni distintos), y se informa la causa.
  await judge(w, r2, { 'A.png': CACHED(RED, r1, { revalidate: true, revalidationError: true, fetched: false, prevOut: await w.outBytes(r1, 'A.png') }) });
  assert.match(r2.rep.cached[0].revalidationError, /procesador roto/);
});

test('probe T9-3: carrera de destino con --revalidate (el archivo aparece durante la revalidación) → existing, sin cached ni written, el archivo previo intacto', async (t) => {
  const w = await single(t);
  const r1 = await w.run('v1');
  await judge(w, r1, { 'A.png': NEW(RED) });
  w.tex.set(P('A.png', '00_v1'), await png(GREEN)); // con píxeles distintos la revalidación intentaría entregar un blob nuevo
  await mkdir(join(w.dir, 'v2'), { recursive: true });
  w.hooks.push(async () => { await writeFile(join(w.dir, 'v2', 'A.png'), 'previo'); }); // el destino aparece durante la descarga de revalidación
  const r2 = await w.run('v2', { revalidate: true });
  assert.equal(r2.code, 0);
  assert.deepEqual(r2.rep.cached.filter((c) => c.imageName === 'A.png'), []);
  assert.deepEqual(r2.rep.written.filter((c) => c.imageName === 'A.png'), []);
  assert.ok(r2.rep.existing.some((e) => e.imageName === 'A.png'));
  assert.equal(await readFile(join(w.dir, 'v2', 'A.png'), 'utf8'), 'previo');
  await judge(w, r2, { 'A.png': { kind: 'existing' } });
});

// ======================================== EXTRAS (huecos conocidos de T9: revalidación wiki idéntica y cambio de fuente wiki↔DE) ========================================
test('extra A: revalidación wiki con el archivo SIN cambios → cached / revalidada / identicos (claves de cached wiki)', async (t) => {
  const w = await wikiItem(t);
  const r1 = await w.run('v1', { wiki: ID_CAND });
  await judge(w, r1, { 'A.png': { ...NEW(RED), ...WIKI_T(RED), cand: CAND() } });
  const r2 = await w.run('v2', { wiki: ID_CAND, revalidate: true });
  assert.ok(r2.wikiImgHits >= 1, 'se descargó para revalidar');
  await judge(w, r2, { 'A.png': { ...CACHED(RED, r1, { fetched: true, pixChanged: false, revalidate: true, prevOut: await w.outBytes(r1, 'A.png') }), ...WIKI_T(RED), cand: CAND() } });
});

test('extra B: DE falla y la wiki cubre (deFailure HTTP 503, sólo de esta corrida); luego DE vuelve con otra imagen → written DE, referencia nueva y píxeles realmente distintos respecto a la copia wiki', async (t) => {
  const w = await wikiItem(t, RED);
  w.point('/A', P('A.png', 'v1'), await png(BLUE)); // ahora el ítem SÍ tiene entrada DE...
  w.failTex.set(P('A.png', 'v1'), 503); // ...pero DE falla
  const r1 = await w.run('v1', { wiki: ID_CAND });
  assert.equal(r1.code, 0);
  assert.deepEqual(r1.rep.failed, []);
  await judge(w, r1, { 'A.png': { ...NEW(RED), ...WIKI_T(RED), deFailure: true, cand: { evidence: 'id-exacto', outcome: 'descargado', relation: 'mismo-archivo', candidateTitle: WT } } });
  assert.equal(r1.rep.written[0].deFailure, 'HTTP 503'); // el fallo DE de ESTA corrida, sin URL
  assert.doesNotMatch(JSON.stringify(r1.rep.written[0]), /127\.0\.0\.1/);
  w.failTex.clear(); // DE se recupera
  const r2 = await w.run('v2', { wiki: ID_CAND });
  // La entrada previa es la copia wiki (ROJA); el origen DE actual es AZUL: referencia distinta y píxeles distintos de verdad.
  await judge(w, r2, { 'A.png': CHG(BLUE, { refChanged: true, pixChanged: true }) });
  assert.deepEqual(r2.rep.wikiCandidates, []); // DE sirvió: la wiki no se consulta ni se afirma nada de ella
});

// Excepciones declaradas por el ejecutor: bytes sintéticos, procedencia no verificada por el hash.
async function exceptionInput(w, color) {
  const bytes = await png(color);
  const file = join(w.dir, 'declarada.png');
  await writeFile(file, bytes);
  return { bytes, declarations: [{ imageName: 'A.png', file, sha256: sha(bytes), provenance: 'copia declarada' }] };
}
const checkedCli = (r) => { assert.equal(r.code, 0); assert.equal(r.stderr, ''); assert.equal(r.stdout, JSON.stringify(r.rep, null, 2) + '\n'); };

test('T11 S17: wiki fresca y luego caché wiki ganan a excepción declarada y reportan resuelto-por-wiki', async (t) => {
  const w = await wikiItem(t);
  const x = await exceptionInput(w, GREEN);
  const r1 = await w.run('v1', { wiki: ID_CAND, exceptions: x.declarations });
  checkedCli(r1);
  await judge(w, r1, { 'A.png': { ...NEW(RED), ...WIKI_T(RED), cand: CAND() } });
  assert.deepEqual(r1.rep.exceptionsUnused, [{ imageName: 'A.png', reason: 'resuelto-por-wiki' }]);
  assert.notDeepEqual(await w.outBytes(r1, 'A.png'), x.bytes);
  const index = await readFile(join(w.cache, 'index.json'));
  const r2 = await w.run('v2', { wiki: ID_CAND, exceptions: x.declarations });
  checkedCli(r2);
  await judge(w, r2, { 'A.png': { ...CACHED(RED, r1, { prevOut: await w.outBytes(r1, 'A.png') }), ...WIKI_T(RED), cand: CAND() } });
  assert.deepEqual(r2.rep.exceptionsUnused, [{ imageName: 'A.png', reason: 'resuelto-por-wiki' }]);
  assert.deepEqual(await readFile(join(w.cache, 'index.json')), index);
});

test('T11 S17: DE fresca y luego caché DE ganan a excepción declarada y reportan resuelto-por-de', async (t) => {
  const w = await single(t);
  const x = await exceptionInput(w, GREEN);
  const r1 = await w.run('v1', { exceptions: x.declarations });
  checkedCli(r1);
  await judge(w, r1, { 'A.png': NEW(RED) });
  assert.deepEqual(r1.rep.exceptionsUnused, [{ imageName: 'A.png', reason: 'resuelto-por-de' }]);
  assert.notDeepEqual(await w.outBytes(r1, 'A.png'), x.bytes);
  const index = await readFile(join(w.cache, 'index.json'));
  const r2 = await w.run('v2', { exceptions: x.declarations });
  checkedCli(r2);
  await judge(w, r2, { 'A.png': CACHED(RED, r1, { prevOut: await w.outBytes(r1, 'A.png') }) });
  assert.deepEqual(r2.rep.exceptionsUnused, [{ imageName: 'A.png', reason: 'resuelto-por-de' }]);
  assert.deepEqual(await readFile(join(w.cache, 'index.json')), index);
});

test('T11 S4 S13 S17: wiki falla con copia previa; excepción gana, declara procedencia y compara píxeles sin contaminar caché ni evidencia', async (t) => {
  const w = await wikiItem(t);
  const r1 = await w.run('v1', { wiki: ID_CAND });
  checkedCli(r1);
  await judge(w, r1, { 'A.png': { ...NEW(RED), ...WIKI_T(RED), cand: CAND() } });
  const index = await readFile(join(w.cache, 'index.json'));
  const x = await exceptionInput(w, GREEN);
  w.wikiFiles.set('Beta_Icon.png', await png(BLUE));
  w.wikiFail.add('Beta_Icon.png');
  const r2 = await w.run('v2', { wiki: B_CAND, exceptions: x.declarations });
  checkedCli(r2);
  await judge(w, r2, { 'A.png': { ...CHG(GREEN, { refChanged: true, pixChanged: true }), source: 'excepcion', provenance: 'copia declarada', cand: CAND(BETA_T, 'id-exacto', 'descarga-fallida') } });
  assert.deepEqual(await w.outBytes(r2, 'A.png'), x.bytes);
  assert.deepEqual(r2.rep.exceptionsUnused, []);
  assert.deepEqual(await readFile(join(w.cache, 'index.json')), index);
  assert.deepEqual(r2.rep.fallback, []);
  assert.equal(r2.rep.wikiCandidates[0].relation, 'otro-archivo');
});

test('T11 S17: destino existente con excepción no tiene origen inferible y se reporta destino-existente', async (t) => {
  const w = await wikiItem(t);
  const x = await exceptionInput(w, GREEN);
  await mkdir(join(w.dir, 'v1'));
  const old = Buffer.from('origen desconocido');
  await writeFile(join(w.dir, 'v1', 'A.png'), old);
  const r = await w.run('v1', { wiki: ID_CAND, exceptions: x.declarations });
  checkedCli(r);
  await judge(w, r, { 'A.png': { kind: 'existing' } });
  assert.deepEqual(r.rep.exceptionsUnused, [{ imageName: 'A.png', reason: 'destino-existente' }]);
  assert.deepEqual(await w.outBytes(r, 'A.png'), old);
  assert.equal(r.wikiApiHits + r.wikiImgHits, 0);
});

// ======================================== COBERTURA DE VOCABULARIO (debe ir al final) ========================================
// Cada valor del vocabulario documentado del juez debe haber aparecido al menos una vez como verdad COMPROBADA por judge() en alguna corrida.
// Una mutación que haga afirmar un valor nunca ejercitado quedaría invisible: este cierre obliga a que todo el vocabulario tenga escenario.
test('cobertura de vocabulario: todo valor del vocabulario del juez fue observado y verificado contra la verdad al menos una vez', () => {
  const faltan = Object.fromEntries(Object.entries(VOCAB).map(([k, vals]) => [k, vals.filter((v) => !SEEN[k].has(v))]).filter(([, f]) => f.length));
  assert.deepEqual(faltan, {}, `valores del vocabulario sin escenario comprobado: ${JSON.stringify(faltan)}`);
  // y nada fuera del vocabulario documentado
  for (const [k, seen] of Object.entries(SEEN)) assert.deepEqual([...seen].filter((v) => !VOCAB[k].includes(v)), [], `valores observados fuera del vocabulario (${k})`);
});
