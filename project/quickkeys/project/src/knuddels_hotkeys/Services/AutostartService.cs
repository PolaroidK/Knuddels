using System.Diagnostics;
using System.Xml.Linq;
using Microsoft.Win32;

namespace KnuddelsHotkeys.Services;

public interface IAutostartService
{
    bool IsEnabled();

    void SetEnabled(bool enabled);
}

public sealed class WindowsAutostartService : IAutostartService
{
    private const string ApplicationKey = "KnuddelsQuickKeys";
    private const string LegacyApplicationKey = "KnuddelsHotkeys";
    private readonly IScheduledTaskClient _tasks;
    private readonly IRunKeyStore _runKey;

    public WindowsAutostartService() : this(new ScheduledTaskClient(), new RegistryRunKeyStore()) { }

    internal WindowsAutostartService(IScheduledTaskClient tasks, IRunKeyStore runKey)
    {
        _tasks = tasks;
        _runKey = runKey;
    }

    public bool IsEnabled()
    {
        try
        {
            var scheduledState = _tasks.TryGetEnabled(ApplicationKey)
                ?? _tasks.TryGetEnabled(LegacyApplicationKey);
            return scheduledState ?? (_runKey.HasValue(ApplicationKey)
                || _runKey.HasValue(LegacyApplicationKey));
        }
        catch (Exception exception) when (exception is InvalidOperationException or UnauthorizedAccessException)
        {
            return false;
        }
    }

    public void SetEnabled(bool enabled)
    {
        if (_tasks.TryGetEnabled(ApplicationKey) is not null)
        {
            _tasks.SetEnabled(ApplicationKey, enabled);
            return;
        }
        if (_tasks.TryGetEnabled(LegacyApplicationKey) is not null)
        {
            _tasks.SetEnabled(LegacyApplicationKey, enabled);
            return;
        }
        if (enabled)
        {
            var executablePath = Environment.ProcessPath
                ?? throw new InvalidOperationException("Anwendungspfad konnte nicht bestimmt werden.");
            _runKey.SetValue(ApplicationKey, $"\"{executablePath}\" --tray");
        }
        else
        {
            _runKey.DeleteValue(ApplicationKey);
            _runKey.DeleteValue(LegacyApplicationKey);
        }
    }

    internal static bool ParseTaskEnabled(string xml)
    {
        try
        {
            var document = XDocument.Parse(xml);
            var enabled = document.Descendants().FirstOrDefault(element => element.Name.LocalName == "Enabled");
            return !string.Equals(enabled?.Value, "false", StringComparison.OrdinalIgnoreCase);
        }
        catch (Exception exception) when (exception is System.Xml.XmlException or ArgumentException)
        {
            throw new InvalidOperationException("Autostart-Aufgabe konnte nicht gelesen werden.", exception);
        }
    }
}

internal interface IScheduledTaskClient
{
    bool? TryGetEnabled(string taskName);

    void SetEnabled(string taskName, bool enabled);
}

internal sealed class ScheduledTaskClient : IScheduledTaskClient
{
    public bool? TryGetEnabled(string taskName)
    {
        var result = Execute("/Query", "/TN", taskName, "/XML");
        return result.ExitCode == 0 ? WindowsAutostartService.ParseTaskEnabled(result.StandardOutput) : null;
    }

    public void SetEnabled(string taskName, bool enabled)
    {
        var result = Execute("/Change", "/TN", taskName, enabled ? "/ENABLE" : "/DISABLE");
        if (result.ExitCode != 0)
        {
            throw new InvalidOperationException("Autostart-Aufgabe konnte nicht geändert werden.");
        }
    }

    private static ProcessResult Execute(params string[] arguments)
    {
        var startInfo = new ProcessStartInfo("schtasks.exe")
        {
            UseShellExecute = false,
            CreateNoWindow = true,
            RedirectStandardOutput = true,
            RedirectStandardError = true,
        };
        foreach (var argument in arguments)
        {
            startInfo.ArgumentList.Add(argument);
        }
        using var process = Process.Start(startInfo)
            ?? throw new InvalidOperationException("schtasks.exe konnte nicht gestartet werden.");
        var standardOutput = process.StandardOutput.ReadToEnd();
        process.StandardError.ReadToEnd();
        process.WaitForExit();
        return new ProcessResult(process.ExitCode, standardOutput);
    }
}

internal interface IRunKeyStore
{
    bool HasValue(string name);

    void SetValue(string name, string command);

    void DeleteValue(string name);
}

internal sealed class RegistryRunKeyStore : IRunKeyStore
{
    private const string RunKeyPath = "Software\\Microsoft\\Windows\\CurrentVersion\\Run";

    public bool HasValue(string name)
    {
        using var key = Registry.CurrentUser.OpenSubKey(RunKeyPath);
        return key?.GetValue(name) is not null;
    }

    public void SetValue(string name, string command)
    {
        using var key = Registry.CurrentUser.CreateSubKey(RunKeyPath);
        key.SetValue(name, command, RegistryValueKind.String);
    }

    public void DeleteValue(string name)
    {
        using var key = Registry.CurrentUser.CreateSubKey(RunKeyPath);
        key.DeleteValue(name, throwOnMissingValue: false);
    }
}

internal sealed record ProcessResult(int ExitCode, string StandardOutput);
