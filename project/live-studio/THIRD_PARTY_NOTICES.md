# Hinweise zu Drittanbieterkomponenten

## FFmpeg

MischWerk liefert FFmpeg 9.0.2 für die MP3-Kodierung einschließlich seiner benötigten dynamischen Bibliotheken und `LICENSE.txt` mit. Die installierte Anwendung benötigt keine separate FFmpeg-Installation und lädt während der Nutzung kein FFmpeg nach.

Maßgeblich ist `project/assets/ffmpeg-manifest.json`: Windows x64, LGPL-Shared-Build `n9.0.2-39-g7adfbe40dc-20261031` aus dem [festgelegten Monatsarchiv](https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/tag/autobuild-2026-10-31-12-59). Das Manifest enthält die Archivprüfsumme und eine eigene SHA-256-Prüfsumme für jede ausgelieferte Datei. Das Vorbereitungsskript prüft den Download; der Paketierungsschritt prüft erneut jede tatsächlich enthaltene Komponente. Die Lizenz liegt neben den FFmpeg-Dateien unter `resources/audio-engine/ffmpeg/LICENSE.txt`.

Archiv-SHA-256: `e907b01fa4783913151237e37df2a10fa97d99a1598a021bf59d4ae62ffed4c0`.

FFmpeg verwendet für diese Ausgabe LGPL-3.0; weitere Bestandteile haben ihre eigenen Hinweise. [Quellcode und rechtliche Hinweise von FFmpeg](https://ffmpeg.org/legal.html) sowie das verlinkte Buildarchiv benennen Herkunft und Bezug. Der Build wird nicht durch eine gleitende `latest`-Adresse ersetzt.

## Native Audiokomponenten

NAudio 3.3.0 ist über NuGet festgelegt. Die MIT-Lizenz stammt aus dem [zum Paket gehörenden Quellcommit](https://github.com/naudio/NAudio/blob/4f8889e2bd34c3978a25652c6c172fa1502ccba3/LICENSE) und wird als `THIRD-PARTY-NOTICES-NAudio.txt` mitgeliefert. SoundFlow/WebRTC behält die vorhandenen vollständigen Hinweise in `THIRD-PARTY-NOTICES-WebRTC.txt`. Die selbstständige .NET-10-Laufzeit wird mit `LICENSE-DotNet.txt` und `THIRD-PARTY-NOTICES-DotNet.txt` ausgeliefert. Die zugehörigen Quelldateien liegen unter `project/audio-engine/`; die Paketprüfung bestätigt ihre unveränderte Mitlieferung.

## Electron und JavaScript

Electron und seine Chromium-/Drittanbieterhinweise liegen im gepackten Programm als `LICENSE.electron.txt` und `LICENSES.chromium.html`. JavaScript-Abhängigkeiten werden anhand der Lockdatei installiert; ihre mitgelieferten Lizenzdateien bleiben Bestandteil der Paketierung. Die eigene Projektlizenz bleibt davon unabhängig als `UNLICENSED` gekennzeichnet.

## Icecast als Prüfwerkzeug

Icecast 2.5.0 wird ausschließlich für lokale Integrationstests aus dem [Xiph-Download](https://downloads.xiph.org/releases/icecast/) bezogen, per SHA-256 geprüft und entpackt. Es wird weder auf dem Nutzerrechner installiert noch als Bestandteil des MischWerk-Installers ausgeliefert. Seine Lizenzhinweise verbleiben im entpackten Testwerkzeug. Die Tests binden ausschließlich an `127.0.0.1`; MischWerk verbindet sich im normalen Betrieb mit dem eingerichteten externen SPCast-/Icecast-Sender.
