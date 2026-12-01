<p align="center">
  <img src="project/assets/backgrounds/radio-header.png" alt="Radio MischWerk – Die Mischung macht’s. Android, Wear OS und Web in der MischWerk-Werkstatt." width="100%">
</p>

<h1 align="center">Radio MischWerk</h1>

<p align="center">
  <strong>Dein Sender. Auf dem Handy, am Handgelenk und im Browser.</strong><br>
  Radio hören, Songs entdecken und deinen Musikwunsch direkt ins Studio schicken.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Android-12%2B-3DDC84?logo=android&amp;logoColor=white" alt="Android 12 oder neuer">
  <img src="https://img.shields.io/badge/Wear_OS-3%2B-4285F4?logo=wearos&amp;logoColor=white" alt="Wear OS 3 oder neuer">
  <img src="https://img.shields.io/badge/Version-1.1_%C2%B7_Build_2-d9b864" alt="Version 1.1, Build 2">
</p>

<p align="center">
  <a href="https://github.com/PolaroidK/Windows-Web-App-MischWerk/releases/download/android-radio/v1.1/Radio-MischWerk_1.1_APP.apk"><strong>Android-App herunterladen</strong></a> ·
  <a href="https://github.com/PolaroidK/Windows-Web-App-MischWerk/releases/download/android-radio/v1.1/Radio-MischWerk_1.1_WATCH.apk"><strong>Watch-App herunterladen</strong></a> ·
  <a href="https://radio-mischwerk.de/"><strong>Im Browser hören</strong></a>
</p>

<p align="center"><sub>Die APK-Downloads liegen im privaten GitHub-Release und benötigen Repository-Zugriff.</sub></p>

## Beschreibung

Radio MischWerk bringt das Radioprogramm auf dein Android-Handy oder Tablet.
Höre den Livestream auch im Hintergrund und steuere die Wiedergabe über die
Medienanzeige oder ein verbundenes Headset. Ein Sleep-Timer beendet die
Wiedergabe zur gewählten Zeit.

- Sieh aktuelle Titel, Interpret und Moderation sowie die zuletzt gespielten Songs.
- Entdecke das Team und den Sendeplan und sende bei geöffneter Wunschbox deinen Musikwunsch.
- Bewerte Songs in den freigeschalteten Hörercharts.
- Steuere den Handy-Player mit der optionalen Wear-OS-Begleitapp auf deiner gekoppelten Uhr.

Für das Radiohören ist kein Konto nötig. Wünsche und Bewertungen verwenden
eine gespeicherte Hörerkennung. Die App benötigt eine Internetverbindung;
die Uhr steuert das Handy und spielt selbst keinen eigenen Audiostream ab.

## So sieht MischWerk aus

Frisch im unsichtbaren Android-Emulator aufgenommen – mit echten App-Oberflächen
und künstlichen Beispieldaten.

<p align="center">
  <a href="project/android/screenshots/01_start.webp"><img src="project/android/screenshots/01_start.webp" alt="Startseite mit kompaktem Player, Timer und MischWerk-Bühne" width="240"></a>
  <a href="project/android/screenshots/03_wunschbox.webp"><img src="project/android/screenshots/03_wunschbox.webp" alt="Geöffnete Wunschbox mit Interpret, Titel und optionalem Namen" width="240"></a>
  <a href="project/android/screenshots/04_sendeplan.webp"><img src="project/android/screenshots/04_sendeplan.webp" alt="Sendeplan mit Tagesnavigation und gemeinsamer Programmübersicht" width="240"></a>
</p>

<p align="center"><sub>Startseite · Wunschbox · Sendeplan — Bilder zum Vergrößern anklicken.</sub></p>

<details>
<summary><strong>Team, Historie und Chartstürmer ansehen</strong></summary>

<p align="center">
  <a href="project/android/screenshots/02_team.webp"><img src="project/android/screenshots/02_team.webp" alt="Teamseite mit synthetischen Moderationsprofilen" width="240"></a>
  <a href="project/android/screenshots/05_historie.webp"><img src="project/android/screenshots/05_historie.webp" alt="Titelhistorie mit Uhrzeit, Titel und Interpret" width="240"></a>
  <a href="project/android/screenshots/06_chartstuermer.webp"><img src="project/android/screenshots/06_chartstuermer.webp" alt="Hörercharts mit Songbewertung über Sterne" width="240"></a>
</p>

