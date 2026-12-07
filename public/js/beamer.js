/*
 * Beamer-Seite (Lehrkraft): Fragen, QR-Code, Zahl der Handys, die fertig sind,
 * Knopf „Umfrage beenden & Ergebnis zeigen“ und „Zurücksetzen“ (alle Stimmen löschen).
 * Der Zwischenstand bleibt verborgen, damit niemand einfach der Mehrheit folgt.
 * Ohne PIN – die SuS bekommen nur den Handy-Link.
 */
import { balkenZeichnen, el, farbe, FARBEN } from './gemeinsam.js';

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
  for (const id of ['#btnBeenden', '#btnWeiter', '#btnNeu', '#btnStarten', '#btnStandard', '#btnReset', '#btnReset2', '#btnResetJa']) $(id).disabled = an;
  for (const b of document.querySelectorAll('#fazit button')) b.disabled = an;
}

function netz(ok) {
  if (ok) { fehlerSeit = 0; $('#bnetz').hidden = true; return; }
  if (!fehlerSeit) fehlerSeit = Date.now();
  $('#bnetz').hidden = Date.now() - fehlerSeit < 3000;
}

/* ---------- Anzeige ---------- */

function anwenden(neu) {
  if (!neu || !Array.isArray(neu.fragen) || !neu.fragen.length) return;
  stand = neu;
  const mehr = neu.fragen.length > 1;
  // Mehrere Fragen oder lange Frage: etwas kleinere Überschrift, damit alles auf den Beamer passt
  document.body.classList.toggle('kompakt', mehr || neu.fragen[0].frage.length > 45);
  if (neu.offen) {
    offenZeigen(neu, mehr);
    ergebnisSchluessel = '';
  } else {
    ergebnisZeigen(neu, mehr);
  }
  warOffen = neu.offen;
}

// Während der Umfrage: Fragen mit Antworten (ohne Zwischenstand), QR-Code, Zähler
function offenZeigen(neu, mehr) {
  $('#ergebnis').hidden = true;
  $('#offen').hidden = false;
  $('#offen').classList.toggle('mehr', mehr);
  if (mehr) {
    $('#schritt').hidden = false;
    $('#schritt').textContent = `${neu.fragen.length} Fragen · nacheinander auf dem Handy`;
    $('#frage').textContent = 'Umfrage: ' + (neu.name || 'mehrere Fragen');
  } else {
    $('#schritt').hidden = true;
    $('#frage').textContent = neu.fragen[0].frage;
  }
  fragenListe(neu, mehr);

  if (mehr) {
    const p = neu.personen;
    $('#anzahl').textContent = p.fertig;
    $('#anzahlText').textContent = 'fertig';
    const dabei = p.angefangen - p.fertig;
    $('#dabei').textContent = dabei > 0 ? `+ ${dabei} noch dabei` : `mit allen ${neu.fragen.length} Fragen`;
  } else {
    const g = neu.ergebnisse[neu.fragen[0].key].gesamt;
    $('#anzahl').textContent = g;
    $('#anzahlText').textContent = g === 1 ? 'Stimme' : 'Stimmen';
    $('#dabei').textContent = '';
  }
}

// Fragen und Antworten in denselben Farben wie auf den Handys
function fragenListe(neu, mehr) {
  const ol = $('#bfragen');
  const k = neu.runde + JSON.stringify(neu.fragen);
  if (ol.dataset.k === k) return;
  ol.textContent = '';
  ol.classList.toggle('einzeln', !mehr);
  neu.fragen.forEach((f, i) => {
    const li = el('li', 'bf');
    if (mehr) {
      const kopf = el('div', 'bfkopf');
      kopf.append(el('span', 'bfnr', String(i + 1)), el('span', 'bftext', f.frage));
      li.append(kopf);
    }
    const box = el('div', 'boptionen');
    for (const o of f.optionen) {
      const chip = el('div', 'boption');
      chip.style.setProperty('--farbe', farbe(f.optionen, o.id));
      chip.append(el('span', 'punkt'), el('span', null, o.text));
      box.append(chip);
    }
    li.append(box);
    ol.append(li);
  });
  ol.dataset.k = k;
}

