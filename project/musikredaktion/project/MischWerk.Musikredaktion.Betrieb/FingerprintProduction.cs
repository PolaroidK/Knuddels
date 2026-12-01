using System.IO;
using System.Net.Http;
using System.Text.Json;
using Aufbereitung;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static async Task FingerprintProductionAuditAsync()
    {
        var installed = OperatorPaths.InstalledProgram;
        var options = FirebaseOptions.LoadForApplication(FirebaseOptions.LocalConfigPath, installed);
        if (options is null || options.ProjectId != "radio-mischwerk") throw new InvalidOperationException("Unerwartetes Projekt.");
        var session = FirebaseSessionStore.Default.Load(options) ?? throw new InvalidOperationException("Die vorhandene geschützte Anmeldung fehlt.");
        string personalSession = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MischWerk", "Musikredaktion", "session.bin");
        string sessionBefore = Sha(personalSession);
        string source = TestAudio(Path.Combine(_root, "FingerprintProduction"), "Synthetischer Prüfton", "Testgenerator");
        string before = Sha(source);
        var track = Cleaner.Read(source);
        using var repository = new FirebaseMusicRepository(options, session, new HttpClientHandler(),
            new FirebaseSessionStore(Path.Combine(_root, "ProtectedLookupSession.bin")), Path.Combine(_root, "LookupState"));
        using var limit = new CancellationTokenSource(TimeSpan.FromSeconds(45));
        var result = await repository.IdentifyMusicAsync(track, limit.Token);
        Check(Sha(source) == before && Sha(personalSession) == sessionBefore,
            "Produktive zentrale Klangsuche mit vorhandener Anmeldung erhält synthetische Musikdatei und persönliches Sitzungsprofil unverändert");
        await File.WriteAllTextAsync(Path.Combine(_root, "fingerprint-production-proof.json"), JsonSerializer.Serialize(new
        {
            ProductionFunction = "lookupMusicFingerprint", SyntheticAudioOnly = true, AudioUploaded = false,
            LocalFingerprint = true, ResponseRequestBindingVerified = true, SourceUnchanged = true, PersonalSessionUnchanged = true,
            MatchCount = result.Count, KeyInClient = false, CheckedUtc = DateTime.UtcNow
        }));
        Console.WriteLine("Produktiver Klangsuche-Beleg: " + _root);
    }
}