[Weitere Ansichten und Aufnahmewege](project/docs/BUILD_RELEASE.md#vorschauaufnahmen)
zeigen auch die Homepage und die runde Wear-Oberfläche.

</details>

## Drei Wege zu deinem Sender

| Dein Zugang | Das steckt drin |
| --- | --- |
| **Android-App** | Stream im Hintergrund, Mediensteuerung, Sleep-Timer und kompakter Player. Wünsche abgeben und Songs bewerten, wenn die jeweilige Funktion freigeschaltet ist. |
| **Wear-OS-Begleitapp** | Titel und Playerzustand am Handgelenk, Wiedergabe auf dem Handy starten und stoppen. Benötigt das gekoppelte Android-Handy und streamt selbst keine Musik. |
| **Homepage** | Im Browser hören und Team, Sendeplan, Wunschbox, Historie sowie Chartstürmer öffnen. [radio-mischwerk.de](https://radio-mischwerk.de/) |

Öffentliche Inhalte und Radiohören benötigen kein Konto. Erst eigene Wünsche und
Bewertungen verwenden eine gespeicherte Hörerkennung. Die Wunschbox öffnet nur
bei frisch bestätigter Freigabe. [Anmeldung und Aufbewahrung](project/docs/LISTENER_IDENTITIES.md).

## Installieren und loshören

Beide APKs gehören zum [Release 1.1 / Build 2](https://github.com/PolaroidK/Windows-Web-App-MischWerk/releases/tag/android-radio/v1.1)
und verwenden dieselbe bestehende Signieridentität. Für private Downloads mit
einem berechtigten GitHub-Konto anmelden.

| Download | Voraussetzung | Einstieg |
| --- | --- | --- |
| [Android-App herunterladen](https://github.com/PolaroidK/Windows-Web-App-MischWerk/releases/download/android-radio/v1.1/Radio-MischWerk_1.1_APP.apk) | Android 12 / API 31 oder neuer. | APK auf dem Handy öffnen und die Installation für die verwendete Downloadquelle erlauben. |
| [Watch-App herunterladen](https://github.com/PolaroidK/Windows-Web-App-MischWerk/releases/download/android-radio/v1.1/Radio-MischWerk_1.1_WATCH.apk) | Wear OS 3 / API 30 oder neuer, gekoppeltes Android-Handy und Google Play-Dienste. | Beide Apps aus demselben Release verwenden; [ADB-Anleitung für Wear OS](https://developer.android.com/training/wearables/get-started/debugging). |
| [Homepage öffnen](https://radio-mischwerk.de/) | Browser und Internetzugang. | Öffnen und die Playtaste wählen. |

1. Android-App öffnen und die Playtaste antippen.
2. Über die Navigation Team, Wunschbox, Sendeplan oder Historie auswählen.
3. Mit derselben Play-/Stopptaste die Verbindung beenden oder über den Timer eine Zeit wählen.

Eine Internetverbindung ist erforderlich. Für Hörer ist keine eigene Firebase-
Einrichtung nötig. Die Uhr steuert das Handy; eine echte Handy-/Uhrenkopplungs-
und Audioabnahme ist von den isolierten Emulatorprüfungen getrennt.

## Konfiguration und gemeinsame Daten

Homepage, Android, Live Studio und Musikredaktion verwenden das gemeinsame
Firebase-Projekt. Sendung, Thema, Wunschbox und Wünsche folgen dem
[zentralen Studiovertrag](project/docs/STUDIO_BROADCAST_CONTRACT.md).
Sendeplan und redaktionelle Inhalte bleiben über die vorhandenen geschützten
Verwaltungswege pflegbar; Android enthält ausschließlich die freigegebene
Sendeplanredaktion. Die Apps behalten ihren eigenständigen Player und Timer.

[Firebase und Berechtigungen](project/docs/FIREBASE_SHARED_PROJECT.md) ·
[Android-Sendeplanredaktion](project/docs/ANDROID_SCHEDULE_EDITOR.md)

## Entwickeln und prüfen

Die native App verwendet Kotlin und Jetpack Compose; Smartphone und Wear werden
getrennt gebaut. Für einen eigenen Klon sind Repository-Zugriff, JDK 21,
Android SDK 36.1, Node.js 22 und Python ab 3.11 vorgesehen.

Der vollständige Weg von Klonen und Debug-Start bis zu Tests und lokalem Release
steht in [Entwicklung und Release](project/docs/BUILD_RELEASE.md).
Die [Signieranleitung](project/signing/SIGNING.md) erklärt den lokalen Build mit
der verschlüsselten Sicherung und dem berechtigt bekannten Passwort. Die passende
Firebase-Clientkonfiguration ist eine unabhängige Voraussetzung; GitHub-Secrets
werden nicht mitgeklont.

Icon, Beschreibung, aktuelle Versionsänderungen und sechs Store-Bilder werden
bereits beim Android-Build in die APK eingebettet. Quellen, frische Aufnahmen im Emulator und die Prüfung des fertigen Pakets beschreibt
[Android-Store-Inhalte](project/docs/ANDROID_STORE_ASSETS.md).

## Hilfe und Mitwirken

[Bedienung und Fehlerhilfe](project/docs/USAGE.md) ·
[Issue-Tracker](https://github.com/PolaroidK/Knuddels/issues) ·
[Firebase-Einrichtung](project/FIREBASE_ANDROID_SETUP.md) ·
[Änderungen](CHANGELOG.md)

Beiträge vorher im Issue-Tracker abstimmen und die [Projektregeln](../../AGENTS.md)
beachten. Für Fehlermeldungen App- und Betriebssystemversion nennen; Zugangsdaten
und persönliche Wunschtexte gehören nicht hinein.

## Lizenz und Verantwortung

Verantwortlich: [PolaroidK](https://github.com/PolaroidK).
Eine eigene Projektlizenz ist noch nicht festgelegt. MischWerk-Marken und
Referenzmaterial bleiben den jeweiligen Rechteinhabern zugeordnet.
[Schrift- und Fremdlizenzen](project/assets/licenses) gelten für ihre Ressourcen.

[Zurück zur gemeinsamen README](../../README.md)
