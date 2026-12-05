/*
 * Cloudflare Worker: liefert die Seiten aus (Ordner public/) und betreibt die Umfrage.
 * Der Zustand liegt in einem einzigen Durable Object „Umfrage“ und wird dort gespeichert.
 * Handys und Beamer fragen den Stand regelmäßig per normalem HTTPS ab (klappt auch hinter Schulfiltern).
 *
 *   GET  /api/stand?geraet=<id>              Handy: Frage, Antworten, eigene Stimme; Ergebnis erst nach dem Beenden
 *   POST /api/stimme  {geraet, runde, wahl}   Handy: Stimme abgeben oder ändern
 *   GET  /api/beamer                          Beamer: alles inkl. Stimmenzahl
 *   POST /api/lehrer  {aktion, …}             Beamer: beenden | fortsetzen | neu {frage, optionen}
 *
 * Ohne PIN: Die SuS bekommen nur den Handy-Link (QR-Code), die Beamer-Adresse kennt nur die Lehrkraft.
 */
import { DurableObject } from 'cloudflare:workers';
import * as L from './logik.js';

const OBJEKT_NAME = 'kbs-umfrage';
const MAX_BODY = 2000;           // Bytes

function json(daten, status = 200) {
  return new Response(JSON.stringify(daten), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

async function body(request) {
  try {
    const t = await request.text();
    if (t.length > MAX_BODY) return null;
    const d = JSON.parse(t);
    return d && typeof d === 'object' ? d : null;
  } catch (e) {
    return null;
  }
}

export class Umfrage extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.z = null;
    ctx.blockConcurrencyWhile(async () => {
      this.z = L.zustandErgaenzen(await ctx.storage.get('zustand'), Date.now());
    });
  }

  async speichern() {
    await this.ctx.storage.put('zustand', this.z);
  }

  async fetch(request) {
    const url = new URL(request.url);
    const jetzt = Date.now();

    if (url.pathname === '/api/stand' && request.method === 'GET') {
      return json(L.handyAnsicht(this.z, url.searchParams.get('geraet')));
    }

    if (url.pathname === '/api/stimme' && request.method === 'POST') {
      const d = await body(request);
      if (!d) return json({ fehler: 'ungueltig' }, 400);
      const r = L.abstimmen(this.z, d.geraet, d.wahl, d.runde, jetzt);
      if (r === 'ok') await this.speichern();
      return json({ ok: r === 'ok', fehler: r === 'ok' ? null : r, stand: L.handyAnsicht(this.z, d.geraet) },
        r === 'ok' ? 200 : r === 'geraet' || r === 'wahl' ? 400 : 409);
    }

    if (url.pathname === '/api/beamer' && request.method === 'GET') {
      return json(L.beamerAnsicht(this.z));
    }

    if (url.pathname === '/api/lehrer' && request.method === 'POST') {
      const d = await body(request);
      if (!d) return json({ fehler: 'ungueltig' }, 400);
      const r = L.lehrerAktion(this.z, d.aktion, d, jetzt);
      if (r && r.fehler) return json({ fehler: r.fehler, stand: L.beamerAnsicht(this.z) }, 400);
      if (r) { this.z = r; await this.speichern(); }
      return json(L.beamerAnsicht(this.z));
    }

    return json({ fehler: 'nicht gefunden' }, 404);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      const stub = env.UMFRAGE.get(env.UMFRAGE.idFromName(OBJEKT_NAME));
      return stub.fetch(request);
    }
    return env.ASSETS.fetch(request);
  },
};
