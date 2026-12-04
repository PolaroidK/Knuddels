using MyChannelDeploy.Core;
using System.IO;
using System.Net;

if (args is ["--capture-ui-previews", var previewDirectory])
{
    UiContractTests.Run(Path.GetFullPath(previewDirectory));
    return;
}

if (args is ["--ftp-fixture", var fixturePort, var fixtureRoot])
{
    await FtpFixtureTests.Run(int.Parse(fixturePort), fixtureRoot);
    return;
}

if (args is ["--ftp-smoke"])
{
    await RunFtpSmokeTestAsync();
    return;
}

if (args is ["--ftp-plan"])
{
    await RunFtpPlanAsync();
    return;
}

if (args is ["--inspect-import", var sourceFile])
{
    var imported = new MarkdownImport(sourceFile).Source;
    Console.WriteLine($"Profile: {imported.Profiles.Count}; Projekte: {imported.Projects.Count}; unvollständige Profile: {imported.Issues.Count}");
    foreach (var project in imported.Projects) Console.WriteLine($"{project.Name}: {(project.Issue is null ? "vollständig" : "Einrichtung offen")} · {project.Target}");
    return;
}
if (args is ["--verify-ready", var upload, var ready, var app])
{
    using var release = ReadyRelease.Capture(upload, ready, app);
    Console.WriteLine($"Freigabe geprüft: {release.Manifest.AppName} · {release.Manifest.AppVersion} / Build {release.Manifest.BuildNumber} · {release.Snapshot.Files.Count} Dateien");
    return;
}

ReleaseContractTests.Run();
ImportedEditingTests.Run();
UiContractTests.Run();
var tests = new (string Name, Action Run)[]
{
    ("Same-size files still compare SHA-256", SameSizeFilesStillCompareHash),
    ("Missing FTP directories are created before their files", MissingDirectoriesAreCreatedBeforeFiles),
    ("Successful uploads update only in-memory server state", SuccessfulUploadUpdatesOnlyMemoryState),
    ("Traversal paths are rejected", TraversalPathsAreRejected),
    ("Local FTP profiles remain DPAPI-protected", LocalFtpProfilesRemainDpapiProtected),
    ("FTP scan hashes equal and unknown sizes", FtpScanHashesEqualAndUnknownSizes),
    ("FTP scan reuses directory-listing sizes", FtpScanReusesDirectoryListingSizes),
    ("FTP scan serializes data-channel checks", FtpScanSerializesDataChannelChecks),
    ("Unix FTP listings retain only the filename", UnixFtpListingRetainsOnlyFilename),
    ("An empty dist snapshot cannot plan remote deletion", EmptyDistSnapshotCannotPlanRemoteDeletion),
    ("Only successful operations update the server state", OnlySuccessfulOperationsUpdateServerState),
    ("Failed FTP operations identify their relative path", FailedFtpOperationsIdentifyTheirRelativePath),
    ("FTP targets are constrained to /ftp direct children", FtpTargetsAreConstrained),
    ("Deployments persist without a server snapshot", DeploymentsPersistWithoutServerSnapshot),
    ("Removing a deployment preserves other assignments", RemovingDeploymentPreservesOtherAssignments),
    ("Stable monitor emits a changed non-empty dist snapshot", StableMonitorEmitsChangedSnapshot),
    ("Stable monitor catches a change before watching starts", StableMonitorCatchesChangeBeforeWatchingStarts),
    ("Stable monitor waits for a quiet build output", StableMonitorWaitsForQuietBuildOutput),
    ("Activity history excludes transfer paths", ActivityHistoryExcludesTransferPaths),
    ("Dashboard activity contains only the current day", DashboardActivityContainsOnlyCurrentDay),
    ("Legacy activity history remains readable", LegacyActivityHistoryRemainsReadable),
    ("Bundled profiles are loaded separately from local profiles", BundledProfilesLoadFromBuildPackage),
    ("Passive FTP failures have a German explanation", PassiveFtpFailuresHaveGermanExplanation),
    ("FTP data connection failures have a German explanation", DataConnectionFailuresHaveGermanExplanation),
    ("FTP data connection failures are retried once", DataConnectionFailuresAreRetriedOnce),
    ("Legacy data folder moves once to the Solvex identity", LegacyDataFolderMovesToSolvexIdentity),
    ("Legacy data stays untouched when the new folder is in use", LegacyDataStaysWhenTargetInUse),
};

foreach (var (name, run) in tests)
{
    run();
    Console.WriteLine($"PASS: {name}");
}

return;

