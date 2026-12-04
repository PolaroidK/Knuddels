#nullable disable
using System.Drawing;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace Legacy;
internal sealed class KatEngine
{
    internal static string CustomRulesPath = "";
    private readonly List<KatRule> baseRules = new List<KatRule>();
    internal int BaseRuleCount { get { return baseRules.Count; } }
    internal KatEngine() { LoadBaseRules(); }
    internal List<KatRule> GetCustomRules() { return LoadRules(CustomRulesPath); }
    internal void SaveCustomRules(List<KatRule> rules) { Directory.CreateDirectory(Path.GetDirectoryName(CustomRulesPath)); File.WriteAllText(CustomRulesPath, JsonSerializer.Serialize(rules, new JsonSerializerOptions { WriteIndented = true })); }
    private void LoadBaseRules()
    {
        CatalogEnvelope root = JsonSerializer.Deserialize<CatalogEnvelope>(KatNative.ReadBaseCatalog());
        if (root == null || root.Categories == null || root.Categories.Count == 0) throw new InvalidOperationException("KAT-Katalog hat ein ungültiges Format.");
        baseRules.AddRange(root.Categories);
    }
    private static List<KatRule> LoadRules(string path)
    {
        if (!File.Exists(path)) return new List<KatRule>();
        try { return JsonSerializer.Deserialize<List<KatRule>>(File.ReadAllText(path)) ?? new List<KatRule>(); }
        catch { return new List<KatRule>(); }
    }
    internal KatResult Analyze(string text)
    {
        string normalized = Normalize(text); List<string> flags = ContextFlags(normalized); var found = new List<KatMatch>();
        foreach (KatRule rule in MergeRules()) { List<string> hits = rule.Find(normalized); if (hits.Count > 0) found.Add(new KatMatch(rule, hits, flags)); }
        if (found.Count == 0) return new KatResult("PRÜFEN – kein passender Katalogtreffer; auffälligen Kontext manuell prüfen.", "—", "Keine passende Kategorie oder Wissensregel gefunden. Das ist keine Entwarnung.", "Keine passenden Hinweise gefunden.", Color.FromArgb(255,217,138), found);
        bool directAet = found.Exists(m => m.Rule.AetRelevant && (m.Rule.ForceDecision || (m.Rule.Level == "Klar" && m.Flags.Count == 0)));
        bool regularReport = found.Exists(m => !m.Rule.AetRelevant && m.Rule.Level == "Klar" && m.Flags.Count == 0);
        bool context = found.Exists(m => m.Flags.Count > 0) || found.Exists(m => m.Rule.Level == "Kontext");
        string decision; Color color;
        if (directAet) { decision = "JA – mindestens ein klarer, direkter AET-Hinweis. Vollständigen Kontext trotzdem prüfen."; color = Color.FromArgb(255,159,169); }
        else if (regularReport) { decision = "NEIN – reguläre Aussage-Meldung; kein AET-Fall."; color = Color.FromArgb(169,215,255); }
        else if (context) { decision = "PRÜFEN – Kontext erforderlich; keine automatische AET-Entscheidung."; color = Color.FromArgb(255,217,138); }
        else { decision = "NEIN – nur Abgrenzung, kein automatischer AET-Fall."; color = Color.FromArgb(169,215,255); }
        var uniqueTerms = new List<string>(); var detail = new StringBuilder();
        foreach (KatMatch match in found)
        {
            if (!uniqueTerms.Contains(match.Rule.Term)) uniqueTerms.Add(match.Rule.Term);
            detail.Append(match.Rule.Level).Append(": ").Append(match.Rule.Display).Append(" (Treffer: ").Append(string.Join(", ", match.Hits.ToArray())).AppendLine(")");
            detail.AppendLine(match.Rule.Guide);
            if (match.Flags.Count > 0) detail.AppendLine("Kontextsignal: " + string.Join("; ", match.Flags.ToArray()));
            if (!string.IsNullOrEmpty(match.Rule.Stage)) detail.AppendLine("Katalogstufe: " + match.Rule.Stage);
            detail.AppendLine();
        }
        return new KatResult(decision, string.Join("; ", uniqueTerms.ToArray()), detail.ToString().Trim(), found.Count + " passende Hinweise gefunden. Rot = klar · Gelb = Kontext prüfen · Blau = Abgrenzung.", color, found);
    }
    private IEnumerable<KatRule> MergeRules() { foreach (var rule in baseRules) yield return rule; foreach (var rule in GetCustomRules()) yield return rule; }
    internal static string Normalize(string text) { string s = text.ToLowerInvariant().Replace("ß", "ss"); return Regex.Replace(s.Normalize(NormalizationForm.FormD), "\\p{Mn}", ""); }
    private static List<string> ContextFlags(string text)
    {
        var flags = new List<string>();
        if (Regex.IsMatch(text, "(?:hat|haben)\\s+(?:gesagt|geschrieben|gepostet)|(?:er|sie|jemand)\\s+(?:sagt|schreibt|schrieb|meint|meinte|postet|postete)|laut\\s+(?:chat|bericht|quelle)")) flags.Add("Bericht oder Zitat");
        if (Regex.IsMatch(text, "(?:ich\\s+(?:finde|zitiere|meine)|(?:die|eine|folgende)\\s+(?:aussage|parole|formulierung|beleidigung|wort))\\s*(?:ist|war|:|[\\\"„])")) flags.Add("Zitat oder Einordnung einer Aussage");
        if (Regex.IsMatch(text, "^(?:was\\s+(?:heisst|bedeutet)|ist\\s+.*(?:verboten|strafbar)|darf\\s+man|wie\\s+ist\\s+.*(?:einzuordnen|zu\\s+bewerten))")) flags.Add("Frage oder Aufklärung");
        if (Regex.IsMatch(text, "(?:ich\\s+distanzier|ich\\s+lehne|gegen\\s+(?:nazis|rassismus|antisemitismus|rechtsextremismus)|kein(?:e|en)?\\s+(?:rassismus|antisemitismus|nazismus))")) flags.Add("Distanzierung oder Gegenrede");
        if (Regex.IsMatch(text, "(?:nicht\\s+(?:alle|jeder|jede)|keine\\s+(?:frau|frauen|muslime|migranten|auslander|juden|schwulen|lesben)\\s+(?:ist|sind|seien))")) flags.Add("Verneinung einer Gruppenabwertung");
        return flags;
    }
}

