// Regeln der Umfrage: cd tests && node --test logik.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import * as L from '../worker/logik.js';

let n = 0;
const rid = () => 'r' + (++n);
const G = i => 'geraet-' + String(i).padStart(4, '0');

// Hilfe: mehrere Handys beantworten alle Fragen. antworten = [['a','b','a'], ['b'], …]
function abstimmenAlle(z, antworten, start = 1) {
  antworten.forEach((liste, i) => liste.forEach((w, j) => {
    if (w) assert.equal(L.abstimmen(z, G(start + i), z.fragen[j].key, w, z.runde, 10), 'ok');
  }));
}

test('Start: Begrüßungsritual mit drei Fragen in fester Reihenfolge', () => {
  const z = L.zustandErgaenzen(undefined, 1000, rid);
  assert.equal(z.art, 'ablauf');
  assert.equal(z.name, 'Begrüßungsritual');
  assert.deepEqual(z.fragen.map(f => f.key), ['weitermachen', 'umfang', 'anzahl']);
  assert.equal(z.fragen[0].frage, 'Sollen wir das Begrüßungsritual weitermachen?');
  assert.deepEqual(z.fragen[0].optionen.map(o => o.text), ['Ja, weitermachen', 'Nein, lieber aufhören']);
  assert.equal(z.fragen[0].optionen[0].weiter, 'umfang');
  assert.equal(z.fragen[0].optionen[1].weiter, null);
  assert.match(z.fragen[0].optionen[1].fazit, /hören mit dem Begrüßungsritual auf/);
  assert.equal(z.offen, true);
  assert.deepEqual(z.stimmen, {});
});

test('Altes Format (Version 1) wird durch einen frischen Start ersetzt', () => {
  const alt = { runde: 'x', frage: 'Sollen wir …?', optionen: [{ id: 'a', text: 'Ja' }, { id: 'b', text: 'Nein' }],
    offen: false, stimmen: { [G(1)]: 'b' }, schritt: 'weitermachen', verlauf: [] };
  const z = L.zustandErgaenzen(alt, 5, rid);
  assert.notEqual(z, alt);
  assert.equal(z.version, L.VERSION);
  assert.equal(z.offen, true);
  assert.deepEqual(z.stimmen, {});
  // Gültiger Zustand bleibt dasselbe Objekt (dann muss nichts gespeichert werden)
  assert.equal(L.zustandErgaenzen(z, 6, rid), z);
});

test('Jede Frage einzeln abstimmen, umentscheiden, eine Stimme pro Gerät und Frage', () => {
  const z = L.ablaufStarten(0, rid);
  assert.equal(L.abstimmen(z, G(1), 'weitermachen', 'a', z.runde, 1), 'ok');
  assert.equal(L.abstimmen(z, G(1), 'umfang', 'b', z.runde, 1), 'ok');
  assert.equal(L.abstimmen(z, G(2), 'weitermachen', 'b', z.runde, 1), 'ok');
  assert.equal(L.abstimmen(z, G(1), 'weitermachen', 'b', z.runde, 2), 'ok');   // umentschieden
  const a = L.auszaehlen(z, 'weitermachen');
  assert.equal(a.gesamt, 2);
  assert.deepEqual(a.ergebnis.map(e => e.stimmen), [0, 2]);
  assert.deepEqual(a.vorne, ['b']);
  assert.equal(L.auszaehlen(z, 'umfang').gesamt, 1);
  assert.equal(L.auszaehlen(z, 'anzahl').gesamt, 0);
  assert.deepEqual(L.personen(z), { angefangen: 2, fertig: 0 });
  assert.equal(L.abstimmen(z, G(1), 'anzahl', 'a', z.runde, 3), 'ok');
  assert.deepEqual(L.personen(z), { angefangen: 2, fertig: 1 });
});

