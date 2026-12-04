using AntiExtremismusTool.Core;

namespace AntiExtremismusTool.Tests;

/// <summary>Kategorien der Teststufen nach dem Baustein dotnet-tests.</summary>
internal static class Kategorie
{
    public const string Name = "Category";
    public const string Grundlagen = "Grundlagen";
    public const string Grundtest = "Grundtest";
    public const string Auswertung = "Funktion:auswertung";
    public const string Wissensspeicher = "Funktion:wissensspeicher";
    public const string Abnahme = "Abnahme";
}

/// <summary>
/// Eigener Prüfordner unter build/anti-extremismus-tool/test-runs/ je Testklasse; wird nach dem Lauf direkt gelöscht.
/// </summary>
public sealed class Testordner : IDisposable
{
    private readonly string parent = Path.Combine(Aet.Testing.TestPaths.BuildRoot, "test-runs");

    public Testordner()
    {
        Root = Path.Combine(parent, Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(Root);
    }

    public string Root { get; }

    public string Neu(string name) => Path.Combine(Root, name + "-" + Guid.NewGuid().ToString("N"));

    public void Dispose() => Aet.Testing.TestCleanup.Delete(Root, parent);
}

internal static class Regeln
{
    /// <summary>Synthetische eigene Regel mit einem eindeutigen Auslöser.</summary>
    public static Rule Eigene(string name = "Testregel", string marker = "Prüfmarker") => new()
    {
        Title = name, Display = "Eigenes Wissen: " + name, Term = "Testbegriff", Guide = "Nur synthetischer Prüffall.", Keys = [marker], Level = "Kontext",
    };
}
