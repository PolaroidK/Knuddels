using System.Diagnostics;
using System.Security.Cryptography;
using System.Text;
using AntiExtremismusTool.Core;

namespace AntiExtremismusTool.Tests;

/// <summary>Stufe 1: unveränderter Katalogbestand und Bereichsstruktur.</summary>
[Trait(Kategorie.Name, Kategorie.Grundlagen)]
public sealed class GrundlagenTests
{
    [Fact(DisplayName = "Alle 148 Katalogregeln und ihre Herkunft sind erhalten")]
    public void KatalogregelnUndHerkunft()
    {
        var catalog = RuleCatalog.Load();
        Assert.Equal(148, catalog.Count);
        Assert.Equal(148, new AnalysisEngine().BaseRuleCount);
        Assert.Equal(114, catalog.Count(r => r.Source == "Katalog"));
        Assert.Equal(17, catalog.Count(r => r.Source == "Moderationskatalog"));
        Assert.Equal(13, catalog.Count(r => r.Source == "Wissensregel"));
        Assert.Equal(4, catalog.Count(r => r.Source == "Fallwissen"));
    }

    [Fact(DisplayName = "Kataloginhalt entspricht exakt der übernommenen Grundlage")]
    public void KataloginhaltUnveraendert() =>
        Assert.Equal("c6c48c4c269004f549ecc40590720f85f9e1189443d70c79ff37f1a2aa5cbb52",
            Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(RuleCatalog.ReadEmbeddedJson()))));

    [Fact(DisplayName = "Strukturprüfung tools/check-structure.ps1 besteht")]
    public async Task StrukturpruefungBesteht()
    {
        var area = Path.GetFullPath(Path.Combine(Aet.Testing.TestPaths.BuildRoot, "..", "..", "project", "anti-extremismus-tool"));
        var start = new ProcessStartInfo("pwsh") { RedirectStandardOutput = true, RedirectStandardError = true, WorkingDirectory = area };
        foreach (var argument in new[] { "-NoProfile", "-NonInteractive", "-File", Path.Combine(area, "tools", "check-structure.ps1") }) start.ArgumentList.Add(argument);
        using var process = Process.Start(start)!;
        var error = process.StandardError.ReadToEndAsync();
        var output = await process.StandardOutput.ReadToEndAsync();
        using var timeout = new CancellationTokenSource(TimeSpan.FromMinutes(1));
        await process.WaitForExitAsync(timeout.Token);
        Assert.True(process.ExitCode == 0, output + await error);
    }
}
