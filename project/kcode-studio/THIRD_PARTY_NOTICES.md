# Drittanbieterhinweise

KCode Studio liefert die folgenden fremden Bestandteile mit. Sie behalten ihre jeweiligen Lizenzen; die vollständigen, unveränderten Lizenztexte liegen unter `licenses/`. Der Publish kopiert sie daraus neben die EXE (`dotnet-LICENSE.TXT`, `dotnet-THIRD-PARTY-NOTICES.TXT`, `windowsdesktop-LICENSE.txt`), und die MSI installiert sie in den Programmordner.

| Bestandteil | Version | Lizenz | Lizenztext |
| --- | --- | --- | --- |
| .NET Runtime (microsoft.netcore.app.runtime.win-x64) | 10.0.14 | MIT mit Drittanbieterhinweisen | `licenses/dotnet-LICENSE.txt`, `licenses/dotnet-ThirdPartyNotices.txt` |
| .NET Windows Desktop Runtime (microsoft.windowsdesktop.app.runtime.win-x64) | 10.0.14 | MIT | `licenses/windowsdesktop-LICENSE.txt` |

Quellen der Lizenztexte: die gleichnamigen Dateien der NuGet-Laufzeitpakete in der angegebenen Version (`LICENSE.TXT` und `THIRD-PARTY-NOTICES.TXT` beziehungsweise `LICENSE`). Die Version ist die mit dem SDK aus `global.json` gebündelte Laufzeit; der Publish bricht ab, wenn `licenses/` nicht den Texten der tatsächlich aufgelösten Runtime-Packs entspricht (Zeilenenden ausgenommen). Die Anwendung wird als eigenständige Einzeldatei mit dieser Laufzeit veröffentlicht und bindet keine weiteren NuGet-Pakete ein; die Testabhängigkeiten werden nicht ausgeliefert. Die eigene MIT-Lizenz steht in `LICENSE`.
