# Spieler-News und automatische Spielankündigungen

Die verbindlichen Integrationsregeln stehen in den Bereichsregeln für `project/hall-of-games` in der Regeldatei `agent-rules.json` im Repository-Stamm (Abschnitt 7.3).

`project/config/player-news.js` ist die einzige redaktionelle Quelle. `releases` enthält Spielankündigungen, `updates` enthält spielerrelevante Aktualisierungen. Die Spielpakete selbst bleiben ausschließlich in `project/config/game-packages.js` registriert; die News-Konfiguration registriert keine Spiele und deklariert keine Asset- oder Paketabhängigkeiten.

## Ein neues Spiel integrieren

Für die neue Spiel-ID einen Eintrag in `releases` ergänzen:

```js
{
  gameId: 'neues-spiel',
  badge: 'NEU',
  title: 'Neues Spiel ist da',
  date: '01.11.2026',
  items: [{
    tag: 'GAME', tone: 'game',
    title: 'Der konkrete Spielnutzen',
    text: 'Kurze, verständliche Beschreibung der neuen Spielmöglichkeiten.'
  }],
  newsletter: 'Eine eigenständige Spielvorstellung mit 80 bis 360 Zeichen: Was macht man, was ist daran besonders und was können Spielende ausprobieren?'
}
```

Das Datum ist eine feste redaktionelle Angabe; der Build setzt kein wechselndes Tagesdatum ein. `legacyPackages` ist der eingefrorene Bestand der 28 älteren Pakete vor diesem Vertrag. Neue Spiele dort nicht aufnehmen. Ein neues Paket ohne vollständige Ankündigung lässt den Build mit einer verständlichen Fehlermeldung scheitern; der letzte erfolgreiche `dist/`-Stand bleibt erhalten.

## Was automatisch entsteht

`project/tools/buildPlayerNews.js` prüft Paketzuordnung, Kalenderdatum, Texte und Spielernutzen. Es sortiert nach Datum und erzeugt die Inhalte in den vorhandenen Quellvorlagen, bevor Cache-Kennungen berechnet werden:

- `menu-news-current.js`: höchstens fünf aktuelle Meldungen; die älteste entfällt beim nächsten Eintrag. Die bestehende kompakte Oberfläche zeigt die beiden neuesten Karten.
- `HogPlayerNews.js`: gemeinsamer Backendbestand für die ausführliche private Chronik unter `/new` und für die Spielvorstellungen im Newsletter.

`buildDist.js` verwendet dafür vorbereitete Quellinhalte im Speicher. Es überschreibt keine Anwendungsquellen und liefert ausschließlich den atomar gebauten Stand unter `dist/` aus. Die beiden Arrays nicht manuell in Quellen oder Dist-Dateien pflegen. Eine redaktionelle Änderung erneuert die gemeinsame HOG-Kennung und keine Spielkennung.

## Newsletter

Der vorhandene Newsletter erkennt neue Spiele weiterhin beim Vergleich mit seinem gespeicherten Katalogbestand und sendet nur an passende Themen-Abos. `{games}` enthält die Namen, `{details}` die Spielvorstellungen aus derselben redaktionellen Quelle. Der Standardtext ergänzt eine Einleitung und den Einstieg über `/games`. Die fertige Nachricht bleibt innerhalb des bestehenden HOG-Limits von 600 Zeichen; bei mehreren neuen Spielen wird die Vorstellung passend gekürzt und der Einstieg erhalten.

Die unveränderte frühere Standardvorlage `Entdecke jetzt: {games}.` wird beim Laden gezielt auf den neuen Standard umgestellt. Eigene gespeicherte Vorlagen bleiben erhalten. Der AppManager-Editor bietet `{details}` als beschrifteten Platzhalter samt Vorschau an. Ein Textupdate löst keinen erneuten Versand bereits angekündigter Spiele aus; ein manueller Zusatzversand bleibt eine eigene ausdrücklich bestätigte Aktion.

Die vorhandenen Aufrufe `sendPrivateMessage(message, users)` und `sendPostMessage(topic, text, receivingUser)` bleiben erhalten. Abgleich am 31. Oktober 2026: [offizielle BotUser-Dokumentation](https://developer.knuddels.de/docs/classes/BotUser.html) und [Best Practices](https://github.com/knuddelsgmbh/UserApps/wiki/Best-Practices). Der HOG-Vertrag bleibt enger als die Plattformgrenzen.

## Prüfung

Gezielte Tests: `player-news.test.js`, `hog-newsletter-games.test.js`, `hog-news-command.test.js`, `menu-news-navigation.test.js`, bestehende Menü-/Editorverträge und `npm run test:build`. Abgesichert sind automatische Übernahme neuer Pakete, fehlende Metadaten, fünf aktuelle Meldungen, einheitliche Chronik, alte Standardvorlage, eigene Vorlagen, Nachrichtengröße, einmaliger Versand, Cache-Isolation, reproduzierbarer Build und Erhalt von `dist/` bei Fehlern.

Nach einer Änderung zusätzlich `npm run build --prefix project/hall-of-games/project` und `npm run check:dist --prefix project/hall-of-games/project` (vom Repository-Stamm) ausführen und die neue Meldung im echten News-Bereich des repository-lokalen Emulators betrachten. Echte Knuddels-Nachrichten werden durch die isolierten Versandtests nicht ausgelöst.