function ergebnisZeigen(neu, mehr) {
  $('#offen').hidden = true;
  $('#ergebnis').hidden = false;
  $('#ergebnis').classList.toggle('mehr', mehr);
  $('#eEinzeln').hidden = mehr;
  $('#eMehr').hidden = !mehr;
  const animieren = warOffen !== false || !ergebnisSchluessel;

  if (!mehr) {
    const f = neu.fragen[0];
    const e = neu.ergebnisse[f.key];
    $('#schritt').hidden = true;
    $('#frage').textContent = f.frage;
    const key = neu.runde + JSON.stringify(e.ergebnis);
    if (key !== ergebnisSchluessel) {
      // Balken wachsen sichtbar, wenn die Umfrage gerade beendet wurde
      balkenZeichnen($('#bbalken'), f.optionen, e.ergebnis, e.vorne, animieren);
      ergebnisSchluessel = key;
    }
    $('#bgleich').hidden = !(e.vorne.length > 1);
    $('#bkeine').hidden = e.gesamt > 0;
    $('#bgesamt').textContent = e.gesamt === 1 ? '1 Stimme' : `${e.gesamt} Stimmen`;
    return;
  }

  // Mehrere Fragen: Entscheidung der Klasse oben, darunter alle Fragen mit vollständigem Ergebnis
  const ent = neu.entscheidung || { schritte: [], fertig: false, wartet: null, fazit: null };
  $('#frage').textContent = `${neu.name || 'Umfrage'}: ${ent.fertig ? 'Entscheidung der Klasse' : 'Ergebnis'}`;
  $('#schritt').hidden = false;
  const mitgemacht = neu.personen.angefangen;
  $('#schritt').textContent = 'Umfrage vom ' + datum(neu.beendet || Date.now()) +
    ` · ${mitgemacht} ${mitgemacht === 1 ? 'Person hat' : 'Personen haben'} mitgemacht`;

  const key = neu.runde + JSON.stringify([neu.ergebnisse, ent]);
  if (key === ergebnisSchluessel) return;
  ergebnisSchluessel = key;
  fazitZeigen(neu, ent);
  listeZeigen(neu, ent, animieren);
}

function fazitZeigen(neu, ent) {
  const fz = $('#fazit');
  fz.textContent = '';
  if (ent.fertig) {
    fz.className = 'fazit fertig';
    fz.append(el('div', 'fazitlabel', 'Die Klasse hat entschieden:'), el('div', 'fazittext', ent.fazit));
    return;
  }
  if (!ent.wartet) { fz.className = 'fazit'; return; }
  const nr = neu.fragen.findIndex(f => f.key === ent.wartet) + 1;
  const f = neu.fragen[nr - 1];
  const schritt = ent.schritte.find(s => s.frage === ent.wartet);
  const keine = neu.ergebnisse[f.key].gesamt === 0;
  fz.className = 'fazit wartet';
  fz.append(el('div', 'fazitlabel', `${keine ? 'Keine Stimmen' : 'Gleichstand'} bei Frage ${nr} – Sie entscheiden:`),
    el('div', 'fazitfrage', f.frage));
  const box = el('div', 'wahlknoepfe quer');
  for (const id of schritt.auswahl) {
    const o = f.optionen.find(x => x.id === id);
    const b = el('button', 'wahlknopf', o.text);
    b.type = 'button';
    b.style.setProperty('--farbe', farbe(f.optionen, id));
    b.addEventListener('click', () => aktion('entscheiden', { frage: f.key, wahl: id }));
    box.append(b);
  }
  fz.append(box, el('div', 'taste', 'oder „Wieder öffnen“ und weiter abstimmen lassen'));
}

