using System.IO;
using System.Text.Json;

namespace MischWerk.Verwaltung.Tests;

/// <summary>
/// Stufe 3 (clientverbindung): tools/Set-FirebaseClient.ps1 übernimmt für den MSI-Bau ausschließlich die vier
/// freigegebenen Clientfelder. Das Skript läuft als Kopie in einem eigenen Arbeitsordner mit derselben Ordnertiefe,
/// damit eine abgelegte echte Verbindung unter build/verwaltung/config unberührt bleibt.
/// </summary>
[Trait(Kategorie.Name, Kategorie.Clientverbindung)]
public sealed class ClientverbindungTests : IDisposable
{
    readonly string _root = Testumgebung.NewWorkDirectory("clientverbindung");
    string Script => Path.Combine(_root, "project", "verwaltung", "tools", "Set-FirebaseClient.ps1");
    string Target => Path.Combine(_root, "build", "verwaltung", "config", "firebase-client.json");

    public ClientverbindungTests()
    {
        Directory.CreateDirectory(Path.GetDirectoryName(Script)!);
        File.Copy(Path.Combine(Testumgebung.AreaRoot, "tools", "Set-FirebaseClient.ps1"), Script);
    }

    public void Dispose() => Testumgebung.Remove(_root);

    string Source(string projectId)
    {
        var path = Path.Combine(_root, "quelle-" + Guid.NewGuid().ToString("N") + ".json");
        File.WriteAllText(path, JsonSerializer.Serialize(new { ApiKey = "synthetic-key", ProjectId = projectId, DatabaseId = "(default)", StorageBucket = "synthetic.example.invalid", Password = "darf-nicht-uebernommen-werden" }));
        return path;
    }

    [Fact(DisplayName = "Nur die vier freigegebenen Clientfelder werden abgelegt und mit -Remove wieder entfernt")]
    public void AblegenUndEntfernen()
    {
        var (exitCode, output) = Testumgebung.Pwsh("-File", Script, "-FirebaseConfigPath", Source("radio-mischwerk"));
        Assert.True(exitCode == 0, "Die Clientverbindung wurde nicht abgelegt: " + output);
        using (var document = JsonDocument.Parse(File.ReadAllText(Target)))
        {
            var names = document.RootElement.EnumerateObject().Select(property => property.Name).ToArray();
            Assert.Equal(["ApiKey", "ProjectId", "DatabaseId", "StorageBucket"], names);
            Assert.Equal("synthetic-key", document.RootElement.GetProperty("ApiKey").GetString());
        }
        (exitCode, output) = Testumgebung.Pwsh("-File", Script, "-Remove");
        Assert.True(exitCode == 0 && !File.Exists(Target), "Die abgelegte Clientverbindung wurde nicht entfernt: " + output);
    }

    [Fact(DisplayName = "Eine Clientdatei eines fremden Projekts wird abgelehnt")]
    public void FremdesProjekt()
    {
        var (exitCode, _) = Testumgebung.Pwsh("-File", Script, "-FirebaseConfigPath", Source("anderes-projekt"));
        Assert.True(exitCode != 0 && !File.Exists(Target), "Eine fremde Clientdatei wurde für den MSI-Bau übernommen.");
    }
}
