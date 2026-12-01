# Konfiguration für lokale Builds und GitHub Actions

Lokale Prüfpakete verwenden die dokumentierten Vorschau- und Debug-Wege der jeweiligen Programme. Release-Eingaben werden bei Bedarf separat bereitgestellt und kommen weder in Git noch in Diagnoseausgaben.

| Bereich | GitHub-Actions-Secret | Sicherer Bezugsweg |
| --- | --- | --- |
| Live Studio | `MISCHWERK_FIREBASE_CONFIG_JSON` | Freigegebene Studio-Clientkonfiguration gemäß Studio-Bauanleitung |
| Musikredaktion und Verwaltung | `MISCHWERK_FIREBASE_CLIENT` | Vier freigegebene Felder der Radio-Desktop-Clientkonfiguration gemäß jeweiliger Entwicklungsanleitung |
| Android | `ANDROID_GOOGLE_SERVICES_JSON_BASE64` | Projektgenaue Android-Clientkonfiguration aus Firebase für Radio MischWerk |
| Android und Wear | `ANDROID_KEYSTORE_BASE64`, `ANDROID_SIGNING_PROPERTIES_BASE64` | Unveränderte Solvex-Signieridentität aus der passwortverschlüsselten Sicherung gemäß Signieranleitung |

GitHub gibt bestehende Secret-Werte über seine Verwaltungsoberfläche und API nicht zurück. Für das gemeinsame private Repository werden dieselben Werte aus den berechtigten Quellen neu hinterlegt. Die alten Repository-Secrets und die produktiven Firebase-Secret-Manager-Einträge gehören zu ihren bisherigen Zielen.

Die [Android-Signieranleitung](../android-radio/project/signing/SIGNING.md) beschreibt den lokalen Release mit verdeckter Passwortabfrage. Die verschlüsselte Sicherung dient der Wiederherstellung und wird weder in die APKs noch in Release-Assets eingebunden.
