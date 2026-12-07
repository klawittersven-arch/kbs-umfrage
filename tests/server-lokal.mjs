// Lokaler Testserver ohne Cloudflare: liefert public/ aus und spielt den Umfrage-Dienst nach
// (gleiche Regeln aus worker/logik.js, Zustand nur im Arbeitsspeicher).
//   node tests/server-lokal.mjs 8788
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as L from '../worker/logik.js';

const PORT = Number(process.argv[2] || 8788);
const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));
const TYPEN = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };
let z = L.zustandErgaenzen(null, Date.now());

function json(res, daten, status = 200) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
  res.end(JSON.stringify(daten));
}

function lesen(req) {
  return new Promise(ok => {
    let t = '';
    req.on('data', c => { t += c; });
    req.on('end', () => { try { ok(JSON.parse(t)); } catch (e) { ok(null); } });
  });
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const jetzt = Date.now();
  if (url.pathname === '/api/stand' && req.method === 'GET') return json(res, L.handyAnsicht(z, url.searchParams.get('geraet')));
  if (url.pathname === '/api/beamer' && req.method === 'GET') return json(res, L.beamerAnsicht(z));
  if (url.pathname === '/api/stimme' && req.method === 'POST') {
    const d = await lesen(req);
    if (!d) return json(res, { fehler: 'ungueltig' }, 400);
    const r = L.abstimmen(z, d.geraet, d.frage, d.wahl, d.runde, jetzt);
    return json(res, { ok: r === 'ok', fehler: r === 'ok' ? null : r, stand: L.handyAnsicht(z, d.geraet) },
      r === 'ok' ? 200 : r === 'geraet' || r === 'wahl' || r === 'frage' ? 400 : 409);
  }
  if (url.pathname === '/api/lehrer' && req.method === 'POST') {
    const d = await lesen(req);
    if (!d) return json(res, { fehler: 'ungueltig' }, 400);
    const r = L.lehrerAktion(z, d.aktion, d, jetzt);
    if (r && r.fehler) return json(res, { fehler: r.fehler, stand: L.beamerAnsicht(z) }, 400);
    if (r) z = r;
    return json(res, L.beamerAnsicht(z));
  }
  if (url.pathname.startsWith('/api/')) return json(res, { fehler: 'nicht gefunden' }, 404);
  // Seiten (wie Cloudflare: /beamer → beamer.html)
  let p = url.pathname === '/' ? '/index.html' : url.pathname;
  if (!extname(p)) p += '.html';
  const datei = normalize(join(PUBLIC, p));
  if (!datei.startsWith(PUBLIC)) { res.writeHead(403); return res.end(); }
  try {
    const inhalt = await readFile(datei);
    res.writeHead(200, { 'content-type': TYPEN[extname(datei)] || 'application/octet-stream' });
    res.end(inhalt);
  } catch (e) {
    res.writeHead(404); res.end('nicht gefunden');
  }
}).listen(PORT, '127.0.0.1', () => console.log(`Testserver: http://127.0.0.1:${PORT}/  ·  Beamer: http://127.0.0.1:${PORT}/beamer`));
