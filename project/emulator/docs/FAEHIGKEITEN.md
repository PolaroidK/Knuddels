# Browser-Fähigkeiten testen

Der Emulator enthält keine eigene Browser-Engine. UserApps laufen in einem
iframe des gestarteten Chromium-Browsers bzw. im eingebetteten
Electron-Fenster. GPU-Beschleunigung ist der Standard. SwiftShader wird nur
für automatisierte Tests mit `EMULATOR_SOFTWARE_GL=1` oder in der
Desktop-Anwendung über **Emulator → Software-Rendering (SwiftShader)**
aktiviert und startet das Fenster neu.

Der Fähigkeitenbericht zeigt den aktiven Rendering-Modus sowie den
unmaskierten `GL_RENDERER`, wenn die Erweiterung `WEBGL_debug_renderer_info`
verfügbar ist. Der Emulator öffnet ausschließlich die lokale App, die gerade
getestet wird.

## Profil wählen

Vor dem Betreten des Channels im Emulator das Browser- und Fallback-Profil
wählen. Die Einschränkungen werden vor jedem Script der UserApp installiert;
sie täuschen keinen erfolgreichen Kontext vor.

| Profil | Tatsächliches Verhalten |
| --- | --- |
| Knuddels Desktop | Browser stellt WebGL und WebAssembly bereit. |
| Knuddels Android | Android-Viewport und User-Agent-Emulation, aber derselbe Browserkern. |
| Nur WebGL 1 | `canvas.getContext('webgl2')` liefert `null`. |
| Kein WebGL | Alle WebGL-Kontexte liefern `null`. |
| Kein WebAssembly | `window.WebAssembly` ist nicht verfügbar. |

Die Sollwerte stehen versioniert in
[`www/capability-profiles.json`](../Emulator/www/capability-profiles.json). Beim Ergänzen
eines Profils dort auch die erlaubten/gesperrten APIs dokumentieren und die
entsprechende frühe Einstellung in `www/client-api.js` ergänzen.

## Bericht lesen

Die Schaltfläche **Fähigkeiten prüfen** öffnet die Testseite. Sie prüft nicht
nur das Vorhandensein von APIs: WebGL 1/2 erzeugen einen Kontext, rendern ein
Dreieck und laden eine Textur hoch. Der Test folgt außerdem der Qualitätswahl
der Schach-App: WebGL 2 (hoch), WebGL 1 (mittel), sonst Fehleransicht.
three.js 0.160.0 rendert einen Würfel sowie `weiss-bauer` und `brett` zuerst
aus `glb-meshopt`; schlägt das Dekodieren fehl (etwa ohne WebAssembly), lädt
er dieselben Modelle nachvollziehbar aus `glb` nach. Die verwendete Quelle
steht im gespeicherten Bericht.

Bei jedem Start der Emulator-Oberfläche erzeugt ein Hintergrundframe denselben
Bericht für das aktive Profil. Der letzte Bericht und sein PNG-Screenshot
liegen unter `reports/latest-capability-report.json` und
`reports/latest-capability-screenshot.png`; zusätzlich werden sie als
`capability-<profil>.json` und `capability-<profil>.png` abgelegt. Eine Profilabweichung wird im
Emulator deutlich an der Schaltfläche angezeigt. Der Ausgangsbericht vor der
Erweiterung liegt als `reports/capability-baseline-2026-10-11.json` vor.

`available` bedeutet, dass die konkrete Probe erfolgreich ausgeführt wurde.
`missing` enthält eine Fehlermeldung oder bezeichnet einen absichtlich
gesperrten Kontext. Der Bericht verschweigt keine Abweichung vom Profil-Soll.

## Frame- und Dateiverhalten

UserApp-Frames erlauben Scripts, Same-Origin, Formulare,
Orientierungssperre und Pointer-Lock. Kamera und Mikrofon werden nicht
freigegeben. `alert` schreibt ins Konsolenlog, `prompt` und `confirm` liefern
keine Eingabe; Navigation über `history` ist deaktiviert.

Die `/app`-Auslieferung setzt ausdrücklich korrekte MIME-Typen für GLB, glTF,
WASM, Bilder, JSON, Audio und Schriften. `Client.includeJS` und
`Client.includeCSS` lösen relative Pfade über die echte App-URL auf.
