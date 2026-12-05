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
  await beamer.waitForSelector('#frage:not(:empty)');
  // Sauberer Start: Begrüßungsritual neu starten
  await beamer.keyboard.press('n');
  await beamer.click('#btnStandard');
  await beamer.waitForFunction(() => document.querySelector('#anzahl').textContent === '0' && !document.querySelector('#offen').hidden);
  assert.match(await beamer.textContent('#frage'), /Begrüßungsritual weitermachen/);
  assert.match(await beamer.textContent('#schritt'), /Frage 1/);
  assert.ok(await beamer.$('#qr img, #qr canvas'), 'QR-Code fehlt');
  await foto(beamer, '01-beamer-offen');

  const handys = [];
  for (let i = 0; i < 3; i++) handys.push(await neueSeite({ ...devices['iPhone 13'] }, BASIS + '/'));
  for (const h of handys) await h.waitForSelector('#wahl:not([hidden]) .knopf');
  await foto(handys[0], '02-handy-frage1');

  // ---------- Frage 1: 2 × Ja, 1 × Nein (mit Umentscheiden) ----------
  await handys[0].click('.knopf[data-id="a"]');
  await handys[1].click('.knopf[data-id="b"]');
  await handys[2].click('.knopf[data-id="a"]');
  await handys[1].click('.knopf[data-id="a"]');   // umentschieden
  await handys[2].click('.knopf[data-id="b"]');   // umentschieden
  for (const h of handys) await h.waitForSelector('#status.ok');
  await foto(handys[1], '03-handy-abgestimmt');
  await beamer.waitForFunction(() => document.querySelector('#anzahl').textContent === '3');
  assert.equal(await beamer.isVisible('#bbalken'), false, 'Zwischenstand darf nicht sichtbar sein');

  await beamer.click('#btnBeenden');
  await beamer.waitForSelector('#ergebnis:not([hidden]) #sWeiter:not([hidden])');
  await warte(1600);
  await foto(beamer, '04-beamer-frage1-ergebnis');
  const zeilen = await beamer.$$eval('#bbalken .zeile', z => z.map(e => e.textContent));
  assert.match(zeilen[0], /2 \(67 %\)/);
  assert.match(await beamer.textContent('#sWeiterText'), /Mehrheit: „Ja, weitermachen“/);
  for (const h of handys) await h.waitForSelector('#hinweis:not([hidden])', { timeout: 8000 });
  assert.match(await handys[0].textContent('#hinweis'), /nächste Frage/);
  await foto(handys[0], '05-handy-frage1-ergebnis');

  // Ein Handy kommt zu spät
  const spaet = await neueSeite({ ...devices['Pixel 7'] }, BASIS + '/');
  await spaet.waitForSelector('#ende:not([hidden])');
  assert.match(await spaet.textContent('#deine'), /nicht abgestimmt/);

  // ---------- Frage 2 (Enter): 1 × wie bisher, 3 × kürzer ----------
  await beamer.keyboard.press('Enter');
  await beamer.waitForFunction(() => /Frage 2/.test(document.querySelector('#schritt').textContent) && !document.querySelector('#offen').hidden);
  assert.match(await beamer.textContent('#frage'), /Wie soll das Begrüßungsritual weitergehen/);
  assert.deepEqual(await beamer.$$eval('#boptionen .boption', b => b.map(e => e.textContent)),
    ['Wie bisher: alle 9 Sprachen', 'Kürzer: weniger Sprachen'], 'Antworten müssen am Beamer stehen');
  await foto(beamer, '05b-beamer-frage2-offen');
  for (const h of [...handys, spaet]) await h.waitForFunction(() => /Frage 2/.test(document.querySelector('#schritt').textContent) && !document.querySelector('#wahl').hidden, null, { timeout: 8000 });
  assert.equal(await handys[0].$$eval('.knopf.an', k => k.length), 0, 'Alte Auswahl darf nicht übernommen werden');
  await foto(handys[0], '06-handy-frage2');
  await handys[0].click('.knopf[data-id="a"]');
  await handys[1].click('.knopf[data-id="b"]');
  await handys[2].click('.knopf[data-id="b"]');
  await spaet.click('.knopf[data-id="b"]');
  await beamer.waitForFunction(() => document.querySelector('#anzahl').textContent === '4');
  await beamer.keyboard.press('Enter');
  await beamer.waitForSelector('#sWeiter:not([hidden])');
  assert.match(await beamer.textContent('#sWeiterText'), /Kürzer/);
  await beamer.click('#btnNaechste');

  // ---------- Frage 3: Gleichstand, Lehrkraft entscheidet ----------
  await beamer.waitForFunction(() => /Frage 3/.test(document.querySelector('#schritt').textContent) && !document.querySelector('#offen').hidden);
  assert.match(await beamer.textContent('#frage'), /Wie viele Sprachen/);
  for (const h of handys) await h.waitForFunction(() => /Frage 3/.test(document.querySelector('#schritt').textContent), null, { timeout: 8000 });
  await handys[0].click('.knopf[data-id="a"]');
  await handys[1].click('.knopf[data-id="b"]');
  await beamer.waitForFunction(() => document.querySelector('#anzahl').textContent === '2');
  await beamer.keyboard.press('Enter');
  await beamer.waitForSelector('#sGleich:not([hidden])');
  assert.equal(await beamer.isVisible('#bgleich'), true);
  await handys[0].waitForFunction(() => /Lehrkraft entscheidet/.test(document.querySelector('#hinweis').textContent), null, { timeout: 8000 });
  await warte(1500);
  await foto(beamer, '07-beamer-gleichstand');
  await foto(handys[0], '08-handy-gleichstand');

  // Wieder öffnen, das dritte Handy stimmt noch ab → eindeutige Mehrheit für 3 Sprachen
  await beamer.click('#btnWeiter');
  await beamer.waitForSelector('#offen:not([hidden])');
  await handys[2].waitForSelector('#wahl:not([hidden]) .knopf', { timeout: 8000 });
  await handys[2].click('.knopf[data-id="b"]');
  await beamer.waitForFunction(() => document.querySelector('#anzahl').textContent === '3');
  await beamer.keyboard.press('Enter');
  await beamer.waitForSelector('#sFertig:not([hidden])');
  await warte(1600);
  await foto(beamer, '09-beamer-entscheidung');
  const verlauf = await beamer.$$eval('#sVerlauf .azeile.gewaehlt .atext', v => v.map(e => e.textContent));
  assert.deepEqual(verlauf, ['Ja, weitermachen', 'Kürzer: weniger Sprachen', '3 zufällig ausgewählte Sprachen']);
  for (const h of handys) await h.waitForSelector('#fertig:not([hidden])', { timeout: 8000 });
  await warte(1500);
  await foto(handys[1], '10-handy-entscheidung');
  assert.match(await handys[1].textContent('#beendet'), /Die Umfrage ist beendet/);

  // ---------- Gleichstand per Knopf entscheiden (neuer Durchgang, Nein gewinnt) ----------
  await beamer.keyboard.press('n');
  await beamer.click('#btnStandard');
  await beamer.waitForFunction(() => /Frage 1/.test(document.querySelector('#schritt').textContent) && !document.querySelector('#offen').hidden);
  await handys[0].waitForFunction(() => /Frage 1/.test(document.querySelector('#schritt').textContent) && !document.querySelector('#wahl').hidden, null, { timeout: 8000 });
  await handys[0].click('.knopf[data-id="a"]');
  await handys[1].waitForSelector('#wahl:not([hidden]) .knopf', { timeout: 8000 });
  await handys[1].click('.knopf[data-id="b"]');
  await beamer.waitForFunction(() => document.querySelector('#anzahl').textContent === '2');
  await beamer.keyboard.press('Enter');
  await beamer.waitForSelector('#sGleich:not([hidden]) .wahlknopf');
  await beamer.click('#sWahl .wahlknopf:nth-child(2)');      // „Nein, lieber aufhören“
  await beamer.waitForSelector('#sFertig:not([hidden])');
  assert.deepEqual(await beamer.$$eval('#sVerlauf .azeile.gewaehlt .atext', v => v.map(e => e.textContent)), ['Nein, lieber aufhören']);
  await foto(beamer, '11-beamer-nein');

  // ---------- Eigene einzelne Frage ----------
  await beamer.click('#btnNeu');
  assert.equal(await beamer.inputValue('#neuFrage'), '');
  await beamer.fill('#neuFrage', 'Sollen wir Herrn Franz vom THW nächstes Jahr wieder einladen?');
  const felder = await beamer.$$('#neuOptionen input');
  await felder[0].fill('Ja');
  await felder[1].fill('Nein');
  await felder[2].fill('Weiß nicht');
  await foto(beamer, '12-beamer-dialog');
  await beamer.click('#btnStarten');
  await beamer.waitForFunction(() => /THW/.test(document.querySelector('#frage').textContent) && !document.querySelector('#offen').hidden);
  assert.equal(await beamer.isVisible('#schritt'), false);
  assert.equal(await beamer.$$eval('#boptionen .boption', b => b.length), 3);
  await foto(beamer, '12b-beamer-eigene-frage');
  await handys[0].waitForFunction(() => /THW/.test(document.querySelector('#frage').textContent), null, { timeout: 8000 });
  assert.equal(await handys[0].$$eval('.knopf', k => k.length), 3);
  assert.equal(await handys[0].isVisible('#schritt'), false);
  await handys[0].click('.knopf[data-id="a"]');
  await beamer.waitForFunction(() => document.querySelector('#anzahl').textContent === '1');
  await beamer.keyboard.press('Enter');
  await beamer.waitForSelector('#ergebnis:not([hidden])');
  assert.equal(await beamer.isVisible('#seite'), false, 'Bei einer einzelnen Frage keine rechte Spalte');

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
  await beamer.waitForFunction(() => /Begrüßungsritual weitermachen/.test(document.querySelector('#frage').textContent));

  // Kleines Handy (iPhone SE)
  const klein = await neueSeite({ ...devices['iPhone SE'] }, BASIS + '/');
  await klein.waitForSelector('#wahl:not([hidden]) .knopf');
  await foto(klein, '13-handy-klein');

  assert.deepEqual(fehler, [], 'Fehler in der Browser-Konsole: ' + fehler.join(' | '));
  console.log('✓ Browser-Durchlauf bestanden. Bildschirmfotos: ' + ORDNER);
} finally {
  await browser.close();
}
