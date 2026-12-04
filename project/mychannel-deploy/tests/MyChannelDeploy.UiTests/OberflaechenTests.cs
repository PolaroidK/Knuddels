namespace MyChannelDeploy.UiTests;

/// <summary>Kategorien der Teststufen nach dem Baustein dotnet-tests.</summary>
internal static class Kategorie
{
    public const string Name = "Category";
    public const string Oberflaeche = "Funktion:oberflaeche";
}

/// <summary>
/// Stufe 3, Einheit oberflaeche: echte WPF-Fenster außerhalb des sichtbaren Desktops mit synthetischer ftp.md. Der Ablauf
/// braucht eine einzige WPF-Anwendung je Prozess und bleibt deshalb ein zusammenhängender Test.
/// </summary>
[Trait(Kategorie.Name, Kategorie.Oberflaeche)]
public sealed class OberflaechenTests
{
    [Fact(DisplayName = "WPF-Import, Profile und Zuordnungen schreiben gezielt zurück; Rahmen, Kopfzeilen und Bedienbarkeit bei langsamen Vorgängen stimmen")]
    public void ImportProfileZuordnungenUndBedienbarkeit() => UiContractTests.Run();
}
