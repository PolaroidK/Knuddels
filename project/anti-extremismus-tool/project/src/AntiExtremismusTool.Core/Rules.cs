using System.Reflection;
using System.Text.Json;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;

namespace AntiExtremismusTool.Core;

public sealed class Rule
{
    public string Source { get; set; } = "Eigenes Wissen";
    public string Level { get; set; } = "Kontext";
    public string Title { get; set; } = "";
    public string Display { get; set; } = "";
    public string Term { get; set; } = "";
    public string Stage { get; set; } = "";
    public string Guide { get; set; } = "";
    public bool AetRelevant { get; set; } = true;
    public bool ForceDecision { get; set; }
    [JsonConverter(typeof(StringListConverter))] public List<string> Keys { get; set; } = [];
    [JsonConverter(typeof(StringListConverter))] public List<string> Patterns { get; set; } = [];
    [JsonConverter(typeof(StringListConverter))] public List<string> ConversationPatterns { get; set; } = [];
    [JsonExtensionData] public Dictionary<string, JsonElement>? AdditionalData { get; set; }
    [JsonIgnore] public string DisplayName => Title + " — " + Term;
}

public static class RuleCatalog
{
    public static string ReadEmbeddedJson()
    {
        using var stream = Assembly.GetExecutingAssembly().GetManifestResourceStream("AET.Catalog") ?? throw new InvalidDataException("Der eingebettete Katalog fehlt.");
        using var reader = new StreamReader(stream);
        return reader.ReadToEnd();
    }
    public static IReadOnlyList<Rule> Load()
    {
        var envelope = JsonSerializer.Deserialize<Envelope>(ReadEmbeddedJson()) ?? throw new InvalidDataException("Der Katalog ist ungültig.");
        if (envelope.FormatVersion != 1 || envelope.Categories.Count == 0) throw new InvalidDataException("Das Katalogformat wird nicht unterstützt.");
        Validate(envelope.Categories, requireTrigger: false);
        return envelope.Categories;
    }
    public static void Validate(IEnumerable<Rule> rules, bool requireTrigger = true)
    {
        foreach (var rule in rules)
        {
            if (rule is null || string.IsNullOrWhiteSpace(rule.Title) || string.IsNullOrWhiteSpace(rule.Term)
                || rule.Level is not ("Klar" or "Kontext" or "Abgrenzung")) throw new InvalidDataException("Eine Wissensregel hat unvollständige oder ungültige Angaben.");
            if (requireTrigger && (rule.Keys?.Count ?? 0) + (rule.Patterns?.Count ?? 0) + (rule.ConversationPatterns?.Count ?? 0) == 0)
                throw new InvalidDataException("Die Regel „" + rule.Title + "“ enthält keinen Auslöser.");
            foreach (var pattern in (rule.Patterns ?? []).Concat(rule.ConversationPatterns ?? []))
            {
                if (string.IsNullOrWhiteSpace(pattern)) throw new InvalidDataException("Ein Wissensmuster ist leer.");
                try { _ = new Regex(pattern, RegexOptions.IgnoreCase, TimeSpan.FromMilliseconds(100)); }
                catch (ArgumentException) { throw new InvalidDataException("Ungültiger regulärer Ausdruck in „" + rule.Title + "“."); }
            }
            if ((rule.Keys ?? []).Any(string.IsNullOrWhiteSpace)) throw new InvalidDataException("Ein Schlüsselwort ist leer.");
        }
    }
    private sealed class Envelope
    {
        public int FormatVersion { get; set; }
        public List<Rule> Categories { get; set; } = [];
    }
}

public sealed class StringListConverter : JsonConverter<List<string>>
{
    public override bool HandleNull => true;
    public override List<string> Read(ref Utf8JsonReader reader, Type type, JsonSerializerOptions options)
    {
        if (reader.TokenType == JsonTokenType.Null) return [];
        if (reader.TokenType == JsonTokenType.String) return [reader.GetString() ?? ""];
        if (reader.TokenType != JsonTokenType.StartArray) throw new JsonException("Eine Regelliste muss Text oder eine Textliste enthalten.");
        var values = new List<string>();
        while (reader.Read())
        {
            if (reader.TokenType == JsonTokenType.EndArray) return values;
            if (reader.TokenType != JsonTokenType.String) throw new JsonException("Eine Regelliste enthält einen ungültigen Wert.");
            values.Add(reader.GetString() ?? "");
        }
        throw new JsonException("Die Regelliste ist unvollständig.");
    }
    public override void Write(Utf8JsonWriter writer, List<string> value, JsonSerializerOptions options)
    {
        writer.WriteStartArray();
        foreach (var item in value) writer.WriteStringValue(item);
        writer.WriteEndArray();
    }
}
