using AntiExtremismusTool.Core;

namespace AntiExtremismusTool.Tests;

/// <summary>Stufe 2: Chattext einordnen, eigene Regel speichern und nach erneutem Laden auswerten.</summary>
[Trait(Kategorie.Name, Kategorie.Grundtest)]
public sealed class GrundtestTests(Testordner ordner) : IClassFixture<Testordner>
{
    [Fact(DisplayName = "Eingabe wird eingeordnet; eigene Regel wirkt nach erneutem Laden und lässt sich entfernen")]
    public void EinordnenSpeichernNeuLaden()
    {
        var engine = new AnalysisEngine();
        Assert.Equal(DecisionLevel.Clear, engine.Analyze("Was bedeutet Jedem das Seine?").Level);
        var store = new KnowledgeStore(ordner.Neu("roundtrip"));
        var before = store.Load();
        var saved = store.Save([Regeln.Eigene()], before.Version);
        var loaded = new KnowledgeStore(Path.GetDirectoryName(store.FilePath)!).Load();
        Assert.Equal(saved.Version, loaded.Version);
        Assert.Single(loaded.Rules);
        Assert.Contains("Testbegriff", engine.Analyze("Prüfmarker", loaded.Rules).Terms);
        store.Save([], loaded.Version);
        Assert.Empty(store.Load().Rules);
    }
}
