using System.IO;
using MischWerk.Verwaltung.Core.Services;

namespace MischWerk.Verwaltung.Tests;

/// <summary>Stufe 1: Übernahme des Datenordners bis Version 1.1 nach de.solvex.verwaltung, ausschließlich in einem eigenen Arbeitsordner.</summary>
[Trait(Kategorie.Name, Kategorie.Grundlagen)]
public sealed class DatenordnerTests : IDisposable
{
    readonly string _root = Testumgebung.NewWorkDirectory("datenordner");
    string LegacyParent => Path.Combine(_root, "MischWerk");
    string Legacy => Path.Combine(LegacyParent, "Verwaltung");
    string Target => Path.Combine(_root, ProductIdentity.ProductId);

    public void Dispose() => Testumgebung.Remove(_root);

    static void Config(string directory, string content = "{\"ProjectId\":\"radio-mischwerk\"}")
    {
        Directory.CreateDirectory(directory);
        File.WriteAllText(Path.Combine(directory, "firebase-config.json"), content);
    }

    [Fact(DisplayName = "Der bisherige Datenordner wird vollständig übernommen und danach entfernt")]
    public void UebernahmeVollstaendig()
    {
        Config(Legacy);
        Assert.True(ProductIdentity.MoveDataDirectory(Legacy, Target) == Target
            && File.ReadAllText(Path.Combine(Target, "firebase-config.json")) == "{\"ProjectId\":\"radio-mischwerk\"}",
            "Der bisherige Datenordner wird nicht vollständig an den Ort der Kennung übernommen.");
        Assert.True(!Directory.Exists(Legacy) && !Directory.Exists(LegacyParent), "Bisheriger Datenordner oder leerer Herstellerordner bleiben nach der Übernahme bestehen.");
        Assert.True(ProductIdentity.MoveDataDirectory(Legacy, Target) == Target, "Ein weiterer Start ohne Altstand verwendet nicht den neuen Ort.");
    }

    [Fact(DisplayName = "Ein leerer neuer Ordner hindert die Übernahme nicht; andere Programme im Herstellerordner bleiben")]
    public void LeererNeuerOrdner()
    {
        Config(Legacy);
        Directory.CreateDirectory(Path.Combine(LegacyParent, "Musikredaktion"));
        Directory.CreateDirectory(Target);
        Assert.True(ProductIdentity.MoveDataDirectory(Legacy, Target) == Target && File.Exists(Path.Combine(Target, "firebase-config.json"))
            && Directory.Exists(Path.Combine(LegacyParent, "Musikredaktion")),
            "Ein leerer neuer Ordner verhindert die Übernahme oder Daten anderer Programme gehen verloren.");
    }

    [Fact(DisplayName = "Ein belegter neuer Ort bleibt maßgeblich, der Altstand unberührt")]
    public void BelegterNeuerOrt()
    {
        Config(Legacy);
        Config(Target, "{}");
        Assert.True(ProductIdentity.MoveDataDirectory(Legacy, Target) == Target && File.ReadAllText(Path.Combine(Target, "firebase-config.json")) == "{}"
            && File.Exists(Path.Combine(Legacy, "firebase-config.json")),
            "Ein belegter neuer Ort wurde überschrieben oder der Altstand verändert.");
    }

    [Fact(DisplayName = "Bei geöffneten Dateien gilt der bisherige Ort ohne Teilkopie, der nächste Start holt die Übernahme nach")]
    public void GesperrteDateien()
    {
        Config(Legacy);
        string whileLocked;
        using (new FileStream(Path.Combine(Legacy, "firebase-config.json"), FileMode.Open, FileAccess.Read, FileShare.None))
            whileLocked = ProductIdentity.MoveDataDirectory(Legacy, Target);
        Assert.True(whileLocked == Legacy && !Directory.Exists(Target), "Bei geöffneten Dateien entsteht eine Teilkopie oder der bisherige Ort gilt nicht weiter.");
        Assert.True(ProductIdentity.MoveDataDirectory(Legacy, Target) == Target && File.Exists(Path.Combine(Target, "firebase-config.json")),
            "Der nächste Start holt die Übernahme nicht nach.");
    }

    [Fact(DisplayName = "Die lokale Clientkonfiguration liegt im Datenordner der Kennung")]
    public void KonfigurationImDatenordner() =>
        Assert.True(FirebaseOptions.LocalConfigPath == Path.Combine(ProductIdentity.DataRoot, "firebase-config.json")
            && ProductIdentity.DataRoot.EndsWith(Path.DirectorySeparatorChar + "de.solvex.verwaltung", StringComparison.Ordinal),
            "Die lokale Clientkonfiguration liegt nicht im Datenordner der Kennung.");
}
