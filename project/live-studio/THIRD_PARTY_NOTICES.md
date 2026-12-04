# Hinweise zu Drittanbieterkomponenten

Die vollständigen, unveränderten Lizenztexte der mitgelieferten FFmpeg-, Audio- und .NET-Bestandteile liegen unter `licenses/`. electron-builder übernimmt sie von dort in das Programmverzeichnis `resources/`; die Paketprüfung (`scripts/verify-runtime-resources.cjs`) bestätigt die bytegleiche Mitlieferung, und der Publish der Audioengine bricht ab, wenn die Texte nicht zu den verwendeten Paketversionen passen.

| Bestandteil | Version | Lizenz | Lizenztext | Quelle des Textes | Im installierten Programm |
| --- | --- | --- | --- | --- | --- |
| FFmpeg (LGPL-Shared-Build) | 9.0.2 (`n9.0.2-39-g7adfbe40dc`) | LGPL-3.0 | `licenses/ffmpeg-LICENSE.txt` | `LICENSE.txt` des festgelegten Buildarchivs (SHA-256 im Manifest) | `resources/audio-engine/ffmpeg/LICENSE.txt` |
| NAudio | 3.3.0 | MIT | `licenses/THIRD-PARTY-NOTICES-NAudio.txt` | `LICENSE` des zum Paket gehörenden Quellcommits | `resources/THIRD-PARTY-NOTICES-NAudio.txt` |
| SoundFlow.Extensions.WebRtc.Apm mit WebRTC | 1.4.2 | MIT und enthaltene Drittanbieterlizenzen | `licenses/THIRD-PARTY-NOTICES-WebRTC.txt` | `SOUNDFLOW-THIRD-PARTY-NOTICES.txt` des NuGet-Pakets | `resources/THIRD-PARTY-NOTICES-WebRTC.txt` |
| .NET Runtime (microsoft.netcore.app.runtime.win-x64) | 10.0.14 | MIT mit Drittanbieterhinweisen | `licenses/LICENSE-DotNet.txt`, `licenses/THIRD-PARTY-NOTICES-DotNet.txt` | `LICENSE.TXT` und `THIRD-PARTY-NOTICES.TXT` des NuGet-Laufzeitpakets | `resources/LICENSE-DotNet.txt`, `resources/THIRD-PARTY-NOTICES-DotNet.txt` |

## FFmpeg

MischWerk liefert FFmpeg 9.0.2 für die MP3-Kodierung einschließlich seiner benötigten dynamischen Bibliotheken und `LICENSE.txt` mit. Die installierte Anwendung benötigt keine separate FFmpeg-Installation und lädt während der Nutzung kein FFmpeg nach.

Maßgeblich ist `assets/ffmpeg-manifest.json`: Windows x64, LGPL-Shared-Build `n9.0.2-39-g7adfbe40dc-20261031` aus dem [festgelegten Monatsarchiv](https://github.com/FFmpeg-Builds/FFmpeg-Builds/releases/tag/autobuild-2026-10-31-12-59). Das Manifest enthält die Archivprüfsumme und eine eigene SHA-256-Prüfsumme für jede ausgelieferte Datei. Das Vorbereitungsskript prüft den Download; der Paketierungsschritt prüft erneut jede tatsächlich enthaltene Komponente. Die Lizenz liegt neben den FFmpeg-Dateien unter `resources/audio-engine/ffmpeg/LICENSE.txt`; ihre Kopie `licenses/ffmpeg-LICENSE.txt` muss ihr gleichen.

Archiv-SHA-256: `e907b01fa4783913151237e37df2a10fa97d99a1598a021bf59d4ae62ffed4c0`.

FFmpeg verwendet für diese Ausgabe LGPL-3.0; weitere Bestandteile haben ihre eigenen Hinweise. [Quellcode und rechtliche Hinweise von FFmpeg](https://ffmpeg.org/legal.html) sowie das verlinkte Buildarchiv benennen Herkunft und Bezug. Der Build wird nicht durch eine gleitende `latest`-Adresse ersetzt.

## Native Audiokomponenten

NAudio 3.3.0 ist über NuGet festgelegt; das Paket enthält keinen Lizenztext. Die MIT-Lizenz stammt deshalb aus dem [zum Paket gehörenden Quellcommit](https://github.com/naudio/NAudio/blob/4f8889e2bd34c3978a25652c6c172fa1502ccba3/LICENSE). SoundFlow.Extensions.WebRtc.Apm 1.4.2 bringt die Hinweise für SoundFlow und die eingebundene WebRTC-Audioverarbeitung selbst mit. Die selbstständige .NET-Laufzeit ist die des festgelegten SDK (`global.json`, derzeit 10.0.14); der Publish vergleicht die Texte unter `licenses/` mit dem tatsächlich gebündelten Runtime-Pack.

## Electron und JavaScript

Electron und seine Chromium-/Drittanbieterhinweise liegen im gepackten Programm als `LICENSE.electron.txt` und `LICENSES.chromium.html`. JavaScript-Abhängigkeiten werden anhand der Lockdatei installiert; ihre mitgelieferten Lizenzdateien bleiben Bestandteil der Paketierung. Die eigene Projektlizenz bleibt davon unabhängig als `UNLICENSED` gekennzeichnet.

## Icecast als Prüfwerkzeug

Icecast 2.5.0 wird ausschließlich für lokale Integrationstests aus dem [Xiph-Download](https://downloads.xiph.org/releases/icecast/) bezogen, per SHA-256 geprüft und entpackt. Es wird weder auf dem Nutzerrechner installiert noch als Bestandteil des MischWerk-Installers ausgeliefert. Seine Lizenzhinweise verbleiben im entpackten Testwerkzeug. Die Tests binden ausschließlich an `127.0.0.1`; MischWerk verbindet sich im normalen Betrieb mit dem eingerichteten externen SPCast-/Icecast-Sender.
