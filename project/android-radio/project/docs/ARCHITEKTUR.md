# Technische Projektübersicht

Der kurze Einstieg steht im [Überblick](../../UEBERBLICK.md), ausführliche
Einrichtung, Prüfung und lokaler Release in [ENTWICKLUNG.md](ENTWICKLUNG.md).
Alle Agentenregeln stehen vollständig in [agent-rules.json](../../../../agent-rules.json).
App und Wear tragen gemeinsam Version **1.1 / Build 2** (maßgeblich in
`gradle.properties`) mit dem Tag `android-radio/v1.1`.

## Produktumfang und Verträge

| Bestandteil | Quellen und Zuständigkeit |
| --- | --- |
| Smartphone/Tablet | `project/android/`: Einstieg, Manifest und Verdrahtung |
| Wear-Begleitapp | `project/wear/`: Einstieg und Fernsteuerung, kein eigener Stream |
| Gemeinsame Gestaltung und Modelle | `project/core/design/` und `project/core/model/` |
| Senderdaten und Relay | `project/data/station/` und `project/data/relay/` |
| Wiedergabe und Oberflächen | `project/feature/playback/`, `player-ui/`, `player-wear-ui/`, `wishbox/` |
| Homepage und Hosting | `project/firebase/hosting/preview/` und getrennt `public/` |
| Firebase | Vier Codebases `functions/`, `functions-read/`, `functions-publish/`, `functions-desktop/`, Regeln und Indizes unter `project/firebase/` |
| Gemeinsame Ressourcen | `project/assets/`, führende Quellen und technische Ziele in `manifest.json` |
| Werkzeuge und Dokumentation | `project/tools/`, `project/docs/`, sichere Signierwerkzeuge unter `project/signing/` |

Die tatsächlichen Modulabhängigkeiten werden automatisch gegen die Allowlist
in `project/build.gradle.kts` geprüft. Keine zusätzlichen leeren Module oder
parallelen Datenmodelle einführen. Ausführliche Datenverträge:
[Firebase](FIREBASE-ANDROID-EINRICHTUNG.md), [Android-Inhalte](ANDROID-INHALTSABGLEICH.md),
[Redaktion](ANDROID-SENDEPLANREDAKTION.md), [Homepage-Inhalte](HOMEPAGE-INHALTE.md),
[Team](HOMEPAGE-TEAM.md), [Charts](HOMEPAGE-CHARTS.md) und
[gemeinsames Firebase-Projekt der Desktop-Programme](GEMEINSAMES-FIREBASE.md).
Die historischen Firebase-Übergaben bleiben wegen ihrer Herkunft und externen
Verträge erhalten; als ersetzt markierte Fassungen sind keine aktuelle API-Anleitung.

## Wiedergabe und Fernsteuerung

Einziger MP3-Stream ist `https://mischwerk.sp.radio.fm/stream`; HTTP und der alte
Pfad `/stream256` sind ausgeschlossen. Metadatenabrufe prüfen den bekannten Stream
an ID 1, Pfad `/stream` und Server `https://mischwerk.spcast.eu`. Timeout sind
zehn Sekunden, Netzwerkzugriffe liegen außerhalb des UI-Threads. Titel und
Sendemodus werden unabhängig abgefragt; eine verspätete Historie überschreibt
keinen aktuelleren Titel. Firebase-Projektion, öffentlicher Statusfallback und
geprüfte Streamstatistik folgen der in `data:station` getesteten Priorität.
Android lauscht nicht mehr selbst auf `currentTrack/current`; dieses Dokument
hat seit der Stilllegung von `publishCurrentTrack` keinen Schreibweg. Maßgeblich
sind die öffentliche Titelprojektion und ersatzweise die Streamstatistik.

