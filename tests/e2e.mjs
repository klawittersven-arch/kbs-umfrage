// Browser-Durchlauf: Beamer + 3 Handys (Playwright).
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
const foto = (seite, name) => seite.screenshot({ path: ORDNER + name + '.png' });

const browser = await chromium.launch();
const fehler = [];
async function neueSeite(ctxOpt, url) {
  const ctx = await browser.newContext(ctxOpt);
  const p = await ctx.newPage();
  p.on('pageerror', e => fehler.push(String(e)));
  p.on('console', m => { if (m.type() === 'error') fehler.push(m.text()); });
  await p.goto(url);
  return p;
}

try {
  const beamer = await neueSeite({ viewport: { width: 1600, height: 900 } }, BASIS + '/beamer');
  await beamer.waitForSelector('#offen:not([hidden])');
  // Sauberer Start: neue Umfrage mit der Vorgabe
  await beamer.keyboard.press('n');
  await beamer.click('#btnStandard');
  await beamer.click('#btnStarten');
  await beamer.waitForFunction(() => document.querySelector('#anzahl').textContent === '0');
  assert.match(await beamer.textContent('#frage'), /Begrüßungsritual/);
  assert.ok(await beamer.$('#qr img, #qr canvas'), 'QR-Code fehlt');
  await foto(beamer, '1-beamer-offen');

  const handys = [];
  for (let i = 0; i < 3; i++) handys.push(await neueSeite({ ...devices['iPhone 13'] }, BASIS + '/'));
  for (const h of handys) await h.waitForSelector('#wahl:not([hidden]) .knopf');
  await foto(handys[0], '2-handy-start');

  // Abstimmen: 2 × Ja, 1 × Nein; ein Handy entscheidet um
  await handys[0].click('.knopf[data-id="a"]');
  await handys[1].click('.knopf[data-id="b"]');
  await handys[2].click('.knopf[data-id="a"]');
  await handys[1].click('.knopf[data-id="a"]');   // umentschieden
  await handys[2].click('.knopf[data-id="b"]');   // umentschieden
  for (const h of handys) await h.waitForSelector('#status.ok');
  await foto(handys[1], '3-handy-abgestimmt');
  assert.equal(await handys[1].getAttribute('.knopf[data-id="a"]', 'aria-pressed'), 'true');

  await beamer.waitForFunction(() => document.querySelector('#anzahl').textContent === '3');
  assert.equal(await beamer.isVisible('#bbalken'), false, 'Zwischenstand darf nicht sichtbar sein');
  await foto(beamer, '4-beamer-3-stimmen');

  // Beenden per Knopf
  await beamer.click('#btnBeenden');
  await beamer.waitForSelector('#ergebnis:not([hidden])');
  await warte(1700);
  await foto(beamer, '5-beamer-ergebnis');
  const zeilen = await beamer.$$eval('#bbalken .zeile', z => z.map(e => e.textContent));
  assert.match(zeilen[0], /Ja, weitermachen/);
  assert.match(zeilen[0], /2 \(67 %\)/);
  assert.match(zeilen[1], /1 \(33 %\)/);
  assert.ok(await beamer.$('#bbalken .zeile.vorne'), 'Mehrheit nicht markiert');

  // Handys zeigen das Ergebnis, Abstimmen geht nicht mehr
  for (const h of handys) await h.waitForSelector('#ende:not([hidden])', { timeout: 8000 });
  await warte(1600);
  await foto(handys[0], '6-handy-ergebnis');
  assert.match(await handys[2].textContent('#deine'), /Nein, lieber aufhören/);

  // Ein viertes Handy kommt zu spät
  const spaet = await neueSeite({ ...devices['Pixel 7'] }, BASIS + '/');
  await spaet.waitForSelector('#ende:not([hidden])');
  assert.match(await spaet.textContent('#deine'), /nicht abgestimmt/);

  // Weiter abstimmen: Stimmen bleiben, das späte Handy stimmt noch ab → Gleichstand
  await beamer.click('#btnWeiter');
  await beamer.waitForSelector('#offen:not([hidden])');
  await spaet.waitForSelector('#wahl:not([hidden]) .knopf', { timeout: 8000 });
  await spaet.click('.knopf[data-id="b"]');
  await beamer.waitForFunction(() => document.querySelector('#anzahl').textContent === '4');
  await beamer.keyboard.press('Enter');
  await beamer.waitForSelector('#ergebnis:not([hidden])');
  assert.equal(await beamer.isVisible('#bgleich'), true, 'Gleichstand nicht angezeigt');
  await warte(1600);
  await foto(beamer, '7-beamer-gleichstand');

  // Neue Umfrage mit eigener Frage: Handys springen um
  await beamer.click('#btnNeu');
  await beamer.fill('#neuFrage', 'Sollen wir Herrn Franz vom THW nächstes Jahr wieder einladen?');
  const felder = await beamer.$$('#neuOptionen input');
  await felder[0].fill('Ja');
  await felder[1].fill('Nein');
  await felder[2].fill('Weiß nicht');
  await foto(beamer, '8-beamer-dialog');
  await beamer.click('#btnStarten');
  await beamer.waitForFunction(() => document.querySelector('#anzahl').textContent === '0' && /THW/.test(document.querySelector('#frage').textContent));
  await handys[0].waitForFunction(() => /THW/.test(document.querySelector('#frage').textContent), null, { timeout: 8000 });
  assert.equal(await handys[0].$$eval('.knopf', k => k.length), 3);
  assert.equal(await handys[0].$$eval('.knopf.an', k => k.length), 0, 'Alte Auswahl darf nicht übernommen werden');
  await foto(handys[0], '9-handy-neue-umfrage');

  // Dialog: zu wenige Antworten
  await beamer.keyboard.press('n');
  const f2 = await beamer.$$('#neuOptionen input');
  for (const f of f2) await f.fill('');
  await f2[0].fill('Nur eine');
  await beamer.click('#btnStarten');
  assert.match(await beamer.textContent('#neuMsg'), /mindestens zwei/);
  await beamer.click('#btnAbbrechen');

  // Zurück zur Vorgabe für Montag
  await beamer.keyboard.press('n');
  await beamer.click('#btnStandard');
  await beamer.click('#btnStarten');
  await beamer.waitForFunction(() => /Begrüßungsritual/.test(document.querySelector('#frage').textContent));

  // Kleines Handy (iPhone SE)
  const klein = await neueSeite({ ...devices['iPhone SE'] }, BASIS + '/');
  await klein.waitForSelector('#wahl:not([hidden]) .knopf');
  await foto(klein, '10-handy-klein');

  assert.deepEqual(fehler, [], 'Fehler in der Browser-Konsole: ' + fehler.join(' | '));
  console.log('✓ Browser-Durchlauf bestanden. Bildschirmfotos: ' + ORDNER);
} finally {
  await browser.close();
}
