// Spielanleitung von Knuddel ärgere dich nicht.
(function () {
  var guides = HOG.core.gameGuides = HOG.core.gameGuides || {};
  guides['knuddel-aergere-dich-nicht'] = { intro: 'Bringe deine vier Knuddel vom Haus über die Außenbahn exakt in deine eigene Zielbahn. Je nach Lobby spielt ihr bis zum ersten Ziel oder bis alle Plätze vergeben sind.', sections: [
    { title: 'Aus dem Haus und würfeln', text: 'Eine Sechs bringt einen Knuddel aus dem Haus auf das Startfeld. Solange alle deine Knuddel noch im Haus sind und keiner auf der Außenbahn steht, erhältst du bis zu drei Würfe. Jede gewürfelte Sechs erlaubt einen weiteren Wurf.' },
    { title: 'Ziehen und schlagen', text: 'Wähle nach dem Wurf einen hervorgehobenen eigenen Knuddel und ziehe exakt die Augenzahl. Landest du auf einem gegnerischen Knuddel der Außenbahn, schickst du ihn zurück ins Haus. Eigene Knuddel dürfen sich nicht überdecken. Auf kleinen Ansichten kannst du das große Brett innerhalb des Brettbereichs seitlich und senkrecht verschieben; per Tastatur auch mit den Pfeiltasten.' },
    { title: 'Zielbahn und Pflichtzüge', text: 'In die Zielbahn darfst du nur mit passender Augenzahl einziehen; du darfst das Ziel nicht überschreiten. Gibt es einen Einzug aus dem Haus oder bei einer Sechs einen möglichen Einzug, wird dieser bevorzugt. Bei einem Schlagzug wird ebenfalls der schlagende Zug hervorgehoben.' },
    { title: 'Ende der Partie', text: 'Sobald alle vier Knuddel einer Farbe im Ziel sind, gewinnt diese Person bei „Sieg beim ersten Ziel“. In der Variante „Bis zum letzten Platz“ wird weitergespielt, bis die Reihenfolge aller Personen feststeht. Bei Aufgabe zu zweit gewinnt die Gegenperson. Bei mehr Personen endet die Partie als Abbruch; ein bereits erspielter erster Platz bleibt erhalten.' }
  ] };
}());
