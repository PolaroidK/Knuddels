# Musik schneiden

„Musik schneiden“ ist ein lokaler MischWerk-Arbeitsbereich für alle angemeldeten Musikrollen. Analyse, Wellenform, Schnittmarken, Hörproben und MP3-Ausgabe sind direkt in die WPF-Anwendung eingebunden. Eine separate mp3-Cut-Installation ist nicht erforderlich.

## Bedienung

1. **Musik schneiden** in der linken Navigation öffnen. Unterstützte Dateien aus dem eingestellten Musikordner werden automatisch geladen. Weitere MP3, WAV, FLAC, M4A, OGG oder AAC per Drag-and-drop ablegen. Sie werden zuerst ohne Überschreiben in den festen Musikordner kopiert, von dort geladen und automatisch synchronisiert. Ordnerablage berücksichtigt Unterordner; wiederholte Ablage derselben Datei erzeugt keine zusätzliche Kopie.
2. **Liste analysieren** prüft alle Titel; **Auswahl analysieren** prüft die mit Strg oder Umschalt gewählten Titel. Ein Doppelklick analysiert einen Titel. **Sprachtext erkennen** ergänzt lokale Transkriptionen, **Empfindlicher prüfen** senkt die Erkennungsschwellen.
3. Einen Titel und einen vorgeschlagenen Randbereich auswählen. **Titel anhören**, **Wegfall anhören** und **Schnittprobe** ermöglichen die Hörprüfung. **Stopp** beendet die Wiedergabe.
4. Gewünschte Randschnitte anhaken. Automatische Vorschläge sind anfangs abgewählt. Eine eigene Marke lässt sich mit **Anfang**, **Ende** oder durch Ziehen vom linken beziehungsweise rechten Wellenformrand anlegen. Die innere Schnittkante lässt sich verschieben. Sekundenwerte mit **Übernehmen** bestätigen; **Entfernen** entfernt nur die Schnittmarke.
5. Die gewünschten Titel links auswählen und **Schnittfassungen speichern** wählen. Jeder ausgewählte Titel benötigt mindestens einen angehakten Randschnitt. Die MP3-Schnittfassungen werden direkt im eingestellten Musikordner gespeichert. Eine Zielordnerabfrage gibt es nicht; der Musikordner wird ausschließlich in den Einstellungen geändert.

**Gleichnamige Dateien werden im Zielordner ersetzt. Ist dieser zugleich der Quellordner, wird auch die Quelle ersetzt.** MischWerk erstellt und prüft die vollständige Schnittfassung vor dem Ersetzen. Nach dem Ersetzen der Quelle sind die alten Schnittmarken ungültig; weitere Schnitte benötigen eine neue Analyse. Bei Namenskollisionen zwischen mehreren geladenen Titeln wird der Export abgewiesen.

Die Ausgabe ist MP3 mit hoher variabler Bitrate und übernommenen Textmetadaten. Kurze Ein- und Ausblendungen entschärfen die neuen Dateiränder. **Aus Liste entfernen** entfernt ausschließlich Einträge aus der Arbeitsliste. **Abbrechen** beendet den laufenden Vorgang; bereits abgeschlossene Dateien bleiben erhalten.

Die Reiter **Anhören**, **Schnittmarken** und **Erkennung** bieten alle Bedienelemente ohne scrollende Arbeitsfläche. Die Schnittliste verwendet eine Seitenauswahl.

## Schutz des Mittelteils

Es werden ausschließlich Anfang und Ende beschnitten. Gesprochene Samples, Publikum und Geräusche im musikalischen Mittelteil werden nicht als eigenständige Schnitte angeboten. Auch manuelle Marken und der Export müssen diese Einschränkung einhalten.

Die vollständige Tonspur wird lokal mit YAMNet untersucht. Die dekodierten Samples liegen in einer temporären Datei und werden in begrenzten Fenstern gelesen. Der benötigte temporäre Datenträgerplatz beträgt etwa 230 MB je Stunde; mehrere vollständige Kopien im Arbeitsspeicher entfallen. Auch die Exportprüfung nutzt diesen Weg. Schließen, Abbruch und Fehler geben die temporäre Tonspur frei. Zusammenhängende Sprach-, Publikums-, Geräusch- und Stillebereiche am selben Rand ergeben einen gemeinsamen Schnittvorschlag. Deutlich erkannte Sprache verbindet sich mit benachbarten leiseren Silben; auch kurze Ansagen und Sprache über einem Musikbett werden berücksichtigt. Gesang und Rap bleiben geschützt. Pausen zwischen Randansage und Musik werden an beiden Enden berücksichtigt.