| Zweck | Führender Endpunkt | Sichtbarer Abrufabstand |
| --- | --- | --- |
| Streamstatus | `https://mischwerk.sp.radio.fm/statistics?json=1` | 30 Sekunden |
| Öffentlicher Titelstatus | `https://europe-west3-radio-mischwerk.cloudfunctions.net/getPublicStationState` | öffentlicher Fallback jede Sekunde |
| Sendemodus | `https://mischwerk.sp.radio.fm/scripts/whoIsLive.php` | fünf Sekunden |
| Historie | `https://mischwerk.spcast.eu:9000/sp/cache/history/history.json` | 15 Sekunden |

Frische Offline-/Leersignale der öffentlichen Projektion haben die im
Datenmodul geprüfte Priorität. Wiederholung nach Abruffehlern erfolgt grundsätzlich
nach 30 Sekunden; inhaltsbezogene Listener haben ihren getrennten Vertrag.

Der Media3-Dienst führt den Wiedergabezustand allein. Stoppen setzt
`playWhenReady=false` und leert die Warteschlange. Wiederholtes Play startet den
laufenden Stream nicht erneut. Die Transporttaste folgt dem Wiedergabewunsch;
Nachladen bleibt stoppbar. Der Glow zeigt ausschließlich tatsächliche Wiedergabe.
Es gibt keine kurz aufblitzenden Verbindungs- oder Nachladezeilen in der Handy-App.
Die lokale Audioprüfung verwendet eine erzeugte WAV-Datei, den echten Dienst,
Controller, Decoder und AudioTrack; sie belegt keine hörbare physische Ausgabe.

`RadioPlaybackService` verdrahtet nur: `PlaybackPlayerFactory` baut ExoPlayer und
MediaSession-Player, `SleepTimerController` besitzt Frist, Persistenz,
Wiederherstellung, Anzeige-Ticks und Ausblendung, `NetworkAvailabilityMonitor`
meldet Netzverlust und `PlaybackCommands` hält Aktion und Bundle-Schlüssel des
Timerbefehls für Dienst und `PlaybackServiceController` gemeinsam. Das Entfernen
der App aus den letzten Apps beendet den Dienst nur ohne Wiedergabewunsch;
Verbinden, Nachpuffern und Neuversuch laufen weiter.

Navigation und Sperrregeln stehen typisiert in `RadioPage` und `RadioPageAccess`
(`core:model`); `MainActivity` hält nur die gewählte Seite, `PlayerEntry` bildet
das App-Gerüst, `PlayerDeck.kt` den kompakten Player. Die saisonale Gestaltung
(`appearanceSettings/current`) liefert `FirebaseSeasonalAppearanceRepository` in
`data:station` mit Cache und Listener-Neuversuch; die Verdrahtung liegt in
`SeasonalAppearanceWiring`. Ein Senderstatus gilt bis zum früheren Ende aus
45-Sekunden-Frische und Studio-Lease (`validUntil`); danach gibt der
`WishStatusTracker` ihn frei.

Die Wear-App ist im Manifest als nicht eigenständig gekennzeichnet. Sie
synchronisiert Titel, Wiedergabe und den zuletzt am Handy abgesendeten Wunsch
über `/player/state` und `/wish/active`; `/player/toggle` steuert den Handyplayer.
Keine Wunscheingabe und kein eigener Media3-Stream auf der Uhr. Ohne bestätigte
Handyverbindung sind Befehle gesperrt. Verbindungsabgleich und Wiederverbindung
verwenden den bestehenden Data-Layer-Vertrag. Pfade, Schlüssel und die ausdrückliche
Zustandskodierung stehen an einer Stelle in `WearDataContract` (`core:model`) und
sind durch einen JVM-Rundlauftest gegen das bisherige Drahtformat gesichert. Ein
Uhrbefehl erhält auf dem Handy einen eigenen MediaController auf dem Main-Looper,
der nach der Ausführung freigegeben wird. Die Hauptseite zeigt das vollständige
Vinyl über Titel und Interpret in der sicheren Kreismitte. Horizontales Wischen
öffnet eigene Seiten für Status, Programm und gegebenenfalls den eigenen Wunsch;
die goldenen Punkte zeigen die aktuelle Seite. Lange Titel laufen innerhalb ihrer
Textfläche. Große Schrift darf weder Motiv noch Beschriftungen abschneiden;
ausführliche Informationen dürfen innerhalb ihrer sicheren Fläche scrollen.
Die nativen Tests prüfen vollständige Motivgrenzen, Textlayout-Überläufe und die
Beschriftungsecken innerhalb der Kreisfläche. Ambient zeigt einen schwarzen, stark reduzierten
Zustand. Physische Kopplung und Bluetooth bleiben eigenständige Nachweise.

