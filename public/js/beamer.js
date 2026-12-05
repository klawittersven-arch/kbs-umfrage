/*
 * Beamer-Seite (Lehrkraft): QR-Code, Zahl der Stimmen, Knopf „Umfrage beenden & Ergebnis zeigen“.
 * Der Zwischenstand bleibt verborgen, damit niemand einfach der Mehrheit folgt.
 * Ohne PIN – die SuS bekommen nur den Handy-Link.
 */
import { balkenZeichnen, el, farbe, FARBEN } from './gemeinsam.js';
const FARBEN_ABSCHLUSS = FARBEN;

const $ = s => document.querySelector(s);
const ABFRAGE = 1500;      // ms
const MAX_OPTIONEN = 6;

let stand = null;
let timer = null;
let fehlerSeit = 0;
let ergebnisSchluessel = '';
let warOffen = null;
let beschaeftigt = false;

/* ---------- Verbindung ---------- */

async function laden() {
  clearTimeout(timer);
  try {
    const r = await fetch('/api/beamer', { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    netz(true);
    anwenden(await r.json());
  } catch (e) {
    netz(false);
  }
  if (!document.hidden) timer = setTimeout(laden, ABFRAGE);
}

async function aktion(name, daten = {}) {
  if (beschaeftigt) return null;
  beschaeftigt = true;
  knoepfeSperren(true);
  try {
    const r = await fetch('/api/lehrer', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ aktion: name, ...daten }),
    });
    const d = await r.json();
    netz(true);
    if (r.ok) anwenden(d);
    else if (d.stand) anwenden(d.stand);
    return r.ok ? { ok: true } : { ok: false, fehler: d.fehler };
  } catch (e) {
    netz(false);
    return { ok: false, fehler: 'netz' };
  } finally {
    beschaeftigt = false;
    knoepfeSperren(false);
  }
}

function knoepfeSperren(an) {
  for (const id of ['#btnBeenden', '#btnWeiter', '#btnNeu', '#btnStarten', '#btnStandard', '#btnNaechste']) $(id).disabled = an;
  for (const b of $('#sWahl').children) b.disabled = an;
}

function netz(ok) {
  if (ok) { fehlerSeit = 0; $('#bnetz').hidden = true; return; }
  if (!fehlerSeit) fehlerSeit = Date.now();
  $('#bnetz').hidden = Date.now() - fehlerSeit < 3000;
}

/* ---------- Anzeige ---------- */

function anwenden(neu) {
  stand = neu;
  $('#frage').textContent = neu.frage;
  $('#schritt').hidden = !neu.nummer;
  if (neu.nummer) $('#schritt').textContent = `${neu.ablauf.name} · Frage ${neu.nummer}`;

  if (neu.offen) {
    $('#ergebnis').hidden = true;
    $('#offen').hidden = false;
    $('#anzahl').textContent = neu.gesamt;
    $('#anzahlText').textContent = neu.gesamt === 1 ? 'Stimme' : 'Stimmen';
    optionenZeigen(neu);
    ergebnisSchluessel = '';
  } else {
    $('#offen').hidden = true;
    $('#ergebnis').hidden = false;
    const key = neu.runde + JSON.stringify(neu.ergebnis);
    if (key !== ergebnisSchluessel) {
      // Balken wachsen sichtbar, wenn die Umfrage gerade beendet wurde
      balkenZeichnen($('#bbalken'), neu.optionen, neu.ergebnis, neu.vorne, warOffen !== false || !ergebnisSchluessel);
      ergebnisSchluessel = key;
    }
    $('#bgleich').hidden = !(neu.vorne.length > 1);
    $('#bkeine').hidden = neu.gesamt > 0;
    $('#bgesamt').textContent = neu.gesamt === 1 ? '1 Stimme' : `${neu.gesamt} Stimmen`;
    seiteZeigen(neu);
  }
  warOffen = neu.offen;
}

