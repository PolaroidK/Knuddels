using KnuddelsHotkeys.Core;
using KnuddelsHotkeys.Services;

namespace KnuddelsHotkeys.Tests;

[Trait(Kategorie.Name, Kategorie.Autostart)]
public sealed class AutostartServiceTests
{
    [Fact]
    public void ExistingScheduledTaskTakesPriorityOverRegistryFallback()
    {
        var task = new FakeTaskClient(false);
        var registry = new FakeRunKeyStore { ValuePresent = true };
        var service = new WindowsAutostartService(task, registry);

        Assert.False(service.IsEnabled());
        service.SetEnabled(true);

        Assert.Equal(true, task.LastEnabled);
        Assert.False(registry.SetCalled);
    }

    [Fact]
    public void MissingScheduledTaskUsesRegistryFallback()
    {
        var registry = new FakeRunKeyStore();
        var service = new WindowsAutostartService(new FakeTaskClient(null), registry);

        service.SetEnabled(true);

        Assert.True(registry.SetCalled);
        Assert.Contains("--tray", registry.Command!);
        Assert.True(service.IsEnabled());
    }

    [Fact]
    public void LegacyScheduledTaskRemainsControllableDuringMigration()
    {
        var task = new NamedTaskClient
        {
            States =
            {
                ["KnuddelsQuickKeys"] = null,
                ["KnuddelsHotkeys"] = true,
            },
        };
        var service = new WindowsAutostartService(task, new FakeRunKeyStore());

        Assert.True(service.IsEnabled());
        service.SetEnabled(false);

        Assert.False(task.States["KnuddelsHotkeys"]!.Value);
    }

    [Fact]
    public void SolvexScheduledTaskTakesPriorityOverLegacyTasks()
    {
        var task = new NamedTaskClient
        {
            States =
            {
                [AppIdentity.Id] = false,
                ["KnuddelsQuickKeys"] = true,
            },
        };
        var service = new WindowsAutostartService(task, new FakeRunKeyStore());

        Assert.False(service.IsEnabled());
        service.SetEnabled(true);

        Assert.True(task.States[AppIdentity.Id]!.Value);
        Assert.True(task.States["KnuddelsQuickKeys"]!.Value);
    }

    [Fact]
    public void EnablingRunValueRemovesLegacyRunValues()
    {
        var registry = new FakeRunKeyStore();
        registry.Values["KnuddelsQuickKeys"] = "\"alt.exe\" --tray";
        registry.Values["KnuddelsHotkeys"] = "\"aelter.exe\" --tray";
        var service = new WindowsAutostartService(new NamedTaskClient(), registry);

        service.SetEnabled(true);

        Assert.Equal(new[] { AppIdentity.Id }, registry.Values.Keys.ToArray());
        service.SetEnabled(false);
        Assert.Empty(registry.Values);
    }

    [Fact]
    public void LegacyRunValueIsMigratedToSolvexIdentityInTestRegistryPath()
    {
        // Eigener Test-Schlüssel im Benutzerzweig statt des echten Run-Schlüssels.
        var testKeyPath = TestRegistryRoot + @"\" + Guid.NewGuid().ToString("N");
        try
        {
            var store = new RegistryRunKeyStore(testKeyPath);
            store.SetValue("KnuddelsQuickKeys", @"""C:\Alt\KnuddelsQuickKeys.exe"" --tray");
            store.SetValue("KnuddelsHotkeys", @"""C:\Alt\KnuddelsHotkeys.exe"" --tray");
            var service = new WindowsAutostartService(new NamedTaskClient(), store);

            Assert.True(service.MigrateLegacyRunValues(() => @"""C:\Neu\KnuddelsQuickKeys.exe"" --tray"));

            Assert.True(store.HasValue(AppIdentity.Id));
            Assert.False(store.HasValue("KnuddelsQuickKeys"));
            Assert.False(store.HasValue("KnuddelsHotkeys"));
            using var key = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(testKeyPath);
            Assert.Equal(@"""C:\Neu\KnuddelsQuickKeys.exe"" --tray", key!.GetValue(AppIdentity.Id));
            Assert.True(service.IsEnabled());
            Assert.False(service.MigrateLegacyRunValues(() => throw new Xunit.Sdk.XunitException("kein zweiter Lauf")));
        }
        finally
        {
            Microsoft.Win32.Registry.CurrentUser.DeleteSubKeyTree(TestRegistryRoot, throwOnMissingSubKey: false);
        }
    }

    private const string TestRegistryRoot = @"Software\de.solvex.quickkeys.Tests";

    [Fact]
    public void ExistingSolvexRunValueIsKeptWhenLegacyValueIsRemoved()
    {
        var registry = new FakeRunKeyStore();
        registry.Values[AppIdentity.Id] = "\"neu.exe\" --tray";
        registry.Values["KnuddelsHotkeys"] = "\"alt.exe\" --tray";
        var service = new WindowsAutostartService(new NamedTaskClient(), registry);

        Assert.True(service.MigrateLegacyRunValues(() => "\"falsch.exe\""));

        Assert.Equal("\"neu.exe\" --tray", registry.Values[AppIdentity.Id]);
        Assert.False(registry.Values.ContainsKey("KnuddelsHotkeys"));
    }

    [Fact]
    public void ScheduledTaskXmlDefaultsToEnabledAndUnderstandsFalse()
    {
        Assert.True(WindowsAutostartService.ParseTaskEnabled("<Task><Settings /></Task>"));
        Assert.False(WindowsAutostartService.ParseTaskEnabled("<Task><Settings><Enabled>false</Enabled></Settings></Task>"));
    }

    private sealed class FakeTaskClient(bool? enabled) : IScheduledTaskClient
    {
        public bool? LastEnabled { get; private set; } = enabled;

        public bool? TryGetEnabled(string taskName) => LastEnabled;

        public void SetEnabled(string taskName, bool enabled) => LastEnabled = enabled;
    }

    private sealed class FakeRunKeyStore : IRunKeyStore
    {
        public Dictionary<string, string> Values { get; } = [];
        public bool SetCalled { get; private set; }
        public string? Command { get; private set; }

        public bool ValuePresent
        {
            init
            {
                if (value) Values[AppIdentity.Id] = "\"alt.exe\" --tray";
            }
        }

        public bool HasValue(string name) => Values.ContainsKey(name);

        public void SetValue(string name, string command)
        {
            SetCalled = true;
            Values[name] = command;
            Command = command;
        }

        public void DeleteValue(string name) => Values.Remove(name);
    }

    private sealed class NamedTaskClient : IScheduledTaskClient
    {
        public Dictionary<string, bool?> States { get; } = [];

        public bool? TryGetEnabled(string taskName) => States.GetValueOrDefault(taskName);

        public void SetEnabled(string taskName, bool enabled) => States[taskName] = enabled;
    }
}
