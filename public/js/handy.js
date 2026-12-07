/*
 * Handy-Seite: Antwort antippen = abstimmen (anonym, ohne Namen).
 * Bei mehreren Fragen geht es nach dem Antippen automatisch zur nächsten Frage (1 → 2 → 3).
 * Am Ende stehen die eigenen Antworten in einer Liste; bis die Lehrkraft die Umfrage beendet,
 * lässt sich jede Antwort noch ändern. Danach zeigt das Handy das Ergebnis.
 * Der Stand wird regelmäßig abgefragt (nur solange die Seite sichtbar ist).
 */
import { el, farbe, balkenZeichnen } from './gemeinsam.js';

const VERSION = 2;                 // muss zu worker/logik.js passen
const $ = s => document.querySelector(s);
const ABFRAGE_OFFEN = 2500;        // ms zwischen zwei Abfragen während der Umfrage
const ABFRAGE_SONST = 5000;        // ms nach dem Beenden
const EINSCHLAFEN = 20 * 60000;    // nach 20 Minuten ohne Änderung keine Abfragen mehr
const WEITER_NACH = 450;           // ms: Auswahl kurz zeigen, dann automatisch zur nächsten Frage
const ID_MUSTER = /^[A-Za-z0-9_-]{8,64}$/;

const geraet = geraetId();
let stand = null;            // letzte Antwort des Servers
let lokal = {};              // Frage → angetippte Antwort (wird ggf. noch gesendet)
let sendNr = {};             // Frage → laufende Nummer (ältere Antworten des Servers ignorieren)
let sendet = {};             // Frage → true, solange gesendet wird
let ansicht = null;          // Nummer der angezeigten Frage (ab 0) oder 'fertig'
let meldung = null;          // { key, text }: Fehler bei einer Frage
let weiterTimer = null;
let timer = null;
let schluessel = '';
let letzteAenderung = Date.now();
let eingeschlafen = false;
let fehlerSeit = 0;
let endeGezeigt = '';

function zufallsId() {
  const a = new Uint8Array(16);
  crypto.getRandomValues(a);
  return [...a].map(b => b.toString(16).padStart(2, '0')).join('');
}

// Zufällige Kennung dieses Handys (keine persönlichen Daten), damit jede*r nur eine Stimme hat
function geraetId() {
  const KEY = 'kbs-umfrage-geraet';
  try {
    let id = localStorage.getItem(KEY);
    if (!id || !ID_MUSTER.test(id)) { id = zufallsId(); localStorage.setItem(KEY, id); }
    return id;
  } catch (e) {
    return zufallsId();
  }
}

/* ---------- Verbindung ---------- */

async function laden() {
  clearTimeout(timer);
  try {
    const r = await fetch('/api/stand?geraet=' + encodeURIComponent(geraet), { cache: 'no-store' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    netz(true);
    anwenden(await r.json());
  } catch (e) {
    netz(false);
  }
  planen();
}

function planen() {
  clearTimeout(timer);
  if (document.hidden || eingeschlafen) return;
  if (Date.now() - letzteAenderung > EINSCHLAFEN) {
    eingeschlafen = true;
    $('#schlaf').hidden = false;
    return;
  }
  // Nach dem Beenden seltener fragen – außer die Lehrkraft muss noch einen Gleichstand entscheiden
  const ruhig = stand && !stand.offen && !(stand.entscheidung && !stand.entscheidung.fertig);
  timer = setTimeout(laden, ruhig ? ABFRAGE_SONST : ABFRAGE_OFFEN);
}

function netz(ok) {
  if (ok) { fehlerSeit = 0; $('#netz').hidden = true; return; }
  if (!fehlerSeit) fehlerSeit = Date.now();
  // Erst nach ein paar Sekunden melden, damit ein kurzer Aussetzer nicht stört
  $('#netz').hidden = Date.now() - fehlerSeit < 4000;
}

async function senden(key, wahl) {
  const nr = sendNr[key] = (sendNr[key] || 0) + 1;
  sendet[key] = true;
  try {
    const r = await fetch('/api/stimme', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ geraet, runde: stand.runde, frage: key, wahl }),
    });
    const d = await r.json();
    if (nr !== sendNr[key]) return;      // inzwischen schon wieder anders getippt
    sendet[key] = false;
    netz(true);
    if (!d.ok) {
      delete lokal[key];
      // „beendet“/„runde“: Die Umfrage wurde gerade beendet oder zurückgesetzt – das zeigt der neue Stand
      if (d.fehler !== 'beendet' && d.fehler !== 'runde') fehlerBei(key, 'Das hat nicht geklappt – bitte noch einmal tippen.');
    }
    if (d.stand) anwenden(d.stand);
    else zeigen();
  } catch (e) {
    if (nr !== sendNr[key]) return;
    sendet[key] = false;
    delete lokal[key];
    netz(false);
    fehlerBei(key, 'Nicht gesendet – bitte noch einmal tippen.');
  }
}

