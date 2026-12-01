# Ramp im Live Studio

Wie das Live Studio Ramp-Marken liest und anzeigt. Datenformat, Aufnahmebindung, Revisionen und Vorrang regelt der gemeinsame [Ramp-Datenvertrag](../../../docs/RAMP-DATENVERTRAG.md); dieses Dokument ergänzt ihn nur um das Verhalten des Studios. Bedienung und Prüfweg stehen in [ENTWICKLUNG.md](ENTWICKLUNG.md#ramp-je-deck).

## Leser und Deckanzeige

Studio liest ausschließlich den strukturierten lokalen Dateitag und verändert keine persönlichen Tags. Der AudioBounds-Hash wird im Bibliotheksworker stromweise mit begrenztem Speicher geprüft. Unveränderte Dateistatistiken erlauben den validierten lokalen Cache; aktualisierte Tags invalidieren ihn. Große Cover-Tags überschreiten keine künstliche 64-KiB-Lesegrenze. Die Katalogverteilung ist Aufgabe der Musikredaktion und des gemeinsamen Backends; der Tagleser erzeugt weder Uploads noch eine zweite Queue.

Der Countdown zeigt absolute Dateistelle minus Ramp-Marke je Deck; Pause hält die Position, Seek übernimmt die bestätigte Stelle und Cue-In wird nicht doppelt abgezogen. Geschätzte Werte tragen ≈, manuelle Korrekturen bleiben erkennbar. Ein unsicherer Kandidat, keine Analyse oder ein fehlender Treffer ergibt keine positive Anmoderationszeit. Beide Decks behalten ihre Aufnahmebindung auch in einer Überblendung. Eine neue Revision derselben Audiospur aktualisiert die Anzeige. Bei anderer Audiospur, widersprüchlichen Angaben oder erst nach dem Laden erstmals verfügbarer Aufnahmebindung bleibt die Anzeige unbekannt, bis der Titel neu geladen ist; laufende Musik wird dafür nicht umgeschaltet.

Es gibt keinen Bedienmodus „lokal/gemeinsam“. Musik aus der Musikredaktion verwendet ihren einheitlichen Verteilungsweg im Hintergrund. Direkt außerhalb der Redaktion verwendete Studio-Dateien werden nicht automatisch veröffentlicht. scope ist ausschließlich Teil des technischen Herkunfts- und Konfliktvertrags. Die automatische gemeinsame Erkennung und die tatsächliche Verteilung sind getrennt von der synthetisch geprüften Studio-Anzeige abzunehmen.
