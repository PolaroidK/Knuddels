# Zentrale Spielerfarben

`HOG.core.playerColours` ist die einzige fachliche Quelle für Spielerfarben. Jede Lobby, die eine Farbe anbietet, verwendet `option()`; beim Spielstart vergibt `assign()` die gewünschte Farbe eindeutig und überträgt sie in den Spielzustand. Farben, deutsche Beschriftungen, Standardwerte und erlaubte Paletten sind damit zentral definiert. `standard` ist die allgemeine Achtfarbenpalette; `halma` ist die fachlich begrenzte Sechsfarbenpalette des Sternbretts.

Für ein Würfelspiel ist die Regel verbindlich: Die Lobbyfarbe des aktiven Spielers bestimmt die Würfelfarbe. Der Client aktiviert sie vor jedem Wurf mit `HogPlayerDiceColours.activate(state.turnColour)`. Türkis verwendet dabei die vorhandenen cyanfarbenen Würfelassets. Die Startwerte im HTML sind nur ein roter, sichtbarer Fallback.

Neue Würfelspiele mit Farbauswahl müssen daher die zentrale Lobbyoption, die serverseitige Zuweisung und das Clientmodul verwenden. Eigene Farbtabellen, Sonderassets oder lokale Umwandlungen sind nicht zulässig.

Knuddelkreuz ist die Ausnahme: Dort repräsentieren die Farben die Spielregel und nicht die Lobbyfarbe; es verwendet weiterhin ausschließlich sein festes Regelset Weiß, Rot, Gelb, Grün und Blau.
