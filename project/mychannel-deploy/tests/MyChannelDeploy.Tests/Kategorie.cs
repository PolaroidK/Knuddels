// Die übernommenen Monitor- und Zeitprüfungen liefen bisher nacheinander; parallele Klassen würden sie verfälschen.
[assembly: CollectionBehavior(DisableTestParallelization = true)]

namespace MyChannelDeploy.Tests;

/// <summary>Kategorien der Teststufen nach dem Baustein dotnet-tests.</summary>
internal static class Kategorie
{
    public const string Name = "Category";
    public const string Grundlagen = "Grundlagen";
    public const string Grundtest = "Grundtest";
    public const string Abgleich = "Funktion:abgleich";
    public const string Daten = "Funktion:daten";
    public const string Freigabe = "Funktion:freigabe";
    public const string Import = "Funktion:import";
    public const string Abnahme = "Abnahme";
}
