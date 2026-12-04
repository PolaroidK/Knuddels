namespace MischWerk.Musikredaktion.Tests;

/// <summary>Stufe 3, Einheit aufbereitung: Bereinigen, Recherche, Angleichung, Bestätigung und Bibliotheksprüfung.</summary>
[Trait(Kategorie.Name, Kategorie.Aufbereitung)]
public sealed class AufbereitungTests
{
    [Fact(DisplayName = "Einzelne Fehler blockieren übrige Titel der Sammelaufbereitung nicht")]
    public void Sammelfehler() => Pruefhost.Ausfuehren(global::Program.Faelle.BulkPreparationFailure);

    [Fact(DisplayName = "Manuell geänderte Angaben bleiben gegenüber Rechercheergebnissen führend")]
    public void ManuelleAngaben() => Pruefhost.Ausfuehren(global::Program.Faelle.ManualMetadata);

    [Fact(DisplayName = "Tagänderungen lassen die Audiospur unverändert")]
    public void TagHuelle() => Pruefhost.Ausfuehren(global::Program.Faelle.MetadataAudioEnvelope);

    [Fact(DisplayName = "Angaben bestätigen schreibt die geprüften Werte und speichert die Bestätigung dauerhaft")]
    public void Bestaetigung() => Pruefhost.Ausfuehren(global::Program.Faelle.PreparationConfirmation);

    [Fact(DisplayName = "Korrigierte Titel sind wieder offen, bis sie erneut erfolgreich bereinigt sind")]
    public void Korrekturstatus() => Pruefhost.Ausfuehren(global::Program.Faelle.CleanMetadata);

    [Fact(DisplayName = "Recherchekandidaten werden nur bei passender Aufnahme übernommen")]
    public void Kandidaten() => Pruefhost.Ausfuehren(global::Program.Faelle.AudioCandidates);

    [Fact(DisplayName = "Genre- und Schreibweisenangleichung übernimmt nur sichere Änderungen")]
    public void Angleichung() => Pruefhost.Ausfuehren(global::Program.Faelle.MetadataUnification);

    [Fact(DisplayName = "AcoustID- und MusicBrainz-Abfragen bleiben im Recherchebudget und schreiben keine unbelegten Werte")]
    public void Fingerabdruck() => Pruefhost.Ausfuehren(global::Program.Faelle.FingerprintLookup);

    [Fact(DisplayName = "Metadaten werden aus Sitzung und Katalog richtig zusammengeführt")]
    public void Metadaten() => Pruefhost.Ausfuehren(global::Program.Faelle.Metadata);

    [Fact(DisplayName = "Die aktive Metadatenrecherche nutzt nur die zugelassenen Quellen")]
    public void AktiveRecherche() => Pruefhost.Ausfuehren(global::Program.Faelle.ActiveMetadata);

    [Fact(DisplayName = "Die Bibliotheksprüfung arbeitet inkrementell und übernimmt hashgebundene Bestätigungen")]
    public void Bibliothekspruefung() => Pruefhost.Ausfuehren(global::Program.Faelle.LibraryReview);

    [Fact(DisplayName = "Sammelbestätigung, manuelle Angaben, Auswahl und Bestätigung funktionieren im echten Aufbereitungsfenster")]
    public void Fenster() => Pruefhost.Eigenprozess("--aufbereitung-fenster");

    [Fact(DisplayName = "Die Aufbereitungstabelle bleibt in kompakten Fenstern bedienbar")]
    public void KompaktesLayout() => Pruefhost.Eigenprozess("--preparation-layout");
}