// Antwortmöglichkeiten während der Abstimmung (ohne Zwischenstand), in denselben Farben wie auf den Handys
function optionenZeigen(neu) {
  const box = $('#boptionen');
  const schluessel = neu.runde + JSON.stringify(neu.optionen);
  if (box.dataset.k === schluessel) return;
  box.textContent = '';
  for (const o of neu.optionen) {
    const k = el('div', 'boption');
    k.style.setProperty('--farbe', farbe(neu.optionen, o.id));
    k.append(el('span', 'punkt'), el('span', null, o.text));
    box.append(k);
  }
  box.dataset.k = schluessel;
}

// Rechte Spalte beim Ablauf: Gleichstand entscheiden, zur nächsten Frage oder Entscheidung der Klasse
function seiteZeigen(neu) {
  const a = neu.ablauf;
  const mitSeite = !!(a && 'gewonnen' in a);
  $('#seite').hidden = !mitSeite;
  $('#ergebnis').classList.toggle('zweispaltig', mitSeite);
  if (!mitSeite) return;
  const text = id => (neu.optionen.find(o => o.id === id) || {}).text || '';

  $('#sGleich').hidden = !(a.gleichstand && !a.gewonnen);
  if (!$('#sGleich').hidden) {
    const box = $('#sWahl');
    const schluessel = neu.runde + a.auswahl.join();
    if (box.dataset.k !== schluessel) {
      box.textContent = '';
      for (const id of a.auswahl) {
        const b = el('button', 'wahlknopf', text(id));
        b.type = 'button';
        b.addEventListener('click', () => aktion('entscheiden', { wahl: id }));
        box.append(b);
      }
      box.dataset.k = schluessel;
    }
  }

  $('#sWeiter').hidden = !(a.gewonnen && a.weiter);
  if (!$('#sWeiter').hidden) {
    $('#sWeiterText').textContent = (a.gleichstand ? 'Entschieden: ' : 'Mehrheit: ') + '„' + text(a.gewonnen) + '“';
  }

  $('#sFertig').hidden = !a.fertig;
  $('#ergebnis').classList.toggle('abschluss', !!a.fertig);
  if (a.fertig) abschlussZeigen(neu);
}

// Letzter Bildschirm: alle Fragen mit vollständigem Ergebnis (gut als Bildschirmfoto)
function abschlussZeigen(neu) {
  const a = neu.ablauf;
  $('#frage').textContent = `${a.name}: Entscheidung der Klasse`;
  $('#schritt').hidden = false;
  $('#schritt').textContent = 'Umfrage vom ' + datum(neu.beendet || Date.now());
  const ol = $('#sVerlauf');
  const schluessel = JSON.stringify(a.verlauf);
  if (ol.dataset.k === schluessel) return;
  ol.textContent = '';
  for (const v of a.verlauf) {
    const li = el('li', 'abschnitt');
    const kopf = el('div', 'akopf');
    kopf.append(el('span', 'afrage', v.frage), el('span', 'agesamt', v.gesamt === 1 ? '1 Stimme' : `${v.gesamt} Stimmen`));
    li.append(kopf);
    const zeilen = v.ergebnis || [{ id: 'x', text: v.antwort, stimmen: v.stimmen, prozent: v.gesamt ? Math.round(v.stimmen / v.gesamt * 100) : 0 }];
    const tabelle = el('div', 'atabelle');
    zeilen.forEach((e, i) => {
      const gewaehlt = v.gewaehlt ? e.id === v.gewaehlt : e.text === v.antwort;
      const zeile = el('div', 'azeile' + (gewaehlt ? ' gewaehlt' : ''));
      zeile.style.setProperty('--farbe', FARBEN_ABSCHLUSS[i % FARBEN_ABSCHLUSS.length]);
      const spur = el('div', 'aspur');
      const f = el('div', 'afuellung');
      f.style.width = e.prozent + '%';
      spur.append(f);
      zeile.append(el('span', 'ahaken', gewaehlt ? '✓' : ''), el('span', 'atext', e.text), spur,
        el('span', 'azahl', `${e.stimmen} (${e.prozent} %)`));
      tabelle.append(zeile);
    });
    li.append(tabelle);
    if (v.lehrkraft) li.append(el('div', 'ahinweis', v.gesamt ? 'Gleichstand – von der Lehrkraft entschieden' : 'Keine Stimmen – von der Lehrkraft entschieden'));
    ol.append(li);
  }
  ol.dataset.k = schluessel;
}

