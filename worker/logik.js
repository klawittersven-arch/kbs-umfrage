/*
 * Regeln der Umfrage – ohne Cloudflare testbar (tests/logik.test.mjs).
 *
 * Zwei Arten:
 *  - Ablauf (Vorgabe aus public/js/standard.js): mehrere Fragen nacheinander. Bekommt eine Antwort
 *    mit „weiter“ die Mehrheit, kann die Lehrkraft zur nächsten Frage wechseln; sonst steht die
 *    Entscheidung fest. Bei Gleichstand entscheidet die Lehrkraft.
 *  - Einzelne Frage (am Beamer unter „Neue Umfrage …“ eingegeben).
 *
 * Zustand:
 *   { runde, frage, kurz, optionen: [{ id, text, weiter }], offen, stimmen: { geraet: optionId },
 *     schritt (Schlüssel im Ablauf oder null), verlauf: [{ kurz, frage, antwort, stimmen, gesamt }],
 *     entscheidung (von der Lehrkraft bei Gleichstand gewählt oder null),
 *     erstellt, beendet, geaendert }
 *
 * Gespeichert wird pro Handy nur eine zufällige Gerätekennung und die gewählte Antwort.
 */
import { ABLAUF } from '../public/js/standard.js';
export { ABLAUF };

export const MAX_FRAGE = 160;     // Zeichen
export const MAX_OPTION = 60;     // Zeichen je Antwort
export const MIN_OPTIONEN = 2;
export const MAX_OPTIONEN = 6;
export const MAX_STIMMEN = 500;   // Schutz gegen Unfug
const ID_MUSTER = /^[A-Za-z0-9_-]{8,64}$/;
const OPTION_IDS = ['a', 'b', 'c', 'd', 'e', 'f'];

export function geraetGueltig(g) {
  return typeof g === 'string' && ID_MUSTER.test(g);
}

function text(s, max) {
  return String(s == null ? '' : s).replace(/\s+/g, ' ').trim().slice(0, max);
}

export function zufallsRunde() {
  const a = new Uint8Array(6);
  crypto.getRandomValues(a);
  return [...a].map(b => b.toString(16).padStart(2, '0')).join('');
}

// Prüft Frage und Antworten aus dem Formular am Beamer. Gibt { frage, optionen } oder { fehler } zurück.
export function eingabePruefen(frage, optionen) {
  const f = text(frage, MAX_FRAGE);
  if (!f) return { fehler: 'frage' };
  const liste = (Array.isArray(optionen) ? optionen : [])
    .map(o => text(o, MAX_OPTION))
    .filter(Boolean);
  const ohneDoppelte = liste.filter((o, i) => liste.findIndex(x => x.toLowerCase() === o.toLowerCase()) === i);
  if (ohneDoppelte.length < MIN_OPTIONEN) return { fehler: 'optionen' };
  return { frage: f, optionen: ohneDoppelte.slice(0, MAX_OPTIONEN) };
}

function basis(jetzt, rundenId) {
  return { runde: rundenId(), offen: true, stimmen: {}, entscheidung: null, erstellt: jetzt, beendet: null, geaendert: jetzt };
}

// Einzelne Frage (vom Beamer eingegeben)
export function neuerZustand(jetzt, frage, optionen, rundenId = zufallsRunde) {
  const e = eingabePruefen(frage, optionen);
  if (e.fehler) return ablaufStarten(jetzt, rundenId);
  return {
    ...basis(jetzt, rundenId),
    frage: e.frage,
    kurz: e.frage,
    optionen: e.optionen.map((t, i) => ({ id: OPTION_IDS[i], text: t, weiter: null })),
    schritt: null,
    verlauf: [],
  };
}

// Frage aus dem Ablauf (Vorgabe Begrüßungsritual)
export function ablaufStarten(jetzt, rundenId = zufallsRunde, schritt = ABLAUF.start, verlauf = []) {
  const f = ABLAUF.fragen[schritt];
  return {
    ...basis(jetzt, rundenId),
    frage: f.frage,
    kurz: f.kurz || f.frage,
    optionen: f.optionen.slice(0, MAX_OPTIONEN).map((o, i) => ({
      id: OPTION_IDS[i],
      text: o.text,
      weiter: o.weiter && ABLAUF.fragen[o.weiter] ? o.weiter : null,
    })),
    schritt,
    verlauf,
  };
}

