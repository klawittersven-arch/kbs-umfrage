/*
 * Regeln der Umfrage – ohne Cloudflare testbar (tests/logik.test.mjs).
 *
 * Zustand:
 *   { runde, frage, optionen: [{ id, text }], offen, stimmen: { geraet: optionId },
 *     erstellt, beendet, geaendert }
 *
 * Gespeichert wird pro Handy nur eine zufällige Gerätekennung und die gewählte Antwort.
 */

import { STANDARD } from '../public/js/standard.js';
export { STANDARD };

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

export function neuerZustand(jetzt, frage = STANDARD.frage, optionen = STANDARD.optionen, rundenId = zufallsRunde) {
  const e = eingabePruefen(frage, optionen);
  const ok = e.fehler ? eingabePruefen(STANDARD.frage, STANDARD.optionen) : e;
  return {
    runde: rundenId(),
    frage: ok.frage,
    optionen: ok.optionen.map((t, i) => ({ id: OPTION_IDS[i], text: t })),
    offen: true,
    stimmen: {},
    erstellt: jetzt,
    beendet: null,
    geaendert: jetzt,
  };
}

export function zufallsRunde() {
  const a = new Uint8Array(6);
  crypto.getRandomValues(a);
  return [...a].map(b => b.toString(16).padStart(2, '0')).join('');
}

// Gespeicherten Zustand übernehmen oder (beim ersten Start / bei kaputten Daten) neu anlegen
export function zustandErgaenzen(z, jetzt, rundenId = zufallsRunde) {
  if (!z || typeof z !== 'object' || !Array.isArray(z.optionen) || z.optionen.length < MIN_OPTIONEN || typeof z.frage !== 'string') {
    return neuerZustand(jetzt, STANDARD.frage, STANDARD.optionen, rundenId);
  }
  if (!z.stimmen || typeof z.stimmen !== 'object') z.stimmen = {};
  if (typeof z.offen !== 'boolean') z.offen = true;
  if (!z.runde) z.runde = rundenId();
  if (!z.geaendert) z.geaendert = jetzt;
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

// Was ein Handy sieht: Zwischenstände erst nach dem Beenden
export function handyAnsicht(z, geraet) {
  const a = {
    runde: z.runde,
    frage: z.frage,
    optionen: z.optionen.map(o => ({ id: o.id, text: o.text })),
    offen: z.offen,
    meine: geraetGueltig(geraet) && z.stimmen[geraet] ? z.stimmen[geraet] : null,
  };
  if (!z.offen) Object.assign(a, auszaehlen(z));
  return a;
}

// Was der Beamer sieht: alles (Zwischenstand blendet der Beamer selbst aus)
export function beamerAnsicht(z) {
  return {
    runde: z.runde,
    frage: z.frage,
    optionen: z.optionen.map(o => ({ id: o.id, text: o.text })),
    offen: z.offen,
    erstellt: z.erstellt,
    beendet: z.beendet,
    ...auszaehlen(z),
  };
}

// Aktionen der Lehrkraft. Gibt den neuen Zustand zurück (oder null, wenn sich nichts ändert)
// bzw. { fehler } bei ungültiger Eingabe.
export function lehrerAktion(z, aktion, d, jetzt, rundenId = zufallsRunde) {
  if (aktion === 'beenden') {
    if (!z.offen) return null;
    z.offen = false;
    z.beendet = jetzt;
    z.geaendert = jetzt;
    return z;
  }
  if (aktion === 'fortsetzen') {
    if (z.offen) return null;
    z.offen = true;
    z.beendet = null;
    z.geaendert = jetzt;
    return z;
  }
  if (aktion === 'neu') {
    const e = eingabePruefen(d && d.frage, d && d.optionen);
    if (e.fehler) return { fehler: e.fehler };
    return neuerZustand(jetzt, e.frage, e.optionen, rundenId);
  }
  return { fehler: 'aktion' };
}
