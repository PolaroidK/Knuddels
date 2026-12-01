# Soundvorrat und gemeinsamer HOG-Soundvertrag

Die beiden bereitgestellten Pakete liegen unter `project/assets/reference/audio/`:

| Ordner | Paket | Umfang | Quelle |
| --- | --- | --- | --- |
| `kenney-casino/` | Kenney Casino Audio 1.1 | 54 OGG-Dateien | [Originalpaket](https://kenney.nl/assets/casino-audio) |
| `kenney-interface/` | Kenney Interface Sounds 1.0 | 100 OGG-Dateien | [Originalpaket](https://kenney.nl/assets/interface-sounds) |

Alle 154 OGG-Originale wurden unverändert übernommen und mit den Originalpaketen verglichen. Beide Pakete enthalten ihre originale `LICENSE.txt` (CC0). Der Vorrat ist eine Entwicklungsreferenz. Die zwölf ausgewählten Sounds werden als WAV-Dateien unter `project/src/client/assets/audio/` und über den Build unter `dist/www/assets/audio/` ausgeliefert.

## Ausgewählte Originale

Die ersten elf Dateien entsprechen exakt den zuvor verlinkten Einzelhörproben. An diesen OGG-Originalen wurde nur der Dateiname geändert. Zusätzlich hat der Nutzer die auf drei Sekunden verlängerte Variante B als Niederlagenton gewählt und die fertige WAV-Hörprobe bestätigt. Diese Ableitung wiederholt denselben Originalimpuls fünfmal mit kurzen Pausen und abnehmender Lautstärke; der letzte Impuls blendet sanft aus.

| Einsatz | Datei im Soundvorrat | Originalname im Paket |
| --- | --- | --- |
| Würfelwurf | [hog-dice-roll.ogg](../assets/reference/audio/kenney-casino/hog-dice-roll.ogg) | `dice-throw-1.ogg` |
| Karte ziehen oder austeilen | [hog-card-draw.ogg](../assets/reference/audio/kenney-casino/hog-card-draw.ogg) | `card-slide-1.ogg` |
| Karte ablegen | [hog-card-play.ogg](../assets/reference/audio/kenney-casino/hog-card-play.ogg) | `card-place-1.ogg` |
| Eigener Zug beginnt | [hog-turn-notification.ogg](../assets/reference/audio/kenney-interface/hog-turn-notification.ogg) | `confirmation_001.ogg` |
| Spielstart | [hog-game-start.ogg](../assets/reference/audio/kenney-interface/hog-game-start.ogg) | `confirmation_002.ogg` |
| Karten mischen | [hog-card-shuffle.ogg](../assets/reference/audio/kenney-casino/hog-card-shuffle.ogg) | `card-shuffle.ogg` |
| Spielstein setzen | [hog-piece-place.ogg](../assets/reference/audio/kenney-casino/hog-piece-place.ogg) | `chip-lay-1.ogg` |
| Mitspieler tritt bei | [hog-player-joined.ogg](../assets/reference/audio/kenney-interface/hog-player-joined.ogg) | `confirmation_003.ogg` |
| Aktion wurde abgewiesen | [hog-action-error.ogg](../assets/reference/audio/kenney-interface/hog-action-error.ogg) | `error_001.ogg` |
| Zugzeit läuft bald ab | [hog-time-warning.ogg](../assets/reference/audio/kenney-interface/hog-time-warning.ogg) | `error_003.ogg` |
| Spielstein schlagen | [hog-piece-capture.ogg](../assets/reference/audio/kenney-casino/hog-piece-capture.ogg) | `chips-handle-1.ogg` |
| Niederlage | [hog-defeat.wav](../src/client/assets/audio/hog-defeat.wav), bestätigte 3-Sekunden-Fassung | `error_005.ogg`, Original unverändert im Vorrat |

Die frühere Hörprobe `dieThrow1.ogg` aus der älteren Paketkopie ist inhaltlich identisch mit `dice-throw-1.ogg` im aktuellen Originalpaket. Gleiches gilt für `cardSlide1.ogg` und `cardPlace1.ogg` mit ihren oben genannten Originalnamen.

Die übrigen 142 Sounds bleiben als Vorrat zur späteren Hörprüfung. Jedes Original liegt genau einmal im Vorrat. Auch die Quelle des verlängerten Niederlagentons bleibt als unverändertes `error_005.ogg` erhalten.

## Verworfene Alternativen nach Hörprüfung

| Einsatz | Rückmeldung | Weiteres Vorgehen |
| --- | --- | --- |
| Spielstein schlagen: `chips-collide-1.ogg` | „Jein“, anschließend als „sehr zu kurz“ präzisiert | Nicht als Schlag-Sound übernehmen. Die Originaldatei dauert nur etwa 0,259 Sekunden. |
| Zeitwarnung: `tick_001.ogg` | „zu kurz“ | Nicht als Zeitwarnung übernehmen. Die Originaldatei dauert nur etwa 0,023 Sekunden. |

Für die Zeitwarnung hat der Nutzer Variante B gewählt: die unveränderte Originaldatei `error_003.ogg` mit etwa 0,533 Sekunden, jetzt unter [hog-time-warning.ogg](../assets/reference/audio/kenney-interface/hog-time-warning.ogg). Variante A, [question_001.ogg](../assets/reference/audio/kenney-interface/question_001.ogg) mit etwa 0,491 Sekunden, bleibt im Vorrat. Die Längen wurden aus den OGG-Dateien ermittelt; es wurden weder Wiederholungen noch künstlich verlängerte Hörproben erzeugt.

Für den Schlag-Sound hat der Nutzer Variante A gewählt: die unveränderte Originaldatei `chips-handle-1.ogg` mit etwa 0,616 Sekunden, jetzt unter [hog-piece-capture.ogg](../assets/reference/audio/kenney-casino/hog-piece-capture.ogg). Variante B, [chips-handle-5.ogg](../assets/reference/audio/kenney-casino/chips-handle-5.ogg) mit etwa 0,834 Sekunden, bleibt im Vorrat. Die Längen wurden aus den OGG-Dateien ermittelt; der ausgewählte Sound wurde nur umbenannt.

## Nachweis der unveränderten Auswahl

Die SHA-256-Werte identifizieren dieselben Dateien unabhängig vom Dateinamen:

| HOG-Datei | SHA-256 |
| --- | --- |
| `hog-dice-roll.ogg` | `4e6581c73465cdd7ec32e86a709b4ea5c682e819c9bdb7989d1df1880ba67886` |
| `hog-card-draw.ogg` | `006cf9822d15d7063f8899e56041f41646df30adb6fbd8b974ee5d5420012690` |
| `hog-card-play.ogg` | `d8f26c33a665dcbdcc6f632f6050bc9dd548feb0d4942d4547615926d3926810` |
| `hog-turn-notification.ogg` | `063564703b6094d70718a3e787a55cc9141611e4ecd6b6637f8828f79b4a8c3a` |
| `hog-game-start.ogg` | `33b17a9a9a2397c62b285c52c33a907fdffb476909c99e42dde603f6a7a8b12c` |
| `hog-card-shuffle.ogg` | `96c84883a30845ede723a4cf2e8369e9837e7dd4e0d4eb0212b0a7ed21b0f544` |
| `hog-piece-place.ogg` | `4b2111252ccb64eed67f171e061053849cfbb29873536c03948646f244a3905c` |
| `hog-player-joined.ogg` | `3091bf0be0497f825769ee0733ca7bdc3bcd59bd6c6e8f2ba8f93d580ff38022` |
| `hog-action-error.ogg` | `46e67425d16339772e8d328fb36a49426c9467418686e11beeb71ff84b0f6433` |
| `hog-time-warning.ogg` | `885b28175c7b511118bcffab95675b48bbac9005cf6514656ebdad979276b3ab` |
| `hog-piece-capture.ogg` | `a2c495237fb0dc0dc96ccc2c9840572edd226e6459398ecb631c6c9f9e5408f0` |

## Wiedergabe und Wiederverwendung

`app/hog-sound-catalog.js` ordnet die zwölf kurzen Aufrufnamen ihren WAV-Dateien zu. `app/hog-sound.js` spielt dieselben WAV-Dateien über stoppbare Audioelemente und kapselt Vorladen, Freigabe und Stummschaltung. Neue Verbraucher laden nach `channel-theme.js` zuerst den Katalog und dann die Wiedergabe; die vorhandene Ladefolge bleibt bestehen. Gemeinsame Module und tatsächlich verwendete Aufnahmen werden ausschließlich im Paketmanifest `project/config/game-packages.js` als Abhängigkeiten deklariert.

```js
HogSound.preload(['piece-place', 'piece-capture']);
HogSound.play('piece-capture');
HogSound.play('game-start', { key: 'mein-spiel:' + matchId });
```

Die Aufrufnamen entsprechen den Dateinamen ohne `hog-` und `.wav`, etwa `card-draw`, `player-joined` oder `time-warning`. Beliebige Dateipfade werden nicht als Soundnamen akzeptiert. Der vorhandene Schalter „Spielgeräusche“ ist verbindlich: Das Modul liest `Client.pageData.sound` beziehungsweise die Lobby-Einstellungen und bleibt ohne Einstellung still. `setEnabled(false)` sperrt weitere Töne unmittelbar. Verborgene Ansichten spielen keine neuen Sounds. Ereignisschlüssel verhindern Wiederholungen auch beim Wiederöffnen; die Speicherung ist auf 128 Schlüssel pro Browser-Sitzung begrenzt. Blockierte Audioausgabe erzeugt weder eine wartende Wiedergabeschlange noch einen Spielfehler.

`app/hog-game-sounds.js` übernimmt Start, Zugübergabe, Niederlage und eine Zeitwarnung fünf Sekunden vor dem eigenen Zugende. Das Spiel meldet erst nach der relevanten Animation seinen sichtbaren Zustand:

```js
var sounds = HogGameSounds.create();
sounds.pause(); // Vor einer nicht unterbrechbaren Animation.
// Nach deren Abschluss:
sounds.update({ id: matchId, active: true, myTurn: true, deadline: turnDeadline });
```

Aufgabe, Ende, Gegnerzug, verborgenes Fenster und Verlassen löschen ausstehende Warnungen. Wiederholte identische Zustände erzeugen keine zweite Warnung. Spiele können den Startton konfigurieren, etwa mit `{ startSound: 'card-shuffle' }`. Wiederhergestellte Zustände können `restored: true` melden.

## Einbindung für Spielpakete

- Die gemeinsamen `HogDiceRoll`- und `HogDiceArena`-Bausteine spielen `dice-roll` genau beim tatsächlichen Wurf. Eine reine Ergebnisanzeige bleibt still.
- Mau-Mau verwendet Kartenmischen beim ersten Aufbau, `card-play` beim bestätigten Ablegen und `card-draw` beim bestätigten Kartenzuwachs. Start- und Zughinweise warten auf die Kartenanimation. Abgewiesene Aktionen verwenden `action-error`.
- Knuddel-Dame verwendet `piece-capture` beim sichtbaren Entfernen und `piece-place` beim Ankommen eines normalen Zuges. Start, eigene Zugübernahme, Zeitwarnung und Fehler verwenden den gemeinsamen Vertrag.
- Alle 26 zugehörigen Spiel-Lobbys aktivieren `soundEffects: true`. Der gemeinsame Lobbybaustein meldet neu beigetretene Personen ausschließlich für die eigene wartende Partie sowie Fehler eigener Anfragen. Die erste Bestandsliste und fremde Lobbys lösen keinen Beitrittston aus. Das Solospiel Knuddelkatapult braucht keine Lobby.

Die bestehenden Siegessounds bleiben im bisherigen Siegvertrag. Spielpakete ohne eigene Siegesinszenierung melden `outcome: 'won'` beim sichtbaren Abschluss an `HogGameSounds`; dort erklingt derselbe vorhandene Siegklang ohne zusätzliche Ergebnisfläche. Geteilte Spitzenplätze, Unentschieden, Abbrüche und wiederhergestellte Ergebnisse lösen keinen neuen Siegklang aus. Spielregeln und Zugzeiten werden durch Sounds nicht verändert. Ein Spiel meldet nach der Abschlussanimation `active: false, outcome: 'lost'`. Nur diese ausdrückliche Niederlage löst `defeat` einmal pro Partie aus. Sieg, Unentschieden, Abbruch und wiederhergestellte Endstände bleiben dabei still.

## Format, Reproduktion und Plattformvertrag

Die offizielle [Client-API](https://developer.knuddels.de/docs/classes/Client.html#method_playSound) beschreibt zuverlässige Wiedergabe für Wave-Dateien. Deshalb liegen die Auslieferungsdateien als PCM-16-WAV vor. `project/tools/prepareAudio.py` erzeugt sie aus den ausgewählten OGG-Dateien mit `soundfile==0.13.1`. Das Werkzeug prüft Sampleanzahl, Kanalzahl, Abtastrate und identische dekodierte PCM-16-Werte. Die ersten elf Aufnahmen bleiben unverändert. Ausschließlich die ausdrücklich gewünschte Niederlagenfolge wird aus `error_005.ogg` reproduzierbar auf drei Sekunden verlängert: fünf Impulse mit 125 ms Pause, schrittweise leiser und am Ende sanft ausgeblendet. Die WAV-Dateien sind getrackte Quellen für den regulären Build; zum App-Build wird kein Audiodecoder benötigt.

Die Pfade werden relativ zum geladenen gemeinsamen Modul aufgelöst und vor der Auflösung über `HogAssetUrl` mit der zentralen Kennung der geöffneten Ansicht versehen. Die dokumentierten `Client.includeJS()`, `Client.includeCSS()` und `Client.getCacheInvalidationId()` wurden berücksichtigt; für die bestehenden statischen Einstiege bleiben die zentral erzeugten HTML- und Assetkennungen maßgeblich. Es entsteht keine zusätzliche Versionsliste. Die native Sound-API bietet keinen dokumentierten Stoppaufruf. Deshalb verwendet die zentrale Wiedergabe stoppbare Audioelemente; ein Abschalten pausiert laufende Dateien, verwirft ausstehende Wiedergaben und lädt keine weiteren Dateien. Eine nicht unterstützte oder blockierte Audioausgabe bleibt still. Maßgebliche Arbeitsreferenzen sind außerdem die offiziellen [Best Practices](https://github.com/knuddelsgmbh/UserApps/wiki/Best-Practices) und [HTML-UI-Hinweise](https://github.com/knuddelsgmbh/UserApps/wiki/HTML-UI).

Weitere Spielpakete verwenden `HogDefeat.forWinner(state)` für ein ausdrückliches `winner: 'opponent'`, `HogDefeat.forLeader(state)` für eine persönliche Wertung unterhalb der geteilten Spitze oder `HogDefeat.play(state, lost)` für ihre eigene eindeutige Verlustregel. Der Aufruf gehört an die sichtbare Ergebnisszene nach der Abschlussanimation. Ranglisten berücksichtigen nur gültige Punkte aktiver Personen; geteilte Siege, Abbrüche und wiederhergestellte Ergebnisse lösen keinen Niederlagenton aus. Dieser Vertrag verwendet dieselbe bestätigte WAV-Datei und die vorhandene Stummschaltung und Ereignisdeduplizierung.

Ein einzelner `HogDiceArena.roll({ sound: false, ... })` kann sowohl das Vorladen als auch die Wiedergabe des Wurfklangs unterdrücken. Nach dem erweiterten Auftrag zu allgemeinen Spielgeräuschen verwendet auch Knuddelnetz den gemeinsamen Wurfklang für seine tatsächlichen Streckenwürfel.

Gespeicherte Änderungen am Schalter „Spielgeräusche“ werden als kleines `hog:sound:settings`-Ereignis ausschließlich an die aktiven eigenen Ansichten übermittelt. Auch bereits geöffnete Partien und der bestehende Siegklang übernehmen die Einstellung sofort. Ausschalten stoppt laufende WAV-Dateien und aktive Siegklänge. Ausstehende Zeitwarnungen sowie an eine Animation gebundene Aktionstöne werden beim Ausschalten gelöscht und beim erneuten Einschalten nicht nachgeholt.

`HogSound.cue(name)` lädt dieselbe ausgewählte WAV-Datei während der Animation vor und liefert einen einmaligen Aufruf für deren Abschluss. War die Ausgabe beim Vormerken ausgeschaltet oder wurde sie zwischenzeitlich ausgeschaltet, bleibt dieser Aufruf dauerhaft still. `HogGameSounds.pause()` und das anschließende `update()` schützen entsprechend Start-, Zug- und Warnhinweise einer unterbrochenen Animationsfolge.

## Umfang der Spielintegration

Die 28 Spiele außerhalb der besonders geschützten Billardvarianten verwenden den gemeinsamen Tonvertrag nach ihren tatsächlichen Ereignissen:

| Spiele | Bestätigte Aktionen |
| --- | --- |
| Mau-Mau, Knuno, Knack | Mischen, bestätigtes Ziehen beziehungsweise Austauschen und Ablegen nach dem jeweiligen Kartenablauf |
| Knuddelpärchen | Mischen und sichtbares Umdrehen, eigener Duellsieg oder erfolgreicher Solo-Abschluss |
| Dame, Mühle, Schach, Knuddelmeister | Ankommen von Figuren und tatsächliches Schlagen mit getrennten Klängen |
| Reversi, 4-Knuddel-Gewinnt, Kästchen, Merkmale, Code, Halma | Bestätigtes Setzen beziehungsweise Abschluss der jeweiligen Bewegungs- oder Auswertungsfolge |
| Knuddelnetz, Knuddelpfade | Bestätigtes Streckenteil beziehungsweise Wegbewegung; Pfade unterscheidet Ausscheiden von normaler Landung |
| Domino | Bestätigtes Anlegen und verdecktes Nachziehen nach der Steinlandung; keine Töne für fremde Steinwerte oder erfundene Zeitlimits |
| Gans, Leiter, Rennen, Ärgere dich nicht | Tatsächlicher Würfelwurf und sichtbare Figurenlandung; Gans und Ärgere dich nicht unterscheiden Schlag beziehungsweise Rückzug |
| Knuffeln, Knuddelpoker, Knuddelzehn, Knuddelkreuz | Tatsächliche Würfelwürfe; keine künstlichen Spielsteinklänge für bloße Wertungseinträge |
| Knuddelturm | Bestätigte Klotzablage nach der Landung; Ergebnis erst nach der zugehörigen Bewegung beziehungsweise dem Einsturz |
| Knuddelminen | Bestätigtes sicheres Aufdecken oder Markieren; Niederlage nach der Aufdeckanimation |
| Knuddelkatapult | Ausdrücklicher neuer Versuch und endgültiges Levelergebnis; Wiederaufnahme bleibt ohne Startton |

Start, eigene Zugübernahme, Fehler und Zeitwarnungen werden verwendet, soweit das Spiel diese Ereignisse besitzt. Gleichzeitige Solofelder erhalten keinen erfundenen Zugwechsel; eine laufende Stoppuhr ist kein Zugzeitlimit. Niederlagen beziehen sich auf das persönliche Spielende, nicht auf verlorene Einzelpunkte oder ein verlorenes Knack-Leben. Billard, 9-Ball, Snooker und Speedball erhalten aus diesem allgemeinen Auftrag keine neuen spielbezogenen Geräusche.
