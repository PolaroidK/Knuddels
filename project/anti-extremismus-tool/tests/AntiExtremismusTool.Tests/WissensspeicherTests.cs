using System.Text;
using System.Text.Json;
using AntiExtremismusTool.Core;

namespace AntiExtremismusTool.Tests;

/// <summary>Stufe 3, Einheit wissensspeicher: Speichern ohne Datenverlust und Übernahme früherer Wissensstände.</summary>
[Trait(Kategorie.Name, Kategorie.Wissensspeicher)]
public sealed class WissensspeicherTests(Testordner ordner) : IClassFixture<Testordner>
{
    private static Rule Own(string name = "Testregel") => Regeln.Eigene(name);

    [Fact(DisplayName = "Fehlender Wissensspeicher erzeugt beim Lesen keine Dateien")]
    public void FehlenderSpeicherOhneDateien()
    {
        var path = ordner.Neu("missing");
        Assert.Empty(new KnowledgeStore(path).Load().Rules);
        Assert.False(Directory.Exists(path));
    }

    [Fact(DisplayName = "Ungültige neue Regel überschreibt keinen vorhandenen Wissensstand")]
    public void UngueltigeRegelUeberschreibtNicht()
    {
        var store = new KnowledgeStore(ordner.Neu("invalid-write"));
        var saved = store.Save([Own()], "absent");
        var bytes = File.ReadAllBytes(store.FilePath);
        var own = Own();
        own.Patterns = ["["];
        Assert.Throws<InvalidDataException>(() => store.Save([own], saved.Version));
        Assert.Equal(bytes, File.ReadAllBytes(store.FilePath));
    }

    [Fact(DisplayName = "Zwischenzeitliche Änderungen einer Wissensdatei werden erhalten")]
    public void ZwischenzeitlicheAenderungErhalten()
    {
        var dir = ordner.Neu("concurrent");
        var first = new KnowledgeStore(dir);
        var second = new KnowledgeStore(dir);
        var saved = first.Save([Own()], "absent");
        second.Save([Own("Anderer Stand")], saved.Version);
        Assert.ThrowsAny<IOException>(() => first.Save([], saved.Version));
        Assert.Equal("Anderer Stand", first.Load().Rules.Single().Title);
    }

    [Fact(DisplayName = "Bisheriges Wissen wird bytegleich übernommen; die Altdatei wird erst danach entfernt")]
    public void BisherigesWissenBytegleich()
    {
        var legacyDir = ordner.Neu("old");
        Directory.CreateDirectory(legacyDir);
        var old = Path.Combine(legacyDir, "eigenes-wissen.json");
        var bytes = new UTF8Encoding(true).GetPreamble().Concat(Encoding.UTF8.GetBytes(JsonSerializer.Serialize(new[] { Own("Grüße für ÄÖÜß") }))).ToArray();
        File.WriteAllBytes(old, bytes);
        var store = new KnowledgeStore(ordner.Neu("new"), legacyDir);
        Assert.Equal("Grüße für ÄÖÜß", store.Load().Rules.Single().Title);
        Assert.True(store.Migrated && store.LegacyRemoved);
        Assert.Equal(bytes, File.ReadAllBytes(store.FilePath));
        Assert.False(File.Exists(old) || Directory.Exists(legacyDir));
        Assert.Empty(Directory.EnumerateFiles(Path.GetDirectoryName(store.FilePath)!, "*.migration-*"));
    }

    [Fact(DisplayName = "Ein neuer Wissensstand hat Vorrang; die alte Datei wird nicht ausgelesen")]
    public void NeuerStandHatVorrang()
    {
        var legacyDir = ordner.Neu("old-invalid");
        Directory.CreateDirectory(legacyDir);
        File.WriteAllText(Path.Combine(legacyDir, "eigenes-wissen.json"), "ungültig");
        var store = new KnowledgeStore(ordner.Neu("already-new"), legacyDir);
        store.Save([Own("Neuer Stand")], "absent");
        Assert.Equal("Neuer Stand", store.Load().Rules.Single().Title);
        Assert.False(store.Migrated);
    }

    [Fact(DisplayName = "Defekte Altdatei wird weder verändert noch als leeres Wissen übernommen")]
    public void DefekteAltdateiUnveraendert()
    {
        var legacyDir = ordner.Neu("broken-old");
        Directory.CreateDirectory(legacyDir);
        var old = Path.Combine(legacyDir, "eigenes-wissen.json");
        File.WriteAllText(old, "{defekt");
        var store = new KnowledgeStore(ordner.Neu("broken-new"), legacyDir);
        Assert.Throws<InvalidDataException>(() => store.Load());
        Assert.False(File.Exists(store.FilePath));
        Assert.Equal("{defekt", File.ReadAllText(old));
    }

