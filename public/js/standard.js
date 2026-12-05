// Vorgabe: Umfrage zum Begrüßungsritual mit Folgefragen (gilt für Server und Beamer).
// Jede Frage hat Antworten; „weiter“ nennt die Frage, die als Nächstes kommt, wenn diese Antwort
// die Mehrheit bekommt. Antworten ohne „weiter“ beenden die Umfrage.
// Texte ändern: nur den Text zwischen den Hochkommas ' … ' anpassen und speichern („Commit changes“).
export const ABLAUF = {
  name: 'Begrüßungsritual',
  start: 'weitermachen',
  fragen: {
    weitermachen: {
      frage: 'Sollen wir das Begrüßungsritual weitermachen?',
      kurz: 'Weitermachen?',
      optionen: [
        { text: 'Ja, weitermachen', weiter: 'umfang' },
        { text: 'Nein, lieber aufhören' },
      ],
    },
    umfang: {
      frage: 'Wie soll das Begrüßungsritual weitergehen?',
      kurz: 'Wie weiter?',
      optionen: [
        { text: 'Wie bisher: alle 9 Sprachen' },
        { text: 'Kürzer: weniger Sprachen', weiter: 'anzahl' },
      ],
    },
    anzahl: {
      frage: 'Wie viele Sprachen sollen es sein?',
      kurz: 'Wie viele Sprachen?',
      optionen: [
        { text: '6 zufällig ausgewählte Sprachen' },
        { text: '3 zufällig ausgewählte Sprachen' },
      ],
    },
  },
};