// Eine Antwort kam nicht an: zurück zu dieser Frage und Hinweis zeigen
function fehlerBei(key, text) {
  if (!stand) return;
  clearTimeout(weiterTimer);
  const i = stand.fragen.findIndex(f => f.key === key);
  if (i >= 0 && stand.offen) { ansicht = i; meldung = { key, text }; }
  zeigen();
}

// Neue Version der Seite auf dem Server: einmal neu laden
function neuLaden(v) {
  try {
    if (sessionStorage.getItem('kbs-umfrage-version') === String(v)) return false;
    sessionStorage.setItem('kbs-umfrage-version', String(v));
  } catch (e) {
    return false;
  }
  location.reload();
  return true;
}

/* ---------- Hilfen ---------- */

const mehrereFragen = () => stand.fragen.length > 1;
const meineAntwort = key => lokal[key] || stand.meine[key] || null;

// Erste unbeantwortete Frage ab Nummer „ab“ (danach wieder von vorne); -1 wenn alle beantwortet
function ersteOffene(ab) {
  const n = stand.fragen.length;
  for (let j = 0; j < n; j++) {
    const i = (ab + j) % n;
    if (!meineAntwort(stand.fragen[i].key)) return i;
  }
  return -1;
}

function startAnsicht() {
  const i = ersteOffene(0);
  return i === -1 ? (mehrereFragen() ? 'fertig' : 0) : i;
}

/* ---------- Anzeige ---------- */

function anwenden(neu) {
  if (neu.version && neu.version !== VERSION && neuLaden(neu.version)) return;
  if (!neu || !Array.isArray(neu.fragen) || !neu.fragen.length) return;
  if (!stand || stand.runde !== neu.runde) {
    // Neue Runde (zurückgesetzt oder andere Frage): alles vergessen und bei Frage 1 beginnen
    lokal = {};
    sendet = {};
    for (const k in sendNr) sendNr[k]++;
    ansicht = null;
    meldung = null;
    endeGezeigt = '';
    clearTimeout(weiterTimer);
  }
  const s = JSON.stringify(neu);
  if (s !== schluessel) { schluessel = s; letzteAenderung = Date.now(); }
  stand = neu;
  if (!stand.meine) stand.meine = {};
  for (const k of Object.keys(lokal)) if (!sendet[k] && stand.meine[k] === lokal[k]) delete lokal[k];
  if (stand.offen && ansicht === null) ansicht = startAnsicht();
  if (typeof ansicht === 'number' && ansicht >= stand.fragen.length) ansicht = 0;
  zeigen();
}

function zeigen() {
  if (!stand) return;
  $('#laden').hidden = true;
  if (stand.offen) {
    $('#ende').hidden = true;
    if (mehrereFragen() && ansicht === 'fertig') geschafftZeigen();
    else frageZeigen(typeof ansicht === 'number' ? ansicht : 0);
  } else {
    ergebnisZeigen();
  }
}

// Oben: „Frage 2 von 3“ und Punkte (beantwortet = gefüllt)
function fortschritt(i) {
  const n = stand.fragen.length;
  const zeigen = n > 1 && i !== null;
  $('#schritt').hidden = !zeigen;
  $('#punkte').hidden = !zeigen;
  if (!zeigen) return;
  $('#schritt').textContent = i === 'fertig' ? (stand.name || 'Umfrage') : `Frage ${i + 1} von ${n}`;
  const box = $('#punkte');
  box.textContent = '';
  stand.fragen.forEach((f, j) => {
    box.append(el('span', 'punkt' + (meineAntwort(f.key) ? ' an' : '') + (j === i ? ' jetzt' : '')));
  });
}

