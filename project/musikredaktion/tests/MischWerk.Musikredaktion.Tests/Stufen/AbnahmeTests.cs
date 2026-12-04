namespace MischWerk.Musikredaktion.Tests;

/// <summary>Stufe 4: Abnahme auf eigenem, nie eingeblendetem Windows-Desktop mit allen Bildschirmen.</summary>
[Trait(Kategorie.Name, Kategorie.Abnahme)]
public sealed class AbnahmeTests
{
    [Fact(DisplayName = "Das isolierte Hauptfenster besteht Mehrmonitor-, Tabellen- und Qualitätsabnahme")]
    public void IsolierterDesktop() => Pruefhost.Eigenprozess("--abnahme");
}
