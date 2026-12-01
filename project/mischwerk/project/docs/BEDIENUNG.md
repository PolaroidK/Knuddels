# MischWerk – Bedienung

## Im Channel

- Die Befehlsübersicht öffnet `/mw`. Einstieg in die lokalen Einstellungen ist `/mw admin`. Die Einstellungsbereiche und Rechte stehen unter [Rechte und Verwaltung](../../../../agent-rules.json).
- `/settopic TEXT` setzt das Channel-Thema; Otterchen und Polaroid dürfen den Befehl im Channel verwenden. `/settopic --buttons` wählt die Vorlage, `/settopic --pruefen` liest die gespeicherte Zeichen- und Buttonzahl. Die Vorgaben zu Rechten, KCode und Rücklesen stehen unter [Natives Channel-Thema](../../../../agent-rules.json).
- Die Tagesübersicht öffnet die Sendeplan-Taste in der Radioleiste. Siehe [Sendeplan](#sendeplan).
- Unter `/mw admin` → Bot-Texte lassen sich öffentliche und private Nachrichten getrennt pflegen. Je Nachricht sind bis zu drei aktivierbare Varianten möglich; bei mehreren aktiven Varianten erfolgt die Auswahl zufällig. Eigene private Texte können beim Beitritt, über `/mw bot NAME` oder manuell an einen erreichbaren Online-Nutzer gesendet werden. Umfangreiche Entwürfe vor einem Ansichtswechsel speichern.

## Sendeplan

In der Radioleiste öffnet **Sendeplan** die Tagesübersicht. Die Pfeile wechseln den Tag, die Datumsmitte führt zu **Heute**. Navigierbar sind die vorige, die aktuelle und die nächste Kalenderwoche. Die Planung selbst erfolgt über die redaktionelle Homepage; die App liest den öffentlichen Sendeplan nur.

[Verbindliche Sendeplanregeln](../../../../agent-rules.json)

## Verbindung zum Live Studio

Einstieg in Knuddels ist `/mw admin → Verbindung`: Schlüssel speichern, dann ausdrücklich aktivieren. Die Regeln für den Abgleich stehen im Abschnitt „Zentrale Anbindung“ der [Projektregeln](../../../../agent-rules.json). Offene Schritte stehen in der [LIVE-Abnahme](LIVE-ABNAHME.md).