static void SameSizeFilesStillCompareHash()
{
    var server = new ServerState();
    server.Files["assets/app.js"] = new FileState(10, "a".PadLeft(64, 'a'));
    server.Files["obsolete.js"] = new FileState(5, "b".PadLeft(64, 'b'));
    server.Directories.Add("assets");
    server.Directories.Add("old");

    var localFiles = new Dictionary<string, FileState>
    {
        ["assets/app.js"] = new(10, "c".PadLeft(64, 'c')),
    };
    var localDirectories = new HashSet<string> { "assets", "new" };

    var actions = SyncPlanner.MakeSyncPlan("C:\\work\\dist", localFiles, localDirectories, server, allowRemoteDeletes: true);

    Assert(actions.Any(action => action is { Operation: PlannedOperation.Upload, RelativePath: "assets/app.js" }), "A same-size file with another hash must upload.");
    Assert(actions.Any(action => action is { Operation: PlannedOperation.CreateDirectory, RelativePath: "new" }), "A missing remote directory must be created.");
    Assert(actions.Any(action => action is { Operation: PlannedOperation.DeleteFile, RelativePath: "obsolete.js" }), "A server-only file must remain visible as a deletion.");
    Assert(actions.Any(action => action is { Operation: PlannedOperation.DeleteDirectory, RelativePath: "old" }), "A server-only directory must remain visible as a deletion.");
}

static void SuccessfulUploadUpdatesOnlyMemoryState()
{
    var server = new ServerState();
    var state = new FileState(3, "d".PadLeft(64, 'd'));

    SyncPlanner.UpdateServerAfterUpload(server, "server/domain/app.js", state);

    Assert(server.Files["server/domain/app.js"] == state, "The successful file must be remembered.");
    Assert(server.Directories.SetEquals(["server", "server/domain"]), "Parent directories must be remembered in memory.");
}

static void MissingDirectoriesAreCreatedBeforeFiles()
{
    var localFiles = new Dictionary<string, FileState>
    {
        ["server/games/knack/HogKnackGame.js"] = new(4, "a".PadLeft(64, 'a')),
    };
    var localDirectories = new HashSet<string>
    {
        "server",
        "server/games",
        "server/games/knack",
    };

    var actions = SyncPlanner.MakeSyncPlan("C:\\work\\dist", localFiles, localDirectories, new ServerState());

    Assert(actions.Select(action => action.Operation).SequenceEqual([
        PlannedOperation.CreateDirectory,
        PlannedOperation.CreateDirectory,
        PlannedOperation.CreateDirectory,
        PlannedOperation.Upload,
    ]), "A missing FTP directory hierarchy must be created before its file is uploaded.");
    Assert(actions[2].RelativePath == "server/games/knack", "The deepest directory must still precede its upload.");
}

static void TraversalPathsAreRejected()
{
    AssertThrows<ArgumentException>(() => RelativePath.Validate("../secret.txt"));
    AssertThrows<ArgumentException>(() => RelativePath.Validate("/ftp/other-app.txt"));
}

static void LocalFtpProfilesRemainDpapiProtected()
{
    var directory = Path.Combine(Path.GetTempPath(), $"mychannel-deploy-test-{Guid.NewGuid():N}");
    var path = Path.Combine(directory, "profiles.v1");
    try
    {
        var store = new ProfileStore(path);
        store.Save([new FtpProfile("Test", "ftp://example.test:2121", 0, "alex", "not-a-plain-text-password")]);

        var envelope = File.ReadAllText(path);
        var loaded = store.Load();
        Assert(!envelope.Contains("not-a-plain-text-password", StringComparison.Ordinal), "The encrypted envelope must not expose the password.");
        Assert(envelope.Contains("\"version\":1", StringComparison.Ordinal), "The envelope must keep Python-compatible JSON field names.");
        Assert(loaded.Single() is { Name: "Test", Server: "example.test", Port: 2121, Password: "not-a-plain-text-password" }, "A saved DPAPI profile must be readable by the same account.");
    }
    finally
    {
        if (Directory.Exists(directory))
        {
            TestWorkspace.Delete(directory);
        }
    }
}

