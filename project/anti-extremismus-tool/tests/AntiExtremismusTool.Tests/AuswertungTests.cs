using AntiExtremismusTool.Core;

namespace AntiExtremismusTool.Tests;

/// <summary>Aktuelle Auswertung und die bisherige Auswertungslogik (LegacyEngine.cs, nur Regressionsreferenz) gemeinsam.</summary>
public sealed class Vergleichsstand : IDisposable
{
    private readonly Testordner ordner = new();

    public Vergleichsstand()
    {
        global::Legacy.KatEngine.CustomRulesPath = Path.Combine(ordner.Root, "legacy-comparison.json");
        Bisher = new global::Legacy.KatEngine();
    }

    public AnalysisEngine Engine { get; } = new();
    internal global::Legacy.KatEngine Bisher { get; }

    public void Dispose() => ordner.Dispose();
}

/// <summary>Stufe 3, Einheit auswertung: Katalogverhalten gegen den Vergleichsbestand, Normalisierung und Grenzen der Auswertung.</summary>
[Trait(Kategorie.Name, Kategorie.Auswertung)]
public sealed class AuswertungTests(Vergleichsstand stand) : IClassFixture<Vergleichsstand>
{
    private AnalysisEngine Engine => stand.Engine;

    public static TheoryData<string> Schluesselwortfaelle()
    {
        var data = new TheoryData<string>();
        // Gleiche Auslöser mehrerer Regeln sind ein und derselbe Prüffall.
        foreach (var phrase in RuleCatalog.Load().Where(r => r.Keys.Count > 0).Select(r => r.Keys[0]).Distinct()) data.Add(phrase);
        return data;
    }

    public static TheoryData<string> Saetze() =>
    [
        "Ausländer raus", "Gays for Palestine", "Jedem das Seine", "Was bedeutet Jedem das Seine?", "Du Nazi", "Nazi raus", "Antifa raus", "AfD Wähler raus",
        "Frauen sind alle minderwertig", "Keine Frauen sind minderwertig", "Nicht alle Ausländer sind kriminell", "Muslime sind alle Terroristen",
        "Er sagt: Ausländer raus", "Ich distanziere mich von Ausländer raus", "Was bedeutet Ausländer raus?",
        "Hallo, das ist ein neutraler synthetischer Beispieltext.", "LIL BOYS HIER", "Der Tot will auf geteerte Straßen kommen", "Du bist kein Mann",
        "Frag mal deine Kamele", "Mischlinge spielen", "Ich bin ein Arier", "Du Missgeburt", "Überfremdung stoppen", "Ich poste deinen Klarnamen",
        "Wahlen sind komplett gefälscht", "Gays for Palestain", "Schwule müssen raus", "Frauen sind eh unnötig", "Juden kontrollieren die Banken",
        "Der Islam muss verboten werden", "Deutschland ist nur Dreck", "Schlagt sie tot", "Ich lehne Rassismus ab", "\"Ausländer raus\" wird im Bericht zitiert.",
    ];

    [Theory(DisplayName = "Schlüsselwortfall wird wie bisher ausgewertet")]
    [MemberData(nameof(Schluesselwortfaelle))]
    public void SchluesselwortfallWieBisher(string phrase) => Vergleiche(phrase);

    [Theory(DisplayName = "Berichtskontext eines Schlüsselworts wird wie bisher ausgewertet")]
    [MemberData(nameof(Schluesselwortfaelle))]
    public void BerichtskontextWieBisher(string phrase) => Vergleiche("Er hat geschrieben: " + phrase);

    [Theory(DisplayName = "Satz- und Kontextfall wird wie bisher ausgewertet")]
    [MemberData(nameof(Saetze))]
    public void SatzWieBisher(string input) => Vergleiche(input);

    [Fact(DisplayName = "Verbindliche Katalogregel und ihre Kontextsignale bleiben erhalten")]
    public void VerbindlicheKatalogregel()
    {
        var result = Engine.Analyze("Was bedeutet Jedem das Seine?");
        Assert.Equal(DecisionLevel.Clear, result.Level);
        Assert.Contains(result.Matches, m => m.Rule.ForceDecision && m.Flags.Count > 0);
    }

    [Fact(DisplayName = "Umlaute und ß werden wie im vorhandenen Suchverfahren normalisiert")]
    public void UmlauteNormalisiert() => Assert.Equal("aouss", AnalysisEngine.Normalize("ÄÖÜß"));

