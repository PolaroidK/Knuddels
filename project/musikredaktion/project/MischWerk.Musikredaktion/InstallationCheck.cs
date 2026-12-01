using System.Diagnostics;
using System.IO;
using System.Net.Http;
using System.Text.Json;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using MischWerk.Musikredaktion.Services;
using MischWerk.Musikredaktion.Views;

namespace MischWerk.Musikredaktion;

// Expliziter Diagnoseaufruf für das installierte Paket: kein persönliches Profil, kein Netzverkehr.
internal static class InstallationCheck
{
    private sealed class NoNetwork : HttpMessageHandler
    {
        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken cancellationToken) =>
            throw new InvalidOperationException("Die isolierte Installationsprüfung darf keine Netzwerkverbindung öffnen.");
    }

    internal static async Task<int> RunAsync(string directory, bool preview)
    {
        string root = Path.GetFullPath(directory);
        Directory.CreateDirectory(root);
        string reportPath = Path.Combine(root, "Installationsergebnis.json");
        try
        {
            string app = AppContext.BaseDirectory;
            if (!Environment.Is64BitProcess || !typeof(object).Assembly.Location.StartsWith(app, StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException("Das installierte Programm verwendet nicht die mitgelieferte x64-Laufzeit.");
            string user = Path.Combine(root, "Synthetisches-Profil");
            Directory.CreateDirectory(user);
            var options = FirebaseOptions.LoadForApplication(Path.Combine(user, "firebase-config.json"), app);
            if (!preview && (options?.ProjectId != "radio-mischwerk" || options.DatabaseId != "(default)" || string.IsNullOrWhiteSpace(options.StorageBucket)))
                throw new InvalidOperationException("Die installierte Client-Verbindung für die direkte Anmeldung fehlt.");
            bool connected = options is not null;
            options ??= new("synthetischer-schlüssel", "synthetisches-projekt", "(default)");
            var sessionStore = new FirebaseSessionStore(Path.Combine(user, "session.bin"));
            bool restored = sessionStore.Load(options)?.RefreshToken == "synthetische-sitzung";
            sessionStore.Save(options, new("synthetisches-konto", "", "synthetische-sitzung", DateTimeOffset.MinValue, "mitglied@example.invalid"));
            if (sessionStore.Load(options)?.RefreshToken != "synthetische-sitzung")
                throw new InvalidOperationException("Die isolierte Sitzung bleibt nicht gespeichert.");
            using var identity = new FirebaseIdentityClient(options, new NoNetwork(), sessionStore);
            var window = new LoginWindow(identity)
            {
                ShowActivated = false, ShowInTaskbar = false, WindowStartupLocation = WindowStartupLocation.Manual,
                Left = -30000, Top = -30000
            };
            try
            {
                window.Show();
                window.Dispatcher.Invoke(() => { }, DispatcherPriority.ApplicationIdle);
                window.UpdateLayout();
                if (window.FindName("EmailInput") is not TextBox { Text.Length: 0 } ||
                    window.FindName("PasswordInput") is not PasswordBox { Password.Length: 0 } ||
                    window.FindName("SignInButton") is not Button { IsEnabled: true })
                    throw new InvalidOperationException("Die installierte Anmeldeansicht ist nicht bedienbar.");
                var bitmap = new RenderTargetBitmap((int)Math.Ceiling(window.ActualWidth), (int)Math.Ceiling(window.ActualHeight), 96, 96, PixelFormats.Pbgra32);
                bitmap.Render(window);
                var png = new PngBitmapEncoder();
                png.Frames.Add(BitmapFrame.Create(bitmap));
                using var file = File.Create(Path.Combine(root, "Anmeldung.png"));
                png.Save(file);
            }
            finally { window.Close(); }
            foreach (string tool in new[] { "ffmpeg.exe", "ffprobe.exe", "yt-dlp.exe", "deno.exe" })
            {
                var start = new ProcessStartInfo(Path.Combine(app, "Download", "Werkzeuge", tool))
                { UseShellExecute = false, CreateNoWindow = true, RedirectStandardOutput = true, RedirectStandardError = true };
                start.ArgumentList.Add(tool.StartsWith("ff") ? "-version" : "--version");
                using var process = Process.Start(start) ?? throw new IOException("Audiowerkzeug startet nicht.");
                var stdout = process.StandardOutput.ReadToEndAsync();
                var stderr = process.StandardError.ReadToEndAsync();
                using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(30));
                try { await process.WaitForExitAsync(timeout.Token); }
                catch { if (!process.HasExited) process.Kill(entireProcessTree: true); throw; }
                await Task.WhenAll(stdout, stderr);
                if (process.ExitCode != 0) throw new IOException("Installiertes Audiowerkzeug fehlgeschlagen: " + tool);
            }
            // Tatsächlicher mitgelieferter CPU-Unterprozess und Modelle; weder
            // ein globales Python noch persönliche Musik dürfen den Test tragen.
            string rampTone = Path.Combine(root, "ramp-stille.wav");
            using (var wave = new NAudio.Wave.WaveFileWriter(rampTone, NAudio.Wave.WaveFormat.CreateIeeeFloatWaveFormat(44100, 2)))
                wave.Write(new byte[44100 * 2 * 4 * 2]);
            using var rampLimit = new CancellationTokenSource(TimeSpan.FromMinutes(2));
            var ramp = await new MischWerk.MusikSchnitt.Ramp.SeparatedRampAnalyzer(Path.Combine(app, "Ramp"), Path.Combine(app, "Schnitt", "Modelle"))
                .AnalyzeAsync(rampTone, rampLimit.Token);
            if (ramp.DurationMs != 2000 || ramp.AnalyzedUntilMs != 2000 || ramp.State != "not-detected-in-scan")
                throw new IOException("Die mitgelieferte Ramp-Runtime besteht die isolierte Stilleprobe nicht.");
            File.WriteAllText(reportPath, JsonSerializer.Serialize(new
            {
                Success = true, DirectLoginConfigured = connected, SessionRestored = restored,
                Runtime = Environment.Version.ToString(), SelfContained = true, NetworkUsed = false,
                PersonalProfileUsed = false, NativeToolsStarted = 4, RampRuntimeStarted = true,
                RampAnalysisMethod = MischWerk.MusikSchnitt.Ramp.SeparatedRampAnalyzer.Method,
                RampModelSha256 = MischWerk.MusikSchnitt.Ramp.SeparatedRampAnalyzer.ModelSha256
            }, new JsonSerializerOptions { WriteIndented = true }));
            return 0;
        }
        catch (Exception ex)
        {
            File.WriteAllText(reportPath, JsonSerializer.Serialize(new { Success = false, Error = ex.Message, Cause = ex.GetBaseException().Message }));
            return 1;
        }
    }
}