static void FtpScanHashesEqualAndUnknownSizes()
{
    var remote = new FakeRemoteReader(
        files: ["same.js", "different.js", "unknown.js"],
        directories: ["assets"],
        sizes: new Dictionary<string, long?>
        {
            ["same.js"] = 10,
            ["different.js"] = 11,
            ["unknown.js"] = null,
        },
        states: new Dictionary<string, FileState>
        {
            ["same.js"] = new(10, "e".PadLeft(64, 'e')),
            ["different.js"] = new(11, "f".PadLeft(64, 'f')),
            ["unknown.js"] = new(12, "1".PadLeft(64, '1')),
        });
    var local = new Dictionary<string, FileState>
    {
        ["same.js"] = new(10, "e".PadLeft(64, 'e')),
        ["different.js"] = new(10, "0".PadLeft(64, '0')),
        ["unknown.js"] = new(12, "1".PadLeft(64, '1')),
    };

    var result = new ServerStateScanner().ScanAsync(remote, local).GetAwaiter().GetResult();

    Assert(remote.DownloadRequests.SetEquals(["same.js", "unknown.js"]), "Equal and unknown sizes must download for hashing; a size mismatch must not.");
    Assert(result.Files["different.js"] is { Size: 11, Sha256: "" }, "A size mismatch must be remembered without downloading content.");
    Assert(result.Files["same.js"].Sha256 == local["same.js"].Sha256, "An equal-size file must retain its downloaded hash.");
}

static void FtpScanSerializesDataChannelChecks()
{
    var remote = new TrackingRemoteReader(["one.js", "two.js", "three.js"]);
    var local = new Dictionary<string, FileState>
    {
        ["one.js"] = new(1, "a".PadLeft(64, 'a')),
        ["two.js"] = new(1, "b".PadLeft(64, 'b')),
        ["three.js"] = new(1, "c".PadLeft(64, 'c')),
    };

    new ServerStateScanner().ScanAsync(remote, local).GetAwaiter().GetResult();

    Assert(remote.MaximumConcurrentRequests == 1, "FTP data-channel checks must not overlap on a pooled control connection.");
}

static void FtpScanReusesDirectoryListingSizes()
{
    var remote = new FakeRemoteReader(
        files: ["same.js", "different.js"],
        directories: [],
        sizes: new Dictionary<string, long?>
        {
            ["same.js"] = null,
            ["different.js"] = null,
        },
        states: new Dictionary<string, FileState>
        {
            ["same.js"] = new(10, "e".PadLeft(64, 'e')),
            ["different.js"] = new(11, "f".PadLeft(64, 'f')),
        },
        listingSizes: new Dictionary<string, long?>
        {
            ["same.js"] = 10,
            ["different.js"] = 11,
        });
    var local = new Dictionary<string, FileState>
    {
        ["same.js"] = new(10, "e".PadLeft(64, 'e')),
        ["different.js"] = new(10, "0".PadLeft(64, '0')),
    };

    var result = new ServerStateScanner().ScanAsync(remote, local).GetAwaiter().GetResult();

    Assert(remote.SizeRequests.Count == 0, "Known LIST sizes must avoid separate SIZE commands.");
    Assert(remote.DownloadRequests.SetEquals(["same.js"]), "A same LIST size must still download and hash the file.");
    Assert(result.Files["different.js"] is { Size: 11, Sha256: "" }, "A different LIST size must schedule an upload without downloading content.");
}

static void UnixFtpListingRetainsOnlyFilename()
{
    var entry = FtpWebRequestRemoteTreeReader.ParseDirectoryDetails(
        "-rw-r--r-- 1 ftp ftp 92 Oct 06 14:44 app.config");

    Assert(entry is { Name: "app.config", IsDirectory: false, Size: 92 }, "A Unix LIST line must retain its filename and reported size.");
}

static void PassiveFtpFailuresHaveGermanExplanation()
{
    var exception = new WebException("The remote server returned an error: 227 Entering Passive Mode (78,46,82,243,121,5).\r\n");
    var message = FtpErrorMessage.ForUser(exception);

    Assert(message.Contains("passive FTP-Datenverbindung", StringComparison.Ordinal), "A passive FTP failure must explain the failed connection in German.");
    Assert(!message.Contains("Entering Passive Mode", StringComparison.Ordinal), "The raw English FTP response must not be shown to the user.");
}

static void DataConnectionFailuresHaveGermanExplanation()
{
    var exception = new WebException("The remote server returned an error: (425) Can't open data connection.\r\n");
    var message = FtpErrorMessage.ForUser(exception);

    Assert(message.Contains("FTP-Datenverbindung konnte nicht geöffnet", StringComparison.Ordinal), "A 425 failure must explain the data connection failure in German.");
    Assert(!message.Contains("Can't open data connection", StringComparison.Ordinal), "The raw English FTP response must not be shown to the user.");
}

