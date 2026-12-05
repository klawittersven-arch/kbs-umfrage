// Regeln der Umfrage: cd tests && node --test logik.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../worker/logik.js';

let n = 0;
const rid = () => 'r' + (++n);
const G1 = 'geraet-0001', G2 = 'geraet-0002', G3 = 'geraet-0003';

test('Start: Begrüßungsritual mit Ja/Nein', () => {
  const z = L.zustandErgaenzen(undefined, 1000, rid);
  assert.equal(z.frage, 'Sollen wir das Begrüßungsritual weitermachen?');
  assert.deepEqual(z.optionen.map(o => o.text), ['Ja, weitermachen', 'Nein, lieber aufhören']);
  assert.equal(z.offen, true);
  assert.deepEqual(z.stimmen, {});
  assert.equal(z.schritt, 'weitermachen');
  assert.equal(L.beamerAnsicht(z).nummer, 1);
});

test('Abstimmen, umentscheiden, eine Stimme pro Gerät', () => {
  const z = L.neuerZustand(0, undefined, undefined, rid);
  assert.equal(L.abstimmen(z, G1, 'a', z.runde, 1), 'ok');
  assert.equal(L.abstimmen(z, G2, 'b', z.runde, 1), 'ok');
  assert.equal(L.abstimmen(z, G1, 'b', z.runde, 2), 'ok');     // umentschieden
  const a = L.auszaehlen(z);
  assert.equal(a.gesamt, 2);
  assert.deepEqual(a.ergebnis.map(e => e.stimmen), [0, 2]);
  assert.deepEqual(a.vorne, ['b']);
  assert.deepEqual(a.ergebnis.map(e => e.prozent), [0, 100]);
});

test('Ungültige Stimmen werden abgelehnt', () => {
  const z = L.neuerZustand(0, undefined, undefined, rid);
  assert.equal(L.abstimmen(z, 'kurz', 'a', z.runde, 1), 'geraet');
  assert.equal(L.abstimmen(z, G1, 'x', z.runde, 1), 'wahl');
  assert.equal(L.abstimmen(z, G1, 'a', 'alte-runde', 1), 'runde');
  L.lehrerAktion(z, 'beenden', {}, 2, rid);
  assert.equal(L.abstimmen(z, G1, 'a', z.runde, 3), 'beendet');
  assert.equal(L.auszaehlen(z).gesamt, 0);
});

test('Handy sieht Zwischenstand erst nach dem Beenden', () => {
  const z = L.neuerZustand(0, undefined, undefined, rid);
  L.abstimmen(z, G1, 'a', z.runde, 1);
  let h = L.handyAnsicht(z, G1);
  assert.equal(h.meine, 'a');
  assert.equal(h.ergebnis, undefined);
  assert.equal(h.gesamt, undefined);
  assert.equal(L.handyAnsicht(z, G2).meine, null);
  L.lehrerAktion(z, 'beenden', {}, 2, rid);
  h = L.handyAnsicht(z, G2);
  assert.equal(h.offen, false);
  assert.equal(h.gesamt, 1);
  assert.deepEqual(h.vorne, ['a']);
});

test('Beenden, weiter abstimmen, Gleichstand', () => {
  const z = L.neuerZustand(0, undefined, undefined, rid);
  L.abstimmen(z, G1, 'a', z.runde, 1);
  L.abstimmen(z, G2, 'b', z.runde, 1);
  assert.equal(L.lehrerAktion(z, 'beenden', {}, 2, rid), z);
  assert.equal(L.lehrerAktion(z, 'beenden', {}, 3, rid), null);  // schon beendet
  assert.deepEqual(L.auszaehlen(z).vorne, ['a', 'b']);
  assert.equal(L.lehrerAktion(z, 'fortsetzen', {}, 4, rid), z);
  assert.equal(z.offen, true);
  assert.equal(L.abstimmen(z, G3, 'a', z.runde, 5), 'ok');        // Stimmen bleiben erhalten
  assert.equal(L.auszaehlen(z).gesamt, 3);
});

