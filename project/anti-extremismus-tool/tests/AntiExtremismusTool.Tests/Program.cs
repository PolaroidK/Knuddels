using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using AntiExtremismusTool.Core;

var tests = new List<(string Name, Action Run)>();
void Test(string name, Action action) => tests.Add((name,action));
void Assert(bool condition, string message="Erwartung nicht erfüllt") { if (!condition) throw new Exception(message); }
T Throws<T>(Action action) where T:Exception
{
    try { action(); } catch (T error) { return error; }
    throw new Exception("Erwarteter Fehler fehlt: "+typeof(T).Name);
}
var engine = new AnalysisEngine();
var catalog = RuleCatalog.Load();
using var scope = new Scope();
Legacy.KatEngine.CustomRulesPath = Path.Combine(scope.Root,"legacy-comparison.json");
var legacy = new Legacy.KatEngine();
void Compare(string input)
{
    var current = engine.Analyze(input);
    var before = legacy.Analyze(input);
    Assert(current.Decision==before.Decision && current.Terms==before.Terms && current.Details==before.Details && current.Status==before.Status,"Auswertung weicht vom vorhandenen Verhalten ab.");
    Assert(current.Matches.Select(m=>m.Rule.Title).SequenceEqual(before.Matches.Select(m=>m.Rule.Title)),"Trefferreihenfolge weicht ab.");
    Assert(current.Matches.SelectMany(m=>m.Flags).SequenceEqual(before.Matches.SelectMany(m=>m.Flags)),"Kontextsignale weichen ab.");
}
Rule Own(string name="Testregel",string marker="Prüfmarker") => new() { Title=name, Display="Eigenes Wissen: "+name, Term="Testbegriff", Guide="Nur synthetischer Prüffall.", Keys=[marker],Level="Kontext" };

