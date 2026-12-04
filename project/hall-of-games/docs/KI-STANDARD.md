# KI-Standard

Jede neue Spiel-KI erhält eine klar abgegrenzte Funktion `chooseMove(view, ctx)`.
`ctx` enthält mindestens `level`, `profile`, `seat`, `rng` und `deadline`. Alle
Computerplätze einer Mehrspielerpartie verwenden dieselbe Stufe; Teams werden
über die Spielbewertung abgebildet, nicht über geheime Zusatzinformationen.

## Checkliste

- Spielart bestimmen: offene Information nutzt `HogBoardSearch`, verdeckte
  Information oder Zufall nutzt `HogMonteCarlo.ismcts` beziehungsweise
  `expectimax`; Physikspiele erhalten einen eigenen Planer.
- Die Lobby bindet `HogAiLevels.option()` ein und übergibt das zugehörige
  Profil an jeden Computerplatz.
- Züge werden über `HogComputerTurns.createDriver` geplant. Der Treiber
  behandelt Verzögerung, Rundenwechsel, Abbruch und einen regelkonformen
  Notzug.
- Der KI wird ausschließlich `HogAiView.viewFor(game, seat)` übergeben. Für
  verdeckte Informationen prüft ein Test mit `assertNoHiddenAccess`, dass
  unterschiedliche unbekannte Karten nicht zu einem anderen Zug führen.
- `ai-duel` lässt Plätze rotieren und dokumentiert Siegquote sowie mittlere
  Punkte: Schwer soll Mittel, Mittel soll Leicht schlagen.
- Guide-Text erklärt Stufen, Computerplätze und besondere KI-Modi kurz.

`HogBoardSearch` und `HogMonteCarlo` bleiben ohne `sliceMs` synchron. Mit
`sliceMs` liefern sie ein Promise und geben zwischen Arbeitsfenstern per
`setTimeout` an die Laufzeit zurück. Es gibt nur Zeitscheiben, keine nicht
belegten Plattformfunktionen.