test('Ungültige Stimmen werden abgelehnt', () => {
  const z = L.ablaufStarten(0, rid);
  assert.equal(L.abstimmen(z, 'kurz', 'weitermachen', 'a', z.runde, 1), 'geraet');
  assert.equal(L.abstimmen(z, G(1), 'gibtsnicht', 'a', z.runde, 1), 'frage');
  assert.equal(L.abstimmen(z, G(1), undefined, 'a', z.runde, 1), 'frage');      // bei mehreren Fragen nötig
  assert.equal(L.abstimmen(z, G(1), 'weitermachen', 'x', z.runde, 1), 'wahl');
  assert.equal(L.abstimmen(z, G(1), 'weitermachen', 'a', 'alte-runde', 1), 'runde');
  L.lehrerAktion(z, 'beenden', {}, 2, rid);
  assert.equal(L.abstimmen(z, G(1), 'weitermachen', 'a', z.runde, 3), 'beendet');
  assert.equal(L.auszaehlen(z, 'weitermachen').gesamt, 0);
});

test('Höchstzahl der Geräte', () => {
  const z = L.ablaufStarten(0, rid);
  for (let i = 0; i < L.MAX_GERAETE; i++) z.stimmen['g-' + String(i).padStart(8, '0')] = { weitermachen: 'a' };
  assert.equal(L.abstimmen(z, G(9999), 'weitermachen', 'a', z.runde, 1), 'voll');
  const bekannt = 'g-' + '0'.repeat(8);
  assert.equal(L.abstimmen(z, bekannt, 'umfang', 'a', z.runde, 1), 'ok');     // vorhandenes Gerät darf weiter
});

test('Handy sieht Ergebnisse erst nach dem Beenden; Beamer sieht die Zahlen', () => {
  const z = L.ablaufStarten(0, rid);
  abstimmenAlle(z, [['a', 'b', 'b'], ['b', 'a']]);
  const h = L.handyAnsicht(z, G(1));
  assert.equal(h.ergebnisse, undefined);
  assert.equal(h.entscheidung, undefined);
  assert.deepEqual(h.meine, { weitermachen: 'a', umfang: 'b', anzahl: 'b' });
  assert.equal(h.fragen.length, 3);
  assert.equal(h.fragen[0].optionen[0].weiter, undefined, 'Handys brauchen „weiter“ nicht');
  assert.deepEqual(L.handyAnsicht(z, 'kaputt!').meine, {});
  const b = L.beamerAnsicht(z);
  assert.deepEqual(b.personen, { angefangen: 2, fertig: 1 });
  assert.equal(b.ergebnisse.weitermachen.gesamt, 2);
  assert.equal(b.entscheidung, undefined);
  L.lehrerAktion(z, 'beenden', {}, 5, rid);
  const h2 = L.handyAnsicht(z, G(2));
  assert.equal(h2.ergebnisse.umfang.gesamt, 2);
  assert.ok(h2.entscheidung);
});

test('Entscheidung: Mehrheit „Nein“ bei Frage 1 → aufhören; Frage 2 und 3 nur zur Info', () => {
  const z = L.ablaufStarten(0, rid);
  // 8 × Nein, 7 × Ja – alle beantworten trotzdem Frage 2 und 3
  abstimmenAlle(z, [
    ...Array(8).fill(['b', 'b', 'b']),
    ...Array(7).fill(['a', 'b', 'a']),
  ]);
  L.lehrerAktion(z, 'beenden', {}, 5, rid);
  const e = L.entscheidung(z);
  assert.equal(e.fertig, true);
  assert.equal(e.wartet, null);
  assert.deepEqual(e.schritte.map(s => [s.frage, s.gewonnen]), [['weitermachen', 'b']]);
  assert.equal(e.fazit, 'Wir hören mit dem Begrüßungsritual auf.');
  // Die Ergebnisse der anderen Fragen gibt es trotzdem
  assert.equal(L.auszaehlen(z, 'umfang').gesamt, 15);
  assert.equal(L.auszaehlen(z, 'anzahl').ergebnis[1].stimmen, 8);
});

