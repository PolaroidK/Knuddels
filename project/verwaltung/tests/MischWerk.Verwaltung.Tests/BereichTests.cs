using System.IO;
using System.Text.Json;

namespace MischWerk.Verwaltung.Tests;

/// <summary>Stufe 1: Datengrenzen des Bereichs und Gültigkeit seiner PowerShell-Werkzeuge.</summary>
[Trait(Kategorie.Name, Kategorie.Grundlagen)]
public sealed class BereichTests
{
    [Fact(DisplayName = "Keine Zugangs-, Sitzungs- oder Schlüsseldateien in den Bereichsquellen")]
    public void KeineGeheimnisdateien()
    {
        var forbidden = Directory.EnumerateFiles(Testumgebung.AreaRoot, "*", SearchOption.AllDirectories)
            .Where(path => Path.GetFileName(path) is "firebase-client.json" or "firebase-config.json" or "session.bin" || Path.GetExtension(path) is ".pfx" or ".pem")
            .ToArray();
        Assert.True(forbidden.Length == 0, "Private Laufzeit- oder Geheimnisdateien in den Projektquellen: " + string.Join(", ", forbidden));
    }

    [Fact(DisplayName = "JSON-Dateien des Bereichs enthalten keine doppelten Schlüssel")]
    public void JsonOhneDoppelteSchluessel()
    {
        foreach (var file in Directory.EnumerateFiles(Testumgebung.AreaRoot, "*.json", SearchOption.AllDirectories))
        {
            using var document = JsonDocument.Parse(File.ReadAllText(file));
            AssertUnique(document.RootElement, file);
        }
    }

    static void AssertUnique(JsonElement element, string file)
    {
        if (element.ValueKind == JsonValueKind.Object)
        {
            var keys = new HashSet<string>(StringComparer.Ordinal);
            foreach (var property in element.EnumerateObject())
            {
                Assert.True(keys.Add(property.Name), $"Doppelter JSON-Schlüssel {property.Name} in {file}.");
                AssertUnique(property.Value, file);
            }
        }
        else if (element.ValueKind == JsonValueKind.Array)
            foreach (var item in element.EnumerateArray()) AssertUnique(item, file);
    }

    [Fact(DisplayName = "PowerShell-Werkzeuge des Bereichs sind syntaktisch gültig")]
    public void WerkzeugeSyntaktischGueltig()
    {
        foreach (var script in Directory.EnumerateFiles(Path.Combine(Testumgebung.AreaRoot, "tools"), "*.ps1"))
        {
            var (exitCode, output) = Testumgebung.Pwsh("-Command",
                $"$tokens = $null; $errors = $null; $null = [System.Management.Automation.Language.Parser]::ParseFile('{script.Replace("'", "''")}', [ref]$tokens, [ref]$errors); " +
                "if ($errors.Count) { $errors[0].Message; exit 1 }");
            Assert.True(exitCode == 0, $"PowerShell-Syntaxfehler in {Path.GetFileName(script)}: {output}");
        }
    }
}
