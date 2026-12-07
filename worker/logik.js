/*
 * Regeln der Umfrage – ohne Cloudflare testbar (tests/logik.test.mjs).
 *
 * Zwei Arten:
 *  - „ablauf“ (Vorgabe aus public/js/standard.js): mehrere Fragen. Jedes Handy beantwortet alle Fragen
 *    nacheinander. Nach dem Beenden ergibt sich die Entscheidung der Klasse als Kette: Mehrheit bei der
 *    ersten Frage; hat diese Antwort ein „weiter“, zählt die Mehrheit bei der Folgefrage usw.
 *    Bei Gleichstand (oder ohne Stimmen) in dieser Kette entscheidet die Lehrkraft.
 *  - „einzeln“: eine einzelne Frage (am Beamer unter „Andere Frage stellen …“ eingegeben).
 *
 * Zustand:
 *   { version, art, name, runde, offen,
 *     fragen: [{ key, frage, kurz, optionen: [{ id, text, weiter, fazit }] }],
 *     stimmen: { geraet: { frageKey: optionId } },
 *     entscheidungen: { frageKey: optionId }   (Wahl der Lehrkraft bei Gleichstand)
 *     erstellt, beendet, geaendert }
 *
 * Gespeichert wird pro Handy nur eine zufällige Gerätekennung und die gewählten Antworten.
 */
import { ABLAUF } from '../public/js/standard.js';
export { ABLAUF };

export const VERSION = 2;         // ändert sich das Format, laden alte Handy-Seiten sich selbst neu
export const MAX_FRAGE = 160;     // Zeichen
export const MAX_OPTION = 60;     // Zeichen je Antwort
export const MIN_OPTIONEN = 2;
export const MAX_OPTIONEN = 6;
export const MAX_FRAGEN = 6;
export const MAX_GERAETE = 500;   // Schutz gegen Unfug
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
  return {
    version: VERSION, runde: rundenId(), offen: true, stimmen: {}, entscheidungen: {},
    erstellt: jetzt, beendet: null, geaendert: jetzt,
  };
}

// Fragen der Vorgabe in fester Reihenfolge: erst die Startfrage, dann die übrigen wie in standard.js
export function ablaufFragen(ablauf = ABLAUF) {
  const keys = Object.keys(ablauf.fragen || {});
  const reihe = [ablauf.start, ...keys.filter(k => k !== ablauf.start)]
    .filter(k => ablauf.fragen[k] && Array.isArray(ablauf.fragen[k].optionen))
    .slice(0, MAX_FRAGEN);
  return reihe.map(key => {
    const f = ablauf.fragen[key];
    return {
      key,
      frage: text(f.frage, MAX_FRAGE),
      kurz: text(f.kurz || f.frage, MAX_FRAGE),
      optionen: f.optionen.slice(0, MAX_OPTIONEN).map((o, i) => ({
        id: OPTION_IDS[i],
        text: text(o.text, MAX_OPTION),
        weiter: o.weiter && o.weiter !== key && reihe.includes(o.weiter) ? o.weiter : null,
        fazit: o.fazit ? text(o.fazit, MAX_FRAGE) : null,
      })),
    };
  });
}

// Vorgabe (Begrüßungsritual) frisch starten
export function ablaufStarten(jetzt, rundenId = zufallsRunde) {
  return { ...basis(jetzt, rundenId), art: 'ablauf', name: ABLAUF.name, fragen: ablaufFragen() };
}

// Einzelne Frage (vom Beamer eingegeben)
export function neuerZustand(jetzt, frage, optionen, rundenId = zufallsRunde) {
  const e = eingabePruefen(frage, optionen);
  if (e.fehler) return ablaufStarten(jetzt, rundenId);
  return {
    ...basis(jetzt, rundenId),
    art: 'einzeln',
    name: null,
    fragen: [{
      key: 'f1', frage: e.frage, kurz: e.frage,
      optionen: e.optionen.map((t, i) => ({ id: OPTION_IDS[i], text: t, weiter: null, fazit: null })),
    }],
  };
}

// Gleiche Umfrage von vorne: alle Stimmen weg, neue Runde (Handys springen zur ersten Frage)
export function zuruecksetzen(z, jetzt, rundenId = zufallsRunde) {
  if (z.art !== 'einzeln') return ablaufStarten(jetzt, rundenId);   // übernimmt geänderte Texte aus standard.js
  return { ...basis(jetzt, rundenId), art: 'einzeln', name: null, fragen: z.fragen };
}

