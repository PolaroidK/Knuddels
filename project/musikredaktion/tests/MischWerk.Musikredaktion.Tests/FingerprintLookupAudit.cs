using System.IO;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Aufbereitung;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static async Task FingerprintLookupAuditAsync()
    {
        const string recordingId = "f1111111-1234-1234-1234-111111111111";
        int calls = 0;
        string mode = "ok";
        using var repository = new FirebaseMusicRepository(Options, Session, new Handler(async request =>
        {
            calls++;
            Check(request.Method == System.Net.Http.HttpMethod.Post && request.RequestUri!.AbsolutePath == "/lookupMusicFingerprint"
                && request.Headers.Authorization?.Parameter == Session.IdToken && request.RequestUri.Query.Length == 0,
                "Klangsuche: vorhandene Sitzung im Bearer-Header, keine Schlüssel oder Fingerabdrücke in der URL");
            using var body = JsonDocument.Parse(await request.Content!.ReadAsStringAsync());
            var root = body.RootElement;
            Check(root.EnumerateObject().Select(p => p.Name).Order().SequenceEqual(new[] { "duration", "fingerprint", "requestId" }),
                "Klangsuche überträgt ausschließlich Anfragenkennung, Fingerabdruck und Dauer");
            if (mode == "denied") return Json(new { error = "TOP-SECRET-PRIVATE-UPSTREAM-REPLY" }, HttpStatusCode.Forbidden);
            if (mode == "large") return new(HttpStatusCode.OK) { Content = new System.Net.Http.StringContent(new string('x', 1048577)) };
            return Json(new
            {
                status = "ok", requestId = mode == "wrong-id" ? Guid.NewGuid().ToString("D") : root.GetProperty("requestId").GetString(),
                duration = root.GetProperty("duration").GetInt32(),
                fingerprintSha256 = mode == "wrong-hash" ? new string('0', 64)
                    : Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(root.GetProperty("fingerprint").GetString()!))),
                results = new[] { new { id = "a1111111-1234-1234-1234-111111111111", score = .98,
                    recordings = new[] { new { id = recordingId, title = "Klangbeispiel", duration = 180,
                        artists = new[] { new { name = "Prüfensemble", id = "b1111111-1234-1234-1234-111111111111" } }, isrcs = new[] { "DEABC2600001" } } } } }
            });
        }), localStateDirectory: Path.Combine(_root, "Fingerprint"));
        var fingerprint = new AudioFingerprint("AQIDBA", 180);
        var records = await repository.LookupMusicFingerprintAsync(fingerprint, CancellationToken.None);
        Check(records is [{ Id: recordingId, Source: "AcoustID", AudioScore: .98 }]
            && records[0].Isrcs.SequenceEqual(["DEABC2600001"]) && records[0].ArtistIds.Length == 1 && records[0].AcoustId.Length == 36,
            "Klangsuche bewahrt konkrete Aufnahme-, Künstler-, AcoustID- und ISRC-Kennungen");
        foreach (var variant in new[] { "wrong-id", "wrong-hash", "large", "denied" })
        {
            mode = variant;
            bool rejected = false;
            try { await repository.LookupMusicFingerprintAsync(fingerprint, CancellationToken.None); }
            catch (Exception ex) when (ex is InvalidDataException or System.Net.Http.HttpRequestException)
            { rejected = !ex.Message.Contains("TOP-SECRET", StringComparison.Ordinal); }
            Check(rejected, "Klangsuche verwirft ungültige oder verweigerte Antworten ohne Rohdaten: " + variant);
        }
        int before = calls;
        bool canceled = false;
        try { await repository.LookupMusicFingerprintAsync(fingerprint, new CancellationToken(true)); }
        catch (OperationCanceledException) { canceled = true; }
        Check(canceled && calls == before, "Klangsuche: Abbruch startet keinen weiteren HTTP-Aufruf");

        using var brainz = new MusicBrainz(new Handler(request => Task.FromResult(request.RequestUri!.Query.Contains("query=")
            ? Json(new { recordings = Array.Empty<object>() })
            : Json(new Dictionary<string, object> { ["id"] = recordingId, ["title"] = "Klangbeispiel", ["length"] = 180000,
                ["artist-credit"] = new[] { new { name = "Prüfensemble" } }, ["first-release-date"] = "2001" }))));
        int lookups = 0;
        var track = new Track { Path = "Synthetischer Fingerabdrucktest", Title = "Klangbeispiel", Artist = "Prüfensemble", Seconds = 180 };
        await new OnlineRecognition(brainz, new AppSettings(), (_, _, _) => { lookups++; return Task.FromResult(records); })
            .Enrich(track, CancellationToken.None, new RunDiagnostics());
        Check(lookups == 1 && track.RecognizedRecording?.Id == recordingId,
            "Angemeldete Klangsuche wird auch ohne persönlichen Anwendungsschlüssel genutzt");
        track.MetadataReviewed = true;
        await new OnlineRecognition(brainz, new AppSettings(), (_, _, _) => { lookups++; return Task.FromResult(records); })
            .Enrich(track, CancellationToken.None, new RunDiagnostics(), refreshMetadata: true);
        Check(lookups == 1, "Bestätigte Titel bleiben auch bei zentral verfügbarer Klangsuche geschützt");
    }
}
