# Hörerkennungen und Bereinigung

## Anmeldung erst bei einer eigenen Aktion

Android und Homepage benötigen beim Start, Radiohören und Lesen öffentlicher
Seitentexte, Teamdaten, Sendepläne, Senderzustände und Songlisten kein Gastkonto.
Öffentliche Callables behalten App Check. Die bekannten öffentlichen Dokumente
`station/current` und `listenerChartSettings/homepage` erlauben nur Einzelabrufe;
Sammlungslisten, andere Dokumente und Schreibzugriffe bleiben gesperrt.

Erst ein Musikwunsch oder eine eigene Sternebewertung benötigt Firebase Auth.
`submitWish` und `submitSongRating` bleiben authentifiziert und App-Check-geschützt.
Eigene Wunschbelege und eigene Sterne bleiben ausschließlich der jeweiligen
Kennung zugeordnet. Ohne Anmeldung enthält die öffentliche Songliste nur
`stars: 0`; sie liest keine fremden Stimmen. Verwaltung und Monatsauswertungen
behalten ihre getrennten zentralen Berechtigungen.

Firebase speichert die Sitzung im Browser beziehungsweise im App-Speicher.
Neuladen und ein Prozessneustart verwenden sie wieder. Web wartet auf den
abgeschlossenen Wiederherstellungszustand und bündelt gleichzeitige Anmeldungen;
verfügbare Browser-Sperren schützen zusätzlich parallele Tabs. Android verdrahtet
Wunschbox und Bewertungen mit derselben `FirebaseRadioSession`.

Vor einer eigenen Aktion wird eine vorhandene Gastanmeldung geprüft. Eine
serverseitig entfernte Gastkennung darf durch genau eine neue ersetzt werden;
ein Netzfehler entfernt keine Sitzung. E-Mail-Konten werden dabei niemals durch
Gäste ersetzt. Bei gelöschtem Browser-/App-Speicher, Neuinstallation, anderem
Browser, Privatmodus oder anderem Gerät entsteht bei der nächsten eigenen Aktion
eine neue Kennung. Eine geräteübergreifende anonyme Identität wird nicht behauptet.

## Serverseitige Aufbewahrung

`cleanUnusedListenerAccounts` ist ein privater täglicher Scheduler-Auftrag um
03:20 Uhr in `Europe/Berlin`. Es gibt keinen öffentlichen Lösch-Callable und
keine Löschrechte für Besucher. Die normale Frist beträgt 30 Tage seit der
letzten Anmeldung oder Token-Erneuerung, mindestens aber seit der Kontoanlage.

Gelöscht werden ausschließlich reine, ungesperrte Gastkonten ohne Anbieter,
E-Mail, Telefonnummer, zusätzliche Claims, Mandanten- oder Mehrfaktorzuordnung.
Vor jedem Löschen werden die Auth-Daten und die Datenzuordnungen erneut geprüft.
Folgende Daten schützen eine Kennung:

- Konto- und Musikberechtigungen oder eine DJ-Nick-Zuordnung;
- ein eigenes Profildokument oder ein beliebiger eigener Unterordner;
- Wunschbesitz oder eine noch ausstehende Zustellung;
- eine private Bewertungsquittung in einem beliebigen gespeicherten Monat.

Auch zurückgenommene Stimmen behalten ihre Quittung zum Schutz wiederholter
Aufträge. Songaggregate, Stimmen und Monatsauswertungen werden durch die
Kontenbereinigung nicht verändert. E-Mail-Konten, interne Verwaltungsnamen,
Passwörter und DJ-Zugänge werden nicht bereinigt.

Abgeschlossene eigene Wünsche (`done`/`discarded`) dürfen nach ihrer bestehenden
`expiresAt`-Frist entfernt werden. Status und passende Besitzerzuordnung werden
dafür gemeinsam in einer Transaktion geprüft; aktive Wünsche, abweichende Besitzer
und ausstehende Zustellungen bleiben erhalten. Ein Lauf entfernt höchstens
300 abgelaufene Wunschzuordnungen. Ein Auth-Konto wird nicht pauschal samt
Unterordnern rekursiv gelöscht. Nur alte, bekannte Rate-Limit-Belege eines tatsächlich
entfernten Gastkontos werden zusätzlich bereinigt.

