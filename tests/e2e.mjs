// Browser-Durchlauf: Beamer + mehrere Handys (Playwright).
//   node tests/server-lokal.mjs 8788      (oder: npx wrangler dev)
//   node tests/e2e.mjs http://127.0.0.1:8788
// Bildschirmfotos landen in tests/ergebnisse/.
import { chromium, devices } from 'playwright';
import { mkdir } from 'node:fs/promises';
import assert from 'node:assert/strict';

const BASIS = (process.argv[2] || 'http://127.0.0.1:8788').replace(/\/$/, '');
const ORDNER = new URL('./ergebnisse/', import.meta.url).pathname;
await mkdir(ORDNER, { recursive: true });
const warte = ms => new Promise(r => setTimeout(r, ms));
const foto = (seite, name) => seite.screenshot({ path: ORDNER + name + '.png', fullPage: true });
const T = { timeout: 8000 };

const browser = await chromium.launch();
const fehler = [];
async function neueSeite(ctxOpt, url) {
  const ctx = await browser.newContext(ctxOpt);
  const p = await ctx.newPage();
  p.on('pageerror', e => fehler.push(String(e)));
  p.on('console', m => { if (m.type() === 'error' && !/Failed to load resource|ERR_FAILED/.test(m.text())) fehler.push(m.text()); });
  await p.goto(url);
  return p;
}

// Handy: zeigt Frage nr (1, 2, 3) an?
const aufFrage = (h, nr) => h.waitForFunction(n => !document.querySelector('#wahl').hidden &&
  document.querySelector('#schritt').textContent === `Frage ${n} von 3`, nr, T);
const fertigListe = h => h.waitForSelector('#geschafft:not([hidden]) #gStatus.ok', T);
const zahl = (b, n) => b.waitForFunction(x => document.querySelector('#anzahl').textContent === String(x), n, T);
async function zuruecksetzen(beamer, knopf = '#btnReset') {
  await beamer.click(knopf);
  await beamer.waitForSelector('#resetDialog[open]');
  await beamer.click('#btnResetJa');
  await beamer.waitForSelector('#resetDialog', { state: 'hidden' });
  await beamer.waitForSelector('#offen:not([hidden])');
  await zahl(beamer, 0);
}
// Handy beantwortet ab der aktuellen Frage der Reihe nach (springt automatisch weiter)
async function alleBeantworten(h, antworten) {
  for (let i = 0; i < antworten.length; i++) {
    await aufFrage(h, i + 1);
    await h.click(`.knopf[data-id="${antworten[i]}"]`);
  }
  await fertigListe(h);
}

