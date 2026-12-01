# Homepage, Hosting und Relay

Die Homepage läuft unter `https://radio-mischwerk.de/` als reine Firebase-Hosting-
Bereitstellung aus `public/`. Weihnachtsoptik, Rechteaufteilung und Gestaltung
sind im [Firebase-Vertrag](../../docs/GEMEINSAMES-FIREBASE.md) und in
[HOMEPAGE-LAYOUT.md](../../docs/HOMEPAGE-LAYOUT.md) beschrieben; die Kompatibilität
der Verwaltung steht in
[INTEGRATION.md](../../../../verwaltung/project/docs/INTEGRATION.md). Welche
Version tatsächlich live ist, belegt ausschließlich die Live-Prüfung nach einer
beauftragten Bereitstellung, nicht dieses Dokument.

## Quellen und technische Ziele

`www.radio-mischwerk.de` ist in Firebase Hosting als Weiterleitung auf die
Hauptdomain eingerichtet. Die bisherige Adresse `radio-mischwerk.web.app`
leitet beim Öffnen der Homepage über das frühe `canonical-domain.js` im Browser
auf die Hauptdomain weiter; Pfad, Suchparameter und Seitenreiter bleiben erhalten.
Dies ist eine JavaScript-Weiterleitung im Homepage-Einstieg, kein globaler
HTTP-Redirect. API-Rewrites, Firebase-Anmeldehandler und andere technische Dateien
werden nicht umgeleitet. Bereits geöffnete alte Seiten wechseln beim nächsten
Neuladen. Lokale Vorschauen behalten ihre eigene Adresse.

Der bestehende App-Check-Schlüssel und Firebase Authentication sind für
`radio-mischwerk.de` freigegeben. Der Webclient erlaubt die neue Hauptdomain
und erhält die bisherige Hosting-Adresse im bestehenden Firebase-Vertrag.
`storage-cors.json` ergänzt ausschließlich lesende Bildabrufe von der neuen
Hauptdomain; Datenbank- und Storage-Regeln sowie Kontorechte bleiben unverändert.

- `project/firebase/hosting/templates/`: gepflegte HTML-Bereiche für Navigation,
  Player, Besucherseiten und Redaktion; `homepage.html` verbindet die Bereiche.
- `project/firebase/hosting/preview/`: führende Fachmodule und Stylesheets der
  lokalen Homepage-Vorschau. `index.html` wird aus den HTML-Vorlagen erzeugt.
- `project/firebase/hosting/public/`: bewusst vorbereitete Hosting-Ausgabe.
- `project/assets/`: gemeinsame führende Bild-/Schriftressourcen; Web-Asset-URLs
  und Android-Ressourcen werden nachvollziehbar aus diesen Quellen versorgt.
- `project/firebase/firebase.json`: Hostingkonfiguration und Rewrites.

Die Vorbereitung erhält die ausdrücklich benötigte, ignorierte
`public/knuddelsAccess.txt`; sie ist die einzige Datei in `public/`, die nicht aus
`preview/` erzeugt wird. `prepare:hosting` entfernt alle anderen nicht erzeugten
Dateien aus `public/`, `check:hosting` meldet sie als Fehler. Private lokale
Firebase-Freigaben gehören nicht in die öffentliche Ausgabe. Normale
Vorschauprüfungen kopieren oder veröffentlichen keine Hosting-Dateien. Ohne
Vorbereitung wird eine Vorschauänderung nicht live.

Die Homepage erhält keine persönliche Ablage unter `Releases` (Nutzerentscheid
vom 16. November 2026). Maßgeblich sind die geprüfte Hosting-Ausgabe unter
`public/` und die produktive Firebase-Version; interne Nachweise liegen unter
`build/android-radio/`. Andere Produktauslieferungen sind davon nicht betroffen.

Nach einer Änderung an den HTML-Vorlagen im Repository-Stamm
`npm --prefix project/tools run prepare:homepage` ausführen. Der Aufruf erzeugt
ausschließlich den lokalen Einstieg unter `preview/`. `npm --prefix project/tools
run check` prüft die Bytegleichheit mit den Vorlagen und alle referenzierten
Einstiegskomponenten; auch die Hosting-Vorbereitung verlangt diesen Abgleich.
Es gibt weder zusätzliche Vorlagenabrufe noch nachträglichen DOM-Aufbau im Browser.

`homepage-entry.js` startet die Fachkomponenten genau einmal. `navigation.js`
verwaltet Seitenwechsel und den Zugang zur Wunschbox; `audio-player.js` besitzt
die einzige Audioinstanz und Lautstärkezustände. `ticker.js`,
`history-controller.js` und `station-context.js` verwalten ihre eigenen Anzeigen.
`radio-public-source.js` enthält die öffentlichen Status-/Historienabrufe, ohne
eigene Timer oder Darstellung. Sendeplanauswahl und bestätigter Wochenbestand
liegen in `schedule-controller.js`, DOM-Darstellung in `schedule-view.js`, reine
Kalender-/Zeitregeln in `schedule-calendar.js` und lokale Beispieldaten in
`schedule-preview.js`. `editor-panel.js` steuert Fokus, Konto-Panel und
Vorschaurollen; echte Authentisierung bleibt im vorhandenen Firebase-Modul.
`team-page.js` verbindet Teamstand (`team-store.js`), Ansicht (`team-view.js`) und
Profilpflege (`team-editor.js`); `listener-charts.js` verbindet Transport, Zustand,
Darstellung, Auswertung und Sichtbarkeit der Chartstürmer. Beide starten über
`homepage-entry.js` und haben beim Laden keine Nebenwirkungen. Ein erneutes Laden
des Teams wird über das Ereignis `radio:team-refresh` angestoßen.