function frageZeigen(i) {
  const f = stand.fragen[i];
  const mehr = mehrereFragen();
  $('#geschafft').hidden = true;
  $('#wahl').hidden = false;
  $('#frage').textContent = f.frage;
  document.title = 'KBS Umfrage – ' + f.frage;
  fortschritt(mehr ? i : null);

  const box = $('#knoepfe');
  const ids = stand.runde + '#' + f.key + '#' + f.optionen.map(o => o.id + o.text).join('|');
  if (box.dataset.ids !== ids) {
    box.textContent = '';
    for (const o of f.optionen) {
      const b = el('button', 'knopf');
      b.type = 'button';
      b.dataset.id = o.id;
      b.style.setProperty('--farbe', farbe(f.optionen, o.id));
      b.append(el('span', 'haken', '✓'), el('span', 'knopftext', o.text));
      b.addEventListener('click', () => tippen(f.key, o.id));
      box.append(b);
    }
    box.dataset.ids = ids;
  }
  const auswahl = meineAntwort(f.key);
  for (const b of box.children) {
    const an = b.dataset.id === auswahl;
    b.classList.toggle('an', an);
    b.classList.toggle('aus', !!auswahl && !an);
    b.setAttribute('aria-pressed', an ? 'true' : 'false');
  }

  const st = $('#status');
  const fehler = meldung && meldung.key === f.key ? meldung.text : null;
  const angekommen = !!stand.meine[f.key] && !sendet[f.key] && !lokal[f.key];
  st.classList.toggle('ok', angekommen && !fehler);
  st.classList.toggle('fehler', !!fehler);
  if (fehler) st.textContent = fehler;
  else if (sendet[f.key]) st.textContent = 'Wird gesendet …';
  else if (angekommen) st.textContent = mehr
    ? '✓ Ihre Antwort ist angekommen. Sie können sie noch ändern.'
    : '✓ Ihre Stimme ist angekommen. Bis zum Ende können Sie noch umentscheiden.';
  else st.textContent = 'Tippen Sie auf Ihre Antwort.';

  $('#nav').hidden = !mehr;
  $('#btnZurueck').style.visibility = i > 0 ? 'visible' : 'hidden';
  $('#btnVor').style.visibility = auswahl ? 'visible' : 'hidden';
}

// Alle Fragen beantwortet: Liste der eigenen Antworten (antippen = ändern)
function geschafftZeigen() {
  $('#wahl').hidden = true;
  $('#geschafft').hidden = false;
  $('#frage').textContent = 'Fertig – danke!';
  document.title = 'KBS Umfrage – fertig';
  fortschritt('fertig');
  const offen = stand.fragen.some(f => sendet[f.key]);
  $('#gStatus').textContent = offen ? 'Wird gesendet …' : '✓ Ihre Antworten sind angekommen.';
  $('#gStatus').classList.toggle('ok', !offen);

  const ol = $('#meineListe');
  const k = stand.runde + JSON.stringify(stand.fragen.map(f => meineAntwort(f.key)));
  if (ol.dataset.k === k) return;
  ol.textContent = '';
  stand.fragen.forEach((f, i) => {
    const wahl = f.optionen.find(o => o.id === meineAntwort(f.key));
    const b = el('button', 'meinzeile');
    b.type = 'button';
    b.style.setProperty('--farbe', farbe(f.optionen, wahl ? wahl.id : null));
    const mitte = el('span', 'mtexte');
    mitte.append(el('span', 'mfrage', f.kurz || f.frage), el('span', 'mantwort', wahl ? wahl.text : '– noch offen –'));
    b.append(el('span', 'mnr', String(i + 1)), mitte, el('span', 'mpfeil', 'ändern ›'));
    b.addEventListener('click', () => { clearTimeout(weiterTimer); ansicht = i; meldung = null; zeigen(); window.scrollTo(0, 0); });
    const li = el('li');
    li.append(b);
    ol.append(li);
  });
  ol.dataset.k = k;
}