internal sealed class CatalogEnvelope
{
    public int FormatVersion { get; set; }
    public List<KatRule> Categories { get; set; }
}

internal sealed class KatRule
{
    public string Source { get; set; } public string Level { get; set; } public string Title { get; set; } public string Display { get; set; } public string Term { get; set; } public string Stage { get; set; } public string Guide { get; set; }
    public bool AetRelevant { get; set; } public bool ForceDecision { get; set; }
    [JsonConverter(typeof(StringListConverter))] public List<string> Keys { get; set; }
    [JsonConverter(typeof(StringListConverter))] public List<string> Patterns { get; set; }
    [JsonConverter(typeof(StringListConverter))] public List<string> ConversationPatterns { get; set; }
    public KatRule() { AetRelevant = true; Keys = new List<string>(); Patterns = new List<string>(); ConversationPatterns = new List<string>(); }
    internal List<string> Find(string normalized)
    {
        var hits = new List<string>();
        foreach (string key in Keys ?? new List<string>()) AddMatches(hits, "(?<![a-z0-9])" + Regex.Escape(KatEngine.Normalize(key)) + "(?![a-z0-9])", normalized);
        foreach (string pattern in Patterns ?? new List<string>()) AddMatches(hits, pattern, normalized);
        foreach (string pattern in ConversationPatterns ?? new List<string>()) AddMatches(hits, pattern, normalized);
        return hits;
    }
    private static void AddMatches(List<string> hits, string pattern, string text) { try { foreach (Match match in Regex.Matches(text, pattern, RegexOptions.IgnoreCase)) if (!hits.Contains(match.Value)) hits.Add(match.Value); } catch (ArgumentException) { } }
}

// PowerShell schreibt Einzelelemente in JSON teils als String statt als
// Array. Der Katalog bleibt trotzdem lesbar, ohne dass Regelautoren auf
// technische JSON-Form achten müssen.
internal sealed class StringListConverter : JsonConverter<List<string>>
{
    public override List<string> Read(ref Utf8JsonReader reader, Type typeToConvert, JsonSerializerOptions options)
    {
        var result = new List<string>();
        if (reader.TokenType == JsonTokenType.Null) return result;
        if (reader.TokenType == JsonTokenType.String) { result.Add(reader.GetString() ?? string.Empty); return result; }
        if (reader.TokenType != JsonTokenType.StartArray) throw new JsonException("Eine KAT-Regelliste muss Text oder ein Textarray enthalten.");
        while (reader.Read() && reader.TokenType != JsonTokenType.EndArray)
        {
            if (reader.TokenType != JsonTokenType.String) throw new JsonException("Eine KAT-Regelliste enthält keinen Text.");
            result.Add(reader.GetString() ?? string.Empty);
        }
        return result;
    }
    public override void Write(Utf8JsonWriter writer, List<string> value, JsonSerializerOptions options)
    {
        writer.WriteStartArray();
        foreach (string item in value) writer.WriteStringValue(item);
        writer.WriteEndArray();
    }
}

internal sealed class KatMatch { internal KatRule Rule; internal List<string> Hits; internal List<string> Flags; internal KatMatch(KatRule rule, List<string> hits, List<string> flags) { Rule=rule; Hits=hits; Flags=new List<string>(flags); } }
internal sealed class KatResult { internal string Decision, Terms, Details, Status; internal Color Color; internal List<KatMatch> Matches; internal KatResult(string d,string t,string de,string s,Color c,List<KatMatch> m) { Decision=d; Terms=t; Details=de; Status=s; Color=c; Matches=m; } }


internal static class KatNative { internal static string ReadBaseCatalog() => AntiExtremismusTool.Core.RuleCatalog.ReadEmbeddedJson(); }