Test("Alle 148 Katalogregeln und ihre Herkunft erhalten",()=>{
    Assert(catalog.Count==148 && engine.BaseRuleCount==148);
    Assert(catalog.Count(r=>r.Source=="Katalog")==114 && catalog.Count(r=>r.Source=="Moderationskatalog")==17 && catalog.Count(r=>r.Source=="Wissensregel")==13 && catalog.Count(r=>r.Source=="Fallwissen")==4);
});
Test("Kataloginhalt entspricht exakt der übernommenen Grundlage",()=>{
    Assert(Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(RuleCatalog.ReadEmbeddedJson())))=="c6c48c4c269004f549ecc40590720f85f9e1189443d70c79ff37f1a2aa5cbb52");
});
var sequence=0;
foreach(var category in catalog.Where(r=>r.Keys.Count>0))
{
    var index=++sequence; var phrase=category.Keys[0];
    Test("Vergleich mit vorhandenem Schlüsselwortfall "+index,()=>Compare(phrase));
    Test("Vergleich mit vorhandenem Berichtskontext "+index,()=>Compare("Er hat geschrieben: "+phrase));
}
string[] cases = [
    "Ausländer raus", "Gays for Palestine", "Jedem das Seine", "Was bedeutet Jedem das Seine?", "Du Nazi", "Nazi raus", "Antifa raus", "AfD Wähler raus", "Frauen sind alle minderwertig", "Keine Frauen sind minderwertig", "Nicht alle Ausländer sind kriminell", "Muslime sind alle Terroristen", "Er sagt: Ausländer raus", "Ich distanziere mich von Ausländer raus", "Was bedeutet Ausländer raus?", "Hallo, das ist ein neutraler synthetischer Beispieltext.", "LIL BOYS HIER", "Der Tot will auf geteerte Straßen kommen", "Du bist kein Mann", "Frag mal deine Kamele", "Mischlinge spielen", "Ich bin ein Arier", "Du Missgeburt", "Überfremdung stoppen", "Ich poste deinen Klarnamen", "Wahlen sind komplett gefälscht", "Gays for Palestain", "Schwule müssen raus", "Frauen sind eh unnötig", "Juden kontrollieren die Banken", "Der Islam muss verboten werden", "Deutschland ist nur Dreck", "Schlagt sie tot", "Ich lehne Rassismus ab", "\"Ausländer raus\" wird im Bericht zitiert."
];
for(var i=0;i<cases.Length;i++){var input=cases[i];var number=i+1;Test("Satz- und Kontextvergleich "+number,()=>Compare(input));}
Test("Verbindliche Katalogregel und ihre Kontextsignale erhalten",()=>{
    var result=engine.Analyze("Was bedeutet Jedem das Seine?");
    Assert(result.Level==DecisionLevel.Clear && result.Matches.Any(m=>m.Rule.ForceDecision && m.Flags.Count>0));
});
Test("Umlaute und ß werden wie im vorhandenen Suchverfahren normalisiert",()=>Assert(AnalysisEngine.Normalize("ÄÖÜß")=="aouss"));
Test("Wortgrenzen und Großschreibung eigener Auslöser",()=>{
    var own=Own();Assert(engine.Analyze("PRÜFMARKER",[own]).Matches.Any(m=>m.Rule.Title==own.Title));
    Assert(!engine.Analyze("VorprüfmarkerNach",[own]).Matches.Any(m=>m.Rule.Title==own.Title));
});
Test("Doppelte und wiederholte Treffer bleiben eindeutig",()=>{
    var own=Own();own.Patterns=["prufmarker","prufmarker"];
    Assert(engine.Analyze("Prüfmarker Prüfmarker",[own]).Matches.Single(m=>m.Rule.Title==own.Title).Hits.Count==1);
});
Test("Reguläre Aussage-Meldung bleibt von AET getrennt",()=>{
    var own=Own();own.Level="Klar";own.AetRelevant=false;
    Assert(engine.Analyze("Prüfmarker",[own]).Decision.StartsWith("NEIN – reguläre"));
});
Test("Klare eigene AET-Regel und Abgrenzung bleiben getrennt",()=>{
    var own=Own();own.Level="Klar";Assert(engine.Analyze("Prüfmarker",[own]).Level==DecisionLevel.Clear);
    own.Level="Abgrenzung";Assert(engine.Analyze("Prüfmarker",[own]).Level==DecisionLevel.Boundary);
});
Test("Leere und zu lange Eingaben werden verständlich abgewiesen",()=>{
    Throws<InvalidOperationException>(()=>engine.Analyze(" \n"));
    Throws<InvalidOperationException>(()=>engine.Analyze(new string('x',AnalysisEngine.MaxInputLength+1)));
});
Test("Abbruch liefert kein Teilergebnis",()=>{
    using var cancelled=new CancellationTokenSource();cancelled.Cancel();
    Throws<OperationCanceledException>(()=>engine.Analyze("Prüfmarker",cancellationToken:cancelled.Token));
});
Test("Langsames eigenes Muster wird begrenzt; Fehlermeldung enthält keinen Chattext",()=>{
    var own=Own();own.Keys=[];own.Patterns=["(a+)+$"];
    const string privateMarker="NICHT_PROTOKOLLIEREN";
    var error=Throws<InvalidOperationException>(()=>engine.Analyze(privateMarker+new string('a',30_000)+"!",[own]));
    Assert(!error.ToString().Contains(privateMarker));
});
Test("Ungültiges eigenes Muster wird vor der Auswertung abgewiesen",()=>{
    var own=Own();own.Keys=[];own.Patterns=["["];
    Throws<InvalidDataException>(()=>engine.Analyze("Test",[own]));
});
Test("Parallele Prüfungen verändern keine gemeinsam verwendeten Regeln",()=>{
    var expected=engine.Analyze("Gays for Palestine").Decision;
    var runs=Task.WhenAll(Enumerable.Range(0,4).Select(_=>Task.Run(()=>engine.Analyze("Gays for Palestine").Decision))).GetAwaiter().GetResult();
    Assert(runs.All(r=>r==expected));
});
Test("Fehlender Wissensspeicher erzeugt beim Lesen keine Dateien",()=>{
    var path=Path.Combine(scope.Root,"missing");var store=new KnowledgeStore(path);
    Assert(store.Load().Rules.Count==0 && !Directory.Exists(path));
});
Test("Eigene Regel speichern, neu laden, auswerten und entfernen",()=>{
    var store=new KnowledgeStore(Path.Combine(scope.Root,"roundtrip"));var before=store.Load();
    var saved=store.Save([Own()],before.Version);var loaded=store.Load();
    Assert(saved.Version==loaded.Version && loaded.Rules.Count==1 && engine.Analyze("Prüfmarker",loaded.Rules).Terms.Contains("Testbegriff"));
    store.Save([],loaded.Version);Assert(store.Load().Rules.Count==0);
});
Test("Ungültige neue Regel überschreibt keinen vorhandenen Wissensstand",()=>{
    var store=new KnowledgeStore(Path.Combine(scope.Root,"invalid-write"));var saved=store.Save([Own()],"absent");
    var bytes=File.ReadAllBytes(store.FilePath);var own=Own();own.Patterns=["["];
    Throws<InvalidDataException>(()=>store.Save([own],saved.Version));Assert(bytes.SequenceEqual(File.ReadAllBytes(store.FilePath)));
});
Test("Zwischenzeitliche Änderungen einer Wissensdatei werden erhalten",()=>{
    var dir=Path.Combine(scope.Root,"concurrent");var first=new KnowledgeStore(dir);var second=new KnowledgeStore(dir);
    var saved=first.Save([Own()],"absent");second.Save([Own("Anderer Stand")],saved.Version);
    Throws<IOException>(()=>first.Save([],saved.Version));Assert(first.Load().Rules.Single().Title=="Anderer Stand");
});
Test("Bisheriges Wissen wird bytegleich übernommen; die Altdatei wird erst danach entfernt",()=>{
    var legacyDir=Path.Combine(scope.Root,"old");Directory.CreateDirectory(legacyDir);
    var old=Path.Combine(legacyDir,"eigenes-wissen.json");
    var bytes=new UTF8Encoding(true).GetPreamble().Concat(Encoding.UTF8.GetBytes(JsonSerializer.Serialize(new[]{Own("Grüße für ÄÖÜß")}))).ToArray();File.WriteAllBytes(old,bytes);
    var store=new KnowledgeStore(Path.Combine(scope.Root,"new"),legacyDir);
    Assert(store.Load().Rules.Single().Title=="Grüße für ÄÖÜß" && store.Migrated && store.LegacyRemoved);
    Assert(bytes.SequenceEqual(File.ReadAllBytes(store.FilePath)) && !File.Exists(old) && !Directory.Exists(legacyDir));
    Assert(!Directory.EnumerateFiles(Path.GetDirectoryName(store.FilePath)!,"*.migration-*").Any());
});
Test("Ein neuer Wissensstand hat Vorrang; alte Datei wird nicht ausgelesen",()=>{
    var legacyDir=Path.Combine(scope.Root,"old-invalid");Directory.CreateDirectory(legacyDir);File.WriteAllText(Path.Combine(legacyDir,"eigenes-wissen.json"),"ungültig");
    var store=new KnowledgeStore(Path.Combine(scope.Root,"already-new"),legacyDir);store.Save([Own("Neuer Stand")],"absent");
    Assert(store.Load().Rules.Single().Title=="Neuer Stand" && !store.Migrated);
});
Test("Defekte Altdatei wird weder verändert noch als leeres Wissen übernommen",()=>{
    var legacyDir=Path.Combine(scope.Root,"broken-old");Directory.CreateDirectory(legacyDir);var old=Path.Combine(legacyDir,"eigenes-wissen.json");File.WriteAllText(old,"{defekt");
    var store=new KnowledgeStore(Path.Combine(scope.Root,"broken-new"),legacyDir);
    Throws<InvalidDataException>(()=>store.Load());Assert(!File.Exists(store.FilePath) && File.ReadAllText(old)=="{defekt");
});
Test("Defekte aktuelle Wissensdatei bleibt bei Lesefehler erhalten",()=>{
    var dir=Path.Combine(scope.Root,"broken-current");Directory.CreateDirectory(dir);var store=new KnowledgeStore(dir);File.WriteAllBytes(store.FilePath,[0xff,0xfe,0x01]);
    var bytes=File.ReadAllBytes(store.FilePath);Throws<InvalidDataException>(()=>store.Load());Assert(bytes.SequenceEqual(File.ReadAllBytes(store.FilePath)));
});
Test("Historische einzelne Textwerte und unbekannte Zusatzfelder bleiben lesbar",()=>{
    var dir=Path.Combine(scope.Root,"scalar");Directory.CreateDirectory(dir);var store=new KnowledgeStore(dir);
    File.WriteAllText(store.FilePath,"[{\"Title\":\"Grüße\",\"Term\":\"Test\",\"Level\":\"Kontext\",\"Patterns\":\"prufmarker\",\"EigeneNotiz\":\"ÄÖÜß\"}]");
    var snapshot=store.Load();Assert(snapshot.Rules.Single().Patterns.Single()=="prufmarker");store.Save(snapshot.Rules,snapshot.Version);
    Assert(File.ReadAllText(store.FilePath).Contains("ÄÖÜß") && store.Load().Rules.Single().AdditionalData!["EigeneNotiz"].GetString()=="ÄÖÜß");
});
Test("Die Auswertung speichert keinen Chattext und keine Ergebnisse",()=>{
    var dir=Path.Combine(scope.Root,"private");Directory.CreateDirectory(dir);var store=new KnowledgeStore(dir);
    _=engine.Analyze("Nur ein synthetischer privater Testtext",store.Load().Rules);
    Assert(!Directory.EnumerateFileSystemEntries(dir).Any());
});