try {
  const beamer = await neueSeite({ viewport: { width: 1600, height: 900 } }, BASIS + '/beamer');
  await beamer.waitForSelector('#offen:not([hidden]), #ergebnis:not([hidden])');

  // ---------- Zurücksetzen über den Knopf oben (mit Bestätigung; Abbrechen ändert nichts) ----------
  await beamer.click('#btnReset');
  await beamer.waitForSelector('#resetDialog[open]');
  await foto(beamer, '00-beamer-zuruecksetzen-dialog');
  await beamer.click('#btnResetNein');
  await beamer.waitForSelector('#resetDialog', { state: 'hidden' });
  await zuruecksetzen(beamer);
  assert.equal(await beamer.textContent('#frage'), 'Umfrage: Begrüßungsritual');
  assert.match(await beamer.textContent('#schritt'), /3 Fragen/);
  assert.equal(await beamer.$$eval('#bfragen .bf', l => l.length), 3, 'Alle 3 Fragen stehen am Beamer');
  assert.match(await beamer.textContent('#bfragen'), /Wie viele Sprachen/);
  assert.ok(await beamer.$('#qr img, #qr canvas'), 'QR-Code fehlt');
  await foto(beamer, '01-beamer-offen');

  const handys = [];
  for (let i = 0; i < 3; i++) handys.push(await neueSeite({ ...devices['iPhone 13'] }, BASIS + '/'));
  for (const h of handys) await aufFrage(h, 1);
  await foto(handys[0], '02-handy-frage1');

  // ---------- Handy 0: Ja → automatisch Frage 2 → automatisch Frage 3 → fertig ----------
  await handys[0].click('.knopf[data-id="a"]');
  await aufFrage(handys[0], 2);
  assert.match(await handys[0].textContent('#frage'), /Falls wir weitermachen/);
  assert.equal(await handys[0].$$eval('.knopf.an', k => k.length), 0, 'Frage 2 beginnt ohne Auswahl');
  await foto(handys[0], '03-handy-frage2-automatisch');
  await handys[0].click('.knopf[data-id="b"]');
  await aufFrage(handys[0], 3);
  await handys[0].click('.knopf[data-id="b"]');
  await fertigListe(handys[0]);
  assert.equal(await handys[0].textContent('#frage'), 'Fertig – danke!');
  assert.deepEqual(await handys[0].$$eval('.mantwort', a => a.map(e => e.textContent)),
    ['Ja, weitermachen', 'Kürzer: weniger Sprachen', '3 zufällig ausgewählte Sprachen']);
  await foto(handys[0], '04-handy-fertig');

  // ---------- Handy 1: Nein, wie bisher, 6 – dann Frage 1 in der Liste auf „Ja“ ändern ----------
  await alleBeantworten(handys[1], ['b', 'a', 'a']);
  await handys[1].click('.meinzeile >> nth=0');
  await aufFrage(handys[1], 1);
  assert.equal(await handys[1].getAttribute('.knopf[data-id="b"]', 'aria-pressed'), 'true', 'bisherige Antwort ist markiert');
  await handys[1].click('.knopf[data-id="a"]');
  await fertigListe(handys[1]);       // alle beantwortet → zurück zur Liste
  assert.equal(await handys[1].textContent('.mantwort >> nth=0'), 'Ja, weitermachen');

  // ---------- Handy 2: Ja, Zurück, Weiter, Kürzer – Frage 3 bleibt offen ----------
  await handys[2].click('.knopf[data-id="a"]');
  await aufFrage(handys[2], 2);
  await handys[2].click('#btnZurueck');
  await aufFrage(handys[2], 1);
  assert.equal(await handys[2].getAttribute('.knopf[data-id="a"]', 'aria-pressed'), 'true');
  await handys[2].waitForSelector('#status.ok', T);
  await handys[2].click('#btnVor');
  await aufFrage(handys[2], 2);
  await handys[2].click('.knopf[data-id="b"]');
  await aufFrage(handys[2], 3);

  // Beamer: 2 fertig, 1 noch dabei – kein Zwischenstand sichtbar
  await zahl(beamer, 2);
  await beamer.waitForFunction(() => /\+ 1 noch dabei/.test(document.querySelector('#dabei').textContent), null, T);
  assert.equal(await beamer.isVisible('#ergebnis'), false, 'Zwischenstand darf nicht sichtbar sein');
  await foto(beamer, '05-beamer-zaehler');

  // ---------- Beenden: Frage 3 hat Gleichstand (1:1) → Lehrkraft entscheidet ----------
  await beamer.keyboard.press('Enter');
  await beamer.waitForSelector('#ergebnis:not([hidden]) #fazit.wartet');
  assert.match(await beamer.textContent('#fazit'), /Gleichstand bei Frage 3/);
  assert.equal(await beamer.$$eval('#fazit .wahlknopf', b => b.length), 2);
  const zeilen1 = await beamer.$$eval('#eListe .abschnitt:nth-child(1) .azahl', z => z.map(e => e.textContent));
  assert.deepEqual(zeilen1, ['3 (100 %)', '0 (0 %)']);
  for (const h of handys) await h.waitForFunction(() => /Lehrkraft entscheidet/.test(document.querySelector('#hfazit').textContent), null, T);
  await warte(1600);
  await foto(beamer, '06-beamer-gleichstand-frage3');
  await foto(handys[2], '07-handy-gleichstand');

  await beamer.click('#fazit .wahlknopf >> text=3 zufällig');
  await beamer.waitForSelector('#fazit.fertig');
  assert.match(await beamer.textContent('#fazit'), /mit 3 zufällig ausgewählten Sprachen/);
  assert.equal(await beamer.textContent('#frage'), 'Begrüßungsritual: Entscheidung der Klasse');
  assert.deepEqual(await beamer.$$eval('#eListe .azeile.gewaehlt .atext', v => v.map(e => e.textContent)),
    ['Ja, weitermachen', 'Kürzer: weniger Sprachen', '3 zufällig ausgewählte Sprachen']);
  assert.match(await beamer.textContent('#eListe'), /von der Lehrkraft entschieden/);
  await foto(beamer, '08-beamer-entscheidung');
  for (const h of handys) await h.waitForFunction(() => /3 zufällig/.test(document.querySelector('#hfazit').textContent), null, T);
  await warte(1500);
  await foto(handys[0], '09-handy-entscheidung');

  // Ein Handy kommt zu spät
  const spaet = await neueSeite({ ...devices['Pixel 7'] }, BASIS + '/');
  await spaet.waitForSelector('#ende:not([hidden]) #mehr:not([hidden])', T);
  assert.match(await spaet.textContent('#hliste'), /nicht beantwortet/);

  // ---------- Zurücksetzen über den Knopf unten: Handys springen zu Frage 1 ----------
  await zuruecksetzen(beamer, '#btnReset2');
  for (const h of [...handys, spaet]) await aufFrage(h, 1);
  for (const h of handys) assert.equal(await h.$$eval('.knopf.an', k => k.length), 0, 'Alte Auswahl darf nicht übernommen werden');

  // ---------- Wie am Montag: Mehrheit „Nein“ – Frage 2 und 3 kommen trotzdem automatisch ----------
  await alleBeantworten(handys[0], ['b', 'b', 'b']);
  await alleBeantworten(handys[1], ['b', 'a', 'a']);
  await alleBeantworten(handys[2], ['a', 'b', 'b']);
  await zahl(beamer, 3);
  await beamer.waitForFunction(() => /mit allen 3 Fragen/.test(document.querySelector('#dabei').textContent), null, T);
  await beamer.click('#btnBeenden');
  await beamer.waitForSelector('#fazit.fertig');
  assert.match(await beamer.textContent('#fazit'), /Wir hören mit dem Begrüßungsritual auf/);
  assert.equal(await beamer.$$eval('#eListe .abschnitt.info', l => l.length), 2, 'Frage 2 und 3 nur zur Info');
  assert.match(await beamer.textContent('#eListe .abschnitt:nth-child(2)'), /Nur zur Info/);
  assert.deepEqual(await beamer.$$eval('#eListe .abschnitt:nth-child(2) .azahl', z => z.map(e => e.textContent)), ['1 (33 %)', '2 (67 %)']);
  await warte(1600);
  await foto(beamer, '10-beamer-nein');
  await handys[1].waitForSelector('#hfazit:not([hidden])', T);
  await warte(1500);
  await foto(handys[1], '11-handy-nein');
  assert.match(await handys[1].textContent('#hliste'), /Nur zur Info/);

  // ---------- Wieder öffnen: Handys zeigen ihre Liste und können ändern; Netzfehler wird gemeldet ----------
  await beamer.click('#btnWeiter');
  await beamer.waitForSelector('#offen:not([hidden])');
  await fertigListe(handys[0]);
  await handys[0].context().route('**/api/stimme', r => r.abort());
  await handys[0].click('.meinzeile >> nth=0');
  await aufFrage(handys[0], 1);
  await handys[0].click('.knopf[data-id="a"]');
  await handys[0].waitForSelector('#status.fehler', T);
  assert.match(await handys[0].textContent('#status'), /Nicht gesendet/);
  await aufFrage(handys[0], 1);           // bleibt bei der Frage
  await foto(handys[0], '12-handy-nicht-gesendet');
  await handys[0].context().unroute('**/api/stimme');
  await handys[0].click('.knopf[data-id="a"]');
  await fertigListe(handys[0]);
  await beamer.keyboard.press('Enter');
  await beamer.waitForSelector('#fazit.fertig');
  assert.match(await beamer.textContent('#fazit'), /mit 3 zufällig/, 'jetzt 2 × Ja, 2 × kürzer, 2 × 3 Sprachen');

  // ---------- Keine Stimmen: Lehrkraft entscheidet bei Frage 1 ----------
  await zuruecksetzen(beamer);
  await beamer.keyboard.press('Enter');
  await beamer.waitForSelector('#fazit.wartet');
  assert.match(await beamer.textContent('#fazit'), /Keine Stimmen bei Frage 1/);
  await beamer.click('#fazit .wahlknopf >> nth=1');
  await beamer.waitForSelector('#fazit.fertig');
  assert.match(await beamer.textContent('#fazit'), /hören mit dem Begrüßungsritual auf/);

  // ---------- Andere (einzelne) Frage ----------
  await beamer.keyboard.press('n');
  assert.equal(await beamer.inputValue('#neuFrage'), '');
  await beamer.fill('#neuFrage', 'Sollen wir Herrn Franz vom THW nächstes Jahr wieder einladen?');
  const felder = await beamer.$$('#neuOptionen input');
  await felder[0].fill('Ja');
  await felder[1].fill('Nein');
  await felder[2].fill('Weiß nicht');
  await foto(beamer, '13-beamer-dialog');
  await beamer.click('#btnStarten');
  await beamer.waitForFunction(() => /THW/.test(document.querySelector('#frage').textContent) && !document.querySelector('#offen').hidden);
  assert.equal(await beamer.isVisible('#schritt'), false);
  assert.equal(await beamer.$$eval('#bfragen .boption', b => b.length), 3);
  assert.equal(await beamer.textContent('#anzahlText'), 'Stimmen');
  await foto(beamer, '14-beamer-eigene-frage');
  await handys[0].waitForFunction(() => /THW/.test(document.querySelector('#frage').textContent), null, T);
  assert.equal(await handys[0].$$eval('.knopf', k => k.length), 3);
  assert.equal(await handys[0].isVisible('#schritt'), false);
  assert.equal(await handys[0].isVisible('#nav'), false);
  await handys[0].click('.knopf[data-id="a"]');
  await handys[0].waitForSelector('#status.ok', T);
  assert.match(await handys[0].textContent('#status'), /Ihre Stimme ist angekommen/);
  await handys[1].click('.knopf[data-id="c"]');
  await zahl(beamer, 2);
  await beamer.keyboard.press('Enter');
  await beamer.waitForSelector('#ergebnis:not([hidden]) #eEinzeln:not([hidden])');
  assert.equal(await beamer.isVisible('#bgleich'), true);
  await handys[0].waitForSelector('#ende:not([hidden]) #einzeln:not([hidden])', T);
  assert.match(await handys[0].textContent('#deine'), /Ihre Stimme: Ja/);
  // Zurücksetzen behält die Frage
  await zuruecksetzen(beamer, '#btnReset2');
  assert.match(await beamer.textContent('#frage'), /THW/);
  await handys[0].waitForSelector('#wahl:not([hidden])', T);
  assert.equal(await handys[0].$$eval('.knopf.an', k => k.length), 0);

  // Dialog: zu wenige Antworten
  await beamer.keyboard.press('n');
  const f2 = await beamer.$$('#neuOptionen input');
  for (const f of f2) await f.fill('');
  await f2[0].fill('Nur eine');
  await beamer.click('#btnStarten');
  assert.match(await beamer.textContent('#neuMsg'), /mindestens zwei/);

  // Zurück zum Begrüßungsritual
  await beamer.click('#btnStandard');
  await beamer.waitForFunction(() => document.querySelector('#frage').textContent === 'Umfrage: Begrüßungsritual');

  // Kleines Handy (iPhone SE) und kleiner Beamer (1280 × 720)
  const klein = await neueSeite({ ...devices['iPhone SE'] }, BASIS + '/');
  await aufFrage(klein, 1);
  await foto(klein, '15-handy-klein-frage1');
  await alleBeantworten(klein, ['a', 'b', 'a']);
  await foto(klein, '16-handy-klein-fertig');
  await beamer.setViewportSize({ width: 1280, height: 720 });
  await foto(beamer, '17-beamer-1280-offen');
  for (const [h, a] of [[handys[0], ['a', 'b', 'b']], [handys[1], ['b', 'a', 'a']]]) await alleBeantworten(h, a);
  await zahl(beamer, 3);
  await beamer.keyboard.press('Enter');
  await beamer.waitForSelector('#fazit.fertig');
  await warte(1600);
  await foto(beamer, '18-beamer-1280-entscheidung');

  // Sauberer Stand für den Unterricht
  await zuruecksetzen(beamer);

  assert.deepEqual(fehler, [], 'Fehler in der Browser-Konsole: ' + fehler.join(' | '));
  console.log('✓ Browser-Durchlauf bestanden. Bildschirmfotos: ' + ORDNER);
} finally {
  await browser.close();
}
