# K-UserAppEmulator verwenden

## Registrierung und erster Start

Wähle den vollständigen `dist`-Ordner einer lokalen UserApp. Er enthält mindestens `main.js`; `app.config` nennt App-Namen und Version. Der Emulator verwendet die Dateien an diesem Ort und übernimmt keine eingefrorene App-Kopie.

**Emulator → App registrieren…** fügt weitere Projekte hinzu. Ein Wechsel beendet die bisherige lokale Sitzung und startet die gewählte App. Das Entfernen einer Registrierung löscht keine Projektdateien.

## Testnutzer und Ansichten

Nickname, Geschlecht, Rollen, Altersverifizierung und Clienttyp werden vor **Channel betreten** gewählt. Channelmoderator und AppManager sind unabhängige Rollen. Verwende synthetische Konten und Daten.

Desktop/Web, PC-App, Android und iOS simulieren die entsprechenden Clientbedingungen. Ob die App Inhalte senden darf, hängt zusätzlich von ihrem Plattformvertrag ab. Eine fehlende iOS-Voraussetzung wird als konkrete Meldung angezeigt. Der Emulator ersetzt kein echtes mobiles Gerät.

Headerbar, Popup und weitere App-Ansichten werden im Emulator dargestellt. Die Profile für schmale Ansichten begrenzen den Viewport unabhängig vom Clienttyp. Nutze Hoch- und Querformat, wenn die App responsive Inhalte anbietet.

## Nach einem App-Build

**Emulator → Automatisch bei dist-Änderungen laden** startet bei Änderungen der Oberfläche, der Backend-Einstiege oder nach vollständigem Ordneraustausch den lokalen Server und die Ansicht neu. Dabei endet die aktuelle Channel-Sitzung. Laufzeitdaten werden nicht zurückgesetzt. Datenschreibvorgänge unter `dist/data` lösen keinen Neustart aus; reguläre Laufzeitdaten gehören außerhalb des FTP-Stands.

## Diagnosen

**Fähigkeiten prüfen** öffnet eine eigene Diagnoseansicht. WebGL 1/2 werden durch tatsächliche Zeichen-/Texturprüfungen bewertet. Software-Rendering wird bewusst über das Menü gewählt und erfordert einen Neustart.

**Kompatibilität & Tests** bietet synthetische Szenarien für Nutzerrechte, Guthaben, Käufe, Quests, Persistenz und weitere API-Bereiche. Die [Kompatibilitätsreferenz](KOMPATIBILITAET.md) grenzt Simulation und echte Plattform ab.

## Daten und Deinstallation

Die Ablage `%LOCALAPPDATA%\de.solvex.userappemulator` enthält unter anderem (bis Version 1.1 lag sie unter `%LOCALAPPDATA%\KnuddelsEmulator` und wird beim ersten Start einmalig übernommen):

- `registered-apps.json`: registrierte App-Ordner.
- `desktop-settings.json`: letzte App, Fensterzustand und Einstellungen.
- `app-data`: nach App-Namen getrennte Laufzeitdaten.
- `Partitions`: getrennte Browserprofile für die App-Aliase.
- `reports` und `desktop.log`: lokale Diagnoseausgaben.

Programmupdates erhalten diese Daten. Die Deinstallation erfolgt über Windows **Installierte Apps → K-UserAppEmulator**. Persönliche Testdaten bleiben bestehen und können getrennt verwaltet werden.