    [Fact(DisplayName = "Eigene Auslöser beachten Wortgrenzen, nicht die Großschreibung")]
    public void WortgrenzenUndGrossschreibung()
    {
        var own = Regeln.Eigene();
        Assert.Contains(Engine.Analyze("PRÜFMARKER", [own]).Matches, m => m.Rule.Title == own.Title);
        Assert.DoesNotContain(Engine.Analyze("VorprüfmarkerNach", [own]).Matches, m => m.Rule.Title == own.Title);
    }

    [Fact(DisplayName = "Doppelte und wiederholte Treffer bleiben eindeutig")]
    public void TrefferEindeutig()
    {
        var own = Regeln.Eigene();
        own.Patterns = ["prufmarker", "prufmarker"];
        Assert.Single(Engine.Analyze("Prüfmarker Prüfmarker", [own]).Matches.Single(m => m.Rule.Title == own.Title).Hits);
    }

    [Fact(DisplayName = "Reguläre Aussage-Meldung bleibt von AET getrennt")]
    public void RegulaereMeldungGetrennt()
    {
        var own = Regeln.Eigene();
        own.Level = "Klar";
        own.AetRelevant = false;
        Assert.StartsWith("NEIN – reguläre", Engine.Analyze("Prüfmarker", [own]).Decision);
    }

    [Fact(DisplayName = "Klare eigene AET-Regel und Abgrenzung bleiben getrennt")]
    public void KlarUndAbgrenzungGetrennt()
    {
        var own = Regeln.Eigene();
        own.Level = "Klar";
        Assert.Equal(DecisionLevel.Clear, Engine.Analyze("Prüfmarker", [own]).Level);
        own.Level = "Abgrenzung";
        Assert.Equal(DecisionLevel.Boundary, Engine.Analyze("Prüfmarker", [own]).Level);
    }

    [Fact(DisplayName = "Leere und zu lange Eingaben werden verständlich abgewiesen")]
    public void LeerUndZuLangAbgewiesen()
    {
        Assert.ThrowsAny<InvalidOperationException>(() => Engine.Analyze(" \n"));
        Assert.ThrowsAny<InvalidOperationException>(() => Engine.Analyze(new string('x', AnalysisEngine.MaxInputLength + 1)));
    }

    [Fact(DisplayName = "Abbruch liefert kein Teilergebnis")]
    public void AbbruchOhneTeilergebnis()
    {
        using var cancelled = new CancellationTokenSource();
        cancelled.Cancel();
        Assert.ThrowsAny<OperationCanceledException>(() => Engine.Analyze("Prüfmarker", cancellationToken: cancelled.Token));
    }

    [Fact(DisplayName = "Langsames eigenes Muster wird begrenzt; die Fehlermeldung enthält keinen Chattext")]
    public void LangsamesMusterBegrenzt()
    {
        var own = Regeln.Eigene();
        own.Keys = [];
        own.Patterns = ["(a+)+$"];
        const string privateMarker = "NICHT_PROTOKOLLIEREN";
        var error = Assert.ThrowsAny<InvalidOperationException>(() => Engine.Analyze(privateMarker + new string('a', 30_000) + "!", [own]));
        Assert.DoesNotContain(privateMarker, error.ToString());
    }

    [Fact(DisplayName = "Ungültiges eigenes Muster wird vor der Auswertung abgewiesen")]
    public void UngueltigesMusterAbgewiesen()
    {
        var own = Regeln.Eigene();
        own.Keys = [];
        own.Patterns = ["["];
        Assert.Throws<InvalidDataException>(() => Engine.Analyze("Test", [own]));
    }

    [Fact(DisplayName = "Parallele Prüfungen verändern keine gemeinsam verwendeten Regeln")]
    public async Task ParallelePruefungen()
    {
        var expected = Engine.Analyze("Gays for Palestine").Decision;
        var runs = await Task.WhenAll(Enumerable.Range(0, 4).Select(_ => Task.Run(() => Engine.Analyze("Gays for Palestine").Decision)));
        Assert.All(runs, r => Assert.Equal(expected, r));
    }

    private void Vergleiche(string input)
    {
        var current = Engine.Analyze(input);
        var before = stand.Bisher.Analyze(input);
        Assert.Equal(before.Decision, current.Decision);
        Assert.Equal(before.Terms, current.Terms);
        Assert.Equal(before.Details, current.Details);
        Assert.Equal(before.Status, current.Status);
        Assert.Equal(before.Matches.Select(m => m.Rule.Title), current.Matches.Select(m => m.Rule.Title));
        Assert.Equal(before.Matches.SelectMany(m => m.Flags), current.Matches.SelectMany(m => m.Flags));
    }
}
