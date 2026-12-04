using System.IO;
using System.Security.Cryptography;
using System.Text.Json;
using MyChannelDeploy.Core;

internal static class FtpFixtureTests
{
    internal static async Task Run(int port, string root)
    {
        var profile = new FtpProfile("Synthetisch", "127.0.0.1", port, "fixture", "only-fixture");
        var ftp = new FtpWebRequestRemoteTreeReader(profile, "/ftp/beispiel");
        using var timeout = new CancellationTokenSource(TimeSpan.FromSeconds(45));
        var targets = await ftp.ListApplicationTargetsAsync(timeout.Token);
        if (!targets.SequenceEqual(["/ftp/beispiel"])) throw new InvalidOperationException("FTP-Hauptverzeichnis und App-Ziel wurden verwechselt.");
        var upload = Path.Combine(root, "release"); Directory.CreateDirectory(Path.Combine(upload, "assets"));
        File.WriteAllText(Path.Combine(upload, "assets/app.js"), "synthetischer geprüfter Bau");
        File.WriteAllText(Path.Combine(upload, "app.config"), "appVersion = 1.0");
        var files = Directory.EnumerateFiles(upload, "*", SearchOption.AllDirectories).Select(path =>
        { var data = File.ReadAllBytes(path); return new ReleaseFile(Path.GetRelativePath(upload, path).Replace('\\', '/'), data.Length, Convert.ToHexString(SHA256.HashData(data))); }).ToList();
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
            if (!File.ReadAllBytes(Path.Combine(upload, file.Path)).SequenceEqual(File.ReadAllBytes(Path.Combine(target, file.Path)))) throw new InvalidOperationException("FTP-Upload ist nicht bytegleich.");
        if (File.Exists(Path.Combine(target, "obsolete.js"))) throw new InvalidOperationException("Der freigegebene Löschabgleich wurde nicht ausgeführt.");
        if (Directory.EnumerateFiles(target, "*.json", SearchOption.AllDirectories).Any()) throw new InvalidOperationException("Freigabemetadaten dürfen nicht hochgeladen werden.");
        Console.WriteLine("PASS: Reale Loopback-FTP-Ordnerauswahl, Freigabeprüfung, Upload und Löschabgleich");
    }
}