## HTTPS-Relay als konfigurierter Rückfallweg

Der bestehende `HttpsWishRelayApi` bleibt optional, ohne eine neue Gegenstelle
zu erfinden. `wishRelay.baseUrl` muss HTTPS sein. Der aktuelle Radio-Betrieb nutzt
die vorhandenen Firebase-Callables und den signierten Knuddels-Statuskanal gemäß
[Firebase-Vertrag](FIREBASE-ANDROID-EINRICHTUNG.md); keine WebHook-Registrierung.

- `GET /v1/status`: Öffnung, OnAir/Moderation/Thema, optionale geprüfte Tickerdaten,
  `updatedAt` und `serverTime` als Unix-Millisekunden.
- `POST /v1/wishes`: `submissionId`, `text`, optional `displayName`; Annahme mit
  `accepted:true`, geschlossene Box/ungültige Eingabe/Drosselung bleiben typisierte
  Fehler. Wiederholung verwendet dieselbe Kennung; Entwurf bleibt bei Fehlern erhalten.
- `GET /v1/wishes/{submissionId}`: `pending`, `received`, `queued`, `preparing`,
  `playing`, `done`, `discarded`, dazu eine positive Position oder `null`.

Wunschtexte sind ein Absatz mit maximal 300 Zeichen und ohne Links einschließlich
versteckter Domain-/IP-Varianten. Ein Anzeigename bleibt freiwillig und unbestätigt.
Firebase-Rate-Limits und serverseitige Autorisierung bleiben maßgeblich. Die UI
zeigt erst bestätigte Annahme und bestätigte Positionen; lokale Tests erzeugen
keine echten Wünsche.

## Titelhistorie

Die öffentliche SPCast-Quelle liefert Unixsekunden und `metadata.song`; die
Historie trennt `Interpret - Titel` am ersten vollständigen Trennzeichen.
Weitere Bindestriche bleiben erhalten; eine zuverlässige historische DJ-Zuordnung
wird nicht erfunden. Ungültige Einträge und bekannte Senderkennungen werden
verworfen, identische Meldungen dedupliziert. Die zehn neuesten Meldungen werden
im sichtbaren Bereich alle 15 Sekunden abgeglichen, bei Fehlern bleiben
bestätigte Daten erhalten. Es gibt kein eigenes 24-Stunden-Archiv.

Die Anzeige beginnt mit fünf Zeilen und kann auf zehn erweitert werden.
Einleitung, Listenüberschrift, Tabellenkopf und Zeilen gehören zum gemeinsamen
Scrollbereich unter dem festen Player und über der Navigation. Berliner Uhrzeit
wird als `HH:mm` angezeigt; Uhrzeit bleibt schmal, Titel und Interpret teilen
die übrige Breite. Alte Nachweise mit 25 Zeilen, Sekundenanzeige oder separat
fixierten Tabellenköpfen sind durch diesen aktuellen Vertrag ersetzt.

## Marke und Gestaltung

Das unveränderte Original aus dem Referenzprojekt bleibt unter
`project/assets/logos/mischwerk-logo.png`. Launcher verwenden das freigestellte
Emblem mit 66-%-Sicherheitszone und separatem Hintergrund `#050506`; die
MediaSession nutzt die unveränderte 512er-Ableitung. Outfit und Fraunces werden
mit ihren OFL-Lizenzen lokal in Android eingebunden. Rajdhani gehört zum
Web-Lauftext und wird nicht mehr in Android kopiert. Herkunft, Beleuchtungs-
Ableitung der Bühne und Ressourcenauflösung: [ASSETS.md](../assets/ASSETS.md).

