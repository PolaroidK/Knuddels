using System.Text.Json;
using Xunit.Abstractions;

// Messungen teilen Prozessumgebung, Audiotakt und FFmpeg; sie laufen nacheinander.
[assembly: CollectionBehavior(DisableTestParallelization = true)]

/// <summary>Kategorien der Teststufen nach dem Baustein dotnet-tests.</summary>
internal static class Kategorie
{
    public const string Name = "Category";
    public const string Grundtest = "Grundtest";
    public const string AudioEngine = "Funktion:audio-engine";
    public const string Sprechtaste = "Funktion:sprechtaste";
    public const string Abnahme = "Abnahme";
}

/// <summary>Läuft nur auf einem isolierten GitHub-Runner, weil der Test echte Windows-Eingaben sendet.</summary>
internal sealed class GithubRunnerFactAttribute : FactAttribute
{
    public GithubRunnerFactAttribute()
    {
        if (Environment.GetEnvironmentVariable("GITHUB_ACTIONS") != "true" || Environment.GetEnvironmentVariable("RUNNER_ENVIRONMENT") != "github-hosted")
            Skip = "Echte Desktop-Eingaben nur auf einem isolierten GitHub-Runner.";
    }
}

/// <summary>Protokolliert die Messwerte einer Prüfung in der Testausgabe.</summary>
internal static class Messprotokoll
{
    public static void Schreiben(ITestOutputHelper output, object measurements) =>
        output.WriteLine(JsonSerializer.Serialize(measurements, new JsonSerializerOptions { WriteIndented = true }));
}