test('Entscheidung: Ja → kürzer → 3 Sprachen', () => {
  const z = L.ablaufStarten(0, rid);
  abstimmenAlle(z, [['a', 'b', 'b'], ['a', 'b', 'b'], ['b', 'a', 'a'], ['a', 'b', 'b']]);
  L.lehrerAktion(z, 'beenden', {}, 5, rid);
  const e = L.entscheidung(z);
  assert.equal(e.fertig, true);
  assert.deepEqual(e.schritte.map(s => s.gewonnen), ['a', 'b', 'b']);
  assert.equal(e.fazit, 'Wir machen weiter – mit 3 zufällig ausgewählten Sprachen.');
});

test('Entscheidung: Ja → wie bisher (Frage 3 zählt nicht)', () => {
  const z = L.ablaufStarten(0, rid);
  abstimmenAlle(z, [['a', 'a', 'b'], ['a', 'a', 'b'], ['b', 'b', 'a']]);
  L.lehrerAktion(z, 'beenden', {}, 5, rid);
  const e = L.entscheidung(z);
  assert.deepEqual(e.schritte.map(s => s.frage), ['weitermachen', 'umfang']);
  assert.match(e.fazit, /allen 9 Sprachen/);
});

test('Gleichstand in der Kette: Lehrkraft entscheidet, danach geht die Kette weiter', () => {
  const z = L.ablaufStarten(0, rid);
  abstimmenAlle(z, [['a', 'b', 'a'], ['b', 'b', 'a']]);
  L.lehrerAktion(z, 'beenden', {}, 5, rid);
  let e = L.entscheidung(z);
  assert.equal(e.fertig, false);
  assert.equal(e.wartet, 'weitermachen');
  assert.deepEqual(e.schritte[0].auswahl, ['a', 'b']);
  // Ungültige Entscheidungen
  assert.deepEqual(L.lehrerAktion(z, 'entscheiden', { frage: 'weitermachen', wahl: 'x' }, 6, rid), { fehler: 'wahl' });
  assert.deepEqual(L.lehrerAktion(z, 'entscheiden', { frage: 'anzahl', wahl: 'a' }, 6, rid), { fehler: 'wahl' }, 'Frage 3 ist noch nicht dran');
  // Lehrkraft wählt „Ja“ → Frage 2 (eindeutig „kürzer“) → Frage 3 (eindeutig 6)
  assert.ok(L.lehrerAktion(z, 'entscheiden', { frage: 'weitermachen', wahl: 'a' }, 6, rid));
  e = L.entscheidung(z);
  assert.equal(e.fertig, true);
  assert.deepEqual(e.schritte.map(s => [s.gewonnen, s.lehrkraft]), [['a', true], ['b', false], ['a', false]]);
  assert.match(e.fazit, /6 zufällig/);
  // Wieder öffnen löscht die Entscheidung der Lehrkraft
  L.lehrerAktion(z, 'fortsetzen', {}, 7, rid);
  assert.deepEqual(z.entscheidungen, {});
  assert.deepEqual(L.lehrerAktion(z, 'entscheiden', { frage: 'weitermachen', wahl: 'a' }, 8, rid), { fehler: 'zustand' });
});

test('Keine Stimmen: Lehrkraft kann zwischen allen Antworten wählen', () => {
  const z = L.ablaufStarten(0, rid);
  L.lehrerAktion(z, 'beenden', {}, 5, rid);
  const e = L.entscheidung(z);
  assert.equal(e.wartet, 'weitermachen');
  assert.deepEqual(e.schritte[0].auswahl, ['a', 'b']);
  L.lehrerAktion(z, 'entscheiden', { frage: 'weitermachen', wahl: 'b' }, 6, rid);
  assert.equal(L.entscheidung(z).fazit, 'Wir hören mit dem Begrüßungsritual auf.');
});

