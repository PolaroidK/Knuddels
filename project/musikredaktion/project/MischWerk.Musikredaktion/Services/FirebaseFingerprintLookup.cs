using System.IO;
using System.Net;
using System.Net.Http;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Aufbereitung;

namespace MischWerk.Musikredaktion.Services;

// Zentraler authentifizierter AcoustID-Zugang über lookupMusicFingerprint.
internal sealed class FirebaseFingerprintLookup(FirebaseOptions _options, FirebaseAuthenticatedTransport _transport)
{
    readonly SemaphoreSlim _fingerprintGate = new(1, 1);
    DateTimeOffset _fingerprintRetryAfter;

    // Nur Fingerabdruck und Dauer verlassen den PC. Der Anwendungsschlüssel bleibt im Dienst.
    public async Task<List<Recording>> IdentifyMusicAsync(Track track, CancellationToken ct, Action<string>? status = null)
    {
        if (_transport.Session.UserId.Length == 0) throw new InvalidOperationException("Melde dich zuerst an.");
        await _fingerprintGate.WaitAsync(ct).ConfigureAwait(false);
        try
        {
            if (_fingerprintRetryAfter > DateTimeOffset.UtcNow)
                throw new HttpRequestException("Die Klangsuche pausiert kurz. Andere Quellen und die lokale Bearbeitung bleiben verfügbar.");
            status?.Invoke("Klangfingerabdruck wird auf diesem PC berechnet …");
            string before = await FingerprintFileHashAsync(track.Path, ct).ConfigureAwait(false);
            var fingerprint = await Task.Run(() => Fingerprinter.CreateAsync(track, ct), ct).ConfigureAwait(false);
            if (before != await FingerprintFileHashAsync(track.Path, ct).ConfigureAwait(false))
                throw new InvalidDataException("Die Musikdatei wurde während der Klangsuche geändert. Bitte neu einlesen.");
            var records = await LookupMusicFingerprintAsync(fingerprint, ct).ConfigureAwait(false);
            if (before != await FingerprintFileHashAsync(track.Path, ct).ConfigureAwait(false))
                throw new InvalidDataException("Die Musikdatei wurde während der Klangsuche geändert. Bitte neu einlesen.");
            return records;
        }
        finally { _fingerprintGate.Release(); }
    }

    internal async Task<List<Recording>> LookupMusicFingerprintAsync(AudioFingerprint fingerprint, CancellationToken ct)
    {
        ct.ThrowIfCancellationRequested();
        string unpadded = fingerprint.Value.TrimEnd('=');
        int padding = fingerprint.Value.Length - unpadded.Length;
        if (fingerprint.Duration is < 1 or > 604800 || fingerprint.Value.Length is < 1 or > 131072 || unpadded.Length == 0
            || padding > 2 || unpadded.Any(c => !char.IsAsciiLetterOrDigit(c) && c is not ('-' or '_'))
            || padding > 0 && (fingerprint.Value.Length % 4 != 0 || unpadded.Length % 4 != 4 - padding))
            throw new InvalidDataException("Der Klangfingerabdruck ist ungültig.");
        string requestId = Guid.NewGuid().ToString("D");
        string hash = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(fingerprint.Value)));
        using var stop = CancellationTokenSource.CreateLinkedTokenSource(ct);
        stop.CancelAfter(TimeSpan.FromSeconds(15));
        try
        {
            string url = $"https://europe-west3-{_options.ProjectId}.cloudfunctions.net/lookupMusicFingerprint";
            using var response = await _transport.SendAuthenticatedAsync(HttpMethod.Post, url,
                new { requestId, fingerprint = fingerprint.Value, duration = fingerprint.Duration }, stop.Token).ConfigureAwait(false);
            using var body = new MemoryStream();
            using var stream = await response.Content.ReadAsStreamAsync(stop.Token).ConfigureAwait(false);
            byte[] buffer = new byte[8192];
            for (int count; (count = await stream.ReadAsync(buffer, stop.Token).ConfigureAwait(false)) > 0;)
            {
                if (body.Length + count > 1048576) throw new InvalidDataException("Die Antwort der Klangsuche ist zu groß.");
                body.Write(buffer, 0, count);
            }
            using var json = JsonDocument.Parse(body.ToArray());
            var root = json.RootElement;
            if (response.StatusCode == HttpStatusCode.TooManyRequests)
            {
                int wait = root.TryGetProperty("error", out var error) && error.ValueKind == JsonValueKind.Object
                    && error.TryGetProperty("retryAfterMs", out var retry) && retry.TryGetInt32(out int milliseconds)
                    ? Math.Clamp(milliseconds, 400, 60000) : 30000;
                _fingerprintRetryAfter = DateTimeOffset.UtcNow.AddMilliseconds(wait);
                throw new HttpRequestException("Die Klangsuche ist gerade ausgelastet. Andere Quellen werden weiter geprüft.");
            }
            if (!response.IsSuccessStatusCode)
                throw new HttpRequestException(response.StatusCode is HttpStatusCode.Forbidden or HttpStatusCode.Unauthorized
                    ? "Die Klangsuche ist mit der aktuellen Anmeldung nicht verfügbar."
                    : "Die Klangsuche ist vorübergehend nicht erreichbar. Andere Quellen werden weiter geprüft.");
            if (root.ValueKind != JsonValueKind.Object || !root.TryGetProperty("requestId", out var id) || id.GetString() != requestId
                || !root.TryGetProperty("duration", out var duration) || !duration.TryGetInt32(out int seconds) || seconds != fingerprint.Duration
                || !root.TryGetProperty("fingerprintSha256", out var sha) || sha.GetString() != hash)
                throw new InvalidDataException("Die Antwort der Klangsuche passt nicht zur angefragten Musikdatei.");
            return AcoustIdResponse.Parse(root);
        }
        catch (OperationCanceledException) when (!ct.IsCancellationRequested)
        { throw new HttpRequestException("Die Zeitgrenze der Klangsuche wurde erreicht. Andere Quellen und die lokale Bearbeitung bleiben verfügbar."); }
        catch (Exception ex) when (ex is JsonException or InvalidOperationException)
        { throw new InvalidDataException("Die Antwort der Klangsuche ist nicht lesbar."); }
    }

    static async Task<string> FingerprintFileHashAsync(string path, CancellationToken ct)
    {
        using var file = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read, 65536, FileOptions.Asynchronous | FileOptions.SequentialScan);
        return Convert.ToHexStringLower(await SHA256.HashDataAsync(file, ct).ConfigureAwait(false));
    }
}
