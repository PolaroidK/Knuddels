# MischWerk Live Studio 1.2 – Kurzanleitung

## Installation

Der Installer MischWerk-Live-Studio-<Version>.msi installiert für alle Benutzer unter
C:\Program Files\Solvex\MischWerk Live Studio. Eine frühere Installation mit der Setup-EXE (bis Version 1.1 unter
C:\Program Files\MischWerk) entfernt er dabei still selbst. Das Programm heißt MischWerk Live Studio. Nur der
Installer benötigt Administratorrechte. Updates erfolgen über die neue MSI; persönliche Profile bleiben erhalten.
Deinstallation: Windows-Einstellungen > Apps > Installierte Apps > MischWerk Live Studio.

## Erste Sendung

1. Mit dem bereitgestellten Firebase-Konto anmelden. Dafür wird Internet benötigt.
   Eine Konto-Neuanlage ist in der App nicht vorgesehen; Passwort-Zurücksetzen ist möglich.
2. Sendereinstellungen öffnen. Öffentliche SPCast-Servergrunddaten sind vorbelegt.
3. Den zentral zugeordneten Sendezugang prüfen; Benutzername und Passwort bei Bedarf speichern.
   Host, Port, TLS, Moderator-ID und Mountpoint pflegt die Kontoinhaberschaft in MischWerk Verwaltung.
   Zusätzliche eigene Serverprofile bleiben möglich, führen aber keine öffentliche MischWerk-Sendung.
4. Musikordner und optional einen getrennten Jingle-Ordner auswählen.
5. Titel zur Warteschlange hinzufügen; Deck A und B erlauben lokale Wiedergabe.
6. Sendung vorbereiten: Optional Intro und Outro wählen und die Vorbereitung übernehmen.
   Das Sendethema wird über den Stift direkt in der Sendethema-Card bearbeitet
   (optional, höchstens 80 Zeichen). Speichern übernimmt den Text lokal; während
   einer aktiven Sendung wird die öffentliche Änderung erst nach Bestätigung angezeigt.
   OFFLINE/ON AIR steht ausschließlich oben in der Kopfzeile.
7. Vorbereitung übernehmen und Sendung starten. Beim eingebauten SPCast-Profil wird bis zum AutoDJ-Titelende gewartet. Der Countdown zeigt die Restzeit; danach verbindet das Studio automatisch und spielt das gewählte Intro. Ein weiterer Klick ist nicht nötig. Sendestart abbrechen verwirft den vorgemerkten Start. Zusätzliche Serverprofile verbinden unmittelbar; die DJ-Übergabe bleibt ein eigener Ablauf.
   Der Encoder wird auch beim ersten Start vor dem Countdown vorbereitet. Dauert die Vorbereitung zu lange, wird automatisch der inzwischen laufende Titel neu abgewartet. AutoDJ-Crossfading und Streamerzeiten dafür zunächst unverändert lassen.
   Bei kurzen Statusfehlern erscheint ein automatischer Statusabgleich. Das Studio fragt bis zu 20 Sekunden erneut ab und setzt den Start bei gültigen Daten selbstständig fort. Ein dauerhaft nicht erreichbarer oder veralteter AutoDJ-Status wird als Fehler angezeigt; der Start bleibt jederzeit abbrechbar.
8. Sendung beenden spielt das Outro aus; Sofort beenden trennt unmittelbar.
   Eine leere Warteschlange beendet die Sendung nicht.

## DJ-Übergabe, Konto und Hilfe

DJ übergeben öffnet während der Sendung sofort eine kompakte Auswahl. Während
die Liste lädt, kannst du jederzeit abbrechen. Liste aktualisieren fragt erneut
ab; nach einem Fehler heißt die Schaltfläche Erneut laden. Dein eigenes Konto
erscheint nicht. Die Oberfläche verwendet Bahnschrift mit lokalen Ersatzschriften.