// Alle Fragen mit allen Antworten, Stimmen und Prozent (gut als Bildschirmfoto)
function listeZeigen(neu, ent, animieren) {
  const ol = $('#eListe');
  ol.textContent = '';
  const fuellungen = [];
  neu.fragen.forEach((f, i) => {
    const e = neu.ergebnisse[f.key];
    const schritt = ent.schritte.find(s => s.frage === f.key);
    const zaehltNicht = ent.fertig && !schritt;        // spielt für die Entscheidung keine Rolle
    const spaeter = !ent.fertig && !schritt;           // hängt von der Entscheidung bei Gleichstand ab
    const li = el('li', 'abschnitt' + (zaehltNicht || spaeter ? ' info' : ''));
    const kopf = el('div', 'akopf');
    kopf.append(el('span', 'afrage', f.frage), el('span', 'agesamt', e.gesamt === 1 ? '1 Stimme' : `${e.gesamt} Stimmen`));
    li.append(kopf);
    const tabelle = el('div', 'atabelle');
    e.ergebnis.forEach((r, j) => {
      const gewaehlt = !!schritt && schritt.gewonnen === r.id;
      const zeile = el('div', 'azeile' + (gewaehlt ? ' gewaehlt' : ''));
      zeile.style.setProperty('--farbe', FARBEN[j % FARBEN.length]);
      const spur = el('div', 'aspur');
      const fl = el('div', 'afuellung');
      fl.style.width = animieren ? '0%' : r.prozent + '%';
      fuellungen.push([fl, r.prozent + '%']);
      spur.append(fl);
      zeile.append(el('span', 'ahaken', gewaehlt ? '✓' : ''), el('span', 'atext', r.text), spur,
        el('span', 'azahl', `${r.stimmen} (${r.prozent} %)`));
      tabelle.append(zeile);
    });
    li.append(tabelle);
    let hinweis = '';
    if (schritt && schritt.lehrkraft) hinweis = e.gesamt ? 'Gleichstand – von der Lehrkraft entschieden' : 'Keine Stimmen – von der Lehrkraft entschieden';
    else if (ent.wartet === f.key) hinweis = e.gesamt ? 'Gleichstand – bitte oben entscheiden' : 'Keine Stimmen – bitte oben entscheiden';
    else if (zaehltNicht) hinweis = 'Nur zur Info – zählt nicht für die Entscheidung';
    else if (spaeter) hinweis = 'Hängt von der Entscheidung oben ab';
    if (hinweis) li.append(el('div', 'ahinweis', hinweis));
    ol.append(li);
  });
  if (animieren) requestAnimationFrame(() => requestAnimationFrame(() => { for (const [fl, w] of fuellungen) fl.style.width = w; }));
}

function datum(ms) {
  const d = new Date(ms);
  return d.toLocaleDateString('de-DE', { weekday: 'short', day: '2-digit', month: '2-digit', year: 'numeric' }) +
    ', ' + d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' }) + ' Uhr';
}

function beenden() {
  if (stand && stand.offen) aktion('beenden');
}

/* ---------- Zurücksetzen ---------- */

const dialogOffen = () => !!document.querySelector('dialog[open]');

function resetDialog() {
  if (dialogOffen() || !stand) return;
  $('#resetText').textContent = stand.fragen.length > 1
    ? `Alle Stimmen werden gelöscht und die Umfrage „${stand.name || 'Umfrage'}“ beginnt wieder bei Frage 1.`
    : `Alle Stimmen werden gelöscht und die Frage „${stand.fragen[0].frage}“ beginnt von vorne.`;
  $('#resetMsg').textContent = '';
  $('#resetDialog').showModal();
  $('#btnResetNein').focus();
}

$('#resetForm').addEventListener('submit', async e => {
  e.preventDefault();
  const r = await aktion('zuruecksetzen', { runde: stand && stand.runde });
  if (r && r.ok) $('#resetDialog').close();
  else $('#resetMsg').textContent = 'Das hat nicht geklappt. Bitte noch einmal versuchen.';
});
$('#btnResetNein').addEventListener('click', () => $('#resetDialog').close());

/* ---------- Andere Frage ---------- */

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
  if (dialogOffen()) return;
  const einzeln = stand && stand.art === 'einzeln';
  dialogFuellen(einzeln ? stand.fragen[0].frage : '', einzeln ? stand.fragen[0].optionen.map(o => o.text) : []);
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
$('#btnReset').addEventListener('click', resetDialog);
$('#btnReset2').addEventListener('click', resetDialog);
$('#btnNeu').addEventListener('click', neuDialog);
$('#btnVoll').addEventListener('click', vollbild);

function vollbild() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  else document.documentElement.requestFullscreen().catch(() => {});
}

document.addEventListener('keydown', e => {
  if (dialogOffen() || e.ctrlKey || e.altKey || e.metaKey) return;
  const k = e.key.toLowerCase();
  if (k === 'enter') { e.preventDefault(); beenden(); }
  else if (k === 'r') { e.preventDefault(); resetDialog(); }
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
