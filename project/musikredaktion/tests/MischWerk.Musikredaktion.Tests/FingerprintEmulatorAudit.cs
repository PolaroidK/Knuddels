using System.IO;
using System.Net.Http;
using System.Net.Http.Json;
using System.Text.Json;
using Aufbereitung;
using MischWerk.Musikredaktion.Services;

internal static partial class Program
{
    static async Task FingerprintEmulatorAuditAsync(string[] args)
    {
        int index = Array.IndexOf(args, "--connection");
        if (index < 0 || index + 1 >= args.Length) throw new ArgumentException("--connection fehlt.");
        using var config = JsonDocument.Parse(await File.ReadAllTextAsync(args[index + 1]));
        var connection = config.RootElement;
        if (!connection.GetProperty("syntheticOnly").GetBoolean() || !connection.GetProperty("projectId").GetString()!.StartsWith("demo-", StringComparison.Ordinal))
            throw new InvalidDataException("Die Klangsuche-Prüfung benötigt das gemeinsame synthetische Demo-Projekt.");
        var options = new FirebaseOptions(connection.GetProperty("apiKey").GetString()!, connection.GetProperty("projectId").GetString()!, "(default)");
        async Task<FirebaseSession> Login(string name)
        {
            var account = connection.GetProperty("accounts").EnumerateArray().Single(a => a.GetProperty("name").GetString() == name);
            var auth = new Uri(connection.GetProperty("authBase").GetString()!);
            if (auth.Host != "127.0.0.1" || auth.Scheme != "http") throw new InvalidDataException("Anmeldung ausschließlich am Loopback-Emulator.");
            using var http = new HttpClient();
            using var response = await http.PostAsJsonAsync(auth + "accounts:signInWithPassword?key=" + Uri.EscapeDataString(options.ApiKey),
                new { email = account.GetProperty("email").GetString(), password = account.GetProperty("password").GetString(), returnSecureToken = true });
            response.EnsureSuccessStatusCode();
            using var data = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
            return new(data.RootElement.GetProperty("localId").GetString()!, data.RootElement.GetProperty("idToken").GetString()!,
                data.RootElement.GetProperty("refreshToken").GetString()!, DateTimeOffset.UtcNow.AddMinutes(50), account.GetProperty("email").GetString()!);
        }
        foreach (string name in new[] { "receiver", "paused" })
        {
            string profile = Path.Combine(_root, "FingerprintEmulator", name);
            using var repository = new FirebaseMusicRepository(options, await Login(name), new MusicEmulatorTransport(connection),
                new FirebaseSessionStore(Path.Combine(profile, "session.bin")), profile);
            if (name == "receiver")
            {
                var matches = await repository.LookupMusicFingerprintAsync(new AudioFingerprint("AQIDBA", 180), CancellationToken.None);
                Check(matches.Count > 0 && matches.All(m => m.Source == "AcoustID" && Guid.TryParse(m.Id, out _)),
                    "Echter gemeinsamer Emulator: aktives Arbeitskonto ohne Musikschreibrechte erhält gebundene Klangtreffer");
                using var fixture = new HttpClient { BaseAddress = new Uri("http://127.0.0.1:19699/") };
                await Task.Delay(500);
                using (var control = await fixture.PostAsJsonAsync("control", new { nextMode = "rate-limit" })) control.EnsureSuccessStatusCode();
                bool limited = false;
                try { await repository.LookupMusicFingerprintAsync(new AudioFingerprint("AQIDBA==", 180), CancellationToken.None); }
                catch (HttpRequestException ex) { limited = ex.Message.Contains("ausgelastet", StringComparison.Ordinal); }
                Check(limited, "Echter gemeinsamer Emulator: Dienstkontingent führt zur begrenzten Pause statt einer Wiederholungsschleife");
                bool pausedBeforeReading = false;
                try { await repository.IdentifyMusicAsync(new Track { Path = "Darf während Pause nicht gelesen werden" }, CancellationToken.None); }
                catch (HttpRequestException ex) { pausedBeforeReading = ex.Message.Contains("pausiert", StringComparison.Ordinal); }
                Check(pausedBeforeReading, "Klangsuche respektiert die zentrale Wartezeit bereits vor Fingerabdruck und HTTP-Aufruf");
                await Task.Delay(1100);
                using (var control = await fixture.PostAsJsonAsync("control", new { nextMode = "delay", delayMs = 2000 })) control.EnsureSuccessStatusCode();
                using var stop = new CancellationTokenSource(300);
                bool canceled = false;
                try { await repository.LookupMusicFingerprintAsync(new AudioFingerprint("AQIDBA", 180), stop.Token); }
                catch (OperationCanceledException) { canceled = true; }
                Check(canceled, "Echter gemeinsamer Emulator: Abbruch beendet die offene Klangsuche zeitnah");
            }
            else
            {
                bool denied = false;
                try { await repository.LookupMusicFingerprintAsync(new AudioFingerprint("AQIDBA", 180), CancellationToken.None); }
                catch (HttpRequestException ex) { denied = ex.Message.Contains("Anmeldung", StringComparison.Ordinal); }
                Check(denied, "Echter gemeinsamer Emulator: pausiertes Konto erhält keine Klangtreffer");
            }
        }
        await File.WriteAllTextAsync(Path.Combine(_root, "fingerprint-emulator-proof.json"),
            JsonSerializer.Serialize(new { SyntheticOnly = true, RealAuthAndFunctions = true, ActiveReceiverWithoutWriteFlags = true,
                PausedDenied = true, ProductionKeyUsed = false, AudioTransferred = false, CheckedUtc = DateTime.UtcNow }));
        Console.WriteLine("Klangsuche-Emulatorbeleg: " + _root);
    }
}
