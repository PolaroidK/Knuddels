using MyChannelDeploy.Core;
using System.IO;
using System.Net;

namespace MyChannelDeploy.Tests;

/// <summary>Serverabgleich, FTP-Fehler, Zuordnungen, Verlauf und Datenübernahme (früheres Core-Prüfprogramm).</summary>
public sealed class KernTests
{
    [Fact(DisplayName = "Gleich große Dateien werden weiterhin per SHA-256 verglichen"), Trait(Kategorie.Name, Kategorie.Abgleich)]
    public static void SameSizeFilesStillCompareHash()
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

        Check(actions.Any(action => action is { Operation: PlannedOperation.Upload, RelativePath: "assets/app.js" }), "A same-size file with another hash must upload.");
        Check(actions.Any(action => action is { Operation: PlannedOperation.CreateDirectory, RelativePath: "new" }), "A missing remote directory must be created.");
        Check(actions.Any(action => action is { Operation: PlannedOperation.DeleteFile, RelativePath: "obsolete.js" }), "A server-only file must remain visible as a deletion.");
        Check(actions.Any(action => action is { Operation: PlannedOperation.DeleteDirectory, RelativePath: "old" }), "A server-only directory must remain visible as a deletion.");
    }

    [Fact(DisplayName = "Erfolgreiche Uploads aktualisieren nur den Serverstand im Arbeitsspeicher"), Trait(Kategorie.Name, Kategorie.Abgleich)]
    public static void SuccessfulUploadUpdatesOnlyMemoryState()
    {
        var server = new ServerState();
        var state = new FileState(3, "d".PadLeft(64, 'd'));

        SyncPlanner.UpdateServerAfterUpload(server, "server/domain/app.js", state);

        Check(server.Files["server/domain/app.js"] == state, "The successful file must be remembered.");
        Check(server.Directories.SetEquals(["server", "server/domain"]), "Parent directories must be remembered in memory.");
    }

    [Fact(DisplayName = "Fehlende FTP-Ordner entstehen vor ihren Dateien"), Trait(Kategorie.Name, Kategorie.Abgleich)]
    public static void MissingDirectoriesAreCreatedBeforeFiles()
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

        Check(actions.Select(action => action.Operation).SequenceEqual([
            PlannedOperation.CreateDirectory,
            PlannedOperation.CreateDirectory,
            PlannedOperation.CreateDirectory,
            PlannedOperation.Upload,
        ]), "A missing FTP directory hierarchy must be created before its file is uploaded.");
        Check(actions[2].RelativePath == "server/games/knack", "The deepest directory must still precede its upload.");
    }

    [Fact(DisplayName = "Traversal-Pfade werden abgewiesen"), Trait(Kategorie.Name, Kategorie.Abgleich)]
    public static void TraversalPathsAreRejected()
    {
        CheckThrows<ArgumentException>(() => RelativePath.Validate("../secret.txt"));
        CheckThrows<ArgumentException>(() => RelativePath.Validate("/ftp/other-app.txt"));
    }

    [Fact(DisplayName = "Lokale FTP-Profile bleiben DPAPI-geschützt"), Trait(Kategorie.Name, Kategorie.Grundlagen)]
    public static void LocalFtpProfilesRemainDpapiProtected()
    {
        var directory = Path.Combine(Path.GetTempPath(), $"mychannel-deploy-test-{Guid.NewGuid():N}");
        var path = Path.Combine(directory, "profiles.v1");
        try
        {
            var store = new ProfileStore(path);
            store.Save([new FtpProfile("Test", "ftp://example.test:2121", 0, "alex", "not-a-plain-text-password")]);

            var envelope = File.ReadAllText(path);
            var loaded = store.Load();
            Check(!envelope.Contains("not-a-plain-text-password", StringComparison.Ordinal), "The encrypted envelope must not expose the password.");
            Check(envelope.Contains("\"version\":1", StringComparison.Ordinal), "The envelope must keep Python-compatible JSON field names.");
            Check(loaded.Single() is { Name: "Test", Server: "example.test", Port: 2121, Password: "not-a-plain-text-password" }, "A saved DPAPI profile must be readable by the same account.");
        }
        finally
        {
            if (Directory.Exists(directory))
            {
                TestWorkspace.Delete(directory);
            }
        }
    }

    [Fact(DisplayName = "Serverabgleich hasht gleiche und unbekannte Größen"), Trait(Kategorie.Name, Kategorie.Abgleich)]
    public static void FtpScanHashesEqualAndUnknownSizes()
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

        Check(remote.DownloadRequests.SetEquals(["same.js", "unknown.js"]), "Equal and unknown sizes must download for hashing; a size mismatch must not.");
        Check(result.Files["different.js"] is { Size: 11, Sha256: "" }, "A size mismatch must be remembered without downloading content.");
        Check(result.Files["same.js"].Sha256 == local["same.js"].Sha256, "An equal-size file must retain its downloaded hash.");
    }

    [Fact(DisplayName = "Serverabgleich prüft nacheinander über den Datenkanal"), Trait(Kategorie.Name, Kategorie.Abgleich)]
    public static void FtpScanSerializesDataChannelChecks()
    {
        var remote = new TrackingRemoteReader(["one.js", "two.js", "three.js"]);
        var local = new Dictionary<string, FileState>
        {
            ["one.js"] = new(1, "a".PadLeft(64, 'a')),
            ["two.js"] = new(1, "b".PadLeft(64, 'b')),
            ["three.js"] = new(1, "c".PadLeft(64, 'c')),
        };

        new ServerStateScanner().ScanAsync(remote, local).GetAwaiter().GetResult();

        Check(remote.MaximumConcurrentRequests == 1, "FTP data-channel checks must not overlap on a pooled control connection.");
    }

    [Fact(DisplayName = "Serverabgleich übernimmt Größen aus dem Verzeichnislisting"), Trait(Kategorie.Name, Kategorie.Abgleich)]
    public static void FtpScanReusesDirectoryListingSizes()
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

        Check(remote.SizeRequests.Count == 0, "Known LIST sizes must avoid separate SIZE commands.");
        Check(remote.DownloadRequests.SetEquals(["same.js"]), "A same LIST size must still download and hash the file.");
        Check(result.Files["different.js"] is { Size: 11, Sha256: "" }, "A different LIST size must schedule an upload without downloading content.");
    }

    [Fact(DisplayName = "Unix-FTP-Listings behalten nur den Dateinamen"), Trait(Kategorie.Name, Kategorie.Abgleich)]
    public static void UnixFtpListingRetainsOnlyFilename()
    {
        var entry = FtpWebRequestRemoteTreeReader.ParseDirectoryDetails(
            "-rw-r--r-- 1 ftp ftp 92 Oct 06 14:44 app.config");

        Check(entry is { Name: "app.config", IsDirectory: false, Size: 92 }, "A Unix LIST line must retain its filename and reported size.");
    }

    [Fact(DisplayName = "Passive FTP-Fehler erhalten eine deutsche Erklärung"), Trait(Kategorie.Name, Kategorie.Abgleich)]
    public static void PassiveFtpFailuresHaveGermanExplanation()
    {
        var exception = new WebException("The remote server returned an error: 227 Entering Passive Mode (78,46,82,243,121,5).\r\n");
        var message = FtpErrorMessage.ForUser(exception);

        Check(message.Contains("passive FTP-Datenverbindung", StringComparison.Ordinal), "A passive FTP failure must explain the failed connection in German.");
        Check(!message.Contains("Entering Passive Mode", StringComparison.Ordinal), "The raw English FTP response must not be shown to the user.");
    }

    [Fact(DisplayName = "Fehler der FTP-Datenverbindung erhalten eine deutsche Erklärung"), Trait(Kategorie.Name, Kategorie.Abgleich)]
    public static void DataConnectionFailuresHaveGermanExplanation()
    {
        var exception = new WebException("The remote server returned an error: (425) Can't open data connection.\r\n");
        var message = FtpErrorMessage.ForUser(exception);

        Check(message.Contains("FTP-Datenverbindung konnte nicht geöffnet", StringComparison.Ordinal), "A 425 failure must explain the data connection failure in German.");
        Check(!message.Contains("Can't open data connection", StringComparison.Ordinal), "The raw English FTP response must not be shown to the user.");
    }

    [Fact(DisplayName = "Fehler der FTP-Datenverbindung werden einmal wiederholt"), Trait(Kategorie.Name, Kategorie.Abgleich)]
    public static void DataConnectionFailuresAreRetriedOnce()
    {
        var method = typeof(FtpWebRequestRemoteTreeReader).GetMethod("IsRetryableDataChannelFailure", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static)
            ?? throw new InvalidOperationException("The FTP retry classifier must exist.");
        var result = method.Invoke(null, [new WebException("The remote server returned an error: (425) Can't open data connection.\r\n")]);

        Check(result is true, "A transient FTP 425 data-channel error must get one fresh-connection retry.");
    }

    [Fact(DisplayName = "Ein leerer dist-Stand plant keine Serverlöschungen"), Trait(Kategorie.Name, Kategorie.Abgleich)]
    public static void EmptyDistSnapshotCannotPlanRemoteDeletion()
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

            Check(!empty.AllowsRemoteDeletes, "An empty dist snapshot must not authorize remote deletion.");
            Check(!actions.Any(action => action.Operation is PlannedOperation.DeleteFile or PlannedOperation.DeleteDirectory), "No deletion may be planned for an empty dist snapshot.");
        }
        finally
        {
            if (Directory.Exists(directory))
            {
                TestWorkspace.Delete(directory);
            }
        }
    }

    [Fact(DisplayName = "Nur erfolgreiche Operationen aktualisieren den Serverstand"), Trait(Kategorie.Name, Kategorie.Abgleich)]
    public static void OnlySuccessfulOperationsUpdateServerState()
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

        CheckThrows<DeploymentOperationException>(() => new DeploymentExecutor().ExecuteAsync(actions, localFiles, server, writer).GetAwaiter().GetResult());

        Check(server.Files.ContainsKey("new.js"), "The preceding successful upload must update the in-memory server state immediately.");
        Check(server.Files.ContainsKey("obsolete.js"), "A failed deletion must not update the in-memory server state.");
    }

    [Fact(DisplayName = "FTP-Ziele sind auf direkte Unterordner von /ftp beschränkt"), Trait(Kategorie.Name, Kategorie.Abgleich)]
    public static void FtpTargetsAreConstrained()
    {
        Check(FtpTargetPath.Validate("/ftp/Knuddels") == "/ftp/Knuddels", "A direct /ftp child must be accepted.");
        CheckThrows<ArgumentException>(() => FtpTargetPath.Validate("/ftp/Knuddels/server"));
        CheckThrows<ArgumentException>(() => FtpTargetPath.Validate("ftp/Knuddels"));
    }

    [Fact(DisplayName = "Fehlgeschlagene FTP-Operationen nennen ihren relativen Pfad"), Trait(Kategorie.Name, Kategorie.Abgleich)]
    public static void FailedFtpOperationsIdentifyTheirRelativePath()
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
            Check(exception.Operation == PlannedOperation.DeleteFile, "The failed operation must be retained.");
            Check(exception.RelativePath == "obsolete.js", "The user-facing failure must retain only the relative path.");
            Check(exception.Message.Contains("Datei löschen fehlgeschlagen bei „obsolete.js“", StringComparison.Ordinal), "The error must name the failed relative path.");
            return;
        }

        throw new InvalidOperationException("Expected the wrapped FTP operation failure.");
    }

    [Fact(DisplayName = "Zuordnungen werden ohne Serverstand gespeichert"), Trait(Kategorie.Name, Kategorie.Daten)]
    public static void DeploymentsPersistWithoutServerSnapshot()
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
            Check(!envelope.Contains(project, StringComparison.Ordinal), "The encrypted settings envelope must not expose local paths.");
            Check(loaded.Deployments.Single() is { Name: "Test", Root: "/ftp/target", AutomaticUpload: true }, "The deployment must round-trip with automatic upload enabled by default.");
        }
        finally
        {
            if (Directory.Exists(directory))
            {
                TestWorkspace.Delete(directory);
            }
        }
    }

    [Fact(DisplayName = "Entfernen einer Zuordnung erhält die übrigen"), Trait(Kategorie.Name, Kategorie.Daten)]
    public static void RemovingDeploymentPreservesOtherAssignments()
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
            Check(remaining.Deployments.Single().Name == "Second", "Removing one deployment must not remove another assignment.");
            Check(remaining.Projects.Count == 2, "Removing an assignment must keep the remembered project folders.");
        }
        finally
        {
            if (Directory.Exists(directory))
            {
                TestWorkspace.Delete(directory);
            }
        }
    }

    [Fact(DisplayName = "Stabile Überwachung meldet einen geänderten, nicht leeren dist-Stand"), Trait(Kategorie.Name, Kategorie.Abgleich)]
    public static void StableMonitorEmitsChangedSnapshot()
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
                Check(changed.Files["app.js"] != baseline.Files["app.js"], "The monitor must emit only after the stable file content changed.");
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

    [Fact(DisplayName = "Stabile Überwachung erkennt Änderungen vor ihrem Beginn"), Trait(Kategorie.Name, Kategorie.Abgleich)]
    public static void StableMonitorCatchesChangeBeforeWatchingStarts()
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
                Check(changed.Files["app.js"] != baseline.Files["app.js"], "The initial probe must catch a completed build that happened before the watcher started.");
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

    [Fact(DisplayName = "Stabile Überwachung wartet auf eine ruhige Build-Ausgabe"), Trait(Kategorie.Name, Kategorie.Abgleich)]
    public static void StableMonitorWaitsForQuietBuildOutput()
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
                Check(changed.Files["app.js"] == finished.Files["app.js"], "The monitor must wait for the final quiet build output instead of emitting an intermediate file.");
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

    [Fact(DisplayName = "Verlauf enthält keine Übertragungspfade"), Trait(Kategorie.Name, Kategorie.Daten)]
    public static void ActivityHistoryExcludesTransferPaths()
    {
        var directory = Path.Combine(Path.GetTempPath(), $"mychannel-deploy-activity-{Guid.NewGuid():N}");
        var path = Path.Combine(directory, "activity.log");
        try
        {
            var store = new ActivityLogStore(path);
            store.Append("Meine App", [new PlannedAction(PlannedOperation.Upload, "server/app.js", "C:\\private\\secret-project\\dist\\server\\app.js")], succeeded: true);
            var written = File.ReadAllText(path);
            var entry = store.ReadRecent().Single();
            Check(!written.Contains("C:\\private", StringComparison.Ordinal), "Activity history must not contain absolute local paths.");
            Check(!written.Contains("server/app.js", StringComparison.Ordinal), "Activity history must not contain relative transfer paths.");
            Check(entry is { Deployment: "Meine App", Outcome: "Erfolgreich", Summary: "Hochgeladen: 1" }, "Activity history must retain only the safe deployment summary.");
        }
        finally
        {
            if (Directory.Exists(directory))
            {
                TestWorkspace.Delete(directory);
            }
        }
    }

    [Fact(DisplayName = "Bisheriger Verlauf bleibt lesbar"), Trait(Kategorie.Name, Kategorie.Daten)]
    public static void LegacyActivityHistoryRemainsReadable()
    {
        var directory = Path.Combine(Path.GetTempPath(), $"mychannel-deploy-legacy-activity-{Guid.NewGuid():N}");
        var path = Path.Combine(directory, "activity.log");
        try
        {
            Directory.CreateDirectory(directory);
            File.WriteAllText(path, "{\"time\":\"2026-10-06 14:27:05\",\"deployment\":\"Meine App\",\"status\":\"Bereitgestellt\",\"summary\":\"Hochgeladen: 2 Datei(en)\"}" + Environment.NewLine);
            var entry = new ActivityLogStore(path).ReadRecent().Single();
            Check(entry is { Deployment: "Meine App", Outcome: "Bereitgestellt", Summary: "Hochgeladen: 2 Datei(en)" }, "The legacy outcome and summary must be retained.");
            Check(entry.At.Year == 2026 && entry.At.Month == 10 && entry.At.Day == 6, "The legacy timestamp must be retained.");
        }
        finally
        {
            if (Directory.Exists(directory))
            {
                TestWorkspace.Delete(directory);
            }
        }
    }

    [Fact(DisplayName = "Übersicht zeigt nur Vorgänge des aktuellen Tages"), Trait(Kategorie.Name, Kategorie.Daten)]
    public static void DashboardActivityContainsOnlyCurrentDay()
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
            Check(entries.Count == 1 && entries[0].At.Day == 15, "The dashboard must not retain yesterday's activity.");
        }
        finally
        {
            if (Directory.Exists(directory))
            {
                TestWorkspace.Delete(directory);
            }
        }
    }

    [Fact(DisplayName = "Profile alter Pakete werden getrennt von lokalen Profilen gelesen"), Trait(Kategorie.Name, Kategorie.Daten)]
    public static void BundledProfilesLoadFromBuildPackage()
    {
        var directory = Path.Combine(Path.GetTempPath(), $"mychannel-deploy-bundled-{Guid.NewGuid():N}");
        var path = Path.Combine(directory, "ftp_profiles.json");
        try
        {
            Directory.CreateDirectory(directory);
            File.WriteAllText(path, "[{\"name\":\"Build\",\"server\":\"ftp.example.test\",\"port\":21,\"user\":\"alex\",\"password\":\"test\",\"root\":\"/\"}]");
            var profile = new BundledProfileStore(path).Load().Single();
            Check(profile is { Name: "Build", Server: "ftp.example.test", Port: 21 }, "The temporary build package must provide normalized bundled profiles.");
        }
        finally
        {
            if (Directory.Exists(directory))
            {
                TestWorkspace.Delete(directory);
            }
        }
    }

    private static void Check(bool condition, string message)
    {
        if (!condition)
        {
            throw new InvalidOperationException(message);
        }
    }

    private static void CheckThrows<TException>(Action action) where TException : Exception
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

    [Fact(DisplayName = "Bisheriger Datenordner zieht einmal unter die Solvex-Kennung um"), Trait(Kategorie.Name, Kategorie.Grundlagen)]
    public static void LegacyDataFolderMovesToSolvexIdentity()
    {
        var directory = Path.Combine(Path.GetTempPath(), $"mychannel-deploy-identity-{Guid.NewGuid():N}");
        var legacy = Path.Combine(directory, AppIdentity.LegacyDataFolderName);
        var target = Path.Combine(directory, AppIdentity.Id);
        try
        {
            Check(AppIdentity.DataDirectory.EndsWith(@"\de.solvex.mychanneldeploy", StringComparison.Ordinal), "Program data must live in the Solvex identity folder.");
            Check(LegacyDataMigration.Run(legacy, target) == LegacyDataMigrationResult.NothingToMigrate, "Without legacy data nothing may be created.");
            Check(!Directory.Exists(target), "Without legacy data the new folder stays absent.");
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

            Check(LegacyDataMigration.Run(legacy, target) == LegacyDataMigrationResult.Migrated, "Legacy data must be migrated.");
            Check(!Directory.Exists(legacy), "The legacy folder must be removed after a verified migration.");
            Check(new ProfileStore(Path.Combine(target, "profiles.v1")).Load().Single() is { Name: "Alt", Password: "synthetic-secret" }, "DPAPI profiles must stay readable after the move.");
            Check(File.ReadAllText(Path.Combine(target, "receipts", "abc.v1")) == "receipt", "Nested files must be migrated.");
            Check(File.Exists(Path.Combine(target, "activity.log")), "The activity history must be migrated.");
            Check(!Directory.Exists(Path.Combine(target, "transfers")), "Temporary transfer copies are not migrated.");
            Check(!Directory.EnumerateDirectories(directory).Any(path => Path.GetFileName(path).Contains(".uebernahme-", StringComparison.Ordinal)), "No staging folder may remain.");
            Check(LegacyDataMigration.Run(legacy, target) == LegacyDataMigrationResult.NothingToMigrate, "A second start must not migrate again.");
        }
        finally
        {
            if (Directory.Exists(directory)) TestWorkspace.Delete(directory);
        }
    }

    [Fact(DisplayName = "Bisherige Daten bleiben unberührt, wenn der neue Ordner benutzt wird"), Trait(Kategorie.Name, Kategorie.Grundlagen)]
    public static void LegacyDataStaysWhenTargetInUse()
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
            Check(LegacyDataMigration.Run(legacy, target) == LegacyDataMigrationResult.TargetAlreadyInUse, "A used new folder must not be overwritten.");
            Check(File.ReadAllText(Path.Combine(legacy, "projects.v1")) == "old", "Legacy data must stay untouched.");
            Check(File.ReadAllText(Path.Combine(target, "projects.v1")) == "new", "Current data must stay untouched.");
        }
        finally
        {
            if (Directory.Exists(directory)) TestWorkspace.Delete(directory);
        }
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
