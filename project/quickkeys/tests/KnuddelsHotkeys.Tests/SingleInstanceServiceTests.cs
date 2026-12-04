using KnuddelsHotkeys.Services;

namespace KnuddelsHotkeys.Tests;

[Trait(Kategorie.Name, Kategorie.Grundlagen)]
public sealed class SingleInstanceServiceTests
{
    [Fact]
    public void SecondInstanceSignalsTheExistingInstance()
    {
        var identity = Guid.NewGuid().ToString("N");
        using var first = new SingleInstanceService($"Local\\KnuddelsHotkeys.Tests.{identity}",
            $"KnuddelsHotkeys.Tests.{identity}");
        using var received = new ManualResetEventSlim();
        Assert.True(first.TryAcquire());
        first.StartListening(received.Set);

        using var second = new SingleInstanceService($"Local\\KnuddelsHotkeys.Tests.{identity}",
            $"KnuddelsHotkeys.Tests.{identity}");
        var acquired = OnOtherThread(second.TryAcquire);

        Assert.False(acquired);
        Assert.True(second.SignalExisting());
        Assert.True(received.Wait(TimeSpan.FromSeconds(2)));
    }

    [Fact]
    public void RunningLegacyVersionStaysLeadingAndIsWokenOverItsOwnChannel()
    {
        var names = TestNames();
        using var legacy = new SingleInstanceService(names.LegacyMutex, names.LegacyPipe);
        using var received = new ManualResetEventSlim();
        Assert.True(legacy.TryAcquire());
        legacy.StartListening(received.Set);

        using var current = new SingleInstanceService(names.Mutex, names.Pipe, names.LegacyMutex, names.LegacyPipe);
        var acquired = OnOtherThread(current.TryAcquire);

        Assert.False(acquired);
        Assert.True(current.SignalExisting());
        Assert.True(received.Wait(TimeSpan.FromSeconds(2)));
        // Die neue Sperre wurde wieder freigegeben, damit ein späterer Start nicht blockiert bleibt.
        Assert.True(OnOtherThread(() =>
        {
            using var later = new SingleInstanceService(names.Mutex, names.Pipe);
            return later.TryAcquire();
        }));
    }

    [Fact]
    public void CurrentVersionBlocksLegacyStartAndListensOnLegacyChannel()
    {
        var names = TestNames();
        using var current = new SingleInstanceService(names.Mutex, names.Pipe, names.LegacyMutex, names.LegacyPipe);
        using var received = new ManualResetEventSlim();
        Assert.True(current.TryAcquire());
        current.StartListening(received.Set);

        using var legacy = new SingleInstanceService(names.LegacyMutex, names.LegacyPipe);
        var acquired = OnOtherThread(legacy.TryAcquire);

        Assert.False(acquired);
        Assert.True(legacy.SignalExisting());
        Assert.True(received.Wait(TimeSpan.FromSeconds(2)));
    }

    [Fact]
    public void DefaultNamesUseSolvexIdentity()
    {
        Assert.Equal(@"Local\de.solvex.quickkeys.SingleInstance", KnuddelsHotkeys.Core.AppIdentity.MutexName);
        Assert.Equal("de.solvex.quickkeys.ShowWindow", KnuddelsHotkeys.Core.AppIdentity.PipeName);
    }

    /// <summary>Führt die Sperrabfrage wie ein zweiter Prozess auf einem eigenen Thread aus; Mutexe sind threadgebunden.</summary>
    private static bool OnOtherThread(Func<bool> action)
    {
        var result = false;
        var thread = new Thread(() => result = action());
        thread.Start();
        Assert.True(thread.Join(TimeSpan.FromSeconds(5)), "Die Sperrabfrage muss enden.");
        return result;
    }

    private static (string Mutex, string Pipe, string LegacyMutex, string LegacyPipe) TestNames()
    {
        var identity = Guid.NewGuid().ToString("N");
        return ($@"Local\de.solvex.quickkeys.Tests.{identity}", $"de.solvex.quickkeys.Tests.{identity}",
            $@"Local\KnuddelsHotkeys.Tests.{identity}", $"KnuddelsHotkeys.Tests.{identity}");
    }
}
