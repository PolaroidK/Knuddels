# Hinweise zu Drittanbieter-Komponenten

Die eigene Repository-Lizenz ist bislang nicht festgelegt. Die folgenden Angaben gelten für die jeweils genannten Fremd- und abgeleiteten Komponenten. Bibliotheken werden als getrennte DLL-Dateien ausgeliefert. Die hier aufgeführten Lizenztexte und Quellbeigaben werden beim Publish nach `Lizenzen/` übernommen und vom Installer mitinstalliert.

| Komponente | Verwendung | Lizenz und Beigabe |
| --- | --- | --- |
| TagLibSharp 2.3.0 | Lesen und Schreiben der Audio-Tags. | LGPL-2.1-only; `LGPL-2.1.txt`, `Quellen/TagLibSharp-2.3.0.0-Source.zip`. |
| Google.Cloud.Firestore.V1 4.6.0 und Google-API-/Authentifizierungsbibliotheken | Geschützte Änderungsverbindung mit dem bereits vorhandenen Firebase-Nutzertoken; keine Dienstkontoschlüssel. | Apache-2.0; `Apache-2.0.txt`. [Google-Quellen](https://github.com/googleapis/google-cloud-dotnet). |
| Grpc.Net.Client / Grpc.Net.Common / Grpc.Core.Api 2.85.0, Grpc.Auth 2.71.0 | Asynchroner HTTP/2-Änderungsstream. | Apache-2.0; `Apache-2.0.txt`. [gRPC-Quellen](https://github.com/grpc/grpc-dotnet). |
| Google.Protobuf 3.31.1 | Firestore-Protokollnachrichten. | BSD-3-Clause; `Protobuf-BSD-3.txt`. |
| Newtonsoft.Json 13.0.4 | Transitive Google-API-Abhängigkeit. | MIT; `Newtonsoft-MIT.txt`. |
| Microsoft.Data.Sqlite / Microsoft.Data.Sqlite.Core 10.0.15 | Zugriff auf den dauerhaften lokalen Musikkatalog. | MIT; `Microsoft-Data-Sqlite-MIT.txt`. [Quellen](https://github.com/dotnet/efcore). |
| SQLitePCLRaw (bundle_e_sqlite3, core, provider.e_sqlite3, lib.e_sqlite3) 2.1.13 mit nativer `e_sqlite3.dll` | SQLite-Anbindung und mitgelieferte native SQLite-Bibliothek für Windows x64. | Apache-2.0; `Apache-2.0.txt`. Die enthaltene SQLite-Datenbank-Engine ist gemeinfrei (Public Domain). [Quellen](https://github.com/ericsink/SQLitePCL.raw). |
| AcoustID.NET 1.3.3 | Klangfingerabdruck, im Prozess berechnet. | LGPL-2.1; `COPYING.AcoustID.txt`, `Quellen/AcoustID-Quellcode.zip`. Urheberhinweise und enthaltene abweichende Einzelhinweise bleiben im Quellarchiv erhalten. |
| Aufbereitung.Audio | Abgeleitete ReplayGain-Analyse und MP3-Pegelanpassung. | LGPL-2.1-or-later; `COPYING.Audio.txt`, `Quellen/Audio-Quellcode.zip` mit dem tatsächlich gebauten Quellstand. |
| NLayer 3.0.0 | MP3-Decodierung für Analyse und Fingerabdruck. | MIT; `LICENSE.NLayer.txt`. |
| FFmpeg 9.0.2, Gyan Essentials | Lokale Decodierung, Hörproben und MP3-Randschnitt. | GPL-3.0; separates Programm, `MusikSchnitt/FFmpeg-GPL-3.txt` und Build-/Herkunftshinweise in `MusikSchnitt/FFmpeg-Build.txt`. |
| Angepasste Tonspur-Anwendungslogik | URL-Prüfung, Metadaten, Albumlisten, Download, Prozesskontrolle und Persistenz. | MIT; `MusikDownload/LICENSE-Tonspur.txt`. Der MischWerk-Encoder enthält keine Gain-Verarbeitung. |
| yt-dlp 2026.11.04.232659 | Abruf öffentlicher Musikquellen als separater Prozess. | Unlicense des eigenen Quellcodes und zusätzliche Lizenzen des Windows-Bündels; `MusikDownload/yt-dlp-LICENSE.txt`, `MusikDownload/yt-dlp-THIRD_PARTY_LICENSES.txt`. |
| FFmpeg N-128251-g6d1bfd7609 / ffprobe | MP3-Kodierung und Dateiprüfung des Download-Moduls als getrennte Programme. | GPL-3.0; `MusikDownload/GPL-3.0.txt`, `MusikDownload/ffmpeg-LICENSE.txt`; Bezugs-, Quell- und Build-Hinweise unter `MusikDownload/Download-Build.txt`. |
| Deno 2.9.8 | JavaScript-Laufzeit für den yt-dlp-Abruf als separater Prozess. | MIT und enthaltene Drittanbieterhinweise; `MusikDownload/deno-LICENSE.txt`. |
| YAMNet, ONNX-Modell | Lokale Einordnung von Sprache, Musik und Geräuschen. | Apache-2.0; `MusikSchnitt/YAMNet-LICENSE.txt`; feste Modellrevision und Hash in `project/MusikSchnitt/assets-manifest.json`. |
| Microsoft.ML.OnnxRuntime 1.31.0 | Native YAMNet-Ausführung. | MIT; `MusikSchnitt/ONNXRuntime-LICENSE.txt`. |
| Whisper.net / Whisper.net.Runtime 1.9.1 und Whisper-Base | Lokale mehrsprachige Spracherkennung. | MIT; `MusikSchnitt/Whisper-net-LICENSE.txt` und `MusikSchnitt/Whisper-LICENSE.txt`. |
| Discogs-Masters 2026-11-01 (Auszug) | Lokale Genrebelege je Titel und Interpret. | CC0 1.0 laut [data.discogs.com](https://data.discogs.com/); Stand und Prüfsummen in `project/Aufbereitung/discogs-manifest.json`. MischWerk ist nicht mit Discogs verbunden. |
| Unicode Emoji Data 17.0 | Lokale Zeichenbereinigung. | Unicode License V3; `UNICODE-LICENSE.txt`, Hinweise zusätzlich in den eingebetteten Daten. |
| .NET 10, WPF und Windows Forms | Selbstständige Windows-x64-Ausgabe und Tray. | `DOTNET-RUNTIME-LICENSE.txt`, `DOTNET-THIRD-PARTY-NOTICES.txt`. Weitere mitgelieferte Microsoft-Pakete stehen unter den jeweils enthaltenen Hinweisen. |

Ausführliche Urheber- und Herkunftsangaben stehen in `Drittanbieter.txt` der Auslieferung und in [Aufbereitung/Drittanbieter.txt](project/Aufbereitung/Drittanbieter.txt). Die austauschbaren LGPL-Bibliotheken dürfen im Rahmen ihrer Lizenz durch kompatible eigene Fassungen ersetzt werden; Reverse Engineering zur Fehlersuche an solchen Änderungen ist gestattet.

## Herkunft der Quellbeigaben

- TagLibSharp: offizieller [Release 2.3.0.0](https://github.com/mono/taglib-sharp/releases/tag/TaglibSharp-2.3.0.0), Commit `b5ae84f2e84087bf160bb0471420200dd2b5d809`. Das Archiv enthält die unveränderten Bibliotheksquellen und Build-Eingaben; die umfangreichen fremden Testmedien unter `src/TaglibSharp.Tests/samples/` und `raw-samples/` sind ausgenommen. SHA-256 der Beigabe: `84a8e985c6cb09d9e98795d07fe4fb4966b32999910652d52b1903f7d159bc6d`.
- AcoustID.NET: übernommenes vollständiges Quellarchiv, Stand `3ef2e55` vom 17. November 2019; [Upstream](https://github.com/wo80/AcoustID.NET), [NuGet 1.3.3](https://www.nuget.org/packages/AcoustID.NET/1.3.3).
- Aufbereitung.Audio: aus `project/Aufbereitung.Audio/` erzeugt. Die Publish-Prüfung vergleicht alle drei C#-Quellen und die Projektdatei mit dem Archiv. Der Erzeugungsaufruf steht in [Aufbau und Entwicklung](project/docs/ENTWICKLUNG.md#paket-und-installer).
- NLayer: [Upstream](https://github.com/naudio/NLayer), [NuGet 3.0.0](https://www.nuget.org/packages/NLayer/3.0.0).
- Unicode: [Emoji-Daten 17.0](https://www.unicode.org/Public/17.0.0/ucd/emoji/emoji-data.txt).

Die vorhandenen MischWerk-Markenressourcen bleiben projektbezogene Ressourcen; dieses Dokument erteilt dafür keine zusätzliche Nutzungslizenz. Die Tests enthalten ausschließlich künstlich erzeugte Audiodaten, deren Herkunft und Erzeugung in [Testdaten](project/docs/TESTDATEN.md) dokumentiert sind. Persönliche Musik und echte Sprachaufnahmen werden nicht verwendet.
