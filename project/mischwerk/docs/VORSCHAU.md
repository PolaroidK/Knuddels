# MischWerk – Vorschau aufnehmen

Die Bilder unter [screenshots/](screenshots) zeigen lokale Testmodelle mit Beispieldaten und synthetischen Testnutzern; der aktive Desktop wird nicht aufgenommen.

| Bild | Ansicht |
| --- | --- |
| `radio-harmonie-breit.png`, `radio-harmonie-schmal.png` | Radio in der Channelleiste |
| `verwaltung-verbindung-560.png` | Verwaltung, Reiter Verbindung |
| `wunschbox-nach-versand-320.png` | Wunschbox nach dem Versand |

Neue Aufnahmen entstehen in Microsoft Edge aus dem zentralen Emulator (`npm run emulator` in `project/mischwerk/userapp/`) oder aus der Appvorschau (`npm run preview`). Geprüfte Bilder werden nach `project/docs/screenshots/` übernommen; alte Ansichten erst danach ersetzen.

Die Vorschaukachel der Stamm-README wird aus den Bereichsaufnahmen mit `node project/tools/render-previews.mjs mischwerk` im Repository-Stamm erzeugt und unter `docs/screenshots/readme-vorschau.jpg` abgelegt.
