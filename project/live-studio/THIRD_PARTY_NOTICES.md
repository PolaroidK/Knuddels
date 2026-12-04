# Hinweise zu Drittanbieterkomponenten

Die vollständigen, unveränderten Lizenztexte aller mitgelieferten fremden Bestandteile liegen unter `licenses/`. electron-builder übernimmt die Texte der FFmpeg-, Audio- und .NET-Bestandteile von dort in das Programmverzeichnis `resources/` (Tabelle unten) und alle Texte außer denen von Electron nach `resources/licenses/`. Die Paketprüfung (`tools/verify-runtime-resources.cjs`) bestätigt beim Packen und im Pakettest die gleiche Mitlieferung, und der Publish der Audioengine bricht ab, wenn die nativen Texte nicht zu den verwendeten Paketversionen passen.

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

Electron mit Chromium und Node.js liegt im installierten Programm mit seinen Lizenzdateien `LICENSE.electron.txt` und `LICENSES.chromium.html` im Programmordner; ihre Kopien `licenses/electron-LICENSE.txt` und `licenses/electron-LICENSES.chromium.html` müssen ihnen gleichen. Die JavaScript-Laufzeitabhängigkeiten werden anhand der Lockdatei installiert und in `resources/app.asar` gepackt; ihre Lizenztexte liegen unverändert unter `licenses/` und im installierten Programm zusätzlich unter `resources/licenses/`. Ein Paket ohne eigene Lizenzdatei führt seinen Lizenztext im Readme; dieses Readme wird unverändert übernommen.

`tools/update-licenses.mjs` führt diese Texte und die folgende Tabelle aus den installierten Paketen nach (`npm ci` und `node node_modules/electron/install.js`). `tests/grundlagen/lizenztexte.test.cjs` prüft sie gegen die installierten Pakete, `tools/verify-runtime-resources.cjs` beim Packen und im Pakettest gegen das, was electron-builder ins Programmpaket legt. Die eigene Projektlizenz bleibt davon unabhängig als `UNLICENSED` gekennzeichnet.

<!-- Lizenztabelle: von tools/update-licenses.mjs erzeugt -->
| Bestandteil | Version | Lizenz | Lizenztext |
| --- | --- | --- | --- |
| Electron (mit Chromium und Node.js) | 45.2.1 | MIT; Chromium und enthaltene Bestandteile mit eigenen Lizenzen | `licenses/electron-LICENSE.txt`, `licenses/electron-LICENSES.chromium.html` |
| @borewit/text-codec | 0.2.3 | MIT | `licenses/borewit__text-codec-0.2.3-LICENSE.txt` |
| @tokenizer/inflate | 0.6.0 | MIT | `licenses/tokenizer__inflate-0.6.0-LICENSE.txt` |
| @tokenizer/token | 0.3.0 | MIT (Lizenztext im Readme des Pakets) | `licenses/tokenizer__token-0.3.0-README.md.txt` |
| content-type | 3.1.1 | MIT | `licenses/content-type-3.1.1-LICENSE.txt` |
| debug | 4.4.3 | MIT | `licenses/debug-4.4.3-LICENSE.txt` |
| file-type | 22.3.0 | MIT | `licenses/file-type-22.3.0-LICENSE.txt` |
| ieee754 | 1.2.1 | BSD-3-Clause | `licenses/ieee754-1.2.1-LICENSE.txt` |
| media-typer | 2.0.0 | MIT | `licenses/media-typer-2.0.0-LICENSE.txt` |
| ms | 2.1.3 | MIT | `licenses/ms-2.1.3-LICENSE.txt` |
| music-metadata | 12.3.3 | MIT | `licenses/music-metadata-12.3.3-LICENSE.txt` |
| strtok3 | 10.6.3 | MIT | `licenses/strtok3-10.6.3-LICENSE.txt` |
| token-types | 6.1.2 | MIT | `licenses/token-types-6.1.2-LICENSE.txt` |
| uint8array-extras | 1.6.0 | MIT | `licenses/uint8array-extras-1.6.0-LICENSE.txt` |
| win-guid | 0.2.1 | MIT | `licenses/win-guid-0.2.1-LICENSE.txt` |
<!-- Ende der Lizenztabelle -->

## Icecast als Prüfwerkzeug

Icecast 2.5.0 wird ausschließlich für lokale Integrationstests aus dem [Xiph-Download](https://downloads.xiph.org/releases/icecast/) bezogen, per SHA-256 geprüft und entpackt. Es wird weder auf dem Nutzerrechner installiert noch als Bestandteil des MischWerk-Installers ausgeliefert. Seine Lizenzhinweise verbleiben im entpackten Testwerkzeug. Die Tests binden ausschließlich an `127.0.0.1`; MischWerk verbindet sich im normalen Betrieb mit dem eingerichteten externen SPCast-/Icecast-Sender.
