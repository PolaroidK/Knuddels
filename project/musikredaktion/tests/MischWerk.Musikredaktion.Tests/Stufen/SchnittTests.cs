namespace MischWerk.Musikredaktion.Tests;

/// <summary>Stufe 3, Einheit schnitt: Musikschnitt mit Spracherhalt.</summary>
[Trait(Kategorie.Name, Kategorie.Schnitt)]
public sealed class SchnittTests
{
    [Fact(DisplayName = "Der Musikschnitt erhält Sprache und ersetzt seine Quelle wie vorgesehen")]
    public void Schnitt() => Pruefhost.Ausfuehren(global::Program.Faelle.Schnitt);
}
