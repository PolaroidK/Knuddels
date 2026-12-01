# MischWerk – Installation und Updates

Die [Entwicklungsanleitung](ENTWICKLUNG.md) enthält die Voraussetzungen und Befehle für die lokale Entwicklung. Der Appstand steht im [App-Paket](../userapp/package.json), der geprüfte Auslieferungsstand im [Live-Manifest](../userapp/deployment/manifests/manifest-live.json).

## Installation und Upload

1. Aus `project/userapp/` das lokale Paket mit `pnpm run prepare:upload` bauen und mit `pnpm run check:upload` prüfen. Den aufgelösten direkten Appordner zeigt der Paketbau. Einrichtung eines persönlichen Ziels und Erzeugung der MyChannel-Deploy-Freigabe sind in den [Bereitstellungsregeln](../../../../agent-rules.json) beschrieben.
2. Nach freigegebenem Upload den Inhalt des geprüften Appordners per FileZilla mit explizitem TLS an das in der [Zielkonfiguration](../userapp/deployment/live.json) dokumentierte Ziel übertragen. Die Installationskennung und das inventarisierte Paket stehen im [Live-Manifest](../userapp/deployment/manifests/manifest-live.json). Das Passwort im FTP-Programm eingeben.
3. Für eine Erstinstallation in Knuddels `/apps` öffnen und die Installationskennung aus dem Manifest eintragen. Bei einem bestehenden Appstand nach vollständiger Übertragung den freigegebenen Wartungsweg `/update` verwenden. Meldet der Befehl „Kein Neustart“, die genannte Lücke im Paket bzw. im Ziel prüfen und anschließend erneut ausdrücklich aufrufen.
4. Tatsächliche Version und Buildnummer im App-Log mit App-Paket und Live-Manifest vergleichen. Für den lesenden Inhaltstest gibt es `pnpm run check:delivery --base-url URL/`. Offene native Prüfungen stehen in der [LIVE-Abnahme](LIVE-ABNAHME.md).

[Knuddels-Projektstruktur](https://github.com/knuddelsgmbh/UserApps/wiki/Projektstruktur) · [Knuddels-Entwicklerportal](https://developer.knuddels.de/)