static void DataConnectionFailuresAreRetriedOnce()
{
    var method = typeof(FtpWebRequestRemoteTreeReader).GetMethod("IsRetryableDataChannelFailure", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static)
        ?? throw new InvalidOperationException("The FTP retry classifier must exist.");
    var result = method.Invoke(null, [new WebException("The remote server returned an error: (425) Can't open data connection.\r\n")]);

    Assert(result is true, "A transient FTP 425 data-channel error must get one fresh-connection retry.");
}

static void EmptyDistSnapshotCannotPlanRemoteDeletion()
{
    var directory = Path.Combine(Path.GetTempPath(), $"mychannel-deploy-dist-{Guid.NewGuid():N}");
    try
    {
        Directory.CreateDirectory(directory);
        var empty = LocalDistScanner.ReadStable(directory);
        var server = new ServerState();
        server.Files["obsolete.js"] = new FileState(1, "2".PadLeft(64, '2'));
        server.Directories.Add("old");

        var actions = empty.MakeSyncPlan(directory, server);

        Assert(!empty.AllowsRemoteDeletes, "An empty dist snapshot must not authorize remote deletion.");
        Assert(!actions.Any(action => action.Operation is PlannedOperation.DeleteFile or PlannedOperation.DeleteDirectory), "No deletion may be planned for an empty dist snapshot.");
    }
    finally
    {
        if (Directory.Exists(directory))
        {
            TestWorkspace.Delete(directory);
        }
    }
}

static void OnlySuccessfulOperationsUpdateServerState()
{
    var server = new ServerState();
    server.Files["obsolete.js"] = new FileState(1, "3".PadLeft(64, '3'));
    var localFiles = new Dictionary<string, FileState>
    {
        ["new.js"] = new(2, "4".PadLeft(64, '4')),
    };
    var writer = new FakeDeploymentWriter { FailDeleteFile = true };
    var actions = new[]
    {
        new PlannedAction(PlannedOperation.Upload, "new.js", "C:\\work\\dist\\new.js"),
        new PlannedAction(PlannedOperation.DeleteFile, "obsolete.js"),
    };

    AssertThrows<DeploymentOperationException>(() => new DeploymentExecutor().ExecuteAsync(actions, localFiles, server, writer).GetAwaiter().GetResult());

    Assert(server.Files.ContainsKey("new.js"), "The preceding successful upload must update the in-memory server state immediately.");
    Assert(server.Files.ContainsKey("obsolete.js"), "A failed deletion must not update the in-memory server state.");
}

static void FtpTargetsAreConstrained()
{
    Assert(FtpTargetPath.Validate("/ftp/Knuddels") == "/ftp/Knuddels", "A direct /ftp child must be accepted.");
    AssertThrows<ArgumentException>(() => FtpTargetPath.Validate("/ftp/Knuddels/server"));
    AssertThrows<ArgumentException>(() => FtpTargetPath.Validate("ftp/Knuddels"));
}

static void FailedFtpOperationsIdentifyTheirRelativePath()
{
    var server = new ServerState();
    server.Files["obsolete.js"] = new FileState(1, "5".PadLeft(64, '5'));
    var writer = new FakeDeploymentWriter { FailDeleteFile = true };
    var actions = new[] { new PlannedAction(PlannedOperation.DeleteFile, "obsolete.js") };

    try
    {
        new DeploymentExecutor().ExecuteAsync(actions, new Dictionary<string, FileState>(), server, writer).GetAwaiter().GetResult();
    }
    catch (DeploymentOperationException exception)
    {
        Assert(exception.Operation == PlannedOperation.DeleteFile, "The failed operation must be retained.");
        Assert(exception.RelativePath == "obsolete.js", "The user-facing failure must retain only the relative path.");
        Assert(exception.Message.Contains("Datei löschen fehlgeschlagen bei „obsolete.js“", StringComparison.Ordinal), "The error must name the failed relative path.");
        return;
    }

    throw new InvalidOperationException("Expected the wrapped FTP operation failure.");
}

static void DeploymentsPersistWithoutServerSnapshot()
{
    var directory = Path.Combine(Path.GetTempPath(), $"mychannel-deploy-settings-{Guid.NewGuid():N}");
    var project = Path.Combine(directory, "Project");
    var path = Path.Combine(directory, "projects.v1");
    try
    {
        Directory.CreateDirectory(project);
        var store = new DeploymentStore(path);
        store.Save(new DeploymentSettings(
            [project],
            [new DeploymentDefinition("Test", project, "Profile", "/ftp/target")]));

        var envelope = File.ReadAllText(path);
        var loaded = store.Load();
        Assert(!envelope.Contains(project, StringComparison.Ordinal), "The encrypted settings envelope must not expose local paths.");
        Assert(loaded.Deployments.Single() is { Name: "Test", Root: "/ftp/target", AutomaticUpload: true }, "The deployment must round-trip with automatic upload enabled by default.");
    }
    finally
    {
        if (Directory.Exists(directory))
        {
            TestWorkspace.Delete(directory);
        }
    }
}