function ergebnisZeigen() {
  clearTimeout(weiterTimer);
  $('#wahl').hidden = true;
  $('#geschafft').hidden = true;
  $('#ende').hidden = false;
  $('#beendet').textContent = 'Die Umfrage ist beendet.';
  fortschritt(null);
  const mehr = mehrereFragen();
  $('#einzeln').hidden = mehr;
  $('#mehr').hidden = !mehr;

  if (!mehr) {
    const f = stand.fragen[0];
    const e = stand.ergebnisse[f.key];
    $('#frage').textContent = f.frage;
    document.title = 'KBS Umfrage – ' + f.frage;
    const key = stand.runde + JSON.stringify(e.ergebnis);
    if (endeGezeigt !== key) {
      balkenZeichnen($('#balken'), f.optionen, e.ergebnis, e.vorne, !endeGezeigt);
      endeGezeigt = key;
    }
    $('#gleich').hidden = !(e.vorne.length > 1);
    const meine = f.optionen.find(o => o.id === stand.meine[f.key]);
    $('#deine').textContent = meine ? `Ihre Stimme: ${meine.text}` : 'Sie haben nicht abgestimmt.';
    return;
  }

  // Mehrere Fragen: Entscheidung der Klasse und alle Ergebnisse
  const ent = stand.entscheidung || null;
  $('#frage').textContent = (stand.name ? stand.name + ': ' : '') + 'Ergebnis';
  document.title = 'KBS Umfrage – Ergebnis';
  const key = stand.runde + JSON.stringify([stand.ergebnisse, ent, stand.meine]);
  if (endeGezeigt === key) return;
  const animieren = !endeGezeigt;
  endeGezeigt = key;

  const fz = $('#hfazit');
  fz.textContent = '';
  fz.className = 'hfazit';
  if (ent && ent.fertig) {
    fz.append(el('h2', null, 'Entscheidung der Klasse'), el('p', 'fazittext', ent.fazit));
  } else if (ent && ent.wartet) {
    const nr = stand.fragen.findIndex(f => f.key === ent.wartet) + 1;
    fz.classList.add('wartet');
    fz.append(el('p', 'fazittext', `Gleichstand bei Frage ${nr} – Ihre Lehrkraft entscheidet gleich.`));
  } else {
    fz.hidden = true;
  }
  if (ent) fz.hidden = false;

  const imSpiel = new Set(ent ? ent.schritte.map(s => s.frage) : []);
  const ol = $('#hliste');
  ol.textContent = '';
  stand.fragen.forEach((f, i) => {
    const e = stand.ergebnisse[f.key];
    const info = ent && ent.fertig && !imSpiel.has(f.key);
    const li = el('li', 'hfrage' + (info ? ' info' : ''));
    const kopf = el('div', 'hkopf');
    kopf.append(el('span', 'hnr', String(i + 1)), el('span', 'htitel', f.frage));
    const balken = el('div', 'balken klein');
    li.append(kopf, balken);
    balkenZeichnen(balken, f.optionen, e.ergebnis, e.vorne, animieren);
    const meine = f.optionen.find(o => o.id === stand.meine[f.key]);
    li.append(el('p', 'hmeine', meine ? `Ihre Antwort: ${meine.text}` : 'Diese Frage haben Sie nicht beantwortet.'));
    if (info) li.append(el('p', 'hinfo', 'Nur zur Info – zählt nicht für die Entscheidung.'));
    ol.append(li);
  });
}

/* ---------- Tippen & Blättern ---------- */

function tippen(key, id) {
  if (!stand || !stand.offen) return;
  const mehr = mehrereFragen();
  if (meldung && meldung.key === key) meldung = null;
  if (meineAntwort(key) === id && !sendet[key]) {
    if (mehr) weiter();                 // gleiche Antwort noch einmal: einfach weiter
    return;
  }
  lokal[key] = id;
  if (navigator.vibrate) { try { navigator.vibrate(15); } catch (e) { /* egal */ } }
  senden(key, id);
  zeigen();
  if (mehr) {
    clearTimeout(weiterTimer);
    weiterTimer = setTimeout(weiter, WEITER_NACH);
  }
}

// Zur nächsten unbeantworteten Frage – oder zur Liste „Fertig“, wenn alle beantwortet sind
function weiter() {
  clearTimeout(weiterTimer);
  if (!stand || !stand.offen || typeof ansicht !== 'number') return;
  const n = ersteOffene(ansicht + 1);
  ansicht = n === -1 ? 'fertig' : n;
  zeigen();
  window.scrollTo(0, 0);
}

$('#btnZurueck').addEventListener('click', () => {
  clearTimeout(weiterTimer);
  if (!stand || typeof ansicht !== 'number' || ansicht === 0) return;
  ansicht--;
  zeigen();
});
$('#btnVor').addEventListener('click', weiter);

/* ---------- Start ---------- */

$('#btnWach').addEventListener('click', () => {
  eingeschlafen = false;
  letzteAenderung = Date.now();
  $('#schlaf').hidden = true;
  laden();
});

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) { eingeschlafen = false; $('#schlaf').hidden = true; letzteAenderung = Date.now(); laden(); }
  else clearTimeout(timer);
});

laden();
