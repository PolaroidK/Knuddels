# KCode-Support-Matrix

Diese Datei ist die verbindliche technische Grundlage für die Freigaben im
Zielkontext-Auswahlfeld und im Rechtsklick-Menü. Sie wird bei Änderungen an
KCode, Zielprofilen oder Menüfunktionen aktualisiert.

## Belegte Grundlagen

- `KFramework-1.0.7/framework/core/KCode.js` (externe Referenz, nicht im Repository enthalten):
  `°#°`, `°>LEFT<°`, `°>CENTER<°`, `°>RIGHT<°`, `°>JUSTIFY<°`, Bilder und die
  KCode-Komponenten des Frameworks.
- `KFramework-1.0.7/framework/ui/`: Buttons, Links, Bilder, Schriftarten,
  Countdown, Tabellen, Tooltips und Display-Gruppen erzeugen Bot-/UserApp-KCode.
- Knuddels User-App-API: `BotUser.sendPublicMessage` und
  `User.sendPrivateMessage` nehmen Nachrichten als String an. Die KCode-Wiki
  beschreibt Basisformatierungen, `#`, `°#°` für User Apps und Bilder für User
  Apps.
- [Offizielles UserApps-Wiki: KCode](https://github.com/knuddelsgmbh/UserApps/wiki/KCode)
  (im Repository als Submodul `project/extern/UserApps.wiki/KCode.md`), geprüft am 03.11.2026: beschreibt Nachrichten, Links und erweiterte
  Komponenten, enthält aber keine gesonderte Freigabeliste für das neue
  MyChannel-Editfenster. Einzelne Beispiele widersprechen den bestätigten
  MyChannel-Tags und der bisherigen Referenz (etwa Linkreihenfolge,
  Größen 0–9 und `°#°` als Kursiv-/Resetzeichen). Diese Beispiele ersetzen
  daher keine erprobte Syntax oder die Angaben zum tatsächlichen Formular.
- Erneuertes MyChannel-Editfenster (Screenshot und Angaben des Nutzers vom
  03.11.2026): Thema und Zusatzinfo sind mehrzeilig und bieten Fett, Kursiv,
  Farben und Links. Das Thema bietet zusätzlich eine Schriftgrößenauswahl.
  Die vom Nutzer bestätigten Größen sind Klein (`°11°`), Groß (`°20°`) und
  Sehr groß (`°26°`), jeweils mit `°r°` als Abschluss. Diese drei Vorgaben
  gelten im Themenprofil auch für das Ersetzen gleicher Formatierungen.
  Die Felder zeigen Grenzen von 250 bzw. 2.000 Zeichen an.
  Laut zusätzlicher Nutzerangabe sind Channelverweise mit `#CHANNELNAME`
  möglich. Sie werden in Thema und Zusatzinfo unverändert ausgegeben und
  beim Import nicht als Zeilenumbruch interpretiert. Die Unterstützung
  interner Channels und weiterer Zielkontexte ist unbestätigt.

KFramework kann direkt aufeinanderfolgende KCode-Tags minifizieren. Beispiele
sind `°BB>Text|/befehl<°` und kombinierte Formate wie `°12BB+0000°`. Der Editor
erkennt diese Formen beim Einfügen. Nicht als einzelne Editor-Eigenschaft
modellierte Konstrukte bleiben als Roh-KCode erhalten und werden nie maskiert.

## Zielprofile und Menüfreigaben

| Zielprofil | Basisformatierung* | `°BB°` / `°RR°` | Ausrichtung | Links | Bot-/UserApp-Komponenten | Zeilenumbruch |
| --- | --- | --- | --- | --- | --- | --- |
| Channel (Desktop-App) | ja | ja | nein | ja | nein | `#` |
| K3 (Browserchat) | ja | ja | nein | ja | nein | `#` |
| MyChannel-Thema | ja | ja | nein | ja | nein | echter Umbruch |
| Channelinfo / Zusatzinfo | ja | ja | nein | ja | nein | echter Umbruch |
| MyChannel-Makro | ja | ja | nein | nein | nein | echter Umbruch |
| Profil / Wildspace | ja, maximal Größe 30 | nein | ja | ja | nein | `#` |
| Bot-Nachricht | ja | ja | ja | ja | ja | `°#°` |
| UserApp-Nachricht | ja | ja | ja | ja | ja | `°#°` |
| Webseite / Forum | nein | nein | nein | nein | nein | echter Umbruch |

\* Basisformatierung: benannte Farben, RGB, Schriftgröße, Fett, Kursiv,
Zurücksetzen und Maskierung. Der Regenbogen-Umlauf nutzt RGB-Farben pro
ausgewähltem Zeichen. Leerraum und Roh-KCode bleiben erhalten.
Ein Zeilenumbruch ist unabhängig davon immer verfügbar, auch bei Klartext-Zielen.

Für Thema und Zusatzinfo gelten echte Umbrüche auch bei Umschalt+Enter sowie
innerhalb eingefügter Texte. `#` bleibt dort für Channelverweise erhalten;
die anderen Zielprofile behalten ihre bisherige Umbruch- und Maskierungslogik.
Das Thema ist kein Klartext-Ziel mehr; KCode wird dort
importiert, in der Vorschau dargestellt und wieder ausgegeben. Die bisherigen
Schriftgrößen für die Zusatzinfo bleiben verfügbar; das Fehlen einer
Größenschaltfläche allein belegt keine Einschränkung der KCode-Syntax.

## Implementierungsregeln

1. `UpdateFormatMenuAvailability` muss jeden Menüpunkt ausschließlich über die
   Eigenschaften des aktiven `TargetProfile` freigeben.
2. Beim Zielwechsel werden nicht unterstützte Komponenten in Vorschau und
   erzeugtem KCode ausgelassen; Links werden, wenn erforderlich, zu ihrem
   Linktext reduziert. Der Import behandelt Bilder und Links mit zwei
   Befehlen als Komponenten. Die bearbeitbare Quelle bleibt erhalten,
   damit ein Rückwechsel keinen Inhalt verliert. Basisformatierungen werden
   nur im Klartext-Ziel nicht ausgegeben. Vorschau und Ausgabe nutzen dieselbe
   Größenbegrenzung des Zielprofils.
3. Importierter, unbekannter KCode wird als `RawKCode` markiert. Dadurch bleibt
   er beim erneuten Ausgeben unverändert und wird nicht in `\°` oder `\_`
   umgewandelt. Zeichenformatierungen wirken auf Textabschnitte und erhalten
   Roh-KCode. Der Import erhält die Ausrichtung vor dem abschließenden
   `°>LEFT<°` des Exports.
4. Die Zuordnung ist mit der automatisierten Menü-Matrix zu prüfen:
   alle Zielprofile gegen alle registrierten Menüfunktionen.
