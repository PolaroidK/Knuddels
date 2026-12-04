# Hall of Games – zentrale Spielaufträge

Die aktuelle Arbeitsliste ist **game-prompts.json**. Sie enthält alle Prompttexte und den Bearbeitungsstand. Nur diese Datei weiterpflegen.

- **1–72:** offene Spiele mit vollständigem Prompt; Knuddelwolf ist jetzt Nummer 1, Knuddelreich Nummer 72.
- **73–80:** Spiele ohne Prompt: Oware, Kamisado, Surakarta, Alquerque, GIPF, Knuddelbuchstaben, Mikado und Kacheln. Mikado bleibt zurückgestellt; bei Kacheln sind Regeln und Spielablauf offen.
- **Fünf integrierte Spiele:** als Historie ohne neue Arbeitsnummer erhalten. Laut bisherigem Index sind Neubauaufträge erledigt; vollständige Geräte-/Live-Abnahme wird damit nicht behauptet.

## Dateinamen in den Prompttexten

Die Prompttexte nennen ältere Dateinamen. Maßgeblich sind [SPIELKATALOG.md](../../docs/SPIELKATALOG.md) statt `game-catalog.md`, [AUDIO-ASSETS.md](../../docs/AUDIO-ASSETS.md) statt `audio-assets.md` und [FRANZOESISCHES-BLATT.md](../../docs/FRANZOESISCHES-BLATT.md) statt `card-deck.md`. Für die Umsetzung gelten die AGENTS.md im Repository-Stamm und die dort verwiesene agent-rules.json.

## Einzeln abarbeiten

Der JSON-Datei jeweils diesen Auftrag mitgeben:

> Bearbeite genau das nächste offene Spiel aus game-prompts.json gemäß arbeitsablauf. Setze einen bereits begonnenen Auftrag zuerst fort. Lies nur den gewählten Spieleintrag vollständig und führe dessen prompt_markdown im tatsächlichen Repository aus. Pflege Status, Datumsangaben, Belege und offene Punkte direkt in dieser JSON. Markiere den Auftrag erst nach der verlangten Abnahme als abgeschlossen.

Ein bestimmtes Spiel lässt sich mit „Bearbeite Spiel Nummer 1“ oder seiner stabilen `id`, beispielsweise `knuddelwolf`, auswählen. Die JSON startet keine automatische Abarbeitung. Spiele ohne Prompt und zurückgestellte Spiele werden bei „nächstes Spiel“ übersprungen.

`offen` → `in_bearbeitung` → `abgeschlossen` beschreibt den normalen Ablauf. Bei einer Blockade `blockiert` setzen und den Grund dokumentieren. Fehlende Pflichtabnahmen bleiben offen. `integriert` bedeutet nicht automatisch vollständig abgenommen.

Die Nummern künftig beibehalten und abgeschlossene Einträge nicht löschen. Die ursprünglichen Nummern stehen in `ursprungsnummer`. In den unverändert übernommenen Prompttexten stehen noch historische Titelnummern; verbindlich für die Auswahl ist `nummer` des JSON-Eintrags.
