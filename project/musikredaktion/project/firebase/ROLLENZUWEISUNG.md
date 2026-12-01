# Berechtigungen aus Sicht der Musikredaktion

Die App verwendet Firebase Authentication und die Firestore-Datenbank `(default)`
im gemeinsamen Projekt `radio-mischwerk`. Musikdaten liegen in den Sammlungen
`musikredaktion_*`, Audiodateien ausschließlich unter
`musikredaktion_downloads/{documentId}/{sha256}`.

## Zuständigkeiten

- **Konten, private Namen, DJ-Zugänge, Knuddels-Nickzuordnungen und die Vergabe
  von Berechtigungen** gehören ausschließlich zur eigenständigen
  **MischWerk Verwaltung**. Die Musikredaktion enthält dafür weder Ansichten noch
  schreibende Schnittstellen.
- **Musikrechte und Schreibvertrag** beschreibt die führende Fassung
  [MUSIC_PERMISSIONS.md](../../../android-radio/project/docs/MUSIC_PERMISSIONS.md)
  im Bereich android-radio. Regeln, Indizes und Functions liegen ausschließlich
  unter `project/android-radio/project/firebase/`; weitere Regelkopien gibt es nicht.

## Was der Client liest

Die Musikredaktion liest ausschließlich das eigene Dokument
`accountPermissions/{uid}` (Version 1, positive Revision, aktiver Arbeitszugang)
und beobachtet dessen Änderungen. Jedes aktive Arbeitskonto empfängt gemeinsame
Musik. `musicPublish`, `musicMetadataEdit` und `musicAudioEdit` bestimmen, welche
lokalen Änderungen automatisch gemeinsam verteilt werden; ohne das passende Recht
bleibt dieselbe Bearbeitung lokal. Gemeinsame Entfernungen bestimmt nur das
serverseitig gebundene Inhaberkonto. Jeder Schreibvorgang läuft über die Function
`syncSharedMusic` und wird serverseitig erneut gegen Rechte und Version geprüft.

Die lokale Ablage ist `%USERPROFILE%\Music` oder der individuell gewählte
Musikordner. Frühere Desktop-Ablagen werden nicht automatisch übernommen.
[Ablauf und Schutz der Dateien](../docs/GEMEINSAME-MUSIK.md).

## Regelprüfung

```powershell
# Mit angemeldetem Google-Cloud-Zugang; simulierte Anfragen gegen den Regelprüfdienst
./project/scripts/Test-FirebaseRules.ps1

# Lokaler Firestore-Emulator mit synthetischen Schreibzugriffen
./project/scripts/Test-SharedMetadataRules.ps1 -JavaPath <Java-21-oder-neuer/bin/java.exe>
```

Beide Prüfwege lesen die führenden Regeldateien, verwenden keine persönlichen
Musikdateien und legen keine echten Konten oder Musikdokumente an.
`Test-FirebaseRules.ps1` prüft zusätzlich, dass ausschließlich das
Firebase-Storage-Dienstkonto die Rolle `roles/firebaserules.firestoreServiceAgent`
besitzt; ohne sie scheitern Storage-Anfragen trotz korrekter Regeln. Eine
ausdrücklich beauftragte Reparatur ergänzt mit `-RepairStoragePermissions` nur
diese Dienstrolle.

## Lokale Einrichtung

Die [Konfigurationsvorlage](firebase-config.example.json) mit den Betreiberwerten
als `%LOCALAPPDATA%\MischWerk\Musikredaktion\firebase-config.json` speichern.
Schlüssel und Konfiguration nicht versionieren. Bei vorhandener Konfiguration
startet die Anmeldung; ohne Konfiguration öffnet sich die lokale Vorschau.
