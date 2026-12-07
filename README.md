# KBS Umfrage

Die Klasse stimmt anonym mit dem Smartphone ab. Der Laptop am Beamer zeigt den QR-Code und wie viele
schon abgestimmt haben. Ein Knopf beendet die Umfrage und zeigt das Ergebnis. Es muss nichts installiert werden.

Vorgabe ist die Umfrage zum **Begrüßungsritual** mit drei Fragen. Die SuS beantworten **alle drei Fragen
nacheinander** auf dem Handy – nach dem Antippen springt das Handy automatisch zur nächsten Frage:

1. **Sollen wir das Begrüßungsritual weitermachen?** – Ja / Nein
2. **Falls wir weitermachen: Wie soll das Begrüßungsritual sein?** – Wie bisher: alle 9 Sprachen / Kürzer: weniger Sprachen
3. **Falls es kürzer wird: Wie viele Sprachen sollen es sein?** – 6 / 3 zufällig ausgewählte Sprachen

Nach dem Beenden zeigt der Beamer oben die **Entscheidung der Klasse** und darunter das vollständige Ergebnis
aller drei Fragen. Die Entscheidung ergibt sich so: Mehrheit „Nein“ bei Frage 1 → „Wir hören mit dem
Begrüßungsritual auf.“ Mehrheit „Ja“ → es zählt Frage 2; „Kürzer“ → es zählt Frage 3. Fragen, die für die
Entscheidung nicht mehr zählen, stehen trotzdem da – blass und mit „Nur zur Info“.

| | Adresse |
|---|---|
| **Handys** (QR-Code) | https://kbs-umfrage.klawittersven.workers.dev/ |
| **Beamer** (Lehrkraft) | https://kbs-umfrage.klawittersven.workers.dev/beamer |

Der QR-Code bleibt **immer derselbe** (auch für spätere Umfragen). Er liegt als Bild in
`qr/qr-umfrage.png`, z. B. für eine Folie.

Die Beamer-Seite hat **keine PIN**: Die SuS bekommen nur den Handy-Link (QR-Code), die Beamer-Adresse
kennt nur die Lehrkraft. Kolleginnen und Kollegen können die Umfrage ohne Einrichtung mitbenutzen.

## Einrichtung (einmalig)

1. **Mit Cloudflare verbinden** – genauso wie bei der Spielewahl: Im Cloudflare-Dashboard unter
   **Workers & Pages** eine neue Anwendung erstellen und dabei das GitHub-Repository `kbs-umfrage`
   importieren. Der Name der Anwendung muss **kbs-umfrage** lauten (so steht es in `wrangler.jsonc`),
   dann stimmen die Adressen oben. Die übrigen Felder bleiben, wie Cloudflare sie vorschlägt
   (Deploy command `npx wrangler deploy`, Path `/`); einen Branch fragt Cloudflare nicht ab – es nimmt
   automatisch **main**. Danach geht jede Änderung nach ca. einer Minute automatisch online.
2. **Einmal testen:** `/beamer` am Laptop öffnen, mit dem Handy den QR-Code scannen, abstimmen,
   am Beamer **Beenden & Ergebnis zeigen** drücken. Danach **↺ Zurücksetzen**, damit die Teststimmen weg sind.

## Ablauf im Unterricht

1. Laptop an den Beamer, `/beamer` öffnen, **F** für Vollbild.
2. Vorher (oder nach einem Test) oben rechts **↺ Zurücksetzen** drücken und bestätigen: Alle Stimmen werden
   gelöscht, die Umfrage beginnt wieder bei Frage 1. Offene Handys springen von selbst zurück.
3. Die SuS scannen den QR-Code (Folie oder Beamer) und tippen ihre Antworten an. Das Handy zeigt
   „Frage 1 von 3“ und geht nach jedem Antippen automatisch weiter; mit **← Zurück** geht es eine Frage zurück.
   Am Ende steht „Fertig – danke!“ mit allen eigenen Antworten – antippen, um eine Antwort zu ändern.
4. Am Beamer steht nur, wie viele **fertig** sind (alle 3 Fragen beantwortet) und wie viele **noch dabei** sind –
   der Zwischenstand bleibt verborgen, damit niemand einfach der Mehrheit folgt.
5. **Beenden & Ergebnis zeigen** (oder **Enter**): Oben steht die Entscheidung der Klasse, darunter alle Fragen
   mit Stimmen, Prozent und Balken (gut als Bildschirmfoto). Die Handys zeigen das Ergebnis kurz danach,
   dazu die eigenen Antworten.
6. **Gleichstand** (oder keine Stimmen) bei einer Frage, die für die Entscheidung zählt: Oben stehen die
   gleichauf liegenden Antworten als Knöpfe – die Lehrkraft entscheidet (z. B. nach einer kurzen Diskussion).
   Oder **Wieder öffnen** und weiter abstimmen lassen.
