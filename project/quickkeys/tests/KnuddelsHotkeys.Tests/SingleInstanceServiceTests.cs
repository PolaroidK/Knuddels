using KnuddelsHotkeys.Services;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace KnuddelsHotkeys.Tests;

[TestClass]
public sealed class SingleInstanceServiceTests
{
    [TestMethod]
    public void SecondInstanceSignalsTheExistingInstance()
    {
        var identity = Guid.NewGuid().ToString("N");
        using var first = new SingleInstanceService($"Local\\KnuddelsHotkeys.Tests.{identity}",
            $"KnuddelsHotkeys.Tests.{identity}");
        using var received = new ManualResetEventSlim();
        Assert.IsTrue(first.TryAcquire());
        first.StartListening(received.Set);

        using var second = new SingleInstanceService($"Local\\KnuddelsHotkeys.Tests.{identity}",
            $"KnuddelsHotkeys.Tests.{identity}");
        var acquired = Task.Run(second.TryAcquire).GetAwaiter().GetResult();

        Assert.IsFalse(acquired);
        Assert.IsTrue(second.SignalExisting());
        Assert.IsTrue(received.Wait(TimeSpan.FromSeconds(2)));
    }

    [TestMethod]
    public void RunningLegacyVersionStaysLeadingAndIsWokenOverItsOwnChannel()
    {
        var names = TestNames();
        using var legacy = new SingleInstanceService(names.LegacyMutex, names.LegacyPipe);
        using var received = new ManualResetEventSlim();
        Assert.IsTrue(legacy.TryAcquire());
        legacy.StartListening(received.Set);

        using var current = new SingleInstanceService(names.Mutex, names.Pipe, names.LegacyMutex, names.LegacyPipe);
        var acquired = Task.Run(current.TryAcquire).GetAwaiter().GetResult();

        Assert.IsFalse(acquired);
        Assert.IsTrue(current.SignalExisting());
        Assert.IsTrue(received.Wait(TimeSpan.FromSeconds(2)));
        // Die neue Sperre wurde wieder freigegeben, damit ein späterer Start nicht blockiert bleibt.
        Assert.IsTrue(Task.Run(() =>
        {
            using var later = new SingleInstanceService(names.Mutex, names.Pipe);
            return later.TryAcquire();
        }).GetAwaiter().GetResult());
    }

    [TestMethod]
    public void CurrentVersionBlocksLegacyStartAndListensOnLegacyChannel()
    {
        var names = TestNames();
        using var current = new SingleInstanceService(names.Mutex, names.Pipe, names.LegacyMutex, names.LegacyPipe);
        using var received = new ManualResetEventSlim();
        Assert.IsTrue(current.TryAcquire());
        current.StartListening(received.Set);

        using var legacy = new SingleInstanceService(names.LegacyMutex, names.LegacyPipe);
        var acquired = Task.Run(legacy.TryAcquire).GetAwaiter().GetResult();

        Assert.IsFalse(acquired);
        Assert.IsTrue(legacy.SignalExisting());
        Assert.IsTrue(received.Wait(TimeSpan.FromSeconds(2)));
    }

    [TestMethod]
    public void DefaultNamesUseSolvexIdentity()
    {
        Assert.AreEqual(@"Local\de.solvex.quickkeys.SingleInstance", KnuddelsHotkeys.Core.AppIdentity.MutexName);
        Assert.AreEqual("de.solvex.quickkeys.ShowWindow", KnuddelsHotkeys.Core.AppIdentity.PipeName);
    }

    private static (string Mutex, string Pipe, string LegacyMutex, string LegacyPipe) TestNames()
    {
        var identity = Guid.NewGuid().ToString("N");
        return ($@"Local\de.solvex.quickkeys.Tests.{identity}", $"de.solvex.quickkeys.Tests.{identity}",
            $@"Local\KnuddelsHotkeys.Tests.{identity}", $"KnuddelsHotkeys.Tests.{identity}");
    }
}