Der kompakte native Vinylplayer ordnet Play/Stopp links, Titel–Interpret als
antippbaren Outfit-Lauftext mittig und den Timer rechts an. Das Chevron steht
auf der gemeinsamen Mittelachse. Der Informationsdialog zeigt ausschließlich
Titel, Interpret, Sendung und Moderation mit goldenen Feldnamen und hellen,
größeren Werten. Kein sichtbarer App-Lautstärkeregler; Startpegel 100 Prozent,
Gerätelautstärke und Timer-Ausblendung bleiben erhalten.

Bei bestätigtem AutoDJ steht im Informationsdialog „MischWerk am Pult“, auch
wenn Firebase keine aktuelle Studiomoderation meldet. Dafür verwendet die App
den getrennten Sendemodusabruf mit eigenem Empfangszeitpunkt und höchstens
45 Sekunden Gültigkeit. Fehler verwerfen den Nachweis; eine frische
Studiomoderation bleibt führend. Die Wunschboxfreigabe bleibt unabhängig.
Die synthetische [AutoDJ-Dialogaufnahme](screenshots/android/android-refined-autodj.png)
wird über `captureStoreScreenshots` mit `PlayerRefinementTest` erzeugt.

Canvas ist `#000000`, Karte `#141414`, Text `#F5F5F2`, Gold `#E6C77B`.
Der Smartphone-Glow folgt dem bestätigten 42-Sekunden-RGB-Zyklus einschließlich
farbiger Kante und innerem Lichtschein. Wear bleibt beim gedämpften
48-Sekunden-Verlauf. Ohne tatsächliche Wiedergabe erlischt der Glow sofort;
reduzierte Bewegung und Energiesparen verwenden die statische eisblaue Variante.
Geometrie und Schatten werden wiederverwendet; wechselnde Farben erzeugen
keinen wachsenden Bitmap-Cache.

Die Gestaltung geht auf das von YvesBerlin1990 entwickelte MischWerk zurück:
Grundabgleich `e7dc90c` / 0.1.208, späterer Playerabgleich `67849bf` / 0.1.324.
Das Halo-Original belegt die Herkunft; die [aktuelle Halo-Gestaltung](../../../mischwerk/project/userapp/app/www/css/radio/halo.css)
liegt im MischWerk-Bereich. Spätere bestätigte Nutzerentscheidungen sind in der lokalen
Regeldatei erhalten. Kein fremdes Repository wird durch diese Pflege verändert.
Die Sternkontur stammt aus Lucide; der unveränderte Lizenztext unter
`project/assets/licenses/LICENSE-Lucide.txt` bleibt in den APKs enthalten.
Eine eigene Projektlizenz ist weiterhin nicht festgelegt.

Die helle Bühne stammt aus derselben führenden PNG für Homepage, Startszene und
Android-Startseite. Lange Texte dürfen vollständig wachsen; kurze Texte erhalten
einen ausgeglichenen freien Bereich. Desktop-Homepage verwendet getrennte
Text-/Bildspalten. Einzelheiten: [Layout](HOMEPAGE-LAYOUT.md) und
[Android-Inhalte](ANDROID-INHALTSABGLEICH.md).

## Offene Nachweise

Lokale Unit-, Integrations-, Paket- und Emulatorprüfungen sind von GitHub-
Ausführung, Veröffentlichung und physischer Zielabnahme getrennt. Die Prüfwege
stehen in [ENTWICKLUNG.md](ENTWICKLUNG.md).
Noch gesondert erforderlich sind die physische Online-Abnahme des Release-
Builds mit App Check, gekoppelte Uhr, Bluetooth/Headset und hörbare Ausgabe.
Das native Vorrücken eines echten Knuddels-Wunsches bei Entfernung seines
Vorgängers bleibt ein fachlicher Gegenstellennachweis. Eigene Anzeigenamen
sind freiwillige, unbestätigte Texteingaben, keine verifizierte Identität.
Für diese Nachweise werden weder echte Wünsche noch produktive Änderungen
als beiläufiger Repo-Test ausgelöst.
