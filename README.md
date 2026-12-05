# KBS Umfrage

Die Klasse stimmt anonym mit dem Smartphone ab. Der Laptop am Beamer zeigt den QR-Code und wie viele
schon abgestimmt haben. Ein Knopf beendet die Umfrage und zeigt das Ergebnis. Es muss nichts installiert werden.

Vorgabe ist die Umfrage zum **Begrüßungsritual** mit bis zu drei Fragen nacheinander:

1. **Sollen wir das Begrüßungsritual weitermachen?** – Ja / Nein
   (Mehrheit „Nein“ → fertig)
2. **Wie soll das Begrüßungsritual weitergehen?** – Wie bisher: alle 9 Sprachen / Kürzer: weniger Sprachen
   (Mehrheit „Wie bisher“ → fertig)
3. **Wie viele Sprachen sollen es sein?** – 6 / 3 zufällig ausgewählte Sprachen

Am Ende zeigen Beamer und Handys die **Entscheidung der Klasse** (alle Antworten mit Stimmenzahl).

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
   am Beamer **Umfrage beenden & Ergebnis zeigen** drücken. Danach **Neue Umfrage … →
   Begrüßungsritual neu starten**, damit die Teststimme weg ist.

## Ablauf im Unterricht

1. Laptop an den Beamer, `/beamer` öffnen, **F** für Vollbild.
2. Die SuS scannen den QR-Code (Folie oder Beamer) und tippen ihre Antwort an. Jedes Handy hat
   **eine Stimme** und kann bis zum Ende **umentscheiden**.
3. Am Beamer steht nur die **Zahl der Stimmen** – der Zwischenstand bleibt verborgen, damit niemand
   einfach der Mehrheit folgt.
4. **Umfrage beenden & Ergebnis zeigen** (oder **Enter**): Die Balken wachsen, die Mehrheit ist markiert,
   bei Gleichstand steht „Gleichstand!“. Die Handys zeigen das Ergebnis kurz danach, dazu die eigene Stimme.
5. **Folgefrage:** Führt die Mehrheit zu einer weiteren Frage, steht rechts **Weiter zur nächsten Frage →**
   (oder **Enter**). Die Handys zeigen „Gleich kommt die nächste Frage …“ und springen dann von selbst um;
   jede Frage wird neu abgestimmt.
6. **Gleichstand** (oder keine Stimmen): Rechts stehen die gleichauf liegenden Antworten als Knöpfe –
   die Lehrkraft entscheidet (z. B. nach einer kurzen Diskussion). Oder **Wieder öffnen** und weiter abstimmen lassen.
7. **Fertig:** Rechts steht die **Entscheidung der Klasse**, auf den Handys ebenso.
8. **Wieder öffnen** öffnet eine versehentlich beendete Frage wieder; die Stimmen bleiben erhalten.

## Eine andere Frage stellen

Am Beamer **Neue Umfrage …** (oder **N**): Frage und 2 bis 6 Antworten eintragen,
**Neue Umfrage starten** (eine einzelne Frage, ohne Folgefragen). Die Stimmen der alten Umfrage werden
dabei gelöscht. Alle Handys, auf denen die Seite noch offen ist, springen automatisch zur neuen Frage;
wer sie geschlossen hat, scannt einfach denselben QR-Code noch einmal.
**Begrüßungsritual neu starten** im Dialog beginnt wieder mit Frage 1 der Vorgabe.

Die Vorgabe mit den Folgefragen steht in **`public/js/standard.js`**. Auf GitHub die Datei öffnen, auf den
Stift klicken, nur den Text zwischen den Hochkommas `' … '` ändern, „Commit changes“. `weiter` gibt an,
welche Frage folgt, wenn diese Antwort die Mehrheit bekommt; Antworten ohne `weiter` beenden die Umfrage.

### Tasten am Beamer

| Taste | Funktion |
|---|---|
| Enter | Umfrage beenden & Ergebnis zeigen – danach: weiter zur nächsten Frage |
| N | Neue Umfrage |
| F | Vollbild |

## Technik & Datenschutz

- Seiten und Umfrage-Dienst laufen auf Cloudflare (Worker + Durable Object, kostenloser Tarif).
  Handys und Beamer fragen den Stand per normalem HTTPS ab (Handys alle 2,5 s, nach dem Ende alle 5 s,
  nur solange die Seite sichtbar ist; nach 20 Minuten ohne Änderung hören sie auf). Die Handy-Seite ist
  sehr klein (ohne fremde Schriften oder Skripte) und lädt auch bei schwachem Netz schnell.
- **Anonym:** Gespeichert wird pro Handy nur eine **zufällige Gerätekennung** und die gewählte Antwort –
  keine Namen, keine Cookies. Eine neue Umfrage löscht die alten Stimmen.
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

Der Browser-Durchlauf prüft Abstimmen und Umentscheiden, den Zähler am Beamer, den verborgenen
Zwischenstand, alle drei Fragen des Begrüßungsrituals nacheinander (Handys springen mit), ein zu spät
kommendes Handy, Gleichstand mit Entscheidung der Lehrkraft, „Wieder öffnen“, die Entscheidung der Klasse
auf Beamer und Handys, eine eigene einzelne Frage und die Prüfung der Eingaben.
Bildschirmfotos landen in `tests/ergebnisse/`.

---

© 2026 Sven Klawitter