Mixpilot übernimmt beim Sendestart automatisch. Mikrofon und Musikabsenkung
werden in den Mikrofoneinstellungen eingerichtet. Die lokale Abhöre verändert
den Sendepegel nicht. Die Firebase-Anmeldung ist für die Nutzung erforderlich.
Beim Start wird das Kontoprofil aus Firebase geladen; beim Abmelden wird es gesichert.
Die Initialen im Kopfbereich öffnen das Kontomenü mit Kontoeinstellungen und Abmelden.
Dort lassen sich Name und Kontoprofil ändern sowie das Passwort zurücksetzen.
Nach dem Abmelden kann sich ein anderer DJ anmelden. Lokale Sendezugänge und
Warteschlangen bleiben nach Konto getrennt erhalten; Musikordner sind auf diesem PC nutzbar.
Während einer Sendung warnt die Abmeldung vor dem sofortigen Trennen.
Für einen regulären Abschluss mit Outro weiterhin „Sendung beenden“ verwenden.
Der persönliche SPCast-Zugang liegt geschützt in Firebase. Lokale Passwörter werden über Windows geschützt.
Während Anmeldung und vollständigem Profilabruf bleibt die Toolansicht verborgen.
Bei einem Fehler ist die Wiederholung direkt im Anmeldebereich möglich.
Das Fragezeichen in der Kopfzeile öffnet Hilfe und interaktive Führung.

## Musikwünsche

Oben in derselben Card sitzt der Wunschbox-Schalter im Stil der Crossfade-Steuerung,
durch eine Linie von der Liste getrennt. Schon vor der Sendung wählst du dort,
ob du mit oder ohne Wunschbox startest. Die Auswahl bleibt im eigenen Profil gespeichert
und gilt ab der ersten öffentlichen Freigabe. Während deiner bestätigten Sendung lässt
sich die Annahme jederzeit ändern. Vorhandene Wünsche bleiben erhalten.
Rechts stehen oben alle offenen Wünsche in der bestätigten Firebase-Ankunftsreihenfolge.
Darunter stehen ergänzend Wünsche ohne Treffer in deiner Musikbibliothek.
Neue, entfernte oder geänderte Musik wird automatisch erneut abgeglichen.
Titel, Herkunft mit Wunschsteller sowie Status und Aktionen stehen getrennt untereinander.
Lange Angaben umbrechen, damit du Quelle und Namen auch in der Vorbereitung lesen kannst.
Der Abgleich erkennt vertauschte Titel-/Interpretenreihenfolgen und übliche Schreibvarianten.
Bei Tippfehlern erscheint „Ähnliche Schreibweise gefunden“ statt eines falschen Fehlbestands.
Über „Aufnahme prüfen“ kannst du den passenden vorhandenen Titel auswählen und übernehmen.
Originaltexte und Musikmetadaten werden dabei nicht verändert.
Vorhandene Titel über „Übernehmen …“ wählen und am Ende der Musikwarteschlange ergänzen.
Bei bestätigter eigener Sendung heißt die Aktion „Annehmen & übernehmen“.
Die lokale Übernahme wartet auf den dauerhaften Firebase-Beleg und den gemeinsamen Stand.
Die drei regulären Aktionen heißen „Annehmen“, „Vorbereitung“ und „Gespielt“.
Passende Icons mit sichtbaren Beschriftungen stehen direkt beim Wunsch.
Ein angenommener Wunsch wird automatisch als „Vorbereitung“ geführt, sobald seine eindeutig
zugeordnete Aufnahme in der Warteschlange steht. Sobald sie aktiv auf Deck A oder B läuft,
meldet MischWerk „Gespielt“. Vorladen, Pause und bloßes Springen ans Ende zählen nicht.
Bei mehreren möglichen Aufnahmen ist zuerst deine ausdrückliche Auswahl erforderlich.
Die manuellen Aktionen bleiben erreichbar. Ein historisch laufender oder gelöschter Wunsch
wird nicht automatisch als gespielt eingeordnet. Frühere Auftragsbelege bleiben klärbar.
Der normale Listenabgleich erfolgt asynchron alle fünf Sekunden. Unveränderte Listen werden
nicht erneut vollständig geladen; langsame Anfragen überlappen sich nicht. Die 45 Sekunden
der öffentlichen Freigabe sind ausschließlich ein Ausfallschutz, keine normale Wartezeit.
Die zentrale Reihenfolge bleibt bestehen; zusätzliche Wunschsortierung gibt es nicht.
Die Kontoinhaberschaft ordnet den Knuddels-Nick dauerhaft dem DJ-Konto zu.
Nur der aktuell verantwortliche DJ erhält die private Wunschliste; vor einer Übergabe bleibt sie verborgen.
Knuddels, Homepage und Android liefern Hörerwünsche; die Regie erfolgt im Studio.
Erledigte Wünsche verschwinden nach der bestätigten Firebase-Aktion.
Fehlende Titelinformationen und Verbindungsfehler werden ausdrücklich angezeigt.
Voraussetzung ist ein angemeldetes Konto mit gespeichertem Moderatorenzugang.
Die gemeinsame interaktive Führung in der allgemeinen Hilfe erklärt auch die Musikwünsche.

