using AcoustID;
using System.Text.Json;

namespace Aufbereitung;

public sealed record AudioFingerprint(string Value, int Duration);
public static class Fingerprinter
{
    public static async Task<AudioFingerprint> CreateAsync(Track track, CancellationToken token)
    {
        using var timing = PerformanceTrace.Measure("Fingerprinter", track.Path);
        token.ThrowIfCancellationRequested();
        using var guard = new FileStream(track.Path, FileMode.Open, FileAccess.Read, FileShare.Read);
        if (track.OriginalHash.Length > 0 && Convert.ToHexString(System.Security.Cryptography.SHA256.HashData(guard)) != track.OriginalHash)
            throw new InvalidOperationException("Datei seit der Vorschau verändert. Bitte neu einlesen.");
        var cache = RecognitionCache.Current;
        string? hash = RecognitionCache.FileKey(track);
        token.ThrowIfCancellationRequested();
        if (cache.Fingerprint(hash) is AudioFingerprint saved) return saved;
        using var decoder = await SharedAudio.OpenAsync(track.Path, token, track.OriginalHash).ConfigureAwait(false);
        var context = new ChromaContext();
        if (!context.Start(decoder.SampleRate, decoder.Channels)) throw new InvalidOperationException("Klangfingerabdruck konnte nicht gestartet werden.");
        var samples = new float[8192]; var pcm = new short[samples.Length];
        long remaining = (long)decoder.SampleRate * decoder.Channels * 120;
        while (remaining > 0)
        {
            token.ThrowIfCancellationRequested();
            int read = decoder.ReadSamples(samples, 0, (int)Math.Min(samples.Length, remaining));
            if (read == 0) break;
            for (int i = 0; i < read; i++)
            {
                if (!float.IsFinite(samples[i])) throw new InvalidDataException("Ungültige Audiosamples.");
                pcm[i] = (short)Math.Clamp(Math.Round(samples[i] * 32768), short.MinValue, short.MaxValue);
            }
            context.Feed(pcm, read); remaining -= read;
        }
        token.ThrowIfCancellationRequested(); context.Finish();
        if (context.GetRawFingerprint().Length == 0) throw new InvalidOperationException("Die Datei ist für die Klangsuche zu kurz.");
        if (!double.IsFinite(track.Seconds) || track.Seconds <= 0) throw new InvalidOperationException("Dateidauer fehlt.");
        var fingerprint = new AudioFingerprint(context.GetFingerprint(), (int)Math.Round(track.Seconds));
        token.ThrowIfCancellationRequested();
        cache.RememberFingerprint(hash, fingerprint);
        return fingerprint;
    }
}

// Antworten des zentralen AcoustID-Zugangs auswerten. Ein eigener direkter
// AcoustID-Zugang mit Client-Schlüssel ist nicht vorgesehen.
public static class AcoustIdResponse
{
    public static List<Recording> Parse(JsonElement root)
    {
        if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("status", out var status)
            || status.ValueKind != JsonValueKind.String || status.GetString() != "ok")
            throw new InvalidOperationException("Die Klangsuche hat keine gültige Antwort geliefert. Andere Quellen bleiben verfügbar.");
        var result = new List<Recording>();
        if (!root.TryGetProperty("results", out var results) || results.ValueKind != JsonValueKind.Array)
            throw new InvalidDataException("Die Trefferliste der Klangsuche fehlt.");
        foreach (var match in results.EnumerateArray())
        {
            double score = match.TryGetProperty("score", out var s) && s.TryGetDouble(out double value) ? value : 0;
            if (!double.IsFinite(score) || score < .5 || score > 1 || !match.TryGetProperty("recordings", out var recordings)
                || recordings.ValueKind != JsonValueKind.Array) continue;
            string acoustId = match.TryGetProperty("id", out var aid) && aid.ValueKind == JsonValueKind.String
                && Guid.TryParse(aid.GetString(), out var parsed) ? parsed.ToString("D") : "";
            foreach (var item in recordings.EnumerateArray())
            {
                if (!item.TryGetProperty("title", out var title) || !item.TryGetProperty("id", out var id) || !Guid.TryParse(id.GetString(), out _)) continue;
                string artist = item.TryGetProperty("artists", out var artists) ? string.Join(" & ", artists.EnumerateArray().Select(a => a.TryGetProperty("name", out var name) ? name.GetString() : "").Where(a => !string.IsNullOrWhiteSpace(a))) : "";
                double seconds = item.TryGetProperty("duration", out var duration) && duration.TryGetDouble(out double d) && double.IsFinite(d) && d > 0 ? d : 0;
                if (string.IsNullOrWhiteSpace(title.GetString()) || artist.Length == 0) continue;
                string[] artistIds = item.TryGetProperty("artists", out var identifiers)
                    ? identifiers.EnumerateArray().Where(a => a.TryGetProperty("id", out var key) && key.ValueKind == JsonValueKind.String
                        && Guid.TryParse(key.GetString(), out _)).Select(a => a.GetProperty("id").GetString()!).Distinct().ToArray() : [];
                string[] isrcs = item.TryGetProperty("isrcs", out var codes) && codes.ValueKind == JsonValueKind.Array
                    ? codes.EnumerateArray().Where(code => code.ValueKind == JsonValueKind.String).Select(code => code.GetString()!)
                        .Where(code => code.Length == 12 && code.All(char.IsAsciiLetterOrDigit)).Distinct(StringComparer.OrdinalIgnoreCase).ToArray() : [];
                result.Add(new(title.GetString()!, artist, seconds, id.GetString()!, 0)
                { Source = "AcoustID", AudioScore = score, AcoustId = acoustId, ArtistIds = artistIds, Isrcs = isrcs });
            }
        }
        return result.GroupBy(r => r.Id).Select(g => g.MaxBy(r => r.AudioScore)!).OrderByDescending(r => r.AudioScore).ToList();
    }
}
