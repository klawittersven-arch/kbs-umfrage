/* Kleine Hilfen für Handy und Beamer */

// Farben der Antworten (in dieser Reihenfolge). Bewusst neutral: keine Antwort wirkt „richtig“ oder „falsch“.
export const FARBEN = ['#1E5B85', '#C27A43', '#2E7D4F', '#7A4FA0', '#4F6B7A', '#B5527A'];

export function farbe(optionen, id) {
  const i = optionen.findIndex(o => o.id === id);
  return FARBEN[(i < 0 ? 0 : i) % FARBEN.length];
}

export function el(tag, klasse, text) {
  const e = document.createElement(tag);
  if (klasse) e.className = klasse;
  if (text != null) e.textContent = text;
  return e;
}

// Ergebnis als Balken: [{ id, text, stimmen, prozent }]
export function balkenZeichnen(box, optionen, ergebnis, vorne, mitAnimation) {
  box.textContent = '';
  for (const e of ergebnis) {
    const zeile = el('div', 'zeile' + (vorne.includes(e.id) && vorne.length === 1 ? ' vorne' : ''));
    zeile.style.setProperty('--farbe', farbe(optionen, e.id));
    const kopf = el('div', 'zeilenkopf');
    kopf.append(el('span', 'antwort', e.text), el('span', 'zahl', `${e.stimmen} (${e.prozent} %)`));
    const spur = el('div', 'spur');
    const fuellung = el('div', 'fuellung');
    spur.append(fuellung);
    zeile.append(kopf, spur);
    box.append(zeile);
    const breite = e.prozent + '%';
    if (mitAnimation) {
      fuellung.style.width = '0%';
      requestAnimationFrame(() => requestAnimationFrame(() => { fuellung.style.width = breite; }));
    } else {
      fuellung.style.width = breite;
    }
  }
}
