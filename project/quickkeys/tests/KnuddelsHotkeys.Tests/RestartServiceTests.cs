using KnuddelsHotkeys.Services;
using Microsoft.VisualStudio.TestTools.UnitTesting;

namespace KnuddelsHotkeys.Tests;

[TestClass]
public sealed class RestartServiceTests
{
    [TestMethod]
    public void RestartCurrentLaunchesTheCurrentExecutableWithoutManuallyQuotedArguments()
    {
        var launcher = new RecordingLauncher();

        new RestartService(launcher).RestartCurrent();

        Assert.AreEqual(Environment.ProcessPath, launcher.Executable);
        CollectionAssert.AreEqual(Environment.GetCommandLineArgs().Skip(1).ToArray(), launcher.Arguments);
    }

    private sealed class RecordingLauncher : IRestartLauncher
    {
        public string? Executable { get; private set; }
        public string[] Arguments { get; private set; } = [];

        public void Launch(string executable, IReadOnlyList<string> arguments)
        {
            Executable = executable;
            Arguments = arguments.ToArray();
        }
    }
}