Mehrere aufeinanderfolgende Musik-, Gesangs- oder Rap-Erkennungen verankern den geschützten Kern. Ein einzelnes schwaches Modellfenster darf die letzten Musikanteile vor einer Abmoderation nicht aus diesem Schutz lösen. Ohne verlässlich erkannten musikalischen Kern werden nur tatsächlich stille Ränder vorgeschlagen. Die Stilleprüfung schützt leise Auftakte, Ein- und Ausblendungen sowie kurze hörbare Inhalte und ignoriert einzelne Knackser.

YAMNet bewertet überlappende [Zeitfenster von 0,96 Sekunden im Abstand von 0,48 Sekunden](https://github.com/tensorflow/models/blob/master/research/audioset/yamnet/params.py). Seine Grenzen sind deshalb zunächst grob. Bei aktivierter Spracherkennung dürfen die lokalen Whisper-Sprachzeiten einen Vorschlag zum Schutz der Musik verkürzen; sie verlängern ihn niemals in den geschützten Kern. Ein Online-Vergleich mit offiziellen Aufnahmen oder Laufzeiten erfolgt nicht. Eine Laufzeit allein würde abweichende Fassungen und die Lage einer Ansage nicht zuverlässig bestimmen.

Die Erkennung bleibt ein Vorschlag und kann Musik falsch einschätzen. Deshalb jeden Rand anhören und bewusst auswählen. Überlagerte Stimmen werden nicht aus dem Mix getrennt. Bei langen Sprachblöcken transkribiert Whisper höchstens die ersten 40 Sekunden. „Empfindlicher prüfen“ kann zusätzliche Fehlalarme erzeugen.

## Prüflisten und Daten

**Prüfliste speichern** erhält Dateipfade, Quellenprüfsummen, Wellenformen und Marken als JSON. Standardordner ist `Dokumente\MischWerk\Musikschnitt`. **Prüfliste öffnen** liest auch bisherige mp3-Cut-Prüflisten. Externe Quellen werden dabei im festgelegten Musikordner unter ihrem Dateinamen gesucht; fehlende Audiodateien vorher per Drag-and-drop hinzufügen. Frühere Innenschnitte werden entfernt und entsprechend gekennzeichnet. Ungültige Listen ersetzen den bisherigen Arbeitsstand nicht. Veränderte oder fehlende Quellen benötigen eine neue Analyse; vor Hörproben und Export wird die Quellenprüfsumme verglichen.

Die Analyse benötigt keinen Upload. Persönliche Prüflisten gehören nicht ins Repository. Fertige MP3-Dateien können anschließend über die vorhandene Aufbereitung bereinigt werden. Dateien im eingestellten Musikordner werden automatisch mit dem gemeinsamen Cloud-Bestand synchronisiert; die Analyse selbst erfolgt lokal. Temporäre Hörproben liegen unter dem Windows-Temporärordner und werden beim Beenden des Arbeitsbereichs entfernt.

## Entwicklung und Auslieferung

Der unabhängige Verarbeitungskern liegt unter `project/MusikSchnitt/`, die MischWerk-Ansichten unter `project/MischWerk.Musikredaktion/Views/`. Es gibt keine Laufzeit- oder Build-Abhängigkeit vom früheren Repository. Der Ursprung ist dessen Schnitt- und Analysecode; dessen WinForms-Oberfläche, Programmstart und Branding werden nicht eingebunden.

`project/MusikSchnitt/assets-manifest.json` hält die übernommenen, festen Modellrevisionen und SHA-256-Werte fest. `project/scripts/Prepare-SchnittAssets.ps1` lädt fehlende Dateien nach `build/musikschnitt-assets/` und prüft ihre Hashes. Der normale Build ruft die Vorbereitung selbst auf. Das Paket enthält FFmpeg, YAMNet, die Klassenliste, das mehrsprachige Whisper-Base-Modell sowie ONNX- und Whisper-Laufzeitbibliotheken. Python und ein zusätzlicher Modell-Download durch Nutzer sind nicht erforderlich. Lizenzen und Herkunft stehen unter `Lizenzen/MusikSchnitt/` im installierten Programm.

Der gemeinsame Prüfweg `./project/scripts/Test-Repository.ps1 -Publish` prüft auch das Schnittmodul. Die synthetischen Tests umfassen native Analyse, konservative Randstille, zusammenhängende Randbereiche, Schutz des Mittelteils, MP3-Export, Überschreiben, veränderte Quellen, Hörproben, Abbruch, alte Prüflisten und WPF-Navigation. Der gezielte Lauf `--standardabweichungen` prüft zusätzlich eine vollständige synthetische 40-Minuten-Tonspur, ein festes Budget für zusätzlichen verwalteten Dekodierspeicher und die Bereinigung nach Abbruch oder Prozessfehler. `Test-Publish.ps1` prüft Bibliotheken, Modelle, Audiowerkzeug und Lizenzbeigaben einschließlich Modellprüfsummen.
