# Quellbeigaben

Die drei Archive unter `project/licenses/sources/` sind bewusste Build-Eingaben für die Lizenzbeigaben im
Windows-Paket, keine temporären Build-Ausgaben. Herkunft und Lizenzen stehen
in [Drittanbieter-Komponenten](../../THIRD_PARTY_NOTICES.md).

TagLibSharp stammt aus dem offiziellen GitHub-Archiv des dort genannten
Commits. SHA-256 des unveränderten Downloads:
`ab6fab7e22c7423e428f591d7525a38ca283d217a49f9772eb9a29cd682c175d`.
Beim Umpacken wurden ausschließlich Einträge mit Pfaden unter
`src/TaglibSharp.Tests/samples/` oder `src/TaglibSharp.Tests/raw-samples/`
weggelassen; alle übrigen Dateiinhalte bleiben unverändert. Das reduziert
die Beigabe von etwa 103 MB auf 1,4 MB. Für die Bibliothek sind sämtliche
Quellen und Build-Eingaben enthalten. Bibliotheksprojekt im Archiv:
`src/TaglibSharp/TaglibSharp.csproj`. Die Upstream-Testmedien sind über
denselben offiziellen Commit weiter verfügbar.

`Audio-Quellcode.zip` muss nach Änderungen an der internen Audiobibliothek
erneuert werden. Der Prüfschritt vergleicht den Inhalt mit den Quellen.
`AcoustID-Quellcode.zip` ist die bestehende unveränderte Quellbeigabe.