test('Neue Umfrage: eigene Frage, Stimmen gelöscht, Eingaben geprüft', () => {
  const z = L.neuerZustand(0, undefined, undefined, rid);
  L.abstimmen(z, G1, 'a', z.runde, 1);
  const neu = L.lehrerAktion(z, 'neu', { frage: '  Wie fanden Sie   den Ausflug? ', optionen: ['Gut', ' ', 'Mittel', 'gut', 'Schlecht'] }, 5, rid);
  assert.equal(neu.frage, 'Wie fanden Sie den Ausflug?');
  assert.deepEqual(neu.optionen.map(o => o.text), ['Gut', 'Mittel', 'Schlecht']);   // leer + doppelt entfernt
  assert.notEqual(neu.runde, z.runde);
  assert.deepEqual(neu.stimmen, {});
  assert.equal(neu.offen, true);
  assert.deepEqual(L.lehrerAktion(z, 'neu', { frage: '', optionen: ['a', 'b'] }, 6, rid), { fehler: 'frage' });
  assert.deepEqual(L.lehrerAktion(z, 'neu', { frage: 'X?', optionen: ['nur eine'] }, 6, rid), { fehler: 'optionen' });
  const viele = L.lehrerAktion(z, 'neu', { frage: 'X?', optionen: ['1', '2', '3', '4', '5', '6', '7', '8'] }, 6, rid);
  assert.equal(viele.optionen.length, 6);
  assert.deepEqual(L.lehrerAktion(z, 'quatsch', {}, 6, rid), { fehler: 'aktion' });
});

test('Kaputter Speicherstand wird ersetzt', () => {
  assert.equal(L.zustandErgaenzen({ frage: 1 }, 0, rid).frage, L.ABLAUF.fragen[L.ABLAUF.start].frage);
  const z = L.zustandErgaenzen({ frage: 'F?', optionen: [{ id: 'a', text: 'A' }, { id: 'b', text: 'B' }] }, 0, rid);
  assert.equal(z.offen, true);
  assert.deepEqual(z.stimmen, {});
  assert.ok(z.runde);
});

test('Höchstzahl an Geräten', () => {
  const z = L.neuerZustand(0, undefined, undefined, rid);
  for (let i = 0; i < L.MAX_STIMMEN; i++) assert.equal(L.abstimmen(z, 'geraet-' + String(i).padStart(6, '0'), 'a', z.runde, 1), 'ok');
  assert.equal(L.abstimmen(z, 'geraet-neu-xyz', 'a', z.runde, 1), 'voll');
  assert.equal(L.abstimmen(z, 'geraet-000000', 'b', z.runde, 1), 'ok');   // umentscheiden geht weiter
});

// ---------- Ablauf mit Folgefragen ----------

function runde(z, ja, nein) {
  let i = 0;
  for (let k = 0; k < ja; k++) L.abstimmen(z, 'geraet-ja-' + String(i++).padStart(4, '0'), 'a', z.runde, 1);
  for (let k = 0; k < nein; k++) L.abstimmen(z, 'geraet-ne-' + String(i++).padStart(4, '0'), 'b', z.runde, 1);
  L.lehrerAktion(z, 'beenden', {}, 2, rid);
  return z;
}

test('Ablauf: Mehrheit „Nein“ beendet die Umfrage', () => {
  const z = runde(L.ablaufStarten(0, rid), 5, 15);
  const b = L.beamerAnsicht(z);
  assert.equal(b.ablauf.gewonnen, 'b');
  assert.equal(b.ablauf.fertig, true);
  assert.equal(b.ablauf.weiter, null);
  assert.deepEqual(b.ablauf.verlauf.map(v => v.antwort), ['Nein, lieber aufhören']);
  assert.deepEqual(L.lehrerAktion(z, 'weiter', {}, 3, rid), { fehler: 'zustand' });
  assert.equal(L.handyAnsicht(z, 'geraet-ja-0000').ablauf.fertig, true);
});

test('Ablauf: Ja → wie bisher', () => {
  let z = runde(L.ablaufStarten(0, rid), 14, 6);
  assert.equal(L.beamerAnsicht(z).ablauf.weiter, 'umfang');
  assert.equal(L.handyAnsicht(z, 'geraet-ja-0000').ablauf.weiter, true);
  z = L.lehrerAktion(z, 'weiter', { runde: z.runde }, 3, rid);
  assert.equal(z.schritt, 'umfang');
  assert.equal(z.offen, true);
  assert.deepEqual(z.stimmen, {});
  assert.equal(L.beamerAnsicht(z).nummer, 2);
  assert.match(z.optionen[0].text, /alle 9 Sprachen/);
  z = runde(z, 12, 8);
  const b = L.beamerAnsicht(z);
  assert.equal(b.ablauf.fertig, true);
  assert.deepEqual(b.ablauf.verlauf.map(v => [v.antwort, v.stimmen, v.gesamt]),
    [['Ja, weitermachen', 14, 20], ['Wie bisher: alle 9 Sprachen', 12, 20]]);
  // Vollständiges Ergebnis je Frage für die Zusammenfassung
  assert.deepEqual(b.ablauf.verlauf[0].ergebnis.map(e => [e.text, e.stimmen, e.prozent]),
    [['Ja, weitermachen', 14, 70], ['Nein, lieber aufhören', 6, 30]]);
  assert.equal(b.ablauf.verlauf[0].gewaehlt, 'a');
  assert.equal(b.ablauf.verlauf[0].lehrkraft, false);
});

