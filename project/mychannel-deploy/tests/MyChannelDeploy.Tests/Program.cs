using System.IO;
using MyChannelDeploy.Core;

/// <summary>
/// Diagnoseeinstieg des Testprojekts, kein Test: --inspect-import &lt;ftp.md&gt; und --verify-ready &lt;Upload&gt; &lt;Freigabe&gt; &lt;Appname&gt;
/// lesen nur; --ftp-smoke und --ftp-plan greifen lesend auf ein echtes FTP-Konto zu und brauchen einen gesonderten Auftrag.
/// Die Tests laufen über dotnet test und nutzen diesen Einstieg nicht.
/// </summary>
internal static class Program
{
    private static async Task<int> Main(string[] args)
    {
        switch (args)
        {
            case ["--ftp-smoke"]:
                await RunFtpSmokeTestAsync();
                return 0;
            case ["--ftp-plan"]:
                await RunFtpPlanAsync();
                return 0;
            case ["--inspect-import", var sourceFile]:
                var imported = new MarkdownImport(sourceFile).Source;
                Console.WriteLine($"Profile: {imported.Profiles.Count}; Projekte: {imported.Projects.Count}; unvollständige Profile: {imported.Issues.Count}");
                foreach (var project in imported.Projects) Console.WriteLine($"{project.Name}: {(project.Issue is null ? "vollständig" : "Einrichtung offen")} · {project.Target}");
                return 0;
            case ["--verify-ready", var upload, var ready, var app]:
                using (var release = ReadyRelease.Capture(upload, ready, app))
                    Console.WriteLine($"Freigabe geprüft: {release.Manifest.AppName} · {release.Manifest.AppVersion} / Build {release.Manifest.BuildNumber} · {release.Snapshot.Files.Count} Dateien");
                return 0;
            default:
                Console.Error.WriteLine("Aufruf: --inspect-import <ftp.md> | --verify-ready <Upload> <Freigabe> <Appname> | --ftp-smoke | --ftp-plan. Die Tests laufen über dotnet test.");
                return 2;
        }
    }

    private static async Task RunFtpSmokeTestAsync()
    {
        var profilePackage = Environment.GetEnvironmentVariable("MYCHANNEL_FTP_SMOKE_PROFILE_FILE");
        var root = Environment.GetEnvironmentVariable("MYCHANNEL_FTP_SMOKE_ROOT");
        if (string.IsNullOrWhiteSpace(profilePackage) || string.IsNullOrWhiteSpace(root))
        {
            throw new InvalidOperationException("Für den FTP-Smoke-Test müssen MYCHANNEL_FTP_SMOKE_PROFILE_FILE und MYCHANNEL_FTP_SMOKE_ROOT gesetzt sein.");
        }

        var profile = new BundledProfileStore(profilePackage).Load().FirstOrDefault()
            ?? throw new InvalidOperationException("Das eingebettete Profilpaket enthält kein Profil.");
        var tree = await new FtpWebRequestRemoteTreeReader(profile, root).ReadTreeAsync(CancellationToken.None);
        Console.WriteLine($"FTP-SMOKE PASS: {tree.Files.Count} Datei(en), {tree.Directories.Count} Ordner gelesen.");
    }

    private static async Task RunFtpPlanAsync()
    {
        var profilePackage = Environment.GetEnvironmentVariable("MYCHANNEL_FTP_SMOKE_PROFILE_FILE");
        var root = Environment.GetEnvironmentVariable("MYCHANNEL_FTP_SMOKE_ROOT");
        var dist = Environment.GetEnvironmentVariable("MYCHANNEL_FTP_SMOKE_DIST");
        if (string.IsNullOrWhiteSpace(profilePackage) || string.IsNullOrWhiteSpace(root) || string.IsNullOrWhiteSpace(dist))
        {
            throw new InvalidOperationException("Für den FTP-Plan müssen MYCHANNEL_FTP_SMOKE_PROFILE_FILE, MYCHANNEL_FTP_SMOKE_ROOT und MYCHANNEL_FTP_SMOKE_DIST gesetzt sein.");
        }

        // This diagnostic is deliberately read-only: the stable scanner allows
        // concurrent replacement of dist and the FTP reader never writes.
        var snapshot = LocalDistScanner.ReadStable(dist);
        var profile = new BundledProfileStore(profilePackage).Load().FirstOrDefault()
            ?? throw new InvalidOperationException("Das Profilpaket enthält kein FTP-Profil.");
        var remote = new FtpWebRequestRemoteTreeReader(profile, root);
        var server = await new ServerStateScanner().ScanAsync(remote, snapshot.Files);
        var actions = snapshot.MakeSyncPlan(dist, server);
        Console.WriteLine($"FTP-PLAN: {actions.Count} Aktion(en)");
        foreach (var action in actions)
        {
            Console.WriteLine($"{action.Operation}: {action.RelativePath}");
        }
    }
}