// Gespeicherten Zustand übernehmen oder (beim ersten Start / altem Format / kaputten Daten) neu anlegen.
// Gibt dasselbe Objekt zurück, wenn es gültig ist – sonst ein neues (dann bitte speichern).
export function zustandErgaenzen(z, jetzt, rundenId = zufallsRunde) {
  const gueltig = z && typeof z === 'object' && z.version === VERSION && Array.isArray(z.fragen) && z.fragen.length &&
    z.fragen.every(f => f && typeof f.key === 'string' && typeof f.frage === 'string' &&
      Array.isArray(f.optionen) && f.optionen.length >= MIN_OPTIONEN);
  if (!gueltig) return ablaufStarten(jetzt, rundenId);
  if (z.art !== 'einzeln') z.art = 'ablauf';
  if (!z.stimmen || typeof z.stimmen !== 'object') z.stimmen = {};
  if (!z.entscheidungen || typeof z.entscheidungen !== 'object') z.entscheidungen = {};
  if (typeof z.offen !== 'boolean') z.offen = true;
  if (!z.runde) z.runde = rundenId();
  if (!z.geaendert) z.geaendert = jetzt;
  const keys = z.fragen.map(f => f.key);
  for (const f of z.fragen) {
    if (!f.kurz) f.kurz = f.frage;
    for (const o of f.optionen) {
      if (!o.weiter || !keys.includes(o.weiter) || o.weiter === f.key) o.weiter = null;
      if (!o.fazit) o.fazit = null;
    }
  }
  return z;
}

export function frageNach(z, key) {
  return z.fragen.find(f => f.key === key) || null;
}

// 'ok' | 'geraet' | 'frage' | 'wahl' | 'runde' | 'beendet' | 'voll'
export function abstimmen(z, geraet, frage, wahl, runde, jetzt) {
  if (!geraetGueltig(geraet)) return 'geraet';
  if (runde !== z.runde) return 'runde';
  if (!z.offen) return 'beendet';
  if (frage == null && z.fragen.length === 1) frage = z.fragen[0].key;
  const f = frageNach(z, frage);
  if (!f) return 'frage';
  if (!f.optionen.some(o => o.id === wahl)) return 'wahl';
  let s = z.stimmen[geraet];
  if (!s || typeof s !== 'object') {
    if (Object.keys(z.stimmen).length >= MAX_GERAETE) return 'voll';
    s = z.stimmen[geraet] = {};
  }
  if (s[frage] === wahl) return 'ok';
  s[frage] = wahl;
  z.geaendert = jetzt;
  return 'ok';
}

// Ergebnis einer Frage: { ergebnis: [{ id, text, stimmen, prozent }], gesamt, vorne (IDs mit den meisten Stimmen) }
export function auszaehlen(z, key) {
  const f = frageNach(z, key);
  if (!f) return { ergebnis: [], gesamt: 0, vorne: [] };
  const zahl = Object.fromEntries(f.optionen.map(o => [o.id, 0]));
  for (const s of Object.values(z.stimmen)) {
    const w = s && s[key];
    if (w in zahl) zahl[w]++;
  }
  const gesamt = Object.values(zahl).reduce((a, b) => a + b, 0);
  const ergebnis = f.optionen.map(o => ({
    id: o.id,
    text: o.text,
    stimmen: zahl[o.id],
    prozent: gesamt ? Math.round((zahl[o.id] / gesamt) * 100) : 0,
  }));
  const max = Math.max(0, ...ergebnis.map(e => e.stimmen));
  const vorne = max > 0 ? ergebnis.filter(e => e.stimmen === max).map(e => e.id) : [];
  return { ergebnis, gesamt, vorne };
}

export function alleErgebnisse(z) {
  return Object.fromEntries(z.fragen.map(f => [f.key, auszaehlen(z, f.key)]));
}

// Wie viele Handys haben angefangen, wie viele alle Fragen beantwortet?
export function personen(z) {
  let angefangen = 0, fertig = 0;
  for (const s of Object.values(z.stimmen)) {
    if (!s || typeof s !== 'object') continue;
    const n = z.fragen.filter(f => s[f.key] && f.optionen.some(o => o.id === s[f.key])).length;
    if (n > 0) angefangen++;
    if (n === z.fragen.length) fertig++;
  }
  return { angefangen, fertig };
}

