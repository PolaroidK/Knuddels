# Konfiguration für lokale Builds und GitHub Actions

Lokale Prüfpakete verwenden die dokumentierten Vorschau- und Debug-Wege der jeweiligen Programme. Release-Eingaben werden bei Bedarf separat bereitgestellt und kommen weder in Git noch in Diagnoseausgaben.

| Bereich | GitHub-Actions-Secret | Sicherer Bezugsweg |
| --- | --- | --- |
| Live Studio | `MISCHWERK_FIREBASE_CONFIG_JSON` | Freigegebene Studio-Clientkonfiguration gemäß Studio-Bauanleitung |
| Musikredaktion und Verwaltung | `MISCHWERK_FIREBASE_CLIENT` | Vier freigegebene Felder der Radio-Desktop-Clientkonfiguration gemäß jeweiliger Entwicklungsanleitung |
| Android | `ANDROID_GOOGLE_SERVICES_JSON_BASE64` | Projektgenaue Android-Clientkonfiguration aus Firebase für Radio MischWerk |
| Android und Wear | `ANDROID_KEYSTORE_BASE64`, `ANDROID_SIGNING_PROPERTIES_BASE64` | Unveränderte Solvex-Signieridentität aus der passwortverschlüsselten Sicherung gemäß Signieranleitung |
| Android und Wear | `ANDROID_SIGNING_BACKUP_BASE64` | Base64-Kopie der passwortverschlüsselten Signiersicherung `solvex-release-backup.tar.gpg`; der Workflow `android-radio-signing-backup.yml` prüft sie, wenn die Datei nicht im Repository liegt |

GitHub gibt bestehende Secret-Werte über seine Verwaltungsoberfläche und API nicht zurück.

Die [Android-Signieranleitung](../android-radio/project/signing/SIGNING.md) beschreibt den lokalen Release mit verdeckter Passwortabfrage. Die verschlüsselte Sicherung dient der Wiederherstellung und wird weder in die APKs noch in Release-Assets eingebunden.
