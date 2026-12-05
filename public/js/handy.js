/*
 * Handy-Seite: Antwort antippen = abstimmen (anonym, ohne Namen).
 * Die Stimme lässt sich ändern, bis die Lehrkraft die Umfrage beendet. Danach zeigt das Handy das Ergebnis.
 * Der Stand wird regelmäßig abgefragt (nur solange die Seite sichtbar ist).
 */
import { el, farbe, balkenZeichnen } from './gemeinsam.js';

const $ = s => document.querySelector(s);
const ABFRAGE_OFFEN = 2500;        // ms zwischen zwei Abfragen während der Umfrage
const ABFRAGE_SONST = 5000;        // ms nach dem Beenden
const EINSCHLAFEN = 20 * 60000;    // nach 20 Minuten ohne Änderung keine Abfragen mehr
const ID_MUSTER = /^[A-Za-z0-9_-]{8,64}$/;

const geraet = geraetId();
let stand = null;            // letzte Antwort des Servers
let gewaehlt = null;         // angetippt (wird ggf. noch gesendet)
let sendNr = 0;
let sendet = false;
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
  // Nach dem Beenden seltener fragen – außer es kann noch eine Folgefrage kommen
  const ruhig = stand && !stand.offen && !(stand.ablauf && !stand.ablauf.fertig);
  timer = setTimeout(laden, ruhig ? ABFRAGE_SONST : ABFRAGE_OFFEN);
}

function netz(ok) {
  if (ok) { fehlerSeit = 0; $('#netz').hidden = true; return; }
  if (!fehlerSeit) fehlerSeit = Date.now();
  // Erst nach ein paar Sekunden melden, damit ein kurzer Aussetzer nicht stört
  $('#netz').hidden = Date.now() - fehlerSeit < 4000;
}

async function senden(wahl) {
  const nr = ++sendNr;
  sendet = true;
  zeigen();
  try {
    const r = await fetch('/api/stimme', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ geraet, runde: stand.runde, wahl }),
    });
    const d = await r.json();
    if (nr !== sendNr) return;           // inzwischen schon wieder anders getippt
    sendet = false;
    netz(true);
    if (!d.ok) gewaehlt = null;          // z. B. Umfrage gerade beendet oder neue Umfrage
    if (d.stand) anwenden(d.stand);
    else zeigen();
  } catch (e) {
    if (nr !== sendNr) return;
    sendet = false;
    gewaehlt = null;
    netz(false);
    zeigen('Nicht gesendet – bitte noch einmal tippen.');
  }
}

/* ---------- Anzeige ---------- */

function anwenden(neu) {
  const alt = stand;
  if (alt && alt.runde !== neu.runde) { gewaehlt = null; endeGezeigt = ''; }
  const s = JSON.stringify(neu);
  if (s !== schluessel) { schluessel = s; letzteAenderung = Date.now(); }
  stand = neu;
  if (!sendet && gewaehlt && neu.meine === gewaehlt) gewaehlt = null;
  zeigen();
}

function zeigen(meldung) {
  if (!stand) return;
  $('#laden').hidden = true;
  $('#frage').textContent = stand.frage;
  $('#schritt').hidden = !stand.nummer;
  if (stand.nummer) $('#schritt').textContent = 'Frage ' + stand.nummer;
  document.title = 'KBS Umfrage – ' + stand.frage;

  if (stand.offen) {
    $('#ende').hidden = true;
    $('#wahl').hidden = false;
    const auswahl = gewaehlt || stand.meine;
    const box = $('#knoepfe');
    const ids = stand.optionen.map(o => o.id).join('|') + '#' + stand.runde;
    if (box.dataset.ids !== ids) {
      box.textContent = '';
      for (const o of stand.optionen) {
        const b = el('button', 'knopf');
        b.type = 'button';
        b.dataset.id = o.id;
        b.style.setProperty('--farbe', farbe(stand.optionen, o.id));
        b.append(el('span', 'haken', '✓'), el('span', 'knopftext', o.text));
        b.addEventListener('click', () => tippen(o.id));
        box.append(b);
      }
      box.dataset.ids = ids;
    }
    for (const b of box.children) {
      const an = b.dataset.id === auswahl;
      b.classList.toggle('an', an);
      b.classList.toggle('aus', !!auswahl && !an);
      b.setAttribute('aria-pressed', an ? 'true' : 'false');
    }
    const st = $('#status');
    st.classList.toggle('ok', !!stand.meine && !sendet && !meldung);
    if (meldung) st.textContent = meldung;
    else if (sendet) st.textContent = 'Wird gesendet …';
    else if (stand.meine) st.textContent = '✓ Ihre Stimme ist angekommen. Bis zum Ende können Sie noch umentscheiden.';
    else st.textContent = 'Tippen Sie auf Ihre Antwort.';
    return;
  }

  // Umfrage beendet: Ergebnis
  $('#wahl').hidden = true;
  $('#ende').hidden = false;
  const key = stand.runde + JSON.stringify(stand.ergebnis);
  if (endeGezeigt !== key) {
    balkenZeichnen($('#balken'), stand.optionen, stand.ergebnis, stand.vorne, !endeGezeigt);
    endeGezeigt = key;
  }
  $('#gleich').hidden = !(stand.vorne && stand.vorne.length > 1);
  const meine = stand.optionen.find(o => o.id === stand.meine);
  $('#deine').textContent = meine ? `Ihre Stimme: ${meine.text}` : 'Sie haben nicht abgestimmt.';

  // Ablauf mit Folgefragen
  const a = stand.ablauf;
  const text = id => (stand.optionen.find(o => o.id === id) || {}).text || '';
  $('#beendet').textContent = a && !a.fertig ? 'Abstimmung zu dieser Frage beendet.' : 'Die Umfrage ist beendet.';
  let hinweis = '';
  if (a && a.gleichstand && !a.gewonnen) hinweis = 'Gleichstand – Ihre Lehrkraft entscheidet.';
  else if (a && a.weiter) hinweis = (a.gleichstand ? `Entschieden: „${text(a.gewonnen)}“. ` : '') + 'Gleich kommt die nächste Frage …';
  $('#hinweis').textContent = hinweis;
  $('#hinweis').hidden = !hinweis;
  $('#fertig').hidden = !(a && a.fertig);
  if (a && a.fertig) {
    const ol = $('#verlauf');
    ol.textContent = '';
    for (const v of a.verlauf) {
      const li = el('li');
      li.append(el('span', 'vfrage', v.kurz), el('span', 'vantwort', v.antwort));
      ol.append(li);
    }
  }
}

function tippen(id) {
  if (!stand || !stand.offen) return;
  if ((gewaehlt || stand.meine) === id && !sendet) return;
  gewaehlt = id;
  if (navigator.vibrate) { try { navigator.vibrate(15); } catch (e) { /* egal */ } }
  senden(id);
}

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
