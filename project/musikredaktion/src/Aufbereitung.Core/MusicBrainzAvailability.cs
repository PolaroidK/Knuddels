using System.Globalization;
using System.Net.Http;
using System.Text.Json;

namespace Aufbereitung;

public enum MusicBrainzFailure { SearchBusy, GlobalBusy, IpLimit, AgentLimit, ServiceBusy }

public sealed class MusicBrainzUnavailableException(MusicBrainzFailure failure, int status, string zone, string who, DateTimeOffset retryAt, string? message = null)
    : InvalidOperationException(message ?? failure switch
    {
        MusicBrainzFailure.SearchBusy => "MusicBrainz hat seinen Suchdienst vorübergehend gesperrt.",
        MusicBrainzFailure.GlobalBusy => "MusicBrainz weist wegen globaler Serverlast Anfragen ab.",
        MusicBrainzFailure.IpLimit => "MusicBrainz verlangt für diesen Anschluss eine Anfragepause.",
        MusicBrainzFailure.AgentLimit => "MusicBrainz begrenzt derzeit die Anwendung.",
        _ => "MusicBrainz ist vorübergehend nicht verfügbar."
    })
{
    public MusicBrainzFailure Failure { get; } = failure;
    public int Status { get; } = status;
    public string Zone { get; } = zone;
    public string Who { get; } = who;
    public DateTimeOffset RetryAt { get; } = retryAt;
}

public static class MusicBrainzAvailability
{
    public static string Header(HttpResponseMessage response, string name) => response.Headers.TryGetValues(name, out var values) ? string.Join("; ", values) : "";
    public static MusicBrainzFailure Classify(HttpResponseMessage response)
    {
        string zone = Header(response, "X-RateLimit-Zone").ToLowerInvariant(), who = Header(response, "X-RateLimit-Who").ToLowerInvariant();
        if (zone.Contains("search") || who.Contains("search-shed")) return MusicBrainzFailure.SearchBusy;
        if (zone == "global" || who == "global") return MusicBrainzFailure.GlobalBusy;
        if (zone.Contains("user-agent") || zone.Contains("agent")) return MusicBrainzFailure.AgentLimit;
        if (zone.Contains("ip") || (int)response.StatusCode == 429) return MusicBrainzFailure.IpLimit;
        return MusicBrainzFailure.ServiceBusy;
    }
    public static TimeSpan Delay(HttpResponseMessage response, int attempt, DateTimeOffset now)
    {
        TimeSpan delay = TimeSpan.FromSeconds(2 * (attempt + 1));
        var serverNow = response.Headers.Date ?? now;
        var hints = new List<TimeSpan>();
        if (response.Headers.RetryAfter?.Delta is TimeSpan delta) hints.Add(delta);
        if (response.Headers.RetryAfter?.Date is DateTimeOffset date) hints.Add(date - serverNow);
        if (double.TryParse(Header(response, "X-RateLimit-Reset-In"), NumberStyles.Float, CultureInfo.InvariantCulture, out double seconds) && double.IsFinite(seconds) && seconds is >= 0 and <= 86400)
            hints.Add(TimeSpan.FromSeconds(seconds));
        if (long.TryParse(Header(response, "X-RateLimit-Reset"), out long epoch))
        {
            try { hints.Add(DateTimeOffset.FromUnixTimeSeconds(epoch) - serverNow); } catch (ArgumentOutOfRangeException) { }
        }
        var positive = hints.Where(h => h > TimeSpan.Zero && h <= TimeSpan.FromDays(1)).ToArray();
        if (positive.Length > 0) delay = positive.Max() + TimeSpan.FromMilliseconds(250);
        return delay < TimeSpan.FromMilliseconds(1300) ? TimeSpan.FromMilliseconds(1300) : delay;
    }
}

public sealed record MusicBrainzDiagnostic(DateTimeOffset At, string Operation, int Status, string Zone, string Who, string Limit, string Remaining, string Reset, int Attempt, double ElapsedMs);
public static class MusicBrainzDiagnostics
{
    static readonly object Gate = new();
    public static void Record(MusicBrainzDiagnostic entry)
    {
        try
        {
            lock (Gate)
            {
                string path = Path.Combine(AppPaths.DataRoot, "Diagnose", "MusicBrainz.json");
                var records = new List<MusicBrainzDiagnostic>();
                if (File.Exists(path))
                {
                    try { records = JsonSerializer.Deserialize<List<MusicBrainzDiagnostic>>(File.ReadAllText(path)) ?? []; }
                    catch (Exception ex) when (ex is IOException or UnauthorizedAccessException or JsonException)
                    { /* Ein beschädigter Diagnoseverlauf wird neu begonnen. */ }
                }
                records.Add(entry); AtomicFileStore.WriteJson(path, records.TakeLast(100).ToArray());
            }
        }
        catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
        { System.Diagnostics.Trace.TraceError("MusicBrainz-Diagnose: {0}", ex.Message); }
    }
}
