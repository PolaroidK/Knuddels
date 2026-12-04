namespace MischWerk.Musikredaktion.Tests;

/// <summary>Stufe 3, Einheit oberflaeche: echte WPF-Fenster, Ablegen von Dateien, Bedienbarkeit und Standardordner.</summary>
[Trait(Kategorie.Name, Kategorie.Oberflaeche)]
public sealed class OberflaecheTests
{
    [Fact(DisplayName = "Anmeldung, Hinweise, Hauptfenster, Ablegen und Bestätigen funktionieren in echten Fenstern")]
    public void Fenster() => Pruefhost.Eigenprozess("--fenster");

    [Fact(DisplayName = "Die Oberfläche bleibt während Abgleich und Aufbereitung bedienbar")]
    public void Bedienbarkeit() => Pruefhost.Eigenprozess("--bedienbarkeit-fenster");

    [Fact(DisplayName = "Ordnerwahl und Download-Auswahl folgen dem Standard")]
    public void Standardordner() => Pruefhost.Eigenprozess("--standard-fenster");
}
