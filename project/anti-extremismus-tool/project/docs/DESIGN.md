# Gestaltung aus dem Logo

Die neue Bildmarke verbindet eine Sprechblase mit einer Lupe. Sie steht für Dialog und sorgfältige Prüfung. Das Logo ist die Grundlage der gesamten Oberfläche; ein K-Schild oder ein allgemeines Standardsymbol wird nicht verwendet.

| Rolle | Farbe |
| --- | --- |
| Hintergrund, dunkles Pflaumenviolett | `#191225` |
| Karten und Eingaben | `#251A35` |
| Erhöhte Flächen und Auswahl | `#392449` |
| Kontur | `#584065` |
| Lavendel-Akzent | `#BB91FF` |
| Heller Akzent / gedrückt | `#D4B8FF` / `#9C6DDA` |
| Text, warmes Elfenbein | `#FFF2E2` |
| Sekundärtext | `#C4B4D2` |
| Bernstein aus der Lupe | `#FFBF51` |

Die Datei `project/src/AntiExtremismusTool/Design/DesignSystem.xaml` ist die zentrale Ressource. Hauptansicht, Wissenseditor, Verwaltung, Rückfragen, Schaltflächen, Checkboxen, Auswahllisten, RichTextBox, Textkontextmenüs, Fokus, Scrollleisten und Fortschritt verwenden diese Grundlage. Die native Titelleiste übernimmt die Palette über `WindowTheme.cs`; das Infobereichsmenü verwendet dieselben Farbressourcen. Kein Mintgrün.

Die Einordnungsfarben Rot, Gelb und Blau bleiben als zusätzliche fachliche Signale erhalten. Bedeutung und Kontext werden auch im Text genannt; Farbe allein trägt keine Entscheidung. Modalansichten sperren die Hauptansicht und besitzen einen Abbruchweg.

`project/assets/aet-source.png` ist das neue, mit der eingebauten Bildgenerierung erstellte Original. Das C#-Werkzeug `project/tools/BrandAssets` erzeugt daraus das Überblicks-/UI-PNG `aet.png` und ein Windows-ICO mit 16, 24, 32, 48, 64, 128 und 256 Pixeln. [Entwurfsauftrag und Herkunft](BRANDING.md) sind dokumentiert. Anwendung, `UEBERBLICK.md` und Installer verwenden dieselben Ableitungen.