// Entscheidung der Klasse (nur Ablauf): Kette über die Fragen.
// { schritte: [{ frage, gewonnen, gleichstand, auswahl, lehrkraft }], fertig, wartet (Frage-Key bei
//   unentschiedenem Gleichstand oder null), fazit (Satz für den Beamer oder null) }
export function entscheidung(z) {
  const schritte = [];
  const gesehen = new Set();
  let key = z.fragen[0] && z.fragen[0].key;
  let letzte = null;
  while (key && !gesehen.has(key)) {
    gesehen.add(key);
    const f = frageNach(z, key);
    if (!f) break;
    const { vorne } = auszaehlen(z, key);
    const gleichstand = vorne.length !== 1;
    const auswahl = gleichstand ? (vorne.length ? vorne : f.optionen.map(o => o.id)) : vorne;
    const lk = z.entscheidungen[key];
    const gewonnen = gleichstand ? (lk && auswahl.includes(lk) ? lk : null) : vorne[0];
    schritte.push({ frage: key, gewonnen, gleichstand, auswahl, lehrkraft: gleichstand && !!gewonnen });
    if (!gewonnen) return { schritte, fertig: false, wartet: key, fazit: null };
    letzte = f.optionen.find(o => o.id === gewonnen);
    key = letzte.weiter;
  }
  // Ohne eigenen Satz: die gewählten Antworten hintereinander
  const fazit = (letzte && letzte.fazit) || schritte
    .map(s => frageNach(z, s.frage).optionen.find(o => o.id === s.gewonnen).text).join(' → ');
  return { schritte, fertig: true, wartet: null, fazit };
}

function fragenOeffentlich(z, mitWeiter) {
  return z.fragen.map(f => ({
    key: f.key,
    frage: f.frage,
    kurz: f.kurz,
    optionen: f.optionen.map(o => (mitWeiter ? { id: o.id, text: o.text, weiter: !!o.weiter } : { id: o.id, text: o.text })),
  }));
}

function meineAntworten(z, geraet) {
  const s = geraetGueltig(geraet) && z.stimmen[geraet];
  if (!s || typeof s !== 'object') return {};
  const m = {};
  for (const f of z.fragen) if (s[f.key]) m[f.key] = s[f.key];
  return m;
}

// Was ein Handy sieht: Ergebnisse erst nach dem Beenden
export function handyAnsicht(z, geraet) {
  const a = {
    version: VERSION,
    runde: z.runde,
    art: z.art,
    name: z.name,
    offen: z.offen,
    fragen: fragenOeffentlich(z, false),
    meine: meineAntworten(z, geraet),
  };
  if (!z.offen) {
    a.ergebnisse = alleErgebnisse(z);
    if (z.art === 'ablauf') a.entscheidung = entscheidung(z);
  }
  return a;
}

// Was der Beamer sieht: alles (Zwischenstand blendet der Beamer selbst aus)
export function beamerAnsicht(z) {
  const a = {
    version: VERSION,
    runde: z.runde,
    art: z.art,
    name: z.name,
    offen: z.offen,
    erstellt: z.erstellt,
    beendet: z.beendet,
    fragen: fragenOeffentlich(z, true),
    personen: personen(z),
    ergebnisse: alleErgebnisse(z),
  };
  if (!z.offen && z.art === 'ablauf') a.entscheidung = entscheidung(z);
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
    z.entscheidungen = {};
    z.geaendert = jetzt;
    return z;
  }
  if (aktion === 'fortsetzen') {
    if (z.offen) return null;
    z.offen = true;
    z.beendet = null;
    z.entscheidungen = {};
    z.geaendert = jetzt;
    return z;
  }
  if (aktion === 'entscheiden') {
    // Gleichstand in der Entscheidungskette: Die Lehrkraft wählt eine der gleichauf liegenden Antworten
    if (z.offen || z.art !== 'ablauf') return { fehler: 'zustand' };
    const schritt = entscheidung(z).schritte.find(s => s.frage === d.frage);
    if (!schritt || !schritt.gleichstand || !schritt.auswahl.includes(d.wahl)) return { fehler: 'wahl' };
    z.entscheidungen[d.frage] = d.wahl;
    z.geaendert = jetzt;
    return z;
  }
  if (aktion === 'zuruecksetzen') {
    if (d.runde && d.runde !== z.runde) return null;     // doppelt geklickt: schon zurückgesetzt
    return zuruecksetzen(z, jetzt, rundenId);
  }
  if (aktion === 'neu') {
    if (d.ablauf === true) return ablaufStarten(jetzt, rundenId);
    const e = eingabePruefen(d.frage, d.optionen);
    if (e.fehler) return { fehler: e.fehler };
    return neuerZustand(jetzt, e.frage, e.optionen, rundenId);
  }
  return { fehler: 'aktion' };
}