Die bisherigen `radio:*`-Ereignisse sowie `radioScheduleEditorContext`,
`radioRefreshSchedule` und `radioWishboxOpen` bleiben die Adapter zu den
vorhandenen Fachmodulen. Der frühe Navigationscache liegt bewusst im synchron
geladenen `navigation-bootstrap.js`; `wishbox-file-status.js` erhält den
bisherigen eingeschränkten Statusweg beim direkten Öffnen über `file:`.

## Bereitstellung ausschließlich auf Auftrag

Mit Node.js 22, installierten Werkzeugabhängigkeiten und eigenem autorisiertem
Firebase-Zugang aus dem Repository-Stamm vorbereiten und prüfen:

```powershell
npm --prefix project/tools run prepare:hosting
npm --prefix project/tools run check:hosting
npm --prefix project/tools run check
npm --prefix project/tools run test:web
```

Die Browserprüfung benötigt Port 18765 exklusiv. Erst nach ausdrücklicher
Veröffentlichungsfreigabe aus `project/firebase/` ausführen:

```powershell
../tools/node_modules/.bin/firebase.cmd deploy --only hosting --project radio-mischwerk --non-interactive
```

Das ist ausschließlich Hosting; es stellt keine Functions oder Datenbankregeln
bereit und initialisiert keine redaktionellen Inhalte. Anschließend sind die
tatsächlich veröffentlichte Version, Assetbytes, Endpunkte und Browseransichten
zu prüfen. Eine lokal bestandene Prüfung ist kein Deploymentnachweis.

## Bestehende Datenwege

Hosting leitet `/api/publishKnuddelsState` an die Codebase `knuddels-relay` und
Function `publishKnuddelsState` in `europe-west3` weiter. Die vorhandenen Lese-
Rewrites `/api/station-state` und `/api/public-schedule?week=YYYY-MM-DD` bleiben
erhalten. Der führende aktuelle Vertrag steht in
[FIREBASE-ANDROID-EINRICHTUNG.md](../../docs/FIREBASE-ANDROID-EINRICHTUNG.md), seine synthetischen
Gegenstellenprüfungen unter `functions-publish/test/`.

Der Knuddels-Status-POST verwendet unverändert den HMAC-signierten Body
`{payload, ts, nonce, sig}`; Inhalt und Antwort folgen dem
[Studiovertrag V2](../../docs/STUDIO-SENDUNGSVERTRAG.md). Es gibt keine WebHook-Voraussetzung und keinen
zusätzlichen erfundenen Relay-Schlüssel. Direkte Firestore-Clientschreibrechte
bleiben gesperrt. Geteilte Callables werden nicht durch eine Layoutpflege verändert.

Kontopflege, Sendeplan, Team, gemeinsame Texte und Bewertungen sind in
[Inhaltsvertrag](../../docs/HOMEPAGE-INHALTE.md),
[Teamvertrag](../../docs/HOMEPAGE-TEAM.md) und
[Chartsvertrag](../../docs/HOMEPAGE-CHARTS.md) beschrieben. Echter Login und
Schreibzugriffe werden von isolierten synthetischen Prüfungen unterschieden.

## Rücknahme und Nachweise

Jeder Lauf von `prepare:hosting` sichert den vorherigen Inhalt von `public/` getrennt
unter `build/android-radio/homepage-hosting-deployment/<Zeitstempel>/public-before/`
und legt dort `prepared.json` mit den Prüfsummen der vorbereiteten Dateien ab.
Ein späterer Lauf überschreibt keine ältere Sicherung. HTML, JavaScript und CSS
werden vor erneuter Verwendung mit dem Server abgeglichen (`Cache-Control: no-cache`);
Homepage-Einstieg, Stationsmodul und Layout-Stylesheet tragen zusätzlich
Inhaltskennungen in ihren URLs, die die Vorbereitung mit normalisierten
Zeilenenden prüft. Bereits geöffnete Seiten benötigen einmaliges Neuladen.

Eine Rücknahme ist ein eigenes Deployment und benötigt den passenden Auftrag:
entweder die vorherige Version in Firebase Hosting wiederherstellen oder den
gesicherten beziehungsweise einen älteren geprüften Commit erneut bereitstellen.
Backend-/Datenänderungen lassen sich nicht durch einen Hosting-Rollback zurücknehmen.
Lokale Gesamtprüfungen: [Entwicklung und Release](../../docs/ENTWICKLUNG.md).
