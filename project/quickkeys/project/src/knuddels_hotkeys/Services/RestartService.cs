using System.Diagnostics;

namespace KnuddelsHotkeys.Services;

public interface IRestartLauncher
{
    void Launch(string executable, IReadOnlyList<string> arguments);
}

public sealed class ProcessRestartLauncher : IRestartLauncher
{
    public void Launch(string executable, IReadOnlyList<string> arguments)
    {
        var startInfo = new ProcessStartInfo(executable) { UseShellExecute = true };
        foreach (var argument in arguments)
        {
            startInfo.ArgumentList.Add(argument);
        }
        var process = Process.Start(startInfo);
        if (process is null)
        {
            throw new InvalidOperationException("Neustart konnte nicht gestartet werden.");
        }
    }
}

/// <summary>Starts the same executable only after the old instance released its mutex.</summary>
public sealed class RestartService(IRestartLauncher? launcher = null)
{
    private readonly IRestartLauncher _launcher = launcher ?? new ProcessRestartLauncher();

    public void RestartCurrent()
    {
        var executable = Environment.ProcessPath;
        if (string.IsNullOrWhiteSpace(executable))
        {
            throw new InvalidOperationException("Der Programmpfad für den Neustart ist unbekannt.");
        }
        _launcher.Launch(executable, Environment.GetCommandLineArgs().Skip(1).ToArray());
    }
}
