namespace MischWerk.Musikredaktion.Tests;

/// <summary>Stufe 1: gemeinsamer Unterbau – Konfiguration, Sitzung, Dienste, Start, Kennung, Speichern und Ablageorte.</summary>
[Trait(Kategorie.Name, Kategorie.Grundlagen)]
public sealed class GrundlagenTests
{
    [Fact(DisplayName = "Die Client-Verbindung nimmt nur die öffentlichen Felder an und unterscheidet Vorschau und Produktion")]
    public void ClientKonfiguration() => Pruefhost.Ausfuehren(global::Program.Faelle.ClientConfiguration);

    [Fact(DisplayName = "Anmeldung und Sitzung werden sicher gespeichert, erneuert und beim Abmelden verworfen")]
    public void Sitzung() => Pruefhost.Ausfuehren(global::Program.Faelle.Session);

    [Fact(DisplayName = "Der Firebase-Dienstweg liest und schreibt nur über die erlaubten Sammlungen")]
    public void Dienste() => Pruefhost.Ausfuehren(global::Program.Faelle.FullService);

    [Fact(DisplayName = "Start, Prozesssperre und Autostart verhalten sich wie vorgesehen")]
    public void Start() => Pruefhost.Ausfuehren(global::Program.Faelle.Startup);

    [Fact(DisplayName = "Bisherige Datenordner, Registry-Schlüssel und Autostart-Werte werden auf de.solvex.musikredaktion übernommen")]
    public void Kennungsuebernahme() => Pruefhost.Ausfuehren(global::Program.Faelle.IdentityMigration);

    [Fact(DisplayName = "Verarbeitungsstände überstehen Neustart und Abbruch")]
    public void Verarbeitungsstand() => Pruefhost.Ausfuehren(global::Program.Faelle.ProcessingPersistence);

    [Fact(DisplayName = "Ablageorte und gespeicherte Daten folgen dem Standard")]
    public void Ablageorte() => Pruefhost.Ausfuehren(global::Program.Faelle.StandardsStorage);
}
