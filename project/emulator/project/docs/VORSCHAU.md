# Echte Vorschau aufnehmen

Vom Repository-Stamm auf Windows x64 mit Node.js 24:

```powershell
npm ci --prefix project/emulator/project/Emulator
node project/emulator/project/Emulator/node_modules/electron/install.js
npm run capture:preview --prefix project/emulator/project/Emulator
```

Die Aufnahme nutzt das gepinnte Electron und die echte Emulatoroberfläche. Ein unsichtbares Offscreen-Fenster lädt ausschließlich die versionierte Kompatibilitäts-Fixture mit der App-Version 1.0 und dem synthetischen Konto `BeispielGast` ohne Rollen. Nach dem Beitritt wird **Status prüfen** ausgelöst; erst nach der tatsächlichen `pong`-Antwort aus dem Backend wird das Bild gespeichert.

Die Ausgabe ist `project/emulator/project/docs/screenshots/k-userapp-emulator-beispielchannel.png` mit 1440 × 1000 Pixeln. Sie zeigt weder persönliche Pfade noch bestehende Konten, Registrierungen oder Profildaten. Der Desktop wird nicht übernommen. Server, Chromium und isolierte Daten werden beendet; der Elternprozess verschiebt das temporäre Testprofil anschließend in den Windows-Papierkorb. Ein Aufnahmefehler liefert einen Fehlerstatus.

Die Vorschau zeigt die Emulator-Fixture und ist keine Abnahme einer produktiven UserApp oder des echten Knuddels-Clients. Die getrennte Desktopprüfung bestätigt zusätzlich die echte Desktop-Anwendung einschließlich IPC, WebGL, App-Ereignissen und Austausch des vollständigen App-Ordners.
