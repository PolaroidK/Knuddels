# Herkunft und Lizenzen

Die Oberfläche verwendet die vom Nutzer bereitgestellten Dateien `verwaltung.ico` und `verwaltung-512.png` (im Projekt als `verwaltung.png`). Goldtöne und WPF-Steuerelementstile stammen aus dem bestehenden MischWerk-Musikredaktionsprojekt. Verwaltungsverträge und Teile der Firebase-Anbindung wurden daraus übernommen und unabhängig von der Musikverarbeitung weitergeführt.

Es werden keine zusätzlichen NuGet-Laufzeitpakete verwendet. .NET und WPF stammen von Microsoft. Der selbstständige Publish übernimmt die zugehörigen Laufzeitlizenztexte `LICENSE.txt`, `ThirdPartyNotices.txt` und `Lizenzen/WPF-LICENSE.txt` aus den festgelegten Runtimepaketen; diese bleiben im installierten Programm erhalten.

Das WiX Toolset (`WixToolset.Sdk` 6.0.2 aus NuGet) erstellt das MSI-Paket; es gehört zur Entwicklungsumgebung und wird nicht mitgeliefert.

Bahnschrift und Segoe MDL2 Assets sind vorhandene Windows-Systemschriften und werden nicht als Schriftdateien verteilt. Die Navigationssymbole werden als WPF-Vektorpfade beschrieben. Firebase ist ein externer Dienst; es wird kein Firebase-Server oder Admin-SDK mitgeliefert.

Für den eigenen Anwendungscode und die übernommenen Markenressourcen ist keine öffentliche Repository-Lizenz festgelegt. Daraus wird keine allgemeine Weiterverteilungserlaubnis abgeleitet.
