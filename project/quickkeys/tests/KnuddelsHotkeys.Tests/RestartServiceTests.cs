using KnuddelsHotkeys.Services;

namespace KnuddelsHotkeys.Tests;

[Trait(Kategorie.Name, Kategorie.Grundlagen)]
public sealed class RestartServiceTests
{
    [Fact]
    public void RestartCurrentLaunchesTheCurrentExecutableWithoutManuallyQuotedArguments()
    {
        var launcher = new RecordingLauncher();

        new RestartService(launcher).RestartCurrent();

        Assert.Equal(Environment.ProcessPath, launcher.Executable);
        Assert.Equal(Environment.GetCommandLineArgs().Skip(1).ToArray(), launcher.Arguments);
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
