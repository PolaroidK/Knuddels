namespace MischWerk.Musikredaktion.Tests;

/// <summary>Stufe 3, Einheit ramp: Warteschlange, Regeln, Datenvertrag und Decoder der Ramp-Analyse.</summary>
[Trait(Kategorie.Name, Kategorie.Ramp)]
public sealed class RampTests
{
    [Fact(DisplayName = "Die Ramp-Warteschlange schützt manuelle Marken und meldet Fortschritt")]
    public void Warteschlange() => Pruefhost.Ausfuehren(global::Program.Faelle.RampQueue);

    [Fact(DisplayName = "Unsichere Ramp-Ergebnisse erzeugen keinen Countdown")]
    public void Regeln() => Pruefhost.Ausfuehren(global::Program.Faelle.RampPolicy);

    [Fact(DisplayName = "Ramp-Daten entsprechen dem gemeinsamen Ramp-Datenvertrag")]
    public void Datenvertrag() => Pruefhost.Ausfuehren(global::Program.Faelle.RampContract);

    [Fact(DisplayName = "Der Ramp-Decoder misst auf der Dateiuhr ab Originaldateianfang")]
    public void Decoder() => Pruefhost.Ausfuehren(global::Program.Faelle.RampDecoder);
}
