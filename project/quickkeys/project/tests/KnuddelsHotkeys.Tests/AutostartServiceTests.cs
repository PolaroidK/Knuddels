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
        public bool ValuePresent { get; set; }
        public bool SetCalled { get; private set; }
        public string? Command { get; private set; }

        public bool HasValue(string name) => ValuePresent;

        public void SetValue(string name, string command)
        {
            SetCalled = true;
            ValuePresent = true;
            Command = command;
        }

        public void DeleteValue(string name) => ValuePresent = false;
    }

    private sealed class NamedTaskClient : IScheduledTaskClient
    {
        public Dictionary<string, bool?> States { get; } = [];

        public bool? TryGetEnabled(string taskName) => States.GetValueOrDefault(taskName);

        public void SetEnabled(string taskName, bool enabled) => States[taskName] = enabled;
    }
}
