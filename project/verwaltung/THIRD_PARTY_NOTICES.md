# Herkunft und Lizenzen

MischWerk Verwaltung liefert die folgenden fremden Bestandteile mit. Sie behalten ihre jeweiligen Lizenzen; die vollständigen, unveränderten Lizenztexte liegen unter `licenses/` und werden beim Publish daraus ins Programm übernommen.

| Bestandteil | Version | Lizenz | Lizenztext | Im installierten Programm |
| --- | --- | --- | --- | --- |
| .NET Runtime (microsoft.netcore.app.runtime.win-x64) | 10.0.14 | MIT mit Drittanbieterhinweisen | `licenses/dotnet-LICENSE.txt`, `licenses/dotnet-ThirdPartyNotices.txt` | `LICENSE.txt`, `ThirdPartyNotices.txt` |
| .NET Windows Desktop Runtime mit WPF (microsoft.windowsdesktop.app.runtime.win-x64) | 10.0.14 | MIT | `licenses/windowsdesktop-LICENSE.txt` | `Lizenzen/WPF-LICENSE.txt` |

Quellen der Lizenztexte: die gleichnamigen Dateien der NuGet-Laufzeitpakete in der angegebenen Version (`LICENSE.TXT` und `THIRD-PARTY-NOTICES.TXT` beziehungsweise `LICENSE`). Die Version ist als `RuntimeFrameworkVersion` in `src/MischWerk.Verwaltung/MischWerk.Verwaltung.csproj` festgelegt; der Publish bricht ab, wenn die Texte unter `licenses/` nicht mit denen der verwendeten Laufzeitpakete übereinstimmen. Diese Übersicht wird unverändert als `Lizenzen/DRITTKOMPONENTEN.md` mitgeliefert.

Es werden keine zusätzlichen NuGet-Laufzeitpakete verwendet. Das WiX Toolset (`WixToolset.Sdk` 6.0.2 aus NuGet) erstellt das MSI-Paket; es gehört zur Entwicklungsumgebung und wird nicht mitgeliefert.

## Eigene und übernommene Ressourcen

Die Oberfläche verwendet die vom Nutzer bereitgestellten Dateien `verwaltung.ico` und `verwaltung-512.png` (im Projekt als `verwaltung.png`). Goldtöne und WPF-Steuerelementstile stammen aus dem bestehenden MischWerk-Musikredaktionsprojekt. Verwaltungsverträge und Teile der Firebase-Anbindung wurden daraus übernommen und unabhängig von der Musikverarbeitung weitergeführt.

Bahnschrift und Segoe MDL2 Assets sind vorhandene Windows-Systemschriften und werden nicht als Schriftdateien verteilt. Die Navigationssymbole werden als WPF-Vektorpfade beschrieben. Firebase ist ein externer Dienst; es wird kein Firebase-Server oder Admin-SDK mitgeliefert.

Für den eigenen Anwendungscode und die übernommenen Markenressourcen ist keine öffentliche Repository-Lizenz festgelegt. Daraus wird keine allgemeine Weiterverteilungserlaubnis abgeleitet.
