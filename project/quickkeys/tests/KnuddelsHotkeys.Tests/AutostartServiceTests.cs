using KnuddelsHotkeys.Core;
using KnuddelsHotkeys.Services;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace KnuddelsHotkeys.Tests;

[TestClass]
public sealed class AutostartServiceTests
{
    [TestMethod]
    public void ExistingScheduledTaskTakesPriorityOverRegistryFallback()
    {
        var task = new FakeTaskClient(false);
        var registry = new FakeRunKeyStore { ValuePresent = true };
        var service = new WindowsAutostartService(task, registry);

        Assert.IsFalse(service.IsEnabled());
        service.SetEnabled(true);

        Assert.AreEqual(true, task.LastEnabled);
        Assert.IsFalse(registry.SetCalled);
    }

    [TestMethod]
    public void MissingScheduledTaskUsesRegistryFallback()
    {
        var registry = new FakeRunKeyStore();
        var service = new WindowsAutostartService(new FakeTaskClient(null), registry);

        service.SetEnabled(true);

        Assert.IsTrue(registry.SetCalled);
        StringAssert.Contains(registry.Command!, "--tray");
        Assert.IsTrue(service.IsEnabled());
    }

    [TestMethod]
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

        Assert.IsTrue(service.IsEnabled());
        service.SetEnabled(false);

        Assert.IsFalse(task.States["KnuddelsHotkeys"]!.Value);
    }

    [TestMethod]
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

        Assert.IsFalse(service.IsEnabled());
        service.SetEnabled(true);

        Assert.IsTrue(task.States[AppIdentity.Id]!.Value);
        Assert.IsTrue(task.States["KnuddelsQuickKeys"]!.Value);
    }

    [TestMethod]
    public void EnablingRunValueRemovesLegacyRunValues()
    {
        var registry = new FakeRunKeyStore();
        registry.Values["KnuddelsQuickKeys"] = "\"alt.exe\" --tray";
        registry.Values["KnuddelsHotkeys"] = "\"aelter.exe\" --tray";
        var service = new WindowsAutostartService(new NamedTaskClient(), registry);

        service.SetEnabled(true);

        CollectionAssert.AreEquivalent(new[] { AppIdentity.Id }, registry.Values.Keys.ToArray());
        service.SetEnabled(false);
        Assert.AreEqual(0, registry.Values.Count);
    }

    [TestMethod]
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

            Assert.IsTrue(service.MigrateLegacyRunValues(() => @"""C:\Neu\KnuddelsQuickKeys.exe"" --tray"));

            Assert.IsTrue(store.HasValue(AppIdentity.Id));
            Assert.IsFalse(store.HasValue("KnuddelsQuickKeys"));
            Assert.IsFalse(store.HasValue("KnuddelsHotkeys"));
            using var key = Microsoft.Win32.Registry.CurrentUser.OpenSubKey(testKeyPath);
            Assert.AreEqual(@"""C:\Neu\KnuddelsQuickKeys.exe"" --tray", key!.GetValue(AppIdentity.Id));
            Assert.IsTrue(service.IsEnabled());
            Assert.IsFalse(service.MigrateLegacyRunValues(() => throw new AssertFailedException("kein zweiter Lauf")));
        }
        finally
        {
            Microsoft.Win32.Registry.CurrentUser.DeleteSubKeyTree(TestRegistryRoot, throwOnMissingSubKey: false);
        }
    }

    private const string TestRegistryRoot = @"Software\de.solvex.quickkeys.Tests";

    [TestMethod]
    public void ExistingSolvexRunValueIsKeptWhenLegacyValueIsRemoved()
    {
        var registry = new FakeRunKeyStore();
        registry.Values[AppIdentity.Id] = "\"neu.exe\" --tray";
        registry.Values["KnuddelsHotkeys"] = "\"alt.exe\" --tray";
        var service = new WindowsAutostartService(new NamedTaskClient(), registry);

        Assert.IsTrue(service.MigrateLegacyRunValues(() => "\"falsch.exe\""));

        Assert.AreEqual("\"neu.exe\" --tray", registry.Values[AppIdentity.Id]);
        Assert.IsFalse(registry.Values.ContainsKey("KnuddelsHotkeys"));
    }

    [TestMethod]
    public void ScheduledTaskXmlDefaultsToEnabledAndUnderstandsFalse()
    {
        Assert.IsTrue(WindowsAutostartService.ParseTaskEnabled("<Task><Settings /></Task>"));
        Assert.IsFalse(WindowsAutostartService.ParseTaskEnabled("<Task><Settings><Enabled>false</Enabled></Settings></Task>"));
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