Die interne Routine bietet einen schreibfreien Probelauf. Ein Fehler beim Lesen
ist kein Nachweis eines leeren Kontos und bricht den Lauf ab. Logs enthalten
ausschließlich Zähler, keine E-Mail-Adressen, Kennungen, Wunschtexte oder Tokens.
Eine Umstellung auf Identity Platform oder deren altersbasierte automatische
Kontolöschung ist hierfür nicht erforderlich.

Für die gezielte Ablaufabfrage ist `wishStatuses.expiresAt` auf Sammlungsebene aufsteigend indiziert. Die vorhandenen TTL-Regeln für Wunschstatus und Besitzer bleiben aktiviert; ihre Bereinigung kann asynchron erfolgen.

## Bestand und Prüfung

Die Bestandsaufnahme vom 13. November 2026 fand im gemeinsamen Projekt
125 Auth-Konten: zwei E-Mail-Konten und 123 Gäste. Die Firestore-Sammlung `users`
enthielt zwei echte Konto-Profile und zwei zusätzliche Wunschstatus-Bereiche,
keine doppelt übernommenen E-Mail-Profile. Eine Auth-Kennung
erzeugt nicht automatisch ein Firestore-Profil.

Für die ausdrücklich beauftragte einmalige Altbestandsbereinigung gilt eine
engere Kandidatenauswahl: seit mindestens 24 Stunden ungenutzte, nachweislich
datenlose Gäste. Aktuelle Sitzungen, alle Profile und Bewertungs-/Wunschbelege
bleiben erhalten. Die laufende Automatik verwendet anschließend 30 Tage. Am 13. November wurden
97 solcher leeren Altkonten entfernt; danach bestanden zwei unveränderte
E-Mail-Konten und 26 geschützte beziehungsweise neuer genutzte Gastkonten.
Alle vorhandenen Chartstimmen und Quittungen blieben unverändert.

Die Prüfwege ab Repository-Stamm:

```powershell
npm --prefix project/tools run test:listener-session
npm --prefix project/firebase/functions test
npm --prefix project/firebase/functions-read test
npm --prefix project/tools run test:rules
.\project\gradlew.bat -p project '-Pfirebase.emulatorNetwork=true' :android:assembleDebug :android:assembleDebugAndroidTest
node project/tools/test-listener-charts-firebase.cjs
node project/tools/test-listener-native.cjs
```

Die native Prüfung benötigt Node.js 22, JDK 21, die Debug- und Test-APK sowie das
vorhandene AVD `Pixel_9_Pro_XL`. Sie verwendet ausschließlich Demo-Emulatoren,
synthetische Konten und eine eigene unsichtbare Android-Instanz auf Port 5586.
Sie prüft Kontoanzahlen im Browser, persistente eigene Sterne, echte kontrollierte
Auth-/Firestore-Bereinigung und drei getrennte Android-Prozesse einschließlich
Wiederherstellung und einer extern entfernten synthetischen Gastsitzung.

Für die persönliche Debug-APK anschließend erneut ohne Emulatorfreigabe bauen:

```powershell
.\project\gradlew.bat -p project '-PwishRelay.useFirebaseInDebug=true' '-PpublicRadio.usePreviewData=false' :android:assembleDebug
```

Diese Fassung verwendet die vorhandene lokale Radio-Konfiguration und die echten
Wunsch- und Inhaltsdienste. Sie ist keine signierte Release-APK. Die persönliche
Android-Installation wurde anschließend ohne Deinstallation aktualisiert und
gestartet. Die installierten APK-Bytes stimmen mit dem geprüften Paket überein;
der produktive Kontenbestand blieb auch beim echten App-Start bei 28.
GitHub-Auslieferung und signierter Release bleiben getrennte Schritte. Nachgewiesen sind 125 Backend-/
Web-Sitzungsprüfungen, 136 Regelprüfungen, 65 Android-Modulprüfungen und drei
echte Android-Prozessläufe. Im Web-Gesamtlauf und der gezielten Nachprüfung
bestanden 156 Fälle; 43 bereits gerätespezifisch ausgeschlossene Fälle blieben
ausgeschlossen. Produktive öffentliche Lesezugriffe mit bestehender App-Check-
Freigabe legten beim Besuch und Neuladen keine Konten an; der Bestand blieb bei 28.

Die neue private tägliche Function ist produktiv mit HTTP 200 ausgeführt worden. Nach der einmaligen Bereinigung wurden 28 Konten geprüft, ohne weitere Kandidaten oder Änderungen. Die Ablaufindexierung ist bereit und die bisherigen TTL-Regeln sind aktiv.
