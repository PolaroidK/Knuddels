using System.IO;
using System.Security.Cryptography;
using System.Text.Json;
using MyChannelDeploy.Core;

namespace MyChannelDeploy.Tests;

/// <summary>
/// Stufe 2: Eine geprüfte Freigabe wird über echte FTP-Anfragen an einen isolierten Loopback-Server mit synthetischem
/// Konto übertragen; Ordnerauswahl, Upload, Löschabgleich und das Zurückhalten der Freigabedatei werden geprüft.
/// </summary>
[Trait(Kategorie.Name, Kategorie.Grundtest)]
public sealed class GrundtestTests
{
    [Fact(DisplayName = "Freigabe wird über Loopback-FTP bytegleich übertragen; veraltete Serverdateien werden abgeglichen")]
    public async Task FreigabeUeberLoopbackFtp()
    {
        var root = Path.Combine(Path.GetTempPath(), "mychannel-ftp-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(Path.Combine(root, "server/ftp/beispiel"));
        File.WriteAllText(Path.Combine(root, "server/ftp/beispiel/obsolete.js"), "veraltet");
        try
        {
            await using var server = new FtpPruefserver(Path.Combine(root, "server"));
            var profile = new FtpProfile("Synthetisch", "127.0.0.1", server.Port, "fixture", "only-fixture");
            var ftp = new FtpWebRequestRemoteTreeReader(profile, "/ftp/beispiel");
            using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(45));
            var targets = await ftp.ListApplicationTargetsAsync(timeout.Token);
            Assert.Equal(["/ftp/beispiel"], targets);
            var upload = Path.Combine(root, "release");
            Directory.CreateDirectory(Path.Combine(upload, "assets"));
            File.WriteAllText(Path.Combine(upload, "assets/app.js"), "synthetischer geprüfter Bau");
            File.WriteAllText(Path.Combine(upload, "app.config"), "appVersion = 1.0");
            var files = Directory.EnumerateFiles(upload, "*", SearchOption.AllDirectories).Select(path =>
            {
                var data = File.ReadAllBytes(path);
                return new ReleaseFile(Path.GetRelativePath(upload, path).Replace('\\', '/'), data.Length, Convert.ToHexString(SHA256.HashData(data)));
            }).ToList();
            var ready = Path.Combine(root, "ready.json");
            File.WriteAllText(ready, JsonSerializer.Serialize(new ReadyManifest(1, "Beispiel", "1.0", 1, "synthetische-freigabe", files)));
            var deployment = new DeploymentDefinition("Beispiel", root, profile.Name, "/ftp/beispiel", true, upload, ready, "Beispiel");
            var success = new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
            await using (var monitor = new ReadyReleaseMonitor(deployment, () => profile, status =>
                { if (status == "Freigabe erfolgreich bereitgestellt") success.TrySetResult(true); },
                receiptPath: Path.Combine(root, "receipt.v1"), stagingRoot: Path.Combine(root, "transfers"),
                interval: TimeSpan.FromMilliseconds(100)))
            {
                await success.Task.WaitAsync(timeout.Token);
            }
            var target = Path.Combine(root, "server/ftp/beispiel");
            foreach (var file in files)
                Assert.Equal(File.ReadAllBytes(Path.Combine(upload, file.Path)), File.ReadAllBytes(Path.Combine(target, file.Path)));
            Assert.False(File.Exists(Path.Combine(target, "obsolete.js")), "Der freigegebene Löschabgleich wurde nicht ausgeführt.");
            Assert.Empty(Directory.EnumerateFiles(target, "*.json", SearchOption.AllDirectories));
        }
        finally
        {
            TestWorkspace.Delete(root);
        }
    }
}
