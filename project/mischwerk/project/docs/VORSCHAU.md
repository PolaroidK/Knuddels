# MischWerk – Vorschau aufnehmen

Die Bilder unter [screenshots/](screenshots) zeigen lokale Testmodelle mit Beispieldaten. Sie entstehen headless in Microsoft Edge aus der Browsersuite `tests/browser/emulator.browser.test.cjs` mit synthetischen Testnutzern; der aktive Desktop wird nicht aufgenommen.

| Bild | Schalter der Browsersuite |
| --- | --- |
| `radio-harmonie-breit.png`, `radio-harmonie-schmal.png` | `MISCHWERK_V2_CAPTURE` |
| `verwaltung-verbindung-560.png` | `MISCHWERK_V2_CAPTURE` |
| `wunschbox-nach-versand-320.png` | `MISCHWERK_CAPTURE_WISH196` |

Aus `project/mischwerk/project/userapp/`:

```powershell
$env:MISCHWERK_V2_CAPTURE = '1'
$env:MISCHWERK_CAPTURE_WISH196 = '1'
node --test tests/browser/emulator.browser.test.cjs
Remove-Item Env:MISCHWERK_V2_CAPTURE, Env:MISCHWERK_CAPTURE_WISH196
```

Die Aufnahmen liegen danach im System-Tempverzeichnis unter `MischWerk-Pruefbilder/oberflaeche/` in `radio/`, `verwaltung/` und `wunschbox/`. Geprüfte Bilder werden von dort nach `project/docs/screenshots/` übernommen; alte Ansichten erst danach ersetzen.