7. **Wieder öffnen** öffnet eine versehentlich beendete Umfrage wieder; die Stimmen bleiben erhalten.

## Eine andere Frage stellen

Am Beamer **Andere Frage stellen …** (oder **N**): Frage und 2 bis 6 Antworten eintragen,
**Frage starten** (eine einzelne Frage). Die Stimmen der alten Umfrage werden dabei gelöscht. Alle Handys,
auf denen die Seite noch offen ist, springen automatisch zur neuen Frage; wer sie geschlossen hat, scannt einfach
denselben QR-Code noch einmal. **Zurücksetzen** startet dieselbe Frage ohne Stimmen neu.
**Begrüßungsritual (3 Fragen) starten** im Dialog holt die Vorgabe zurück.

Die Vorgabe steht in **`public/js/standard.js`**. Auf GitHub die Datei öffnen, auf den Stift klicken, nur den
Text zwischen den Hochkommas `' … '` ändern, „Commit changes“, danach am Beamer **Zurücksetzen**.
`weiter` gibt an, welche Frage für die Entscheidung als Nächstes zählt, wenn diese Antwort die Mehrheit bekommt;
`fazit` ist der Satz, der dann als Entscheidung der Klasse am Beamer steht.

### Tasten am Beamer

| Taste | Funktion |
|---|---|
| Enter | Umfrage beenden & Ergebnis zeigen |
| R | Zurücksetzen (mit Bestätigung) |
| N | Andere Frage stellen |
| F | Vollbild |

## Technik & Datenschutz

- Seiten und Umfrage-Dienst laufen auf Cloudflare (Worker + Durable Object, kostenloser Tarif).
  Handys und Beamer fragen den Stand per normalem HTTPS ab (Handys alle 2,5 s, nach dem Ende alle 5 s,
  nur solange die Seite sichtbar ist; nach 20 Minuten ohne Änderung hören sie auf). Die Handy-Seite ist
  sehr klein (ohne fremde Schriften oder Skripte) und lädt auch bei schwachem Netz schnell.
- **Anonym:** Gespeichert wird pro Handy nur eine **zufällige Gerätekennung** und die gewählten Antworten –
  keine Namen, keine Cookies. Zurücksetzen oder eine andere Frage löscht die alten Stimmen.
- Den Zwischenstand sieht nur der Beamer; die Handys bekommen das Ergebnis erst nach dem Beenden.
- Eine Stimme pro Gerät: Wer in einem zweiten Browser oder privaten Fenster noch einmal abstimmt,
  zählt doppelt. Die Gesamtzahl am Beamer zeigt, ob das passiert ist.

### Dateien

```
public/index.html        Handy: Antwort antippen, Ergebnis
public/beamer.html       Beamer: QR-Code, Zahl der Stimmen, Ergebnis, neue Umfrage
public/js/standard.js    ← die Vorgabe (Fragen, Antworten, Folgefragen)
public/js/handy.js       Handy-Logik
public/js/beamer.js      Beamer-Logik
public/js/gemeinsam.js   Farben und Ergebnis-Balken
public/css/umfrage.css   Gestaltung
public/vendor/           qrcodejs 1.0.0 (MIT-Lizenz)
worker/index.js          Cloudflare Worker + Durable Object (Speicher)
worker/logik.js          Regeln der Umfrage (ohne Cloudflare testbar)
wrangler.jsonc           Cloudflare-Konfiguration
qr/qr-umfrage.png        QR-Code für Folien und Aushänge
tests/                   automatische Tests
```

### Tests

```
cd tests && node --test logik.test.mjs          # Regeln der Umfrage
node tests/server-lokal.mjs 8788                # lokaler Testserver ohne Cloudflare (oder: npx wrangler dev)
node tests/e2e.mjs http://127.0.0.1:8788        # Browser-Durchlauf: Beamer + mehrere Handys (Playwright)
```

Der Browser-Durchlauf prüft: Zurücksetzen (mit Abbrechen), automatisches Weiterspringen Frage 1 → 2 → 3,
Zurück/Weiter und Ändern aus der Liste, den Zähler „fertig / noch dabei“, den verborgenen Zwischenstand,
Gleichstand mit Entscheidung der Lehrkraft, ein zu spät kommendes Handy, Mehrheit „Nein“ (Frage 2 und 3
nur zur Info), „Wieder öffnen“, eine nicht gesendete Antwort (Netzfehler), keine Stimmen, eine eigene
einzelne Frage, die Prüfung der Eingaben sowie kleine Handys und einen 1280×720-Beamer.
Bildschirmfotos landen in `tests/ergebnisse/`.

---

© 2026 Sven Klawitter