## Öffentliche Sendung

Vor dem regulären Start wird die Sendung in Firebase reserviert. Erst bestätigter Audiofortschritt
öffnet die Wunschbox. Thema und Wunschbox lassen sich während der eigenen Sendung ändern.
Ein Firebase-Ausfall stoppt den laufenden Audiostream nicht. Ohne frischen Nachweis erlischt
die öffentliche Freigabe nach spätestens 45 Sekunden; Wunschannahme und DJ-/Themenanzeige schließen.
„Öffentlich neu reservieren“ fordert bei weiter laufendem Audio ausdrücklich eine neue Freigabe an.
Bei DJ-Übergabe bleibt die neue Verbindung bis zum bestätigten Verantwortungswechsel stumm.
Das neue Intro beginnt erst nach altem Outro, Trennung und Firebase-Bestätigung, genau einmal.
Die öffentliche Steuerung setzt die zentral aktivierte Studio-Sendungsführung voraus.
Ein alter Download oder eine bestehende persönliche Installation wird durch lokale Prüfungen
nicht automatisch aktualisiert; für das Programmupdate den aktuellen Installer verwenden.
Eine fehlende oder ältere Firebase-Schnittstelle wird als noch nicht verfügbare Steuerung
angezeigt. Offene Aufträge bleiben zur späteren Klärung gespeichert; es gibt keinen Rückfall
auf die alte Wunschregie.

## Studiooberfläche

Mikrofoneinstellungen liegen unter Einstellungen > Mikrofon. „Sprechen“ öffnet das
Mikrofon beim Gedrückthalten. „Jingles“ schaltet ausschließlich die lokale Abhöre
von Intro, Outro und Jingles stumm; ein roter Durchstrich kennzeichnet Stummschaltung.
Der Stream bleibt davon unabhängig. Titel aus der Warteschlange lassen sich auf
freie oder pausierte Decks ziehen; ein laufendes Deck ist vor Ersetzen geschützt.
Die Spaltengrenzen der Bibliothek und Warteschlange lassen sich mit der Maus ziehen.
Die Breiten werden pro Profil gespeichert; ein Doppelklick setzt sie zurück.
Ein Klick auf die Uhr öffnet Liveinfos mit Deutschlandwetter für acht Städte
(DWD ICON über Open-Meteo), Heute/Morgen und Nachrichten für Deutschland/Welt.
Nachrichten zeigen kurze Feedmeldungen und Quellenlinks, keine vollständigen Artikel.
Die Wetterkarte bleibt vollständig sichtbar; die gleich hohe Nachrichtenkarte scrollt intern.
Die gewählten Designfarben sowie Hell- und Dunkelmodus gelten auch für dieses Fenster.

## Fehlerberichte und Verantwortliche

Fehlerberichte: <https://github.com/PolaroidK/Knuddels/issues>
Das Repository ist privat. Keine Passwörter oder persönlichen Dateien melden.
Verantwortlich: PolaroidK. Projektlizenz: UNLICENSED, noch offen.