    [Fact(DisplayName = "Defekte aktuelle Wissensdatei bleibt bei Lesefehler erhalten")]
    public void DefekteAktuelleDateiErhalten()
    {
        var dir = ordner.Neu("broken-current");
        Directory.CreateDirectory(dir);
        var store = new KnowledgeStore(dir);
        File.WriteAllBytes(store.FilePath, [0xff, 0xfe, 0x01]);
        var bytes = File.ReadAllBytes(store.FilePath);
        Assert.Throws<InvalidDataException>(() => store.Load());
        Assert.Equal(bytes, File.ReadAllBytes(store.FilePath));
    }

    [Fact(DisplayName = "Historische einzelne Textwerte und unbekannte Zusatzfelder bleiben lesbar")]
    public void HistorischeWerteUndZusatzfelder()
    {
        var dir = ordner.Neu("scalar");
        Directory.CreateDirectory(dir);
        var store = new KnowledgeStore(dir);
        File.WriteAllText(store.FilePath, "[{\"Title\":\"Grüße\",\"Term\":\"Test\",\"Level\":\"Kontext\",\"Patterns\":\"prufmarker\",\"EigeneNotiz\":\"ÄÖÜß\"}]");
        var snapshot = store.Load();
        Assert.Equal("prufmarker", snapshot.Rules.Single().Patterns.Single());
        store.Save(snapshot.Rules, snapshot.Version);
        Assert.Contains("ÄÖÜß", File.ReadAllText(store.FilePath));
        Assert.Equal("ÄÖÜß", store.Load().Rules.Single().AdditionalData!["EigeneNotiz"].GetString());
    }

    [Fact(DisplayName = "Die Auswertung speichert keinen Chattext und keine Ergebnisse")]
    public void AuswertungSpeichertNichts()
    {
        var dir = ordner.Neu("private");
        Directory.CreateDirectory(dir);
        var store = new KnowledgeStore(dir);
        _ = new AnalysisEngine().Analyze("Nur ein synthetischer privater Testtext", store.Load().Rules);
        Assert.Empty(Directory.EnumerateFileSystemEntries(dir));
    }

    [Fact(DisplayName = "Gesperrtes Ziel erhält die vorherige Datei und entfernt die temporäre Schreibkopie")]
    public void GesperrtesZielErhaeltDatei()
    {
        var dir = ordner.Neu("locked");
        var store = new KnowledgeStore(dir);
        var saved = store.Save([Own()], "absent");
        var before = File.ReadAllBytes(store.FilePath);
        using (new FileStream(store.FilePath, FileMode.Open, FileAccess.Read, FileShare.Read))
            Assert.ThrowsAny<IOException>(() => store.Save([Own("Anderer Stand")], saved.Version));
        Assert.Equal(before, File.ReadAllBytes(store.FilePath));
        Assert.Empty(Directory.EnumerateFiles(dir, "*.write-*"));
    }

    [Fact(DisplayName = "Ein Ordner anstelle der Wissensdatei wird nicht als leeres Wissen behandelt")]
    public void OrdnerStattDatei()
    {
        var store = new KnowledgeStore(ordner.Neu("directory-target"));
        Directory.CreateDirectory(store.FilePath);
        var marker = Path.Combine(store.FilePath, "vorhanden.txt");
        File.WriteAllText(marker, "unverändert");
        Assert.Throws<InvalidDataException>(() => store.Load());
        Assert.Throws<InvalidDataException>(() => store.Save([Own()], "absent"));
        Assert.Equal("unverändert", File.ReadAllText(marker));
    }

    [Fact(DisplayName = "Namenskorrektur übernimmt Wissen aus dem bisherigen AET-Profil bytegleich")]
    public void NamenskorrekturUebernimmtAetProfil()
    {
        var local = ordner.Neu("renamed-aet");
        var old = Path.Combine(local, "AntiExtremisTool");
        var older = Path.Combine(local, "Knuddels-Aussage");
        var previous = new KnowledgeStore(old);
        previous.Save([Own("Vorheriges AET")], "absent");
        new KnowledgeStore(older).Save([Own("Älteres KAT")], "absent");
        var bytes = File.ReadAllBytes(previous.FilePath);
        var current = KnowledgeStore.ForBaseDirectory(local);
        var loaded = current.Load();
        Assert.Equal(Path.Combine(local, "de.solvex.antiextremismustool", "eigenes-wissen.json"), current.FilePath);
        Assert.Equal("Vorheriges AET", loaded.Rules.Single().Title);
        Assert.Equal(bytes, File.ReadAllBytes(current.FilePath));
        Assert.False(Directory.Exists(old));
        Assert.Equal("Älteres KAT", new KnowledgeStore(older).Load().Rules.Single().Title);
    }

    [Fact(DisplayName = "Namenskorrektur erhält vorhandenes neues Wissen vor beiden Vorgängern")]
    public void NamenskorrekturErhaeltNeuesWissen()
    {
        var local = ordner.Neu("new-name-priority");
        new KnowledgeStore(Path.Combine(local, "AntiExtremisTool")).Save([Own("Vorheriges AET")], "absent");
        var current = KnowledgeStore.ForBaseDirectory(local);
        current.Save([Own("Neuer Stand")], "absent");
        Assert.Equal("Neuer Stand", current.Load().Rules.Single().Title);
        Assert.False(current.Migrated);
    }