static void RemovingDeploymentPreservesOtherAssignments()
{
    var directory = Path.Combine(Path.GetTempPath(), $"mychannel-deploy-remove-{Guid.NewGuid():N}");
    var firstProject = Path.Combine(directory, "First");
    var secondProject = Path.Combine(directory, "Second");
    try
    {
        Directory.CreateDirectory(firstProject);
        Directory.CreateDirectory(secondProject);
        var store = new DeploymentStore(Path.Combine(directory, "projects.v1"));
        store.Save(new DeploymentSettings(
            [firstProject, secondProject],
            [
                new DeploymentDefinition("First", firstProject, "Profile", "/ftp/first"),
                new DeploymentDefinition("Second", secondProject, "Profile", "/ftp/second"),
            ]));

        var settings = store.Load();
        store.Save(new DeploymentSettings(
            settings.Projects,
            settings.Deployments.Where(item => !string.Equals(item.Name, "First", StringComparison.OrdinalIgnoreCase)).ToList()));

        var remaining = store.Load();
        Assert(remaining.Deployments.Single().Name == "Second", "Removing one deployment must not remove another assignment.");
        Assert(remaining.Projects.Count == 2, "Removing an assignment must keep the remembered project folders.");
    }
    finally
    {
        if (Directory.Exists(directory))
        {
            TestWorkspace.Delete(directory);
        }
    }
}

static void StableMonitorEmitsChangedSnapshot()
{
    var directory = Path.Combine(Path.GetTempPath(), $"mychannel-deploy-monitor-{Guid.NewGuid():N}");
    try
    {
        Directory.CreateDirectory(directory);
        var file = Path.Combine(directory, "app.js");
        File.WriteAllText(file, "one");
        var baseline = LocalDistScanner.ReadStable(directory);
        var signal = new TaskCompletionSource<LocalDistSnapshot>(TaskCreationOptions.RunContinuationsAsynchronously);
        var monitor = new StableDistMonitor(directory, baseline, TimeSpan.FromMilliseconds(500));
        monitor.StableSnapshotAvailable += (_, snapshot) => signal.TrySetResult(snapshot);
        monitor.Start();
        try
        {
            Task.Delay(650).GetAwaiter().GetResult();
            File.WriteAllText(file, "two");
            var changed = signal.Task.WaitAsync(TimeSpan.FromSeconds(3)).GetAwaiter().GetResult();
            Assert(changed.Files["app.js"] != baseline.Files["app.js"], "The monitor must emit only after the stable file content changed.");
        }
        finally
        {
            monitor.DisposeAsync().AsTask().GetAwaiter().GetResult();
        }
    }
    finally
    {
        if (Directory.Exists(directory))
        {
            TestWorkspace.Delete(directory);
        }
    }
}

static void StableMonitorCatchesChangeBeforeWatchingStarts()
{
    var directory = Path.Combine(Path.GetTempPath(), $"mychannel-deploy-monitor-start-{Guid.NewGuid():N}");
    try
    {
        Directory.CreateDirectory(directory);
        var file = Path.Combine(directory, "app.js");
        File.WriteAllText(file, "before");
        var baseline = LocalDistScanner.ReadStable(directory);
        File.WriteAllText(file, "after");

        var signal = new TaskCompletionSource<LocalDistSnapshot>(TaskCreationOptions.RunContinuationsAsynchronously);
        var monitor = new StableDistMonitor(directory, baseline, TimeSpan.FromMilliseconds(500));
        monitor.StableSnapshotAvailable += (_, snapshot) => signal.TrySetResult(snapshot);
        monitor.Start();
        try
        {
            var changed = signal.Task.WaitAsync(TimeSpan.FromSeconds(3)).GetAwaiter().GetResult();
            Assert(changed.Files["app.js"] != baseline.Files["app.js"], "The initial probe must catch a completed build that happened before the watcher started.");
        }
        finally
        {
            monitor.DisposeAsync().AsTask().GetAwaiter().GetResult();
        }
    }
    finally
    {
        if (Directory.Exists(directory))
        {
            TestWorkspace.Delete(directory);
        }
    }
}

