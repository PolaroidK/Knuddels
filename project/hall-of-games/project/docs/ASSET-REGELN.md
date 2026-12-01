# Asset-Regeln

Wiederverwendbare Assets liegen zentral unter `project/src/client/assets/`. Spiele referenzieren diese Dateien und legen keine Kopien an. Die verbindliche Zuordnung zu den einzelnen Spielpaketen steht ausschließlich in `project/config/game-packages.js`; daraus leitet der Build Assetprüfung und Cache-Revisionen ab.

| Art | Verbindlicher Ort | Nicht erlaubt |
| --- | --- | --- |
| HOG-Marke, Katalogbilder, Icons, Figuren, Würfel, Kartenfamilien | `project/src/client/assets/<familie>/` | Kopien in mehreren Spielpaketen oder zusätzliche Sonderlisten im Build |
| Spielbrett, Tisch, Spielszene oder anderes eindeutiges Spielmotiv | `project/src/client/games/<spiel-id>/assets/` | Zentralisierung nur wegen gleicher Dateiendung oder zufälliger Ähnlichkeit |
| Entwicklungs- und Originalvorlagen | `project/assets/reference/knuddels/` oder `project/assets/brand/` | Direkte Auslieferung oder destruktive Änderung der Vorlage |

Alle allgemeinen Spielfiguren verwenden die hochauflösende Familie unter `assets/figures/full/`. Ein Spiel darf nur dann eigene Figuren verwenden, wenn seine Regeln oder Darstellung fachlich andere Figuren erfordern, etwa Schachfiguren.

Vor einem neuen Asset wird zuerst die zentrale Familie geprüft. Ist das Asset für mehr als ein Spiel oder den HOG-Rahmen bestimmt, wird es zentral abgelegt, im Paketmanifest eingetragen und von allen Verbrauchern referenziert. Ein Asset bleibt nur dann lokal, wenn es ausschließlich zu diesem Spiel gehört. Beim Ersetzen oder Löschen werden vorab alle Quell- und `dist/`-Verweise geprüft; der Build muss anschließend vollständig erfolgreich sein.

Nicht ausgelieferte Bildvorlagen liegen unter `project/assets/reference/knuddels/`; Markenreferenzen und Hintergründe liegen unter `project/assets/brand/`. Sie sind Entwicklungsquellen, keine Laufzeitassets; neue Spiele dürfen sie erst nach einer bewussten Übernahme in ein Spielpaket oder in `project/src/client/assets/` verwenden.

Der nicht ausgelieferte Soundvorrat liegt unter `project/assets/reference/audio/`. Auswahl, eigenständige HOG-Dateinamen, Originalzuordnung und Lizenzen sind in [AUDIO-ASSETS.md](AUDIO-ASSETS.md) dokumentiert. Die ausgewählten Sounds werden als geprüfte WAV-Fassungen zentral unter `project/src/client/assets/audio/` ausgeliefert; ihre OGG-Originale bleiben für die reproduzierbare Vorbereitung im Referenzvorrat. Spiele verwenden ausschließlich den gemeinsamen `HogSound`-Vertrag und legen keine eigenen Audiokopien an.

Herkunft und Erzeugung der abgeleiteten Spielbretter belegen [ASSET-HERKUNFT-KNUDDELLEITER-BRETT.md](ASSET-HERKUNFT-KNUDDELLEITER-BRETT.md) und [ASSET-HERKUNFT-KNUDDELRENNEN-BRETT.md](ASSET-HERKUNFT-KNUDDELRENNEN-BRETT.md).