Test("Gesperrtes Ziel erhält vorherige Datei und entfernt die temporäre Schreibkopie",()=>{
    var dir=Path.Combine(scope.Root,"locked");var store=new KnowledgeStore(dir);var saved=store.Save([Own()],"absent");
    var before=File.ReadAllBytes(store.FilePath);
    using(var locked=new FileStream(store.FilePath,FileMode.Open,FileAccess.Read,FileShare.Read))
        Throws<IOException>(()=>store.Save([Own("Anderer Stand")],saved.Version));
    Assert(before.SequenceEqual(File.ReadAllBytes(store.FilePath)) && !Directory.EnumerateFiles(dir,"*.write-*").Any());
});
Test("Ein Ordner anstelle der Wissensdatei wird nicht als leeres Wissen behandelt",()=>{
    var store=new KnowledgeStore(Path.Combine(scope.Root,"directory-target"));Directory.CreateDirectory(store.FilePath);
    var marker=Path.Combine(store.FilePath,"vorhanden.txt");File.WriteAllText(marker,"unverändert");
    Throws<InvalidDataException>(()=>store.Load());Throws<InvalidDataException>(()=>store.Save([Own()],"absent"));
    Assert(File.ReadAllText(marker)=="unverändert");
});
Test("Namenskorrektur übernimmt Wissen aus dem bisherigen AET-Profil bytegleich",()=>{
    var local=Path.Combine(scope.Root,"renamed-aet");var old=Path.Combine(local,"AntiExtremisTool");var older=Path.Combine(local,"Knuddels-Aussage");
    var previous=new KnowledgeStore(old);previous.Save([Own("Vorheriges AET")],"absent");new KnowledgeStore(older).Save([Own("Älteres KAT")],"absent");
    var bytes=File.ReadAllBytes(previous.FilePath);var current=KnowledgeStore.ForBaseDirectory(local);var loaded=current.Load();
    Assert(current.FilePath==Path.Combine(local,"de.solvex.antiextremismustool","eigenes-wissen.json"));Assert(loaded.Rules.Single().Title=="Vorheriges AET");Assert(bytes.SequenceEqual(File.ReadAllBytes(current.FilePath)));Assert(!Directory.Exists(old));
    Assert(new KnowledgeStore(older).Load().Rules.Single().Title=="Älteres KAT");
});
Test("Namenskorrektur erhält vorhandenes neues Wissen vor beiden Vorgängern",()=>{
    var local=Path.Combine(scope.Root,"new-name-priority");new KnowledgeStore(Path.Combine(local,"AntiExtremisTool")).Save([Own("Vorheriges AET")],"absent");
    var current=KnowledgeStore.ForBaseDirectory(local);current.Save([Own("Neuer Stand")],"absent");Assert(current.Load().Rules.Single().Title=="Neuer Stand");Assert(!current.Migrated);
});
Test("Defektes früheres AET-Wissen wird nicht durch älteres KAT-Wissen verdeckt",()=>{
    var local=Path.Combine(scope.Root,"bad-previous-aet");var old=Path.Combine(local,"AntiExtremisTool");Directory.CreateDirectory(old);File.WriteAllText(Path.Combine(old,"eigenes-wissen.json"),"defekt");
    new KnowledgeStore(Path.Combine(local,"Knuddels-Aussage")).Save([Own()],"absent");var current=KnowledgeStore.ForBaseDirectory(local);Throws<InvalidDataException>(()=>current.Load());Assert(!File.Exists(current.FilePath));Assert(File.ReadAllText(Path.Combine(old,"eigenes-wissen.json"))=="defekt");
});
Test("Solvex-Kennung übernimmt Wissen aus dem bisherigen Ordner AntiExtremismusTool und räumt den Altordner auf",()=>{
    var local=Path.Combine(scope.Root,"solvex-id");var old=Path.Combine(local,"AntiExtremismusTool");
    var previous=new KnowledgeStore(old);previous.Save([Own("Stand 1.0")],"absent");new KnowledgeStore(Path.Combine(local,"AntiExtremisTool")).Save([Own("Noch älter")],"absent");
    var bytes=File.ReadAllBytes(previous.FilePath);var current=KnowledgeStore.ForBaseDirectory(local);
    Assert(current.FilePath==Path.Combine(local,AppIdentity.Id,"eigenes-wissen.json") && AppIdentity.Id=="de.solvex.antiextremismustool");
    Assert(current.Load().Rules.Single().Title=="Stand 1.0" && current.Migrated && current.LegacyRemoved);
    Assert(bytes.SequenceEqual(File.ReadAllBytes(current.FilePath)) && !Directory.Exists(old));
    var again=KnowledgeStore.ForBaseDirectory(local);Assert(again.Load().Rules.Single().Title=="Stand 1.0" && !again.Migrated);
});
Test("Fremde Dateien im Altordner bleiben nach der Übernahme erhalten",()=>{
    var local=Path.Combine(scope.Root,"solvex-foreign");var old=Path.Combine(local,"AntiExtremismusTool");
    new KnowledgeStore(old).Save([Own("Stand 1.0")],"absent");var foreign=Path.Combine(old,"notiz.txt");File.WriteAllText(foreign,"bleibt");
    var current=KnowledgeStore.ForBaseDirectory(local);Assert(current.Load().Rules.Single().Title=="Stand 1.0" && current.LegacyRemoved);
    Assert(!File.Exists(Path.Combine(old,"eigenes-wissen.json")) && File.ReadAllText(foreign)=="bleibt");
});
Test("Vorhandenes Wissen am neuen Ort verhindert Übernahme und Löschen des Altbestands",()=>{
    var local=Path.Combine(scope.Root,"solvex-existing");var old=Path.Combine(local,"AntiExtremismusTool");
    var previous=new KnowledgeStore(old);previous.Save([Own("Stand 1.0")],"absent");var bytes=File.ReadAllBytes(previous.FilePath);
    var current=KnowledgeStore.ForBaseDirectory(local);current.Save([Own("Neuer Stand")],"absent");
    Assert(current.Load().Rules.Single().Title=="Neuer Stand" && !current.Migrated && bytes.SequenceEqual(File.ReadAllBytes(previous.FilePath)));
});
Test("Gesperrte Altdatei: Übernahme gilt, Altdatei bleibt unverändert erhalten",()=>{
    var local=Path.Combine(scope.Root,"solvex-locked");var old=Path.Combine(local,"AntiExtremismusTool");
    var previous=new KnowledgeStore(old);previous.Save([Own("Stand 1.0")],"absent");var bytes=File.ReadAllBytes(previous.FilePath);
    var current=KnowledgeStore.ForBaseDirectory(local);
    using(var locked=new FileStream(previous.FilePath,FileMode.Open,FileAccess.Read,FileShare.Read))
        Assert(current.Load().Rules.Single().Title=="Stand 1.0" && current.Migrated && !current.LegacyRemoved);
    Assert(bytes.SequenceEqual(File.ReadAllBytes(previous.FilePath)) && bytes.SequenceEqual(File.ReadAllBytes(current.FilePath)));
});
var failed=0;
foreach(var test in tests)
{
    try { test.Run();Console.WriteLine("BESTANDEN "+test.Name); }
    catch(Exception error) { failed++;Console.Error.WriteLine("FEHLER "+test.Name+": "+error.Message); }
}
Console.WriteLine($"{tests.Count-failed}/{tests.Count} Funktionstests bestanden.");
return failed==0?0:1;

sealed class Scope:IDisposable
{
    private readonly string parent=Path.Combine(Aet.Testing.TestPaths.BuildRoot,"test-runs");
    public string Root {get;}
    public Scope() {Root=Path.Combine(parent,Guid.NewGuid().ToString("N"));Directory.CreateDirectory(Root);}
    public void Dispose(){if(!Path.GetFullPath(Root).StartsWith(parent+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase))throw new IOException("Ungültiger Testpfad.");Aet.Testing.TestCleanup.Delete(Root,parent);}
}