test('Zurücksetzen: alle Stimmen weg, neue Runde, gleiche Umfrage; Doppelklick ändert nichts', () => {
  const z = L.ablaufStarten(0, rid);
  abstimmenAlle(z, [['a', 'b', 'b'], ['b']]);
  L.lehrerAktion(z, 'beenden', {}, 5, rid);
  const z2 = L.lehrerAktion(z, 'zuruecksetzen', { runde: z.runde }, 6, rid);
  assert.notEqual(z2.runde, z.runde);
  assert.deepEqual(z2.stimmen, {});
  assert.equal(z2.offen, true);
  assert.equal(z2.art, 'ablauf');
  assert.equal(z2.fragen.length, 3);
  assert.equal(L.lehrerAktion(z2, 'zuruecksetzen', { runde: z.runde }, 7, rid), null, 'zweiter Klick mit alter Runde');
  // Alte Runde kann nicht mehr abstimmen
  assert.equal(L.abstimmen(z2, G(1), 'weitermachen', 'a', z.runde, 8), 'runde');
  // Einzelne Frage bleibt beim Zurücksetzen dieselbe Frage
  const e = L.lehrerAktion(z2, 'neu', { frage: 'Ausflug?', optionen: ['Ja', 'Nein'] }, 9, rid);
  abstimmenAlle(e, [['a']]);
  const e2 = L.lehrerAktion(e, 'zuruecksetzen', {}, 10, rid);
  assert.equal(e2.art, 'einzeln');
  assert.equal(e2.fragen[0].frage, 'Ausflug?');
  assert.deepEqual(e2.stimmen, {});
});

test('Einzelne Frage: Eingaben prüfen, abstimmen ohne Frage-Key, keine Entscheidungskette', () => {
  assert.deepEqual(L.eingabePruefen('', ['a', 'b']), { fehler: 'frage' });
  assert.deepEqual(L.eingabePruefen('F?', ['a', '  ']), { fehler: 'optionen' });
  assert.deepEqual(L.eingabePruefen('F?', ['Ja', 'ja']), { fehler: 'optionen' });
  assert.deepEqual(L.eingabePruefen('  F? ', ['Ja', 'Nein', '', 'Vielleicht']), { frage: 'F?', optionen: ['Ja', 'Nein', 'Vielleicht'] });
  assert.equal(L.eingabePruefen('F?', ['1', '2', '3', '4', '5', '6', '7']).optionen.length, 6);
  const z = L.lehrerAktion(L.ablaufStarten(0, rid), 'neu', { frage: 'THW einladen?', optionen: ['Ja', 'Nein', 'Weiß nicht'] }, 1, rid);
  assert.equal(z.art, 'einzeln');
  assert.equal(z.fragen.length, 1);
  assert.equal(L.abstimmen(z, G(1), undefined, 'c', z.runde, 2), 'ok');
  assert.equal(L.abstimmen(z, G(2), 'f1', 'a', z.runde, 2), 'ok');
  L.lehrerAktion(z, 'beenden', {}, 3, rid);
  assert.equal(L.beamerAnsicht(z).entscheidung, undefined);
  assert.equal(L.handyAnsicht(z, G(1)).entscheidung, undefined);
  assert.deepEqual(L.handyAnsicht(z, G(1)).ergebnisse.f1.vorne, ['a', 'c']);
  assert.deepEqual(L.lehrerAktion(z, 'entscheiden', { frage: 'f1', wahl: 'a' }, 4, rid), { fehler: 'zustand' });
  assert.deepEqual(L.lehrerAktion(z, 'neu', { frage: 'X' }, 4, rid), { fehler: 'optionen' });
  assert.equal(L.lehrerAktion(z, 'neu', { ablauf: true }, 5, rid).art, 'ablauf');
  assert.deepEqual(L.lehrerAktion(z, 'quatsch', {}, 5, rid), { fehler: 'aktion' });
});

test('Beenden und Wieder öffnen behalten die Stimmen', () => {
  const z = L.ablaufStarten(0, rid);
  abstimmenAlle(z, [['a', 'a', 'a']]);
  assert.ok(L.lehrerAktion(z, 'beenden', {}, 5, rid));
  assert.equal(L.lehrerAktion(z, 'beenden', {}, 6, rid), null);
  assert.equal(z.beendet, 5);
  assert.ok(L.lehrerAktion(z, 'fortsetzen', {}, 7, rid));
  assert.equal(L.lehrerAktion(z, 'fortsetzen', {}, 8, rid), null);
  assert.equal(z.offen, true);
  assert.deepEqual(L.personen(z), { angefangen: 1, fertig: 1 });
});
