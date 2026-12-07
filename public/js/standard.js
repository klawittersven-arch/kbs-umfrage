// Vorgabe: Umfrage zum Begrüßungsritual (gilt für Server, Handys und Beamer).
//
// Die SuS beantworten ALLE Fragen nacheinander auf dem Handy (automatisch Frage 1 → 2 → 3).
// Die Entscheidung der Klasse ergibt sich danach so: Es zählt die Mehrheit bei Frage 1.
// Hat die gewählte Antwort ein „weiter“, zählt danach die Mehrheit bei dieser Frage usw.
// Antworten ohne „weiter“ beenden die Entscheidung; „fazit“ ist der Satz, der dann am Beamer steht.
// Fragen, die für die Entscheidung nicht mehr zählen, zeigt der Beamer „nur zur Info“.
//
// Texte ändern: nur den Text zwischen den Hochkommas ' … ' anpassen und speichern („Commit changes“).
// Danach am Beamer „Zurücksetzen“ drücken, damit die neuen Texte gelten.
export const ABLAUF = {
  name: 'Begrüßungsritual',
  start: 'weitermachen',
  fragen: {
    weitermachen: {
      frage: 'Sollen wir das Begrüßungsritual weitermachen?',
      kurz: 'Weitermachen?',
      optionen: [
        { text: 'Ja, weitermachen', weiter: 'umfang' },
        { text: 'Nein, lieber aufhören', fazit: 'Wir hören mit dem Begrüßungsritual auf.' },
      ],
    },
    umfang: {
      frage: 'Falls wir weitermachen: Wie soll das Begrüßungsritual sein?',
      kurz: 'Wie weiter?',
      optionen: [
        { text: 'Wie bisher: alle 9 Sprachen', fazit: 'Wir machen weiter wie bisher – mit allen 9 Sprachen.' },
        { text: 'Kürzer: weniger Sprachen', weiter: 'anzahl' },
      ],
    },
    anzahl: {
      frage: 'Falls es kürzer wird: Wie viele Sprachen sollen es sein?',
      kurz: 'Wie viele Sprachen?',
      optionen: [
        { text: '6 zufällig ausgewählte Sprachen', fazit: 'Wir machen weiter – mit 6 zufällig ausgewählten Sprachen.' },
        { text: '3 zufällig ausgewählte Sprachen', fazit: 'Wir machen weiter – mit 3 zufällig ausgewählten Sprachen.' },
      ],
    },
  },
};
