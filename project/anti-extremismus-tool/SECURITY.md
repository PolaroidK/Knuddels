# Datenschutz und Sicherheitsgrenzen

Chattext und Ergebnisse werden ausschließlich im Arbeitsspeicher verarbeitet. AET sendet keine Inhalte an Modelle, Webdienste oder Telemetriesysteme und schreibt keine Chat-/Ergebnisprotokolle. Die Zwischenablage wird nur auf ausdrückliche Textbearbeitung verwendet. Eigene Regeln sind eine getrennte, lokale Wissensdatei.

Eigene reguläre Ausdrücke gelten als benutzerdefinierter Code im Sinne möglicher Laufzeitkosten: Syntax prüfen, Regex-Zeitlimits und eine Gesamtlaufzeitbegrenzung anwenden. Ungültige Daten und abgebrochene Prüfungen dürfen kein vollständiges Ergebnis vortäuschen.

Die neue Wissensdatei wird atomar ersetzt; vorher wird der geladene Dateistand verglichen. Das schützt vor erkannten zwischenzeitlichen Änderungen, ist aber keine allgemeine Sperre gegen beliebige externe Dateiprogramme. Eine vorhandene alte Datei bleibt bei der Übernahme erhalten. Die Deinstallation löscht eigenes Wissen nicht.

Der Standardinstaller benötigt eine bewusste UAC-Freigabe für Program Files und den optionalen Anmeldestart. Die Aufgabenplanung startet nur für die zugeordnete angemeldete Person und speichert kein Kennwort. AET selbst fordert keine Zugangsdaten an. F7 öffnet ausschließlich das eigene Fenster; die Anwendung liest keine fremden Fenster oder Browser aus.

Der Katalog ist ein projektbezogener Hinweisbestand. Er ersetzt keine Kontextprüfung, aktuelle Moderationsvorgabe oder rechtliche Prüfung. Es erfolgt keine automatische Sanktion. Fehler mit synthetischen Beispielen im privaten Issue-Tracker melden; keine privaten Chatverläufe oder lokalen Konfigurationsdateien veröffentlichen.