static void StableMonitorWaitsForQuietBuildOutput()
{
    var directory = Path.Combine(Path.GetTempPath(), $"mychannel-deploy-monitor-build-{Guid.NewGuid():N}");
    try
    {
        Directory.CreateDirectory(directory);
        var file = Path.Combine(directory, "app.js");
        File.WriteAllText(file, "before");
        var baseline = LocalDistScanner.ReadStable(directory);
        var signal = new TaskCompletionSource<LocalDistSnapshot>(TaskCreationOptions.RunContinuationsAsynchronously);
        var monitor = new StableDistMonitor(directory, baseline, TimeSpan.FromMilliseconds(500));
        monitor.StableSnapshotAvailable += (_, snapshot) => signal.TrySetResult(snapshot);
        monitor.Start();
        try
        {
            Task.Delay(150).GetAwaiter().GetResult();
            File.WriteAllText(file, "intermediate");
            Task.Delay(300).GetAwaiter().GetResult();
            File.WriteAllText(file, "finished");

            var changed = signal.Task.WaitAsync(TimeSpan.FromSeconds(4)).GetAwaiter().GetResult();
            var finished = LocalDistScanner.ReadStable(directory);
            Assert(changed.Files["app.js"] == finished.Files["app.js"], "The monitor must wait for the final quiet build output instead of emitting an intermediate file.");
        }
        finally
        {
            monitor.DisposeAsync().AsTask().GetAwaiter().GetResult();
        }
    }
    finally
    {
        if (Directory.Exists(directory))
        {
            TestWorkspace.Delete(directory);
        }
    }
}

static void ActivityHistoryExcludesTransferPaths()
{
    var directory = Path.Combine(Path.GetTempPath(), $"mychannel-deploy-activity-{Guid.NewGuid():N}");
    var path = Path.Combine(directory, "activity.log");
    try
    {
        var store = new ActivityLogStore(path);
        store.Append("Meine App", [new PlannedAction(PlannedOperation.Upload, "server/app.js", "C:\\private\\secret-project\\dist\\server\\app.js")], succeeded: true);
        var written = File.ReadAllText(path);
        var entry = store.ReadRecent().Single();
        Assert(!written.Contains("C:\\private", StringComparison.Ordinal), "Activity history must not contain absolute local paths.");
        Assert(!written.Contains("server/app.js", StringComparison.Ordinal), "Activity history must not contain relative transfer paths.");
        Assert(entry is { Deployment: "Meine App", Outcome: "Erfolgreich", Summary: "Hochgeladen: 1" }, "Activity history must retain only the safe deployment summary.");
    }
    finally
    {
        if (Directory.Exists(directory))
        {
            TestWorkspace.Delete(directory);
        }
    }
}

static void LegacyActivityHistoryRemainsReadable()
{
    var directory = Path.Combine(Path.GetTempPath(), $"mychannel-deploy-legacy-activity-{Guid.NewGuid():N}");
    var path = Path.Combine(directory, "activity.log");
    try
    {
        Directory.CreateDirectory(directory);
        File.WriteAllText(path, "{\"time\":\"2026-10-06 14:27:05\",\"deployment\":\"Meine App\",\"status\":\"Bereitgestellt\",\"summary\":\"Hochgeladen: 2 Datei(en)\"}" + Environment.NewLine);
        var entry = new ActivityLogStore(path).ReadRecent().Single();
        Assert(entry is { Deployment: "Meine App", Outcome: "Bereitgestellt", Summary: "Hochgeladen: 2 Datei(en)" }, "The legacy outcome and summary must be retained.");
        Assert(entry.At.Year == 2026 && entry.At.Month == 10 && entry.At.Day == 6, "The legacy timestamp must be retained.");
    }
    finally
    {
        if (Directory.Exists(directory))
        {
            TestWorkspace.Delete(directory);
        }
    }
}

static void DashboardActivityContainsOnlyCurrentDay()
{
    var directory = Path.Combine(Path.GetTempPath(), $"mychannel-deploy-today-activity-{Guid.NewGuid():N}");
    var path = Path.Combine(directory, "activity.log");
    try
    {
        Directory.CreateDirectory(directory);
        File.WriteAllLines(path,
        [
            "{\"at\":\"2026-10-15T08:20:00+02:00\",\"deployment\":\"Meine App\",\"summary\":\"Hochgeladen: 1\",\"outcome\":\"Erfolgreich\"}",
            "{\"at\":\"2026-10-14T23:59:00+02:00\",\"deployment\":\"Meine App\",\"summary\":\"Hochgeladen: 2\",\"outcome\":\"Erfolgreich\"}",
        ]);
        var entries = new ActivityLogStore(path).ReadForDay(new DateTime(2026, 10, 15), "Meine App");
        Assert(entries.Count == 1 && entries[0].At.Day == 15, "The dashboard must not retain yesterday's activity.");
    }
    finally
    {
        if (Directory.Exists(directory))
        {
            TestWorkspace.Delete(directory);
        }
    }
}

