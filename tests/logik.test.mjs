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
  assert.equal(L.zustandErgaenzen({ frage: 1 }, 0, rid).frage, L.STANDARD.frage);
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
