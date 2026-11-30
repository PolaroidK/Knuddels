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
}
