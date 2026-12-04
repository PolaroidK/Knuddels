using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using MyChannelDeploy.Core;

namespace MyChannelDeploy.Tests;

/// <summary>Freigabevertrag der UserApps und Rückschreiben in die private ftp.md.</summary>
public sealed class ReleaseContractTests
{
    [Fact(DisplayName = "Freigabe prüft Inhalt und unveränderliche Uploadkopie"), Trait(Kategorie.Name, Kategorie.Freigabe)]
    public static void FrozenCopy()
    {
        using var f = new Fixture();
        using var release = f.Capture();
        File.WriteAllText(Path.Combine(f.Upload, "app.js"), "neuer unfreigegebener Stand");
        Check(File.ReadAllText(Path.Combine(release.Directory, "app.js")) == "freigegeben", "Die Uploadkopie darf Änderungen am Ursprung nicht übernehmen.");
        Check(release.Snapshot.Files.Count == 1, "Nur inventarisierte Uploaddateien gehören in den Stand.");
    }
    [Fact(DisplayName = "Zwei- und dreiteilige UserApp-Versionen bleiben vollständig erhalten"), Trait(Kategorie.Name, Kategorie.Freigabe)]
    public static void SupportedVersions()
    {
        using var f = new Fixture();
        foreach (var version in new[] { "1.0", "12.34", "0.1.449", "10.20.300" })
        {
            f.Write(f.Manifest with { AppVersion = version, BuildNumber = 449 });
            using var release = f.Capture();
            Check(release.Manifest.AppVersion == version && release.Manifest.BuildNumber == 449,
                "App-Version und unabhängige Buildnummer müssen unverändert erhalten bleiben.");
        }
    }
    [Fact(DisplayName = "Ungültige UserApp-Versionen blockieren vor der Übertragungskopie"), Trait(Kategorie.Name, Kategorie.Freigabe)]
    public static void InvalidVersions()
    {
        using var f = new Fixture();
        foreach (var version in new string?[] { null, "", "1", "1.0.0.0", "1.", ".1", "1..0", "1.0.", "1.0.x", "-1.0", "+1.0",
            "v1.0", "1.0-beta", "1.0+449", " 1.0", "1.0 ", "1.0\n", "1.0\r\n", "1.0\n2.0", "١.٠" })
        {
            f.Write(f.Manifest with { AppVersion = version! });
            Fails(() => f.Capture());
            Check(!Directory.Exists(f.Stage), "Ungültige Versionen dürfen keine Übertragungskopie erzeugen.");
        }
    }
    [Fact(DisplayName = "Teilablage und Zusatzdateien blockieren"), Trait(Kategorie.Name, Kategorie.Freigabe)]
    public static void PartialAndExtra()
    {
        using var f = new Fixture();
        File.Move(Path.Combine(f.Upload, "app.js"), Path.Combine(f.Root, "app.js"));
        Fails(() => f.Capture());
        File.Move(Path.Combine(f.Root, "app.js"), Path.Combine(f.Upload, "app.js"));
        File.WriteAllText(Path.Combine(f.Upload, ".nicht-freigegeben"), "Zusatz");
        Fails(() => f.Capture());
        Check(!Directory.Exists(f.Stage) || !Directory.EnumerateFileSystemEntries(f.Stage).Any(), "Ungültige Stände dürfen keine Übertragungskopie behalten.");
    }
    [Fact(DisplayName = "Falsche Prüfsumme, Größe und Appname blockieren"), Trait(Kategorie.Name, Kategorie.Freigabe)]
    public static void WrongMetadata()
    {
        using var f = new Fixture();
        foreach (var manifest in new[] { f.Manifest with { AppName = "Falsche App" }, f.Manifest with { BuildNumber = 0 },
            f.Manifest with { Files = [f.Manifest.Files[0] with { Size = 999 }] },
            f.Manifest with { Files = [f.Manifest.Files[0] with { Sha256 = new string('0', 64) }] } })
        { f.Write(manifest); Fails(() => f.Capture()); }
    }
    [Fact(DisplayName = "Traversal, doppelte Pfade und JSON-Felder blockieren"), Trait(Kategorie.Name, Kategorie.Freigabe)]
    public static void InvalidInventory()
    {
        using var f = new Fixture();
        foreach (var path in new[] { "../app.js", "/app.js", "C:/app.js", "a\\app.js", "app.js:stream", "app.js." })
        { f.Write(f.Manifest with { Files = [f.Manifest.Files[0] with { Path = path }] }); Fails(() => f.Capture()); }
        f.Write(f.Manifest with { Files = [f.Manifest.Files[0], f.Manifest.Files[0] with { Path = "APP.JS" }] }); Fails(() => f.Capture());
        File.WriteAllText(f.Ready, JsonSerializer.Serialize(f.Manifest).Replace("\"SchemaVersion\":1", "\"schemaVersion\":1,\"SchemaVersion\":1"));
        Fails(() => f.Capture());
    }
    [Fact(DisplayName = "Verknüpfte Uploadordner blockieren"), Trait(Kategorie.Name, Kategorie.Freigabe)]
    public static void LinkedFolder()
    {
        using var f = new Fixture();
        var link = Path.Combine(f.Root, "linked");
        var start = new System.Diagnostics.ProcessStartInfo("powershell.exe") { UseShellExecute = false, CreateNoWindow = true };
        foreach (var arg in new[] { "-NoProfile", "-NonInteractive", "-Command", "New-Item -ItemType Junction -Path $env:MYCHANNEL_LINK -Target $env:MYCHANNEL_TARGET > $null" }) start.ArgumentList.Add(arg);
        start.Environment["MYCHANNEL_LINK"] = link; start.Environment["MYCHANNEL_TARGET"] = f.Upload;
        using var process = System.Diagnostics.Process.Start(start)!; process.WaitForExit();
        Check(process.ExitCode == 0, "Die isolierte Junction muss erzeugt werden.");
        try { Fails(() => ReadyRelease.Capture(link, f.Ready, "Beispiel", f.Stage)); }
        finally { Directory.Delete(link); } // Nur die eigens erzeugte Verknüpfung entfernen, Ziel bleibt erhalten.
    }
    [Fact(DisplayName = "Markdown-Zieländerung erhält BOM, Umlaute und fremde Bytes"), Trait(Kategorie.Name, Kategorie.Import)]
    public static void MarkdownRoundTrip()
    {
        foreach (var eol in new[] { "\r\n", "\n" })
        {
            using var f = new Fixture(); var text = f.SourceText().Replace("\n", eol);
            File.WriteAllText(f.Source, text, new UTF8Encoding(true));
            var document = new MarkdownImport(f.Source);
            document.SetAssignment("Beispiel", document.Source.Profiles.Single(), "/ftp/neues-ziel", false);
            var actual = File.ReadAllBytes(f.Source);
            var expected = Encoding.UTF8.GetPreamble().Concat(Encoding.UTF8.GetBytes(text.Replace("`OFFEN`", "`/ftp/neues-ziel`"))).ToArray();
            Check(actual.SequenceEqual(expected), "Nur das ausgewählte Zielfeld darf sich ändern.");
            Check(new MarkdownImport(f.Source).Source.Projects.Single().Target == "/ftp/neues-ziel", "Das neue Ziel muss wieder lesbar sein.");
        }
    }
    [Fact(DisplayName = "Geänderte oder gesperrte Quelle bleibt erhalten"), Trait(Kategorie.Name, Kategorie.Import)]
    public static void SourceConflict()
    {
        using var f = new Fixture(); f.WriteSource(); var document = new MarkdownImport(f.Source);
        File.AppendAllText(f.Source, "\nFremde Änderung"); var before = File.ReadAllBytes(f.Source);
        Fails(() => document.SetAssignment("Beispiel", document.Source.Profiles.Single(), "/ftp/app", false));
        Check(File.ReadAllBytes(f.Source).SequenceEqual(before), "Fremde Änderungen bleiben erhalten.");
        using (var locked = new FileStream(f.Source, FileMode.Open, FileAccess.ReadWrite, FileShare.None)) Fails(() => new MarkdownImport(f.Source));
        Check(!Directory.EnumerateFiles(f.Root, "*.tmp").Any(), "Es dürfen keine Klartextkopien zurückbleiben.");
    }
    [Fact(DisplayName = "Unvollständige Profile und offene Ziele bleiben sichtbar"), Trait(Kategorie.Name, Kategorie.Import)]
    public static void IncompleteSource()
    {
        using var f = new Fixture(); f.WriteSource();
        var parsed = new MarkdownImport(f.Source).Source;
        Check(parsed.Projects.Single().Issue is not null, "OFFEN bleibt ein sichtbarer Einrichtungsfall.");
        File.WriteAllText(f.Source, f.SourceText().Replace("`nur-synthetisch`", "_noch zu ergänzen_"));
        parsed = new MarkdownImport(f.Source).Source;
        Check(parsed.Profiles.Count == 0 && parsed.Projects.Count == 1 && parsed.Issues.Count == 1, "Ein unvollständiges Profil darf sein Projekt nicht verschwinden lassen.");
    }
    [Fact(DisplayName = "Gleicher Nick mit mehreren Konten braucht ausdrückliches Profil"), Trait(Kategorie.Name, Kategorie.Import)]
    public static void AmbiguousProfile()
    {
        using var f = new Fixture();
        var text = f.SourceText(); var start = text.IndexOf("## Konto", StringComparison.Ordinal); var end = text.IndexOf("# Projekte", StringComparison.Ordinal);
        text = text.Insert(end, text[start..end].Replace("## Konto", "## Zweites Konto"));
        File.WriteAllText(f.Source, text); var document = new MarkdownImport(f.Source);
        Check(document.Source.Projects.Single().Profile is null, "Ein Nick mit zwei Konten darf nicht geraten werden.");
        document.SetAssignment("Beispiel", document.Source.Profiles.Last(), "/ftp/app", false);
        Check(new MarkdownImport(f.Source).Source.Projects.Single().Profile == "Zweites Konto", "Das ausgewählte Konto muss eindeutig zurückgeschrieben werden.");
    }
    [Fact(DisplayName = "Import wird als zusammengehöriger DPAPI-Stand gespeichert"), Trait(Kategorie.Name, Kategorie.Import)]
    public static void ProtectedImport()
    {
        using var f = new Fixture(); f.WriteSource();
        var store = new ImportStore(Path.Combine(f.Root, "imports.v1")); var source = new MarkdownImport(f.Source).Source;
        store.Save(source); Check(store.Load()!.Projects.Count == 1, "Projekt und Profile müssen gemeinsam wiederherstellbar sein.");
        Check(!File.ReadAllText(Path.Combine(f.Root, "imports.v1")).Contains("nur-synthetisch"), "Zugangsdaten dürfen nicht im Klartext gespeichert werden.");
        var binding = new DeploymentDefinition("Beispiel", f.Root, "Konto", "/ftp/app", true, f.Upload, f.Ready, "Beispiel", f.Source, source.Sha256);
        ImportStore.VerifySource(binding); File.AppendAllText(f.Source, "\nÄnderung"); Fails(() => ImportStore.VerifySource(binding));
    }
    [Fact(DisplayName = "Fehler, Wiederholung und Neustart deduplizieren erfolgreiche Inhalte"), Trait(Kategorie.Name, Kategorie.Freigabe)]
    public static void MonitorRecovery()
    {
        using var f = new Fixture(); var remote = new MemoryRemote { FailNextUpload = true };
        var definition = new DeploymentDefinition("Beispiel", f.Root, "Konto", "/ftp/app", true, f.Upload, f.Ready, "Beispiel");
        var receipt = Path.Combine(f.Root, "receipt.v1");
        ReadyReleaseMonitor Start() => new(definition, () => new FtpProfile("Konto", "example.invalid", 21, "synthetisch", "nur-synthetisch"),
            _ => { }, _ => remote, _ => remote, receipt, f.Stage, TimeSpan.FromMilliseconds(100));
        var monitor = Start();
        try
        {
            Check(SpinWait.SpinUntil(() => File.Exists(receipt), TimeSpan.FromSeconds(5)), "Eine fehlgeschlagene Übertragung muss wiederholt werden.");
            Check(remote.Attempts == 2 && remote.Uploads == 1, "Ein Teilfehler darf keinen erfolgreichen Beleg erzeugen.");
        }
        finally { monitor.DisposeAsync().AsTask().GetAwaiter().GetResult(); }
        monitor = Start();
        try { Thread.Sleep(350); Check(remote.Uploads == 1 && remote.Attempts == 2, "Nach Neustart dürfen gleiche bestätigte Inhalte nicht erneut übertragen werden."); }
        finally { monitor.DisposeAsync().AsTask().GetAwaiter().GetResult(); }
        Check(!Directory.EnumerateFileSystemEntries(f.Stage).Any(), "Übertragungskopien müssen nach Erfolg und Fehler entfernt werden.");
    }
    [Fact(DisplayName = "Ungültige Freigaben starten keinen FTP-Abgleich"), Trait(Kategorie.Name, Kategorie.Freigabe)]
    public static void InvalidReleaseNeverConnects()
    {
        using var f = new Fixture(); var remote = new MemoryRemote();
        File.WriteAllText(Path.Combine(f.Upload, "zusatz.txt"), "unvollständiger Bau");
        var definition = new DeploymentDefinition("Beispiel", f.Root, "Konto", "/ftp/app", true, f.Upload, f.Ready, "Beispiel");
        var monitor = new ReadyReleaseMonitor(definition, () => new FtpProfile("Konto", "example.invalid", 21, "test", "synthetisch"),
            _ => { }, _ => remote, _ => remote, Path.Combine(f.Root, "receipt.v1"), f.Stage, TimeSpan.FromMilliseconds(50));
        try { Thread.Sleep(200); Check(remote.Scans == 0 && remote.Attempts == 0, "Eine ungültige Freigabe darf keinen FTP-Zugriff auslösen."); }
        finally { monitor.DisposeAsync().AsTask().GetAwaiter().GetResult(); }
    }
    [Fact(DisplayName = "Pausieren gleicht Quelle und Betrieb ohne FTP-Verbindung ab"), Trait(Kategorie.Name, Kategorie.Import)]
    public static void PauseSource()
    {
        using var f = new Fixture(); File.WriteAllText(f.Source, f.SourceText().Replace("`deaktiviert`", "`aktiviert`"));
        var document = new MarkdownImport(f.Source); document.PauseAll();
        Check(!new MarkdownImport(f.Source).Source.Projects.Single().AutomaticUpload, "Die Pause muss in der führenden Quelle stehen.");
    }
    private static void Fails(Action action)
    {
        try { action(); } catch (Exception e) when (e is IOException or InvalidDataException or ArgumentException or UnauthorizedAccessException or JsonException) { return; }
        throw new InvalidOperationException("Eine unsichere Eingabe wurde nicht blockiert.");
    }
    private static void Check(bool value, string message) { if (!value) throw new InvalidOperationException(message); }

