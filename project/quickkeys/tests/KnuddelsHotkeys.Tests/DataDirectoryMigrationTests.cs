using KnuddelsHotkeys.Core;
using KnuddelsHotkeys.Services;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace KnuddelsHotkeys.Tests;

/// <summary>Übernahme des bisherigen Datenordners, ausschließlich in Temp-Verzeichnissen.</summary>
[TestClass]
public sealed class DataDirectoryMigrationTests
{
    private string _root = string.Empty;
    private string Legacy => Path.Combine(_root, AppIdentity.LegacyDataDirectoryName);
    private string Target => Path.Combine(_root, AppIdentity.Id);

    [TestInitialize]
    public void CreateRoot()
    {
        _root = Path.Combine(Path.GetTempPath(), "KnuddelsHotkeys.Tests", "migration-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(_root);
    }

    [TestCleanup]
    public void RemoveRoot()
    {
        if (Directory.Exists(_root))
        {
            Directory.Delete(_root, recursive: true);
        }
    }

    [TestMethod]
    public void LegacySnippetsMoveToSolvexDirectoryAndStayReadable()
    {
        var legacyStore = new ConfigurationStore(Legacy);
        var configuration = AppConfiguration.Default with { RepeatGuardMilliseconds = 1234 };
        legacyStore.Save(configuration);
        legacyStore.Save(configuration with { RepeatGuardMilliseconds = 4321 });
        Directory.CreateDirectory(Path.Combine(Legacy, "unterordner"));
        File.WriteAllText(Path.Combine(Legacy, "unterordner", "notiz.txt"), "bleibt");

        Assert.AreEqual(MigrationResult.Migrated, DataDirectoryMigration.Migrate(Legacy, Target));

        Assert.IsFalse(Directory.Exists(Legacy));
        Assert.IsFalse(Directory.Exists(Target + ".migration"));
        Assert.IsTrue(File.Exists(Path.Combine(Target, "snippets.bak.json")));
        Assert.AreEqual("bleibt", File.ReadAllText(Path.Combine(Target, "unterordner", "notiz.txt")));
        Assert.AreEqual(4321, new ConfigurationStore(Target).Load().RepeatGuardMilliseconds);
    }

    [TestMethod]
    public void EmptyTargetDirectoryIsReplacedByLegacyData()
    {
        new ConfigurationStore(Legacy).Save(AppConfiguration.Default);
        Directory.CreateDirectory(Target);

        Assert.AreEqual(MigrationResult.Migrated, DataDirectoryMigration.Migrate(Legacy, Target));

        Assert.IsTrue(File.Exists(Path.Combine(Target, "snippets.json")));
    }

    [TestMethod]
    public void UsedTargetIsNeverOverwrittenAndLegacyStays()
    {
        new ConfigurationStore(Legacy).Save(AppConfiguration.Default with { RepeatGuardMilliseconds = 1 });
        new ConfigurationStore(Target).Save(AppConfiguration.Default with { RepeatGuardMilliseconds = 2 });

        Assert.AreEqual(MigrationResult.TargetInUse, DataDirectoryMigration.Migrate(Legacy, Target));

        Assert.AreEqual(2, new ConfigurationStore(Target).Load().RepeatGuardMilliseconds);
        Assert.AreEqual(1, new ConfigurationStore(Legacy).Load().RepeatGuardMilliseconds);
    }

    [TestMethod]
    public void MissingLegacyDirectoryChangesNothing()
    {
        Assert.AreEqual(MigrationResult.NothingToMigrate, DataDirectoryMigration.Migrate(Legacy, Target));
        Assert.IsFalse(Directory.Exists(Target));
    }

    [TestMethod]
    public void LeftoverStagingFromAnInterruptedRunIsDiscarded()
    {
        new ConfigurationStore(Legacy).Save(AppConfiguration.Default with { RepeatGuardMilliseconds = 77 });
        Directory.CreateDirectory(Target + ".migration");
        File.WriteAllText(Path.Combine(Target + ".migration", "snippets.json"), "halb");

        Assert.AreEqual(MigrationResult.Migrated, DataDirectoryMigration.Migrate(Legacy, Target));

        Assert.AreEqual(77, new ConfigurationStore(Target).Load().RepeatGuardMilliseconds);
    }

    [TestMethod]
    public void LockedLegacyFileKeepsOldCopyButCompletesMigration()
    {
        new ConfigurationStore(Legacy).Save(AppConfiguration.Default with { RepeatGuardMilliseconds = 55 });
        MigrationResult result;
        using (File.Open(Path.Combine(Legacy, "snippets.json"), FileMode.Open, FileAccess.Read, FileShare.Read))
        {
            result = DataDirectoryMigration.Migrate(Legacy, Target);
        }

        Assert.AreEqual(MigrationResult.MigratedLegacyKept, result);
        Assert.AreEqual(55, new ConfigurationStore(Target).Load().RepeatGuardMilliseconds);
        Assert.AreEqual(MigrationResult.TargetInUse, DataDirectoryMigration.Migrate(Legacy, Target));
    }

    [TestMethod]
    public void DefaultDataDirectoryUsesSolvexIdentity()
    {
        StringAssert.EndsWith(ConfigurationStore.DefaultDataDirectory, Path.DirectorySeparatorChar + "de.solvex.quickkeys");
        StringAssert.EndsWith(ConfigurationStore.LegacyDataDirectory, Path.DirectorySeparatorChar + "KnuddelsHotkeys");
    }
}
