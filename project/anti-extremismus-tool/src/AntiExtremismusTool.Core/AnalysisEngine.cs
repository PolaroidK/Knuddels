using System.Diagnostics;
using System.Text;
using System.Text.RegularExpressions;

namespace AntiExtremismusTool.Core;

public enum DecisionLevel { Clear, Context, Boundary }
public sealed record RuleMatch(Rule Rule, IReadOnlyList<string> Hits, IReadOnlyList<string> Flags);
public sealed record AnalysisResult(string Decision, string Terms, string Details, string Status, DecisionLevel Level, IReadOnlyList<RuleMatch> Matches);

public sealed class AnalysisEngine
{
    public const int MaxInputLength = 200_000;
    private readonly PreparedRule[] baseline;
    public int BaseRuleCount => baseline.Length;
    public AnalysisEngine() => baseline = RuleCatalog.Load().Select(r => new PreparedRule(r)).ToArray();

    public AnalysisResult Analyze(string text, IEnumerable<Rule>? customRules = null, CancellationToken cancellationToken = default)
    {
        if (text.Length > MaxInputLength) throw new InvalidOperationException("Bitte höchstens 200.000 Zeichen auf einmal prüfen.");
        if (string.IsNullOrWhiteSpace(text)) throw new InvalidOperationException("Bitte zuerst einen Chattext einfügen.");
        var additional = (customRules ?? []).ToArray();
        RuleCatalog.Validate(additional);
        var normalized = Normalize(text);
        var flags = ContextFlags(normalized);
        var found = new List<RuleMatch>();
        var timer = Stopwatch.StartNew();
        foreach (var prepared in baseline.Concat(additional.Select(r => new PreparedRule(r))))
        {
            cancellationToken.ThrowIfCancellationRequested();
            if (timer.Elapsed > TimeSpan.FromSeconds(5)) throw TooSlow();
            var hits = prepared.Find(normalized, timer, cancellationToken);
            if (hits.Count > 0) found.Add(new(prepared.Rule, hits, flags));
        }
        if (found.Count == 0) return new("PRÜFEN – kein passender Katalogtreffer; auffälligen Kontext manuell prüfen.", "—", "Keine passende Kategorie oder Wissensregel gefunden. Das ist keine Entwarnung.", "Keine passenden Hinweise gefunden.", DecisionLevel.Context, found);
        var direct = found.Any(m => m.Rule.AetRelevant && (m.Rule.ForceDecision || (m.Rule.Level == "Klar" && m.Flags.Count == 0)));
        var regular = found.Any(m => !m.Rule.AetRelevant && m.Rule.Level == "Klar" && m.Flags.Count == 0);
        var context = found.Any(m => m.Flags.Count > 0 || m.Rule.Level == "Kontext");
        var (decision, level) = direct
            ? ("JA – mindestens ein klarer, direkter AET-Hinweis. Vollständigen Kontext trotzdem prüfen.", DecisionLevel.Clear)
            : regular ? ("NEIN – reguläre Aussage-Meldung; kein AET-Fall.", DecisionLevel.Boundary)
            : context ? ("PRÜFEN – Kontext erforderlich; keine automatische AET-Entscheidung.", DecisionLevel.Context)
            : ("NEIN – nur Abgrenzung, kein automatischer AET-Fall.", DecisionLevel.Boundary);
        var terms = new List<string>();
        var details = new StringBuilder();
        foreach (var match in found)
        {
            if (!terms.Contains(match.Rule.Term)) terms.Add(match.Rule.Term);
            details.Append(match.Rule.Level).Append(": ").Append(match.Rule.Display).Append(" (Treffer: ").Append(string.Join(", ", match.Hits)).AppendLine(")");
            details.AppendLine(match.Rule.Guide);
            if (match.Flags.Count > 0) details.AppendLine("Kontextsignal: " + string.Join("; ", match.Flags));
            if (!string.IsNullOrEmpty(match.Rule.Stage)) details.AppendLine("Katalogstufe: " + match.Rule.Stage);
            details.AppendLine();
        }
        return new(decision, string.Join("; ", terms), details.ToString().Trim(), found.Count + " passende Hinweise gefunden. Rot = klar · Gelb = Kontext prüfen · Blau = Abgrenzung.", level, found);
    }
    public static string Normalize(string text) => Regex.Replace(text.ToLowerInvariant().Replace("ß", "ss").Normalize(NormalizationForm.FormD), "\\p{Mn}", "");
    private static InvalidOperationException TooSlow() => new("Eine Wissensregel benötigt zu lange. Eingabe verkürzen und eigene reguläre Ausdrücke prüfen; es wurde kein Teilergebnis übernommen.");
    private static List<string> ContextFlags(string text)
    {
        var result = new List<string>();
        void Add(string pattern, string flag) { if (Regex.IsMatch(text, pattern, RegexOptions.None, TimeSpan.FromMilliseconds(100))) result.Add(flag); }
        try
        {
            Add("(?:hat|haben)\\s+(?:gesagt|geschrieben|gepostet)|(?:er|sie|jemand)\\s+(?:sagt|schreibt|schrieb|meint|meinte|postet|postete)|laut\\s+(?:chat|bericht|quelle)", "Bericht oder Zitat");
            Add("(?:ich\\s+(?:finde|zitiere|meine)|(?:die|eine|folgende)\\s+(?:aussage|parole|formulierung|beleidigung|wort))\\s*(?:ist|war|:|[\\\"„])", "Zitat oder Einordnung einer Aussage");
            Add("^(?:was\\s+(?:heisst|bedeutet)|ist\\s+.*(?:verboten|strafbar)|darf\\s+man|wie\\s+ist\\s+.*(?:einzuordnen|zu\\s+bewerten))", "Frage oder Aufklärung");
            Add("(?:ich\\s+distanzier|ich\\s+lehne|gegen\\s+(?:nazis|rassismus|antisemitismus|rechtsextremismus)|kein(?:e|en)?\\s+(?:rassismus|antisemitismus|nazismus))", "Distanzierung oder Gegenrede");
            Add("(?:nicht\\s+(?:alle|jeder|jede)|keine\\s+(?:frau|frauen|muslime|migranten|auslander|juden|schwulen|lesben)\\s+(?:ist|sind|seien))", "Verneinung einer Gruppenabwertung");
        }
        catch (RegexMatchTimeoutException) { throw TooSlow(); }
        return result;
    }
    private sealed class PreparedRule
    {
        public Rule Rule { get; }
        private readonly Regex[] expressions;
        public PreparedRule(Rule rule)
        {
            Rule = rule;
            expressions = (rule.Keys ?? []).Select(key => "(?<![a-z0-9])" + Regex.Escape(Normalize(key)) + "(?![a-z0-9])")
                .Concat(rule.Patterns ?? []).Concat(rule.ConversationPatterns ?? [])
                .Select(p => new Regex(p, RegexOptions.IgnoreCase, TimeSpan.FromMilliseconds(100))).ToArray();
        }
        public List<string> Find(string text, Stopwatch timer, CancellationToken cancellationToken)
        {
            var hits = new List<string>();
            var seen = new HashSet<string>(StringComparer.Ordinal);
            try
            {
                foreach (var regex in expressions)
                {
                    cancellationToken.ThrowIfCancellationRequested();
                    foreach (Match match in regex.Matches(text))
                    {
                        if (timer.Elapsed > TimeSpan.FromSeconds(5)) throw TooSlow();
                        cancellationToken.ThrowIfCancellationRequested();
                        if (seen.Add(match.Value)) hits.Add(match.Value);
                    }
                }
            }
            catch (RegexMatchTimeoutException) { throw TooSlow(); }
            return hits;
        }
    }
}
