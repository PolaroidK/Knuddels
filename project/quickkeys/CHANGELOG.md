# Änderungen

## Noch nicht veröffentlicht

- Die Startdatei in der Bereichswurzel ist entfernt; der Quellstart steht als Befehl `dotnet run --project project/KnuddelsHotkeys.csproj` in `project/docs/ENTWICKLUNG.md`.
- Die `.gitignore` des Bereichs enthält nur noch die persönlichen Textbausteine; vom Stamm abgedeckte und überholte Einträge (Python-Caches, `app.ico`, `*.manifest`) sind entfernt.
- Entwicklungswerkzeuge und Tests löschen eigene Zwischenstände, Prüfordner und ersetzte Installer direkt über `Remove-QuickKeysPath` statt über den Windows-Papierkorb; Pfadgrenzen und Verknüpfungsschutz bleiben erhalten.

## Version 1.0 – 30. November 2026 – Umzug in das gemeinsame Knuddels-Repository

- Knuddels QuickKeys liegt jetzt als Bereich `project/quickkeys` im privaten
  Repository `PolaroidK/Knuddels`; Produktversion, Installer-Identität und
  persönliche Konfiguration bleiben unverändert bei 1.0.
- Temporäre SDK-, Test- und Paketierungsausgaben liegen im Repository-Stamm
  unter `build/quickkeys/`; die Skripte lösen ihre Pfade relativ zur eigenen
  Lage auf.
- Versionstag `quickkeys/v1.0`, Release-Titel „Knuddels QuickKeys 1.0“ und
  Workflow `quickkeys-windows.yml`; die Artefaktbereinigung ist zentral im
  Repository gelöst.
- Die Strukturprüfung prüft die Bereichswurzel und die Linkziele von
  `UEBERBLICK.md` statt der gemeinsamen Stammdateien.

## Version 1.0 – 19. November 2026 – Makrotaste

- Eigene Makrotaste für kopierte `/macro …`-Befehle integriert:
  Standard Alt+Einfg, frei wählbarer Hotkey, separates Tipp-Tempo und eigener Reiter.
- Einzeilige Unicode-Ausgabe ohne Strg+V, automatische Textänderung oder Enter.
  Escape, erkannter Fokus-/Fensterwechsel, Pause und Beenden brechen ab.
- Helfer-Belegung kompatibel in Sicherung und Import aufgenommen; vorhandene
  Belegungen bleiben bei Konflikten erhalten. Kopierte Texte werden nicht gespeichert.
- Fehler bei unvollständiger nativer Tastatureingabe werden gemeldet.
- Gemeinsamen Ablauf mit BrowserScripts in der Oberfläche und den Anleitungen
  kenntlich gemacht; die normale Textbausteinfunktion bleibt unabhängig.

## Version 1.0 – 15. November 2026 – Starter-Release

- Bestehenden C#/WPF-Funktionsstand mit globalen QuickKeys, Textbausteinen,
  Merkhilfe, Teamleiter-Menü, Tray, Sicherungen, Unicode-Ausgabe und
  Fokuswechselschutz als einheitlichen Starter 1.0 zusammengeführt.

- Neues PNG-Logo in der bestehenden Indigo-/Blaupalette eingeführt und in
  Oberfläche, Fenstern, Merkhilfe, Teamleiter-Menü, Tray, Setup und Überblick
  konsistent eingebunden. Windows-Symbolgrößen werden aus derselben PNG erzeugt.

- Releaseablage über Windows Known Folders eingerichtet; dauerhafte dist-Kopie
  durch geprüfte atomare Bereitstellung ersetzt.
- Passive echte WPF-Aufnahme und Paket-Selbsttest ohne Eingaben, persönliche
  Konfiguration, Hotkeyregistrierung, UAC oder Windows-Aufgaben ergänzt.
- Fensterzuständigkeiten und aktive Windows-Sitzung getrennt; bestehende
  Sende-, Konfigurations-, Autostart- und Instanzverträge erhalten.
- CI-Artefakte auf einen Tag begrenzt und automatische Bereinigung ergänzt.

- Persönliche Konfiguration und Windows-Upgrade-Identitäten erhalten.
  Ausschließlich KnuddelsQuickKeys-Setup.exe ausliefern; erforderliche
  Laufzeit-Lizenztexte bleiben im installierten Programm.

Die frühere Python-Implementierung ist vollständig ersetzt. Ihre überholten
Build- und Bedienungsanweisungen werden nicht parallel gepflegt; aktuelle
Anweisungen stehen in UEBERBLICK.md und project/docs/BEDIENUNG.md. Die bestehende
Konfigurationskompatibilität bleibt im C#-Code und seinen Regressionstests erhalten.
