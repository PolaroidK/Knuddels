# Signierung und Wiederherstellung

App und Wear verwenden die bestehende Solvex-Release-Identität. Eine andere
Identität ist kein Update der offiziellen APKs. Es werden keine neuen Schlüssel
erzeugt; Passwörter und private Schlüssel dürfen weder in Git noch in Logs oder
APKs gelangen. Die sichere Konfigurationsvorlage ist
`project/keystore.properties.example`.

## Vorhandene Schlüsseldatei

Die ignorierte `project/keystore.properties` enthält `storeFile`, `storePassword`,
`keyAlias` und `keyPassword`. Der Schlüsselpfad wird auf dem jeweiligen Rechner
gewählt. Alternativ verweist `RADIO_SIGNING_PROPERTIES` für den Prozess auf eine
vollständige eigene Properties-Datei außerhalb des Repositorys. Alle drei Gradle-
Einstiege lesen dieselbe Auswahl. Keine persönlichen Archivpfade voraussetzen.

## Lokaler Release aus der verschlüsselten Sicherung

`solvex-release-backup.tar.gpg` ist die ausdrücklich beauftragte AES-256/GnuPG-
Sicherung. Ihr Passwort entspricht dem Keystore-Passwort beim Anlegen am
5. November 2026. Eine spätere Passwortänderung ändert das Archiv nicht.
Das Passwort bleibt separat, etwa im Passwortmanager oder einem geschützten
GitHub-Secret. Ein berechtigter Klon enthält die Sicherung, aber kein Passwort.

Voraussetzungen: GnuPG, JDK 21, Node.js 22, Python ab 3.11,
Android SDK sowie unter Windows PowerShell und die freigegebene Firebase-Clientdatei gemäß
[Build-Anleitung](../docs/ENTWICKLUNG.md). GnuPG muss über `PATH` erreichbar
sein; bei Git für Windows kann alternativ `SIGNING_GPG` auf die vorhandene
`gpg.exe` zeigen. Aus dem Bereichsordner project/android-radio:

```powershell
python project/signing/build-signed-release.py
```

Das Werkzeug fragt das Passwort verdeckt ab und entschlüsselt ausschließlich
im geschützten temporären Benutzerbereich. Es akzeptiert genau die drei
bekannten Archivdateien, prüft Schlüsselhash und Zertifikatidentität und erstellt
daraus die vollständige Properties-Konfiguration. Alias und Schlüsselpasswörter
kommen aus `signing.json`; es gibt kein undokumentiertes zweites Passwort.
Die Aufrufe build-signed-release.py und der ältere Einstieg build-from-backup.py
verwenden dieselbe geprüfte Implementierung. Unter Linux startet sie die
entsprechenden Gradle-Prüf- und Paketierungsaufgaben ohne PowerShell.
Der originale Keystore des Maintainers und dessen Properties-Datei werden nicht
benötigt oder überschrieben. `Build-Release.ps1 -SkipReleaseExport` baut und
prüft anschließend beide APKs. Die APKs liegen im gemeinsamen Repository unter `build/android-radio/dist/`; für eine
zusätzlich gewünschte eigene Ablage gibt es `--export-directory PFAD`.

Die entschlüsselten Dateien werden nach Erfolg, Buildfehler oder Abbruch entfernt
und gehören ausdrücklich nicht in den Papierkorb. Die verschlüsselte Sicherung
bleibt erhalten. Das Entfernen behauptet keine physisch sichere Datenträgerlöschung.
Für geschützte automatisierte Nachweise kann ausschließlich im laufenden Prozess
`RADIO_SIGNING_BACKUP_PASSWORD` gesetzt werden; niemals in Git, Shellhistorie oder
CLI-Argumenten speichern. Kinder erhalten dieses Eingangspasswort nicht.

## Weitere lokale Optionen

`--verify-only` prüft Archiv, Zertifikat und eine echte Signierprobe ohne App-Build.
Für autorisierte Automation wählt `--password-env NAME` eine geschützte Variable;
ihr Inhalt wird vor dem Start der Kinder aus der Prozessumgebung entfernt.
`--export-dir PFAD` ist ein Alias zu `--export-directory PFAD`. Die optionale,
ignorierte `project/release-export.properties` darf ausschließlich `exportDir`
enthalten und keine Signiergeheimnisse. Ohne eigenen Exportauftrag bleiben die
APKs unter `build/android-radio/dist/`. Fremde Klone benötigen keinen persönlichen Auslieferungspfad.
`--tasks` wählt ausdrücklich eigene vorhandene Gradle-Aufgaben; der Standardaufruf
prüft und baut dagegen den vollständigen App-/Wear-Release.

## GitHub und eigene Forks

GitHub-Secrets werden nicht mitgeklont. Eigene berechtigte private Repositories
richten die tatsächlich benötigten Actions-Secrets selbst ein:

| Secret | Inhalt und lokaler Ersatzweg |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Binärdatei des bestätigten Keystores als Base64; lokal eigene Schlüsseldatei oder GPG-Sicherung verwenden. |
| `ANDROID_SIGNING_PROPERTIES_BASE64` | UTF-8-Properties mit Alias und beiden Passwörtern als Base64; der Workflow ersetzt `storeFile` durch seinen temporären Pfad. Lokal eigene Properties oder das Wiederherstellungswerkzeug verwenden. |
| `ANDROID_GOOGLE_SERVICES_JSON_BASE64` | Vorhandene Radio-Firebase-Clientkonfiguration als Base64; lokal die mit eigenen Firebase-Leserechten heruntergeladene `project/android/google-services.json` verwenden. |

Base64 ist keine Verschlüsselung; geschützt werden diese Werte durch die
GitHub-Secrets-Verwaltung. Signierwerte nur vertrauenswürdigen Jobs bereitstellen.
`verify-signing-backup.py` prüft das verschlüsselte Archiv gegen die beiden
Signiersecrets, Zertifikat und eine echte synthetische JAR-Signierprobe. Der
Sicherungsworkflow läuft automatisch nur in privaten Repositories. Ein bewusst
ausgelöster manueller Prüflauf ist auch während der ausdrücklich beauftragten
öffentlichen CI-Phase möglich. Er benötigt keinen festen Ownernamen und lädt
keine entschlüsselten Dateien hoch.

Der Release-Workflow verwendet den jeweiligen GitHub-Repositorykontext als
Uploadziel. Manuell ausgelöst wird nur gebaut und geprüft. Ein `android-radio/v*`-Tag-Push
kann dort einen Release veröffentlichen; dazu sind passende Schreibrechte nötig.
Ein lokaler Testlauf oder ein Fork veröffentlicht damit nicht beim Ursprungsrepo.
Temporäre Signier- und Firebase-Dateien werden im CI-Abschlussschritt auch nach
Fehlern entfernt. Reine Android-/Web-PR-Prüfungen benötigen diese Secrets nicht.

## Grenzen

Das Sicherungspasswort verschafft keine Firebase-Projektrechte, Repositoryrechte
oder App-Check-Geräteattestierung. Der vollständige offizielle Radio-Release
setzt diese dokumentierte richtige Clientkonfiguration voraus. Es werden keine
Backend-Callables oder fremden Konten verändert. Veröffentlichung und physische
Online-Geräteabnahme sind vom lokalen Signiernachweis getrennt.
