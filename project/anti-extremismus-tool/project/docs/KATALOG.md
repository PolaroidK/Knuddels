# Kataloggrundlage und Grenzen

`project/data/catalog.json` enthält 148 übernommene Einträge: 114 Katalogkategorien, 17 Einträge des Moderationskatalogs, 13 Wissensregeln und vier Fallwissenseinträge. Ein referenzieller Eintrag ohne Suchauslöser bleibt ebenfalls erhalten. Die JSON-Datei ist die einzige gepflegte eingebettete Datenquelle.

Die Inhalte stammen aus dem vorhandenen Projektbestand. Bei diesem Produktumbau wurden keine neuen rechtlichen oder fachlichen Regeln eingeführt. Schlüsselwörter, Muster, Fachbegriffe, Begründungen, Quellen, Katalogstufen, AET-Relevanz und feste Katalogentscheidungen sind erhalten. Die Herkunftsbezeichnungen sind Projektangaben, keine Behauptung einer erneuten externen Verifizierung.

Die Suche normalisiert Großschreibung und Akzente nach dem vorhandenen Verfahren. Schlüsselwörter erhalten Wortgrenzen; Suchmuster bleiben reguläre Ausdrücke. Kontextsignale gelten nach dem bestehenden Verfahren für die eingegebene Textpassage. Die vorhandenen festen Katalogentscheidungen können unabhängig von einem erkannten Kontextsignal einen klaren Hinweis liefern; die Kontextsignale werden trotzdem angezeigt. Ergebnisse deshalb immer mit dem ganzen Verlauf lesen.

Reguläre Meldefälle bleiben von AET-Fällen getrennt. Fachbegriffe und Katalogstufen sind Moderationshilfen und keine automatische rechtliche Bewertung oder Sanktion. Unbekannte Fälle bleiben manuell zu prüfen. Umfangreiche oder mehrdeutige Verläufe gegebenenfalls in sinnvolle Gesprächsabschnitte aufteilen.

Tests vergleichen Schlüsselwortfälle, Berichtskontexte und Satzvarianten gegen die bisherige Auswertungslogik. Ein festgehaltener Kataloghash schützt die unveränderte Übernahme. Der Vergleichscode unter `project/tests/` wird weder in die Anwendung noch in das Setup eingebettet. Fachliche Erweiterungen benötigen einen eigenen Auftrag und angepasste Nachweise.
