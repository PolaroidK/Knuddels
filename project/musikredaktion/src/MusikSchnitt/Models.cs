using System.ComponentModel;
using System.Security.Cryptography;
using System.Text.Json;
using System.Text.Json.Serialization;

namespace MischWerk.MusikSchnitt;

public sealed class CutSuggestion : INotifyPropertyChanged
{
    public event PropertyChangedEventHandler? PropertyChanged;
    public void Refresh() => PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(null));
    public bool Enabled
    {
        get; set { field = value; Refresh(); }
    }
    public double Start
    {
        get; set { field = value; Refresh(); }
    }
    public double End
    {
        get; set { field = value; Refresh(); }
    }
    public string Category { get; set; } = "Hinweis";
    public string Reason { get; set; } = "";
    public string Transcript { get; set; } = "";
    public bool ReviewRequired
    {
        get; set;
    }
    public float Score
    {
        get; set;
    }
    public string Location { get; set; } = "Im Stück";
    [JsonIgnore] public string TimeRange => $"{Format.Time(Start)} – {Format.Time(End)}";
    [JsonIgnore] public string Position => (Start < .1 ? "Anfang" : Location) + (ReviewRequired ? " · prüfen" : "");
}

public sealed class TrackAnalysis : INotifyPropertyChanged
{
    public event PropertyChangedEventHandler? PropertyChanged;
    public void Refresh() => PropertyChanged?.Invoke(this, new PropertyChangedEventArgs(null));
    public string FilePath { get; set; } = "";
    public string SourceHash { get; set; } = "";
    public double Duration
    {
        get; set;
    }
    public List<CutSuggestion> Suggestions { get; set; } = [];
    public float[] Peaks { get; set; } = [];
    public string Status { get; set; } = "Noch nicht analysiert";
    public string Error { get; set; } = "";
    [JsonIgnore] public string Name => Path.GetFileNameWithoutExtension(FilePath).Trim();
    [JsonIgnore] public string DurationText => Duration > 0 ? Format.Time(Duration) : "–";
    [JsonIgnore] public string Summary => Suggestions.Count == 0 ? Status : $"{Suggestions.Count} {(Suggestions.Count == 1 ? "Hinweis" : "Hinweise")} · {Suggestions.Count(s => s.Enabled)} {(Suggestions.Count(s => s.Enabled) == 1 ? "Schnitt" : "Schnitte")}";
}

public sealed class AnalysisProject
{
    public int Version { get; set; } = 1;
    public List<TrackAnalysis> Tracks { get; set; } = [];
    public static JsonSerializerOptions JsonOptions { get; } = new() { WriteIndented = true, PropertyNameCaseInsensitive = true, Encoder = System.Text.Encodings.Web.JavaScriptEncoder.UnsafeRelaxedJsonEscaping };
}

public readonly record struct TimeRange(double Start, double End)
{
    public double Length => End - Start;
}

public static class Format
{
    public static string Time(double s) => TimeSpan.FromSeconds(Math.Max(0, s)).ToString(s >= 3600 ? @"h\:mm\:ss\.ff" : @"mm\:ss\.ff");
    public static async Task<string> HashAsync(string path, CancellationToken ct = default)
    {
        await using var stream = File.OpenRead(path);
        return Convert.ToHexString(await SHA256.HashDataAsync(stream, ct));
    }
}

public static class CutPlan
{
    public static List<TimeRange> Normalize(double duration, IEnumerable<CutSuggestion> suggestions)
    {
        if (!double.IsFinite(duration) || duration <= 0)
            throw new InvalidOperationException("Die Dauer der Datei ist ungültig.");
        var selected = suggestions.Where(x => x.Enabled).ToArray();
        foreach (var cut in selected)
            if (!double.IsFinite(cut.Start) || !double.IsFinite(cut.End) || cut.Start < 0 || cut.End > duration + .02 || cut.End <= cut.Start)
                throw new InvalidOperationException("Eine Schnittmarke liegt außerhalb der Datei oder hat keine positive Länge.");
        var sorted = selected.Select(x => new TimeRange(x.Start, Math.Min(duration, x.End))).OrderBy(x => x.Start).ToArray();
        List<TimeRange> result = [];
        foreach (var range in sorted)
        {
            if (result.Count > 0 && range.Start <= result[^1].End + .015)
                result[^1] = new(result[^1].Start, Math.Max(result[^1].End, range.End));
            else
                result.Add(range);
        }
        if (result.Any(range => range.Start > .005 && range.End < duration - .005))
            throw new InvalidOperationException("Der Mittelteil bleibt geschützt. Schnitte sind nur am Anfang oder Ende möglich.");
        if (result.Sum(x => x.Length) >= duration - .5)
            throw new InvalidOperationException("Der Schnitt würde die ganze Datei entfernen.");
        return result;
    }
    public static List<TimeRange> Keep(double duration, IReadOnlyList<TimeRange> cuts)
    {
        List<TimeRange> result = [];
        double cursor = 0;
        foreach (var cut in cuts)
        {
            if (cut.Start > cursor + .005)
                result.Add(new(cursor, cut.Start));
            cursor = cut.End;
        }
        if (cursor < duration - .005)
            result.Add(new(cursor, duration));
        return result;
    }
}