// Gespeicherten Zustand übernehmen oder (beim ersten Start / bei kaputten Daten) neu anlegen
export function zustandErgaenzen(z, jetzt, rundenId = zufallsRunde) {
  if (!z || typeof z !== 'object' || !Array.isArray(z.optionen) || z.optionen.length < MIN_OPTIONEN || typeof z.frage !== 'string') {
    return ablaufStarten(jetzt, rundenId);
  }
  if (!z.stimmen || typeof z.stimmen !== 'object') z.stimmen = {};
  if (typeof z.offen !== 'boolean') z.offen = true;
  if (!z.runde) z.runde = rundenId();
  if (!z.geaendert) z.geaendert = jetzt;
  if (!Array.isArray(z.verlauf)) z.verlauf = [];
  if (!z.schritt || !ABLAUF.fragen[z.schritt]) z.schritt = null;
  if (!z.kurz) z.kurz = z.frage;
  if (z.entscheidung === undefined) z.entscheidung = null;
  for (const o of z.optionen) if (!o.weiter || !ABLAUF.fragen[o.weiter]) o.weiter = null;
  return z;
}

// 'ok' | 'geraet' | 'wahl' | 'runde' | 'beendet' | 'voll'
export function abstimmen(z, geraet, wahl, runde, jetzt) {
  if (!geraetGueltig(geraet)) return 'geraet';
  if (runde !== z.runde) return 'runde';
  if (!z.offen) return 'beendet';
  if (!z.optionen.some(o => o.id === wahl)) return 'wahl';
  if (!(geraet in z.stimmen) && Object.keys(z.stimmen).length >= MAX_STIMMEN) return 'voll';
  if (z.stimmen[geraet] === wahl) return 'ok';
  z.stimmen[geraet] = wahl;
  z.geaendert = jetzt;
  return 'ok';
}

// Ergebnis: [{ id, text, stimmen, prozent }], gesamt, vorne (Liste der IDs mit den meisten Stimmen)
export function auszaehlen(z) {
  const zahl = Object.fromEntries(z.optionen.map(o => [o.id, 0]));
  for (const w of Object.values(z.stimmen)) if (w in zahl) zahl[w]++;
  const gesamt = Object.values(zahl).reduce((a, b) => a + b, 0);
  const ergebnis = z.optionen.map(o => ({
    id: o.id,
    text: o.text,
    stimmen: zahl[o.id],
    prozent: gesamt ? Math.round((zahl[o.id] / gesamt) * 100) : 0,
  }));
  const max = Math.max(0, ...ergebnis.map(e => e.stimmen));
  const vorne = max > 0 ? ergebnis.filter(e => e.stimmen === max).map(e => e.id) : [];
  return { ergebnis, gesamt, vorne };
}

// Nach dem Beenden: Welche Antwort gilt? Bei eindeutiger Mehrheit diese, bei Gleichstand (oder ohne
// Stimmen) die Wahl der Lehrkraft. Gibt { gewonnen, gleichstand, auswahl, weiter, fertig } zurück.
export function entscheidungsStand(z) {
  const { vorne } = auszaehlen(z);
  const gleichstand = vorne.length !== 1;
  const auswahl = gleichstand ? (vorne.length ? vorne : z.optionen.map(o => o.id)) : vorne;
  const gewonnen = gleichstand ? (z.entscheidung && auswahl.includes(z.entscheidung) ? z.entscheidung : null) : vorne[0];
  const opt = z.optionen.find(o => o.id === gewonnen);
  const weiter = opt && opt.weiter ? opt.weiter : null;
  return { gewonnen, gleichstand, auswahl, weiter, fertig: !!gewonnen && !weiter };
}

function verlaufEintrag(z, id) {
  const a = auszaehlen(z);
  const opt = z.optionen.find(o => o.id === id);
  return {
    kurz: z.kurz,
    frage: z.frage,
    antwort: opt.text,
    stimmen: a.ergebnis.find(e => e.id === id).stimmen,
    gesamt: a.gesamt,
    // vollständiges Ergebnis (für die Zusammenfassung am Ende)
    ergebnis: a.ergebnis.map(e => ({ id: e.id, text: e.text, stimmen: e.stimmen, prozent: e.prozent })),
    gewaehlt: id,
    lehrkraft: a.vorne.length !== 1,     // Gleichstand oder keine Stimmen: von der Lehrkraft entschieden
  };
}

