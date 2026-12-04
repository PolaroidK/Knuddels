namespace MischWerk.Musikredaktion.Tests;

/// <summary>Stufe 2: Aufbereitung eines synthetischen Testtons als Kernaktion und erhaltener Laufstand nach Neustart.</summary>
[Trait(Kategorie.Name, Kategorie.Grundtest)]
public sealed class GrundtestTests
{
    [Fact(DisplayName = "Neue Titel werden aufbereitet, bereits geprüfte nicht erneut angeboten")]
    public void Aufbereitung() => Pruefhost.Ausfuehren(global::Program.Faelle.Workspace);

    [Fact(DisplayName = "Laufstand und Dateizuordnungen bleiben über einen Neustart relativ zum Musikordner erhalten")]
    public void Wiederaufnahme() => Pruefhost.Ausfuehren(global::Program.Faelle.PreparationRecovery);
}