static void BundledProfilesLoadFromBuildPackage()
{
    var directory = Path.Combine(Path.GetTempPath(), $"mychannel-deploy-bundled-{Guid.NewGuid():N}");
    var path = Path.Combine(directory, "ftp_profiles.json");
    try
    {
        Directory.CreateDirectory(directory);
        File.WriteAllText(path, "[{\"name\":\"Build\",\"server\":\"ftp.example.test\",\"port\":21,\"user\":\"alex\",\"password\":\"test\",\"root\":\"/\"}]");
        var profile = new BundledProfileStore(path).Load().Single();
        Assert(profile is { Name: "Build", Server: "ftp.example.test", Port: 21 }, "The temporary build package must provide normalized bundled profiles.");
    }
    finally
    {
        if (Directory.Exists(directory))
        {
            TestWorkspace.Delete(directory);
        }
    }
}

static async Task RunFtpSmokeTestAsync()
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

static async Task RunFtpPlanAsync()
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

static void Assert(bool condition, string message)
{
    if (!condition)
    {
        throw new InvalidOperationException(message);
    }
}

static void AssertThrows<TException>(Action action) where TException : Exception
{
    try
    {
        action();
    }
    catch (TException)
    {
        return;
    }

    throw new InvalidOperationException($"Expected {typeof(TException).Name}.");
}

static void LegacyDataFolderMovesToSolvexIdentity()
{
    var directory = Path.Combine(Path.GetTempPath(), $"mychannel-deploy-identity-{Guid.NewGuid():N}");
    var legacy = Path.Combine(directory, AppIdentity.LegacyDataFolderName);
    var target = Path.Combine(directory, AppIdentity.Id);
    try
    {
        Assert(AppIdentity.DataDirectory.EndsWith(@"\de.solvex.mychanneldeploy", StringComparison.Ordinal), "Program data must live in the Solvex identity folder.");
        Assert(LegacyDataMigration.Run(legacy, target) == LegacyDataMigrationResult.NothingToMigrate, "Without legacy data nothing may be created.");
        Assert(!Directory.Exists(target), "Without legacy data the new folder stays absent.");
        var profiles = new ProfileStore(Path.Combine(legacy, "profiles.v1"));
        profiles.Save([new FtpProfile("Alt", "ftp://example.test", 0, "alex", "synthetic-secret")]);
        Directory.CreateDirectory(Path.Combine(legacy, "receipts"));
        File.WriteAllText(Path.Combine(legacy, "receipts", "abc.v1"), "receipt");
        File.WriteAllText(Path.Combine(legacy, "activity.log"), "{}");
        var transfer = Path.Combine(legacy, "transfers", "stage", "app.js");
        Directory.CreateDirectory(Path.GetDirectoryName(transfer)!);
        File.WriteAllText(transfer, "temporary");
        File.SetAttributes(transfer, FileAttributes.ReadOnly);
        Directory.CreateDirectory(target); // leerer neuer Ordner gilt als unbenutzt

        Assert(LegacyDataMigration.Run(legacy, target) == LegacyDataMigrationResult.Migrated, "Legacy data must be migrated.");
        Assert(!Directory.Exists(legacy), "The legacy folder must be removed after a verified migration.");
        Assert(new ProfileStore(Path.Combine(target, "profiles.v1")).Load().Single() is { Name: "Alt", Password: "synthetic-secret" }, "DPAPI profiles must stay readable after the move.");
        Assert(File.ReadAllText(Path.Combine(target, "receipts", "abc.v1")) == "receipt", "Nested files must be migrated.");
        Assert(File.Exists(Path.Combine(target, "activity.log")), "The activity history must be migrated.");
        Assert(!Directory.Exists(Path.Combine(target, "transfers")), "Temporary transfer copies are not migrated.");
        Assert(!Directory.EnumerateDirectories(directory).Any(path => Path.GetFileName(path).Contains(".uebernahme-", StringComparison.Ordinal)), "No staging folder may remain.");
        Assert(LegacyDataMigration.Run(legacy, target) == LegacyDataMigrationResult.NothingToMigrate, "A second start must not migrate again.");
    }
    finally
    {
        if (Directory.Exists(directory)) TestWorkspace.Delete(directory);
    }
}