// Verlauf inkl. der aktuellen Frage, wenn sie entschieden ist (für die Zusammenfassung)
function verlaufMitAktuell(z) {
  if (z.offen || !z.schritt) return z.verlauf;
  const e = entscheidungsStand(z);
  return e.gewonnen ? [...z.verlauf, verlaufEintrag(z, e.gewonnen)] : z.verlauf;
}

// Was ein Handy sieht: Zwischenstände erst nach dem Beenden
export function handyAnsicht(z, geraet) {
  const a = {
    runde: z.runde,
    frage: z.frage,
    nummer: z.schritt ? z.verlauf.length + 1 : null,
    optionen: z.optionen.map(o => ({ id: o.id, text: o.text })),
    offen: z.offen,
    meine: geraetGueltig(geraet) && z.stimmen[geraet] ? z.stimmen[geraet] : null,
  };
  if (!z.offen) {
    Object.assign(a, auszaehlen(z));
    if (z.schritt) {
      const e = entscheidungsStand(z);
      a.ablauf = { gewonnen: e.gewonnen, gleichstand: e.gleichstand, weiter: !!e.weiter, fertig: e.fertig, verlauf: verlaufMitAktuell(z) };
    }
  }
  return a;
}

// Was der Beamer sieht: alles (Zwischenstand blendet der Beamer selbst aus)
export function beamerAnsicht(z) {
  const a = {
    runde: z.runde,
    frage: z.frage,
    nummer: z.schritt ? z.verlauf.length + 1 : null,
    optionen: z.optionen.map(o => ({ id: o.id, text: o.text, weiter: !!o.weiter })),
    offen: z.offen,
    erstellt: z.erstellt,
    beendet: z.beendet,
    ...auszaehlen(z),
  };
  if (z.schritt) {
    a.ablauf = { name: ABLAUF.name, verlauf: verlaufMitAktuell(z) };
    if (!z.offen) Object.assign(a.ablauf, entscheidungsStand(z));
  }
  return a;
}

// Aktionen der Lehrkraft. Gibt den (neuen) Zustand zurück, null wenn sich nichts ändert,
// oder { fehler } bei ungültiger Eingabe.
export function lehrerAktion(z, aktion, d, jetzt, rundenId = zufallsRunde) {
  d = d || {};
  if (aktion === 'beenden') {
    if (!z.offen) return null;
    z.offen = false;
    z.beendet = jetzt;
    z.entscheidung = null;
    z.geaendert = jetzt;
    return z;
  }
  if (aktion === 'fortsetzen') {
    if (z.offen) return null;
    z.offen = true;
    z.beendet = null;
    z.entscheidung = null;
    z.geaendert = jetzt;
    return z;
  }
  if (aktion === 'entscheiden') {
    // Gleichstand: Die Lehrkraft wählt eine der gleichauf liegenden Antworten
    if (z.offen || !z.schritt) return { fehler: 'zustand' };
    const e = entscheidungsStand(z);
    if (!e.gleichstand || !e.auswahl.includes(d.wahl)) return { fehler: 'wahl' };
    z.entscheidung = d.wahl;
    z.geaendert = jetzt;
    return z;
  }
  if (aktion === 'weiter') {
    // Zur nächsten Frage des Ablaufs (nur wenn die geltende Antwort eine Folgefrage hat)
    if (d.runde && d.runde !== z.runde) return null;    // doppelt geklickt: schon weiter
    if (z.offen || !z.schritt) return { fehler: 'zustand' };
    const e = entscheidungsStand(z);
    if (!e.weiter) return { fehler: 'zustand' };
    return ablaufStarten(jetzt, rundenId, e.weiter, [...z.verlauf, verlaufEintrag(z, e.gewonnen)]);
  }
  if (aktion === 'neu') {
    if (d.ablauf === true) return ablaufStarten(jetzt, rundenId);
    const e = eingabePruefen(d.frage, d.optionen);
    if (e.fehler) return { fehler: e.fehler };
    return neuerZustand(jetzt, e.frage, e.optionen, rundenId);
  }
  return { fehler: 'aktion' };
}
