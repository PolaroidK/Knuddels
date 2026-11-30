# Änderungsverlauf

## 1.0 – Umzug in das gemeinsame Knuddels-Repository – 2026-11-30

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

## 1.0 – Makrotaste – 2026-11-19

- Eigene Makrotaste für kopierte `/macro …`-Befehle integriert:
  Standard Alt+Einfg, frei wählbarer Hotkey, separates Tipp-Tempo und eigener Reiter.
- Einzeilige Unicode-Ausgabe ohne Strg+V, automatische Textänderung oder Enter.
  Escape, erkannter Fokus-/Fensterwechsel, Pause und Beenden brechen ab.
- Helfer-Belegung kompatibel in Sicherung und Import aufgenommen; vorhandene
  Belegungen bleiben bei Konflikten erhalten. Kopierte Texte werden nicht gespeichert.
- Fehler bei unvollständiger nativer Tastatureingabe werden gemeldet.
- Gemeinsamen Ablauf mit BrowserScripts in der Oberfläche und den Anleitungen
  kenntlich gemacht; die normale Textbausteinfunktion bleibt unabhängig.

## 1.0 – Starter-Release – 2026-11-15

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
Anweisungen stehen in UEBERBLICK.md und project/docs/VERWENDUNG.md. Die bestehende
Konfigurationskompatibilität bleibt im C#-Code und seinen Regressionstests erhalten.
