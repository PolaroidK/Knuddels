using KnuddelsHotkeys.Core;
using KnuddelsHotkeys.Services;

namespace KnuddelsHotkeys.Tests;

/// <summary>Übernahme des bisherigen Datenordners, ausschließlich in Temp-Verzeichnissen.</summary>
[Trait(Kategorie.Name, Kategorie.Grundlagen)]
public sealed class DataDirectoryMigrationTests : IDisposable
{
    private readonly string _root;
    private string Legacy => Path.Combine(_root, AppIdentity.LegacyDataDirectoryName);
    private string Target => Path.Combine(_root, AppIdentity.Id);

    public DataDirectoryMigrationTests()
    {
        _root = Path.Combine(Path.GetTempPath(), "KnuddelsHotkeys.Tests", "migration-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(_root);
    }

    public void Dispose()
    {
        if (Directory.Exists(_root))
        {
            Directory.Delete(_root, recursive: true);
        }
    }

    [Fact]
    public void LegacySnippetsMoveToSolvexDirectoryAndStayReadable()
    {
        var legacyStore = new ConfigurationStore(Legacy);
        var configuration = AppConfiguration.Default with { RepeatGuardMilliseconds = 1234 };
        legacyStore.Save(configuration);
        legacyStore.Save(configuration with { RepeatGuardMilliseconds = 4321 });
        Directory.CreateDirectory(Path.Combine(Legacy, "unterordner"));
        File.WriteAllText(Path.Combine(Legacy, "unterordner", "notiz.txt"), "bleibt");

        Assert.Equal(MigrationResult.Migrated, DataDirectoryMigration.Migrate(Legacy, Target));

        Assert.False(Directory.Exists(Legacy));
        Assert.False(Directory.Exists(Target + ".migration"));
        Assert.True(File.Exists(Path.Combine(Target, "snippets.bak.json")));
        Assert.Equal("bleibt", File.ReadAllText(Path.Combine(Target, "unterordner", "notiz.txt")));
        Assert.Equal(4321, new ConfigurationStore(Target).Load().RepeatGuardMilliseconds);
    }

    [Fact]
    public void EmptyTargetDirectoryIsReplacedByLegacyData()
    {
        new ConfigurationStore(Legacy).Save(AppConfiguration.Default);
        Directory.CreateDirectory(Target);

        Assert.Equal(MigrationResult.Migrated, DataDirectoryMigration.Migrate(Legacy, Target));

        Assert.True(File.Exists(Path.Combine(Target, "snippets.json")));
    }

    [Fact]
    public void UsedTargetIsNeverOverwrittenAndLegacyStays()
    {
        new ConfigurationStore(Legacy).Save(AppConfiguration.Default with { RepeatGuardMilliseconds = 1 });
        new ConfigurationStore(Target).Save(AppConfiguration.Default with { RepeatGuardMilliseconds = 2 });

        Assert.Equal(MigrationResult.TargetInUse, DataDirectoryMigration.Migrate(Legacy, Target));

        Assert.Equal(2, new ConfigurationStore(Target).Load().RepeatGuardMilliseconds);
        Assert.Equal(1, new ConfigurationStore(Legacy).Load().RepeatGuardMilliseconds);
    }

    [Fact]
    public void MissingLegacyDirectoryChangesNothing()
    {
        Assert.Equal(MigrationResult.NothingToMigrate, DataDirectoryMigration.Migrate(Legacy, Target));
        Assert.False(Directory.Exists(Target));
    }

    [Fact]
    public void LeftoverStagingFromAnInterruptedRunIsDiscarded()
    {
        new ConfigurationStore(Legacy).Save(AppConfiguration.Default with { RepeatGuardMilliseconds = 77 });
        Directory.CreateDirectory(Target + ".migration");
        File.WriteAllText(Path.Combine(Target + ".migration", "snippets.json"), "halb");

        Assert.Equal(MigrationResult.Migrated, DataDirectoryMigration.Migrate(Legacy, Target));

        Assert.Equal(77, new ConfigurationStore(Target).Load().RepeatGuardMilliseconds);
    }

    [Fact]
    public void LockedLegacyFileKeepsOldCopyButCompletesMigration()
    {
        new ConfigurationStore(Legacy).Save(AppConfiguration.Default with { RepeatGuardMilliseconds = 55 });
        MigrationResult result;
        using (File.Open(Path.Combine(Legacy, "snippets.json"), FileMode.Open, FileAccess.Read, FileShare.Read))
        {
            result = DataDirectoryMigration.Migrate(Legacy, Target);
        }

        Assert.Equal(MigrationResult.MigratedLegacyKept, result);
        Assert.Equal(55, new ConfigurationStore(Target).Load().RepeatGuardMilliseconds);
        Assert.Equal(MigrationResult.TargetInUse, DataDirectoryMigration.Migrate(Legacy, Target));
    }

    [Fact]
    public void DefaultDataDirectoryUsesSolvexIdentity()
    {
        Assert.EndsWith(Path.DirectorySeparatorChar + "de.solvex.quickkeys", ConfigurationStore.DefaultDataDirectory);
        Assert.EndsWith(Path.DirectorySeparatorChar + "KnuddelsHotkeys", ConfigurationStore.LegacyDataDirectory);
    }
}
