# Kanaldesign: Farbwerte für gute Lesbarkeit

Diese Werte sind für das Knuddels-Kanaldesign mit dem unveränderten Hall-of-Games-Hintergrundbild vorgesehen. Sie erhöhen den Kontrast zu den blauen, schwarzen, silbernen und bronzenen Bildelementen.

| Einstellung | RGB | Hinweis |
|---|---:|---|
| Hintergrundfarbe | `8 / 14 / 20` | Fallback, falls kein eigenes Hintergrundbild aktiv ist. |
| Schriftfarbe | `190 / 0 / 255` | Kräftiges Violett; die bevorzugte Standardfarbe für Chattexte. |
| Farbe – Blau | `95 / 95 / 255` | Klarer Blauton ohne pastellige Helligkeit. |
| Farbe – Grün | `0 / 136 / 80` | Dunkles Smaragdgrün. |
| Farbe – Rot | `235 / 0 / 0` | Kräftiges Rot. |

Weitere Einstellungen:

- Eigenes Hintergrundbild: aktiviert; das Bild bleibt unverändert.
- Hintergrundbildskalierung: `Strecken`.
- Statusfarben ignorieren: deaktiviert.
- Standard-Schriftgröße: `19`; Minimum: `18`; Maximum: `20`.
- Leerzeilengröße: `15`.

Die Schriftfarbe ist absichtlich weder weiß noch pastellig: Violett kommt im Hintergrund kaum vor und bleibt sowohl auf dunklen als auch auf bronzenen oder hellblauen Flächen besser unterscheidbar.

## HOG-App-Palette

Die App liest Kanalgrund- und -schriftfarbe weiterhin als Quellwerte ein. Damit wechselnde Kanaldesigns die Lesbarkeit kleiner Apptexte nicht beeinflussen, setzt `channel-theme.js` die sichtbare HOG-App-Palette zentral und vollständig fest:

| App-Rolle | Wert |
|---|---|
| Grundfläche | `#080E14` |
| Flächen/Panels | `#111827` |
| Aktive Fläche | `#1A2235` |
| Haupttext | `#F5F1FF` |
| Nebentext | `#C9C1D8` |
| Gefahr | `#F08D97` |
| Erfolg | `#8FD4B2` |
| Linien | `#5F4770` |
| Hover/Fokus | `#B694CA` |
| Akzent, Icons und aktive Kennzeichnungen | `#9A76B2` |

Die gelesenen Kanalwerte bleiben als technische Quellwerte verfügbar; sie beeinflussen jedoch nicht mehr die Sichtbarkeit der App. So bleibt die Hall of Games in jedem Kanaldesign gleich lesbar.