function datum(ms) {
  const d = new Date(ms);
  return d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }) +
    ', ' + d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr';
}

function naechsteFrage() {
  if (stand && !stand.offen && stand.ablauf && stand.ablauf.weiter) aktion('weiter', { runde: stand.runde });
}

function beenden() {
  if (stand && stand.offen) aktion('beenden');
}

/* ---------- Neue Umfrage ---------- */

function dialogFuellen(frage, optionen) {
  $('#neuFrage').value = frage;
  const box = $('#neuOptionen');
  box.textContent = '';
  for (let i = 0; i < MAX_OPTIONEN; i++) {
    const inp = document.createElement('input');
    inp.maxLength = 60;
    inp.placeholder = i < 2 ? `Antwort ${i + 1}` : `Antwort ${i + 1} (freiwillig)`;
    inp.value = optionen[i] || '';
    box.append(inp);
  }
  $('#neuMsg').textContent = '';
}

function neuDialog() {
  if ($('#neuDialog').open) return;
  dialogFuellen(stand && !stand.ablauf ? stand.frage : '', stand && !stand.ablauf ? stand.optionen.map(o => o.text) : []);
  $('#neuDialog').showModal();
  $('#neuFrage').focus();
}

$('#neuForm').addEventListener('submit', async e => {
  e.preventDefault();
  const frage = $('#neuFrage').value;
  const optionen = [...$('#neuOptionen').querySelectorAll('input')].map(i => i.value).filter(v => v.trim());
  if (!frage.trim()) { $('#neuMsg').textContent = 'Bitte eine Frage eingeben.'; return; }
  if (optionen.length < 2) { $('#neuMsg').textContent = 'Bitte mindestens zwei Antworten eingeben.'; return; }
  const r = await aktion('neu', { frage, optionen });
  if (r && r.ok) $('#neuDialog').close();
  else $('#neuMsg').textContent = r && r.fehler === 'optionen'
    ? 'Bitte mindestens zwei verschiedene Antworten eingeben.'
    : 'Das hat nicht geklappt. Bitte noch einmal versuchen.';
});

$('#btnStandard').addEventListener('click', async () => {
  const r = await aktion('neu', { ablauf: true });
  if (r && r.ok) $('#neuDialog').close();
  else $('#neuMsg').textContent = 'Das hat nicht geklappt. Bitte noch einmal versuchen.';
});
$('#btnAbbrechen').addEventListener('click', () => $('#neuDialog').close());

/* ---------- Knöpfe & Tasten ---------- */

$('#btnBeenden').addEventListener('click', beenden);
$('#btnWeiter').addEventListener('click', () => aktion('fortsetzen'));
$('#btnNeu').addEventListener('click', neuDialog);
$('#btnNaechste').addEventListener('click', naechsteFrage);
$('#btnVoll').addEventListener('click', vollbild);

function vollbild() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen().catch(() => {});
}

document.addEventListener('keydown', e => {
  if ($('#neuDialog').open || e.ctrlKey || e.altKey || e.metaKey) return;
  const k = e.key.toLowerCase();
  if (k === 'enter') { e.preventDefault(); if (stand && stand.offen) beenden(); else naechsteFrage(); }
  else if (k === 'n') { e.preventDefault(); neuDialog(); }
  else if (k === 'f') vollbild();
});

/* ---------- QR-Code & Start ---------- */

function qr() {
  const url = location.origin + '/';
  $('#url').textContent = location.host;
  const box = $('#qr');
  if (typeof QRCode === 'undefined') { box.textContent = url; return; }
  new QRCode(box, { text: url, width: 512, height: 512, correctLevel: QRCode.CorrectLevel.M });
}

// Bildschirm am Beamer-Laptop nicht abschalten lassen
async function wachHalten() {
  try { if ('wakeLock' in navigator && !document.hidden) await navigator.wakeLock.request('screen'); } catch (e) { /* egal */ }
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) { wachHalten(); laden(); } else clearTimeout(timer); });

qr();
wachHalten();
laden();
