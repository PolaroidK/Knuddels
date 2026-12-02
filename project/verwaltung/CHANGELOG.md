# Änderungen

Der Text des aktuellen Releases steht in den [Release-Hinweisen](project/docs/RELEASE_NOTES.md).

## Noch nicht veröffentlicht

- Bereichseigene `.gitattributes` entfernt und `.gitignore` auf bereichseigene Ergänzungen verkürzt; die Prüfskripte enthalten keine Stammprüfungen der `agent-rules.json` und `AGENTS.md` mehr, diese übernimmt die zentrale Stammprüfung.
- Der Hinweis bei vorhandener Client-Buildkopie verlangt nur noch das Löschen von `build/verwaltung/config`; ein Papierkorb ist nicht erforderlich.

## Version 1.1 – 28. November 2026 – Feinere Rechtevergabe

- Gestaltung und Chartauswertung sind getrennt von Sendeplan, Seitentexten und Chartfreigabe auswählbar.
- Bestehende Freigaben bleiben bei der Umstellung erhalten; ältere Verwaltungsprogramme überschreiben die neuen Rechte nicht.

## Version 1.0 – 18. November 2026 – Aktualisierung

- Alle acht Fachfreigaben und den Arbeitszugang auch für Alex anzeigen; feste Inhaberbefugnisse bleiben gegen Änderungen gesperrt.
- Ramp im sichtbaren Namen der bestehenden Musikdatenfreigabe nennen.
- Inhaberanzeige, gesperrte Bedienung, separates Namensspeichern und Rückwechsel zu bearbeitbaren Fremdkonten mit synthetischen WPF-Prüfungen absichern.
- GitHub-Download und persönlicher Releases-Installer auf denselben lokal geprüften und installierten Stand abgeglichen; dieser Veröffentlichungsabgleich erfolgt auf ausdrücklichen Auftrag ohne neue CI-Läufe.

## Version 1.0 – 16. November 2026

- Eigenständige WPF-Verwaltung für das bestehende serverseitig gebundene Inhaberkonto; keine dauerhaft gespeicherte Sitzung.
- Konten, private Namen, acht unabhängige Fachrechte und Änderungsverlauf aus den bestehenden geschützten Verträgen.
- Drei getrennte Musikrechte für neue Titel, gemeinsame Titel-/Tag-/Ramp-Daten und Audiofassungen; Empfang als Grundfähigkeit aktiver Arbeitskonten.
- DJ-Serverzugänge und Knuddels-Nicks verwalten, neue Konten ohne ungefragte Zusatzrechte anlegen.
- Eigene Titelleiste, Bahnschrift, MischWerk-Farbgestaltung, kompakte Anmeldung und erreichbare Speicheraktionen; Beschreibungen als Tooltip.
- Kontenstand wiederverwenden, erste Detaildaten parallel vorladen und identische laufende Abrufe teilen. Schreibvorgänge bleiben serverseitig geschützt und erkennen Revisionskonflikte.
- Fester benutzerbezogener Installer mit Laufzeit, Lizenzbeigaben, Startmenü, optionaler Desktopverknüpfung und Deinstallation. Aktualisierungen erhalten die Konfiguration.
- Reproduzierbarer lokaler und CI-Paketweg mit Lockdateien, eigenem NuGet-Cache und geprüften Lizenzpfaden. Fertige persönliche Auslieferung ausschließlich im Releases-Produktordner.

### Release-Hinweise zu 1.0

MischWerk Verwaltung 1.0 für Windows x64. Version 1.0 ist ein historischer Stand; der aktuelle Installer gehört zu Version 1.1.

Die Rechtevergabe unterscheidet die einzelnen Webseiten, Entwürfe und Freigaben, Teamprofile, Sendeplan, Designs und Charts. Teammitglieder können ihrem Profil und Moderationsnick zugeordnet werden. Bestehende Freigaben bleiben erhalten. Die Rechte der Kontoinhaberschaft sind sichtbar und geschützt.

Der Installer enthält die .NET-Laufzeit, Lizenzbeigaben und die Firebase-Clientverbindung. Aktualisierungen erhalten die persönliche Konfiguration. Der Installer ist nicht digital signiert. Voraussetzung sind Windows x64 ab Windows 10 Build 19045, Internet und das berechtigte MischWerk-Inhaberkonto. Passwörter und Sitzungen sind nicht enthalten.