static void LegacyDataStaysWhenTargetInUse()
{
    var directory = Path.Combine(Path.GetTempPath(), $"mychannel-deploy-identity-{Guid.NewGuid():N}");
    var legacy = Path.Combine(directory, AppIdentity.LegacyDataFolderName);
    var target = Path.Combine(directory, AppIdentity.Id);
    try
    {
        Directory.CreateDirectory(legacy);
        Directory.CreateDirectory(target);
        File.WriteAllText(Path.Combine(legacy, "projects.v1"), "old");
        File.WriteAllText(Path.Combine(target, "projects.v1"), "new");
        Assert(LegacyDataMigration.Run(legacy, target) == LegacyDataMigrationResult.TargetAlreadyInUse, "A used new folder must not be overwritten.");
        Assert(File.ReadAllText(Path.Combine(legacy, "projects.v1")) == "old", "Legacy data must stay untouched.");
        Assert(File.ReadAllText(Path.Combine(target, "projects.v1")) == "new", "Current data must stay untouched.");
    }
    finally
    {
        if (Directory.Exists(directory)) TestWorkspace.Delete(directory);
    }
}

sealed class FakeRemoteReader(
    IEnumerable<string> files,
    IEnumerable<string> directories,
    IReadOnlyDictionary<string, long?> sizes,
    IReadOnlyDictionary<string, FileState> states,
    IReadOnlyDictionary<string, long?>? listingSizes = null) : IRemoteTreeReader
{
    public HashSet<string> DownloadRequests { get; } = new(StringComparer.Ordinal);
    public HashSet<string> SizeRequests { get; } = new(StringComparer.Ordinal);

    public Task<RemoteTree> ReadTreeAsync(CancellationToken cancellationToken) =>
        Task.FromResult(new RemoteTree(new HashSet<string>(files, StringComparer.Ordinal), new HashSet<string>(directories, StringComparer.Ordinal))
        {
            FileSizes = listingSizes ?? new Dictionary<string, long?>(StringComparer.Ordinal),
        });

    public Task<long?> GetFileSizeAsync(string relativePath, CancellationToken cancellationToken) =>
        Task.FromResult(GetSize(relativePath));

    private long? GetSize(string relativePath)
    {
        SizeRequests.Add(relativePath);
        return sizes[relativePath];
    }

    public Task<FileState?> ReadFileStateAsync(string relativePath, CancellationToken cancellationToken)
    {
        DownloadRequests.Add(relativePath);
        return Task.FromResult<FileState?>(states[relativePath]);
    }
}

sealed class TrackingRemoteReader(IEnumerable<string> files) : IRemoteTreeReader
{
    private readonly HashSet<string> _files = new(files, StringComparer.Ordinal);
    private int _activeRequests;

    public int MaximumConcurrentRequests { get; private set; }

    public Task<RemoteTree> ReadTreeAsync(CancellationToken cancellationToken) =>
        Task.FromResult(new RemoteTree(_files, new HashSet<string>(StringComparer.Ordinal)));

    public Task<long?> GetFileSizeAsync(string relativePath, CancellationToken cancellationToken) => TrackRequestAsync();

    public Task<FileState?> ReadFileStateAsync(string relativePath, CancellationToken cancellationToken) =>
        throw new InvalidOperationException("Different sizes must not download file content.");

    private async Task<long?> TrackRequestAsync()
    {
        var active = Interlocked.Increment(ref _activeRequests);
        MaximumConcurrentRequests = Math.Max(MaximumConcurrentRequests, active);
        try
        {
            await Task.Delay(30);
            return 2;
        }
        finally
        {
            Interlocked.Decrement(ref _activeRequests);
        }
    }
}

sealed class FakeDeploymentWriter : IRemoteDeploymentWriter
{
    public bool FailDeleteFile { get; init; }

    public Task EnsureDirectoryAsync(string relativePath, CancellationToken cancellationToken) => Task.CompletedTask;

    public Task UploadFileAsync(string relativePath, string localFile, CancellationToken cancellationToken) => Task.CompletedTask;

    public Task DeleteFileAsync(string relativePath, CancellationToken cancellationToken) =>
        FailDeleteFile ? Task.FromException(new InvalidOperationException("FTP-Fehler")) : Task.CompletedTask;

    public Task DeleteDirectoryAsync(string relativePath, CancellationToken cancellationToken) => Task.CompletedTask;
}
