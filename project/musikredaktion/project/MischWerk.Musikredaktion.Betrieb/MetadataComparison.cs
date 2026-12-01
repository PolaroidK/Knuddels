using System.Diagnostics;
using System.IO;
using System.Net.Http;
using System.Text.Json;
using Aufbereitung;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static async Task MetadataComparisonAuditAsync(string[] args)
    {
        string Arg(string key) { int index = Array.IndexOf(args, key); return index >= 0 && index + 1 < args.Length ? args[index + 1] : throw new ArgumentException(key + " fehlt."); }
        using var cases = JsonDocument.Parse(await File.ReadAllTextAsync(Arg("--manifest")));
        string output = Path.GetFullPath(Arg("--output")), build = OperatorPaths.BuildRoot + Path.DirectorySeparatorChar;
        if (!output.StartsWith(build, StringComparison.OrdinalIgnoreCase)) throw new ArgumentException("Vergleichsdaten bleiben unter build/.");
        string installed = OperatorPaths.InstalledProgram;
        var options = FirebaseOptions.LoadForApplication(FirebaseOptions.LocalConfigPath, installed);
        if (options is null || options.ProjectId != "radio-mischwerk") throw new InvalidOperationException("Die vorhandene Client-Verbindung fehlt.");
        var session = FirebaseSessionStore.Default.Load(options) ?? throw new InvalidOperationException("Die geschützte Anmeldung fehlt.");
        using var repository = new FirebaseMusicRepository(options, session, new HttpClientHandler(),
            new FirebaseSessionStore(Path.Combine(_root, "ComparisonSession.bin")), Path.Combine(_root, "ComparisonState"));
        using var brainz = new MusicBrainz();
        var lookup = new OnlineRecognition(brainz, new AppSettings(), repository.IdentifyMusicAsync);
        List<object> results = [];
        foreach (var item in cases.RootElement.EnumerateArray())
        {
            string id = item.GetProperty("Id").GetString()!, path = Path.GetFullPath(item.GetProperty("Path").GetString()!);
            if (!path.StartsWith(build, StringComparison.OrdinalIgnoreCase)) throw new InvalidDataException("Vergleich ausschließlich an isolierten Kopien.");
            string before = Sha(path);
            var track = Cleaner.Read(path);
            Recognition.Analyze(track, FileOrder.Automatic);
            track.MetadataReviewed = false; track.ConfirmedRecording = null; track.RecognizedRecording = null; track.Manual = false;
            if (item.GetProperty("Input").GetProperty("TCON").GetArrayLength() == 0) track.Genres = [];
            if (item.GetProperty("Input").GetProperty("TDRC").GetArrayLength() == 0)
            { track.ReleaseYear = null; track.ReleaseYearConfirmed = false; track.ReleaseYearSource = YearSource.None; }
            using var stop = new CancellationTokenSource(TimeSpan.FromMinutes(2));
            await lookup.Enrich(track, stop.Token, new RunDiagnostics(), refreshMetadata: true);
            var current = new { track.Title, track.Artist, Genre = track.Genre, Year = track.YearSelection,
                track.MetadataLookupStatus, Recording = track.RecognizedRecording, track.NameVerificationPending };
            if (args.Contains("--everyday"))
            {
                results.Add(new { Id = id, Seconds = track.Seconds, Current = current, Unchanged = Sha(path) == before,
                    NativeCandidates = (Recording[]?)null, SeparateCandidateLookupExecuted = false });
                await File.WriteAllTextAsync(output, JsonSerializer.Serialize(new { ReadOnlyCopies = true, NoAudioUploaded = true,
                    AdditionalDetailLookupLimit = 0, ExistingTagsAreNotIndependentGroundTruth = true, Results = results }, new JsonSerializerOptions { WriteIndented = true }));
                Console.WriteLine("Alltagsprobe abgeschlossen: " + id + "; Namen geprüft: " + !track.NameVerificationPending + "; Jahr: " + track.YearSelection + "; Genre: " + track.Genre);
                continue;
            }
            var native = new ProcessStartInfo(Path.GetFullPath(Arg("--fpcalc")))
            { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true };
            foreach (string arg in new[] { "-json", "-length", "120", path }) native.ArgumentList.Add(arg);
            using var process = Process.Start(native) ?? throw new IOException("Der Vergleichs-Fingerabdruck konnte nicht starten.");
            Task<string> text = process.StandardOutput.ReadToEndAsync(stop.Token), error = process.StandardError.ReadToEndAsync(stop.Token);
            await process.WaitForExitAsync(stop.Token); await error;
            if (process.ExitCode != 0) throw new InvalidDataException("Der native Fingerabdruck ist nicht vollständig.");
            using var fingerprint = JsonDocument.Parse(await text);
            var nativeFingerprint = new AudioFingerprint(fingerprint.RootElement.GetProperty("fingerprint").GetString()!,
                (int)Math.Round(fingerprint.RootElement.GetProperty("duration").GetDouble()));
            var managedFingerprint = await Fingerprinter.CreateAsync(track, stop.Token);
            await Task.Delay(600, stop.Token);
            var candidates = await repository.LookupMusicFingerprintAsync(nativeFingerprint, stop.Token);
            var detailed = new List<Recording>();
            foreach (var candidate in candidates.Take(5))
            {
                try
                {
                    var detail = await brainz.GetRecording(candidate.Id, stop.Token, retryTransient: false);
                    detailed.Add(detail with { AudioScore = candidate.AudioScore, AcoustId = candidate.AcoustId, ArtistIds = candidate.ArtistIds, Isrcs = candidate.Isrcs });
                }
                catch (Exception ex) when (ex is HttpRequestException or InvalidOperationException) { detailed.Add(candidate); }
            }
            results.Add(new { Id = id, Path = path, Seconds = track.Seconds, Current = current,
                NativeVsManagedFingerprintEqual = nativeFingerprint == managedFingerprint, NativeCandidates = candidates,
                DetailedCandidates = detailed, Unchanged = Sha(path) == before });
            Directory.CreateDirectory(Path.GetDirectoryName(output)!);
            await File.WriteAllTextAsync(output, JsonSerializer.Serialize(new { ReadOnlyCopies = true, NoAudioUploaded = true,
                AdditionalDetailLookupLimit = 5, Results = results }, new JsonSerializerOptions { WriteIndented = true }));
            Console.WriteLine("Vergleich abgeschlossen: " + id + "; Kandidaten " + candidates.Count + "; Kopie unverändert: " + (Sha(path) == before));
        }
    }
}