test('Ablauf: Ja → kürzer → 3 Sprachen', () => {
  let z = runde(L.ablaufStarten(0, rid), 11, 9);
  z = L.lehrerAktion(z, 'weiter', { runde: z.runde }, 3, rid);
  z = runde(z, 7, 13);                                   // „Kürzer“ ist Antwort b
  assert.equal(L.beamerAnsicht(z).ablauf.weiter, 'anzahl');
  const alt = z.runde;
  z = L.lehrerAktion(z, 'weiter', { runde: z.runde }, 4, rid);
  assert.equal(z.schritt, 'anzahl');
  assert.equal(L.lehrerAktion(z, 'weiter', { runde: alt }, 5, rid), null);   // doppelt geklickt
  assert.equal(L.beamerAnsicht(z).nummer, 3);
  z = runde(z, 4, 16);
  const b = L.beamerAnsicht(z);
  assert.equal(b.ablauf.fertig, true);
  assert.deepEqual(b.ablauf.verlauf.map(v => v.antwort),
    ['Ja, weitermachen', 'Kürzer: weniger Sprachen', '3 zufällig ausgewählte Sprachen']);
});

test('Ablauf: Gleichstand – die Lehrkraft entscheidet', () => {
  let z = runde(L.ablaufStarten(0, rid), 10, 10);
  let b = L.beamerAnsicht(z);
  assert.equal(b.ablauf.gleichstand, true);
  assert.equal(b.ablauf.gewonnen, null);
  assert.deepEqual(b.ablauf.auswahl, ['a', 'b']);
  assert.deepEqual(L.lehrerAktion(z, 'weiter', {}, 3, rid), { fehler: 'zustand' });
  assert.deepEqual(L.lehrerAktion(z, 'entscheiden', { wahl: 'x' }, 3, rid), { fehler: 'wahl' });
  L.lehrerAktion(z, 'entscheiden', { wahl: 'a' }, 3, rid);
  b = L.beamerAnsicht(z);
  assert.equal(b.ablauf.gewonnen, 'a');
  assert.equal(b.ablauf.verlauf[0].lehrkraft, true);
  assert.equal(b.ablauf.weiter, 'umfang');
  // Wieder öffnen setzt die Entscheidung zurück
  L.lehrerAktion(z, 'fortsetzen', {}, 4, rid);
  L.lehrerAktion(z, 'beenden', {}, 5, rid);
  assert.equal(L.beamerAnsicht(z).ablauf.gewonnen, null);
  // Ohne Stimmen: Lehrkraft kann jede Antwort wählen
  const leer = runde(L.ablaufStarten(0, rid), 0, 0);
  assert.deepEqual(L.beamerAnsicht(leer).ablauf.auswahl, ['a', 'b']);
  L.lehrerAktion(leer, 'entscheiden', { wahl: 'b' }, 3, rid);
  assert.equal(L.beamerAnsicht(leer).ablauf.fertig, true);
  // Eindeutige Mehrheit: nichts zu entscheiden
  const klar = runde(L.ablaufStarten(0, rid), 3, 1);
  assert.deepEqual(L.lehrerAktion(klar, 'entscheiden', { wahl: 'b' }, 3, rid), { fehler: 'wahl' });
});

test('Neue Umfrage mit Ablauf und einzelne Frage ohne Ablauf', () => {
  const z = L.neuerZustand(0, 'Eigene Frage?', ['A', 'B'], rid);
  assert.equal(z.schritt, null);
  assert.equal(L.beamerAnsicht(z).ablauf, undefined);
  runde(z, 2, 1);
  assert.equal(L.handyAnsicht(z, 'geraet-ja-0000').ablauf, undefined);
  assert.deepEqual(L.lehrerAktion(z, 'entscheiden', { wahl: 'a' }, 3, rid), { fehler: 'zustand' });
  const neu = L.lehrerAktion(z, 'neu', { ablauf: true }, 4, rid);
  assert.equal(neu.schritt, 'weitermachen');
  assert.deepEqual(neu.verlauf, []);
});