    private sealed class Fixture : IDisposable
    {
        internal string Root { get; } = Path.Combine(Path.GetTempPath(), "mychannel-contract-" + Guid.NewGuid().ToString("N"));
        internal string Upload => Path.Combine(Root, "Beispiel");
        internal string Ready => Path.Combine(Root, "Beispiel.json");
        internal string Stage => Path.Combine(Root, "transfers");
        internal string Source => Path.Combine(Root, "ftp.md");
        internal ReadyManifest Manifest { get; }
        internal Fixture()
        {
            Directory.CreateDirectory(Upload); File.WriteAllText(Path.Combine(Upload, "app.js"), "freigegeben");
            var bytes = File.ReadAllBytes(Path.Combine(Upload, "app.js"));
            Manifest = new(1, "Beispiel", "1.0", 1, Guid.NewGuid().ToString(), [new("app.js", bytes.Length, Convert.ToHexString(SHA256.HashData(bytes)))]);
            Write(Manifest);
        }
        internal void Write(ReadyManifest manifest) => File.WriteAllText(Ready, JsonSerializer.Serialize(manifest));
        internal ReadyRelease Capture() => ReadyRelease.Capture(Upload, Ready, "Beispiel", Stage);
        internal void WriteSource() => File.WriteAllText(Source, SourceText());
        internal string SourceText() => $"# Zugänge\n\n## Konto\n\n- **Entwickler-Nick:** `Beispielnick`\n- **FTP-Nutzer:** `synthetisch`\n- **FTP-Passwort:** `nur-synthetisch`\n- **FTP-Server (LIVE):** `ftp://example.invalid:21/`\n\n# Projekte\n\n## Projektzuordnung: Beispiel\n\n- **Entwickler-Nick:** `Beispielnick`\n- **Projektordner:** `{Root}`\n- **Quellordner:** `{Upload}`\n- **Freigabedatei:** `{Ready}`\n- **Appname:** `Beispiel`\n- **FTP-Zielverzeichnis:** `OFFEN`\n- **Überwachung:** `deaktiviert`\n\n> Unveränderter Kommentar mit Umlauten: Grüße.\n";
        public void Dispose() => TestWorkspace.Delete(Root);
    }
    private sealed class MemoryRemote : IRemoteTreeReader, IRemoteDeploymentWriter
    {
        internal bool FailNextUpload;
        internal int Uploads;
        internal int Attempts;
        internal int Scans;
        public Task<RemoteTree> ReadTreeAsync(CancellationToken token) { Interlocked.Increment(ref Scans); return Task.FromResult(new RemoteTree(new HashSet<string>(), new HashSet<string>())); }
        public Task<long?> GetFileSizeAsync(string path, CancellationToken token) => Task.FromResult<long?>(null);
        public Task<FileState?> ReadFileStateAsync(string path, CancellationToken token) => Task.FromResult<FileState?>(null);
        public Task EnsureDirectoryAsync(string path, CancellationToken token) => Task.CompletedTask;
        public Task DeleteFileAsync(string path, CancellationToken token) => Task.CompletedTask;
        public Task DeleteDirectoryAsync(string path, CancellationToken token) => Task.CompletedTask;
        public Task UploadFileAsync(string path, string local, CancellationToken token)
        {
            Interlocked.Increment(ref Attempts);
            if (FailNextUpload) { FailNextUpload = false; throw new IOException("Synthetischer Uploadfehler"); }
            Check(File.ReadAllText(local) == "freigegeben", "Nur die geprüfte Kopie darf übertragen werden.");
            Interlocked.Increment(ref Uploads); return Task.CompletedTask;
        }
    }
}