    [Fact(DisplayName = "Defektes früheres AET-Wissen wird nicht durch älteres KAT-Wissen verdeckt")]
    public void DefektesAetWissenNichtVerdeckt()
    {
        var local = ordner.Neu("bad-previous-aet");
        var old = Path.Combine(local, "AntiExtremisTool");
        Directory.CreateDirectory(old);
        File.WriteAllText(Path.Combine(old, "eigenes-wissen.json"), "defekt");
        new KnowledgeStore(Path.Combine(local, "Knuddels-Aussage")).Save([Own()], "absent");
        var current = KnowledgeStore.ForBaseDirectory(local);
        Assert.Throws<InvalidDataException>(() => current.Load());
        Assert.False(File.Exists(current.FilePath));
        Assert.Equal("defekt", File.ReadAllText(Path.Combine(old, "eigenes-wissen.json")));
    }

    [Fact(DisplayName = "Solvex-Kennung übernimmt Wissen aus dem bisherigen Ordner AntiExtremismusTool und räumt den Altordner auf")]
    public void SolvexKennungUebernimmtAltordner()
    {
        var local = ordner.Neu("solvex-id");
        var old = Path.Combine(local, "AntiExtremismusTool");
        var previous = new KnowledgeStore(old);
        previous.Save([Own("Stand 1.0")], "absent");
        new KnowledgeStore(Path.Combine(local, "AntiExtremisTool")).Save([Own("Noch älter")], "absent");
        var bytes = File.ReadAllBytes(previous.FilePath);
        var current = KnowledgeStore.ForBaseDirectory(local);
        Assert.Equal("de.solvex.antiextremismustool", AppIdentity.Id);
        Assert.Equal(Path.Combine(local, AppIdentity.Id, "eigenes-wissen.json"), current.FilePath);
        Assert.Equal("Stand 1.0", current.Load().Rules.Single().Title);
        Assert.True(current.Migrated && current.LegacyRemoved);
        Assert.Equal(bytes, File.ReadAllBytes(current.FilePath));
        Assert.False(Directory.Exists(old));
        var again = KnowledgeStore.ForBaseDirectory(local);
        Assert.Equal("Stand 1.0", again.Load().Rules.Single().Title);
        Assert.False(again.Migrated);
    }

    [Fact(DisplayName = "Fremde Dateien im Altordner bleiben nach der Übernahme erhalten")]
    public void FremdeDateienBleiben()
    {
        var local = ordner.Neu("solvex-foreign");
        var old = Path.Combine(local, "AntiExtremismusTool");
        new KnowledgeStore(old).Save([Own("Stand 1.0")], "absent");
        var foreign = Path.Combine(old, "notiz.txt");
        File.WriteAllText(foreign, "bleibt");
        var current = KnowledgeStore.ForBaseDirectory(local);
        Assert.Equal("Stand 1.0", current.Load().Rules.Single().Title);
        Assert.True(current.LegacyRemoved);
        Assert.False(File.Exists(Path.Combine(old, "eigenes-wissen.json")));
        Assert.Equal("bleibt", File.ReadAllText(foreign));
    }

    [Fact(DisplayName = "Vorhandenes Wissen am neuen Ort verhindert Übernahme und Löschen des Altbestands")]
    public void NeuerOrtVerhindertUebernahme()
    {
        var local = ordner.Neu("solvex-existing");
        var previous = new KnowledgeStore(Path.Combine(local, "AntiExtremismusTool"));
        previous.Save([Own("Stand 1.0")], "absent");
        var bytes = File.ReadAllBytes(previous.FilePath);
        var current = KnowledgeStore.ForBaseDirectory(local);
        current.Save([Own("Neuer Stand")], "absent");
        Assert.Equal("Neuer Stand", current.Load().Rules.Single().Title);
        Assert.False(current.Migrated);
        Assert.Equal(bytes, File.ReadAllBytes(previous.FilePath));
    }

    [Fact(DisplayName = "Gesperrte Altdatei: Übernahme gilt, die Altdatei bleibt unverändert erhalten")]
    public void GesperrteAltdatei()
    {
        var local = ordner.Neu("solvex-locked");
        var previous = new KnowledgeStore(Path.Combine(local, "AntiExtremismusTool"));
        previous.Save([Own("Stand 1.0")], "absent");
        var bytes = File.ReadAllBytes(previous.FilePath);
        var current = KnowledgeStore.ForBaseDirectory(local);
        using (new FileStream(previous.FilePath, FileMode.Open, FileAccess.Read, FileShare.Read))
        {
            Assert.Equal("Stand 1.0", current.Load().Rules.Single().Title);
            Assert.True(current.Migrated && !current.LegacyRemoved);
        }
        Assert.Equal(bytes, File.ReadAllBytes(previous.FilePath));
        Assert.Equal(bytes, File.ReadAllBytes(current.FilePath));
    }
}
